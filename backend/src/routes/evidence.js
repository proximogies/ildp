// Supporting evidence uploads for LQoR indicators, Canvas modules, action plans and
// action updates. Files are stored in the database so they survive redeploys.
import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, fail, assertAssociationAccess, assertCanEditAssociation } from '../ilm/access.js';

const router = Router();
router.use(authenticate);

const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const upload = multer({
  storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(Object.assign(new Error('Upload a JPEG, PNG, PDF, Word or Excel file.'), { status: 400 }))),
});

// Resolves the association that owns an evidence target and whether it can still change.
async function target(entityType, entityId) {
  if (entityType === 'lqor_response') {
    const [assessmentId, no] = String(entityId).split(':');
    if (!(Number(no) >= 1 && Number(no) <= 20)) fail('Unknown LQoR indicator.');
    const a = await prisma.lqorAssessment.findUniqueOrThrow({ where: { id: assessmentId } });
    return { associationId: a.associationId, editable: ['draft', 'flagged'].includes(a.status), assigneeId: a.assignedToId, kind: 'lqor' };
  }
  if (entityType === 'canvas_module') {
    const e = await prisma.canvasModuleEntry.findUniqueOrThrow({ where: { id: entityId }, include: { canvasPlan: true } });
    return { associationId: e.canvasPlan.associationId, editable: true };
  }
  if (entityType === 'action_plan') {
    const p = await prisma.actionPlan.findUniqueOrThrow({ where: { id: entityId } });
    return { associationId: p.associationId, editable: true };
  }
  if (entityType === 'action_update') {
    const u = await prisma.actionPlanUpdate.findUniqueOrThrow({ where: { id: entityId }, include: { actionPlan: true } });
    return { associationId: u.actionPlan.associationId, editable: false };
  }
  fail('Unknown evidence target.');
}

async function assertCanAttach(user, t) {
  if (t.kind === 'lqor') {
    if (!t.editable) fail('Submitted and approved assessments are locked; evidence cannot change.', 403);
    if (!isStaff(user) && t.assigneeId !== user.id) fail('Only the assignee can attach evidence to this assessment.', 403);
    return;
  }
  await assertCanEditAssociation(user, t.associationId);
}

// POST /api/evidence — file without target (returns fileId for later linking, e.g. action
// completion) or with entityType + entityId to link immediately.
router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) fail('Select a file to upload.');
  const { entityType, entityId, note } = req.body;
  const t = entityType ? await target(entityType, entityId) : null;
  if (t) await assertCanAttach(req.user, t);
  const result = await prisma.$transaction(async tx => {
    const file = await tx.uploadedFile.create({
      data: { fileName: req.file.originalname, filePath: '', fileType: req.file.mimetype, fileSize: req.file.size, uploadedById: req.user.id, storageDisk: 'database', content: req.file.buffer },
      select: { id: true, fileName: true, fileType: true, fileSize: true },
    });
    const link = t ? await tx.evidenceLink.create({ data: { fileId: file.id, entityType, entityId, note: note?.trim() || null, createdById: req.user.id } }) : null;
    return { file, link };
  });
  res.status(201).json({ success: true, data: { ...result.file, fileId: result.file.id, id: result.link?.id ?? null, note: result.link?.note ?? null } });
});

// GET /api/evidence?entityType=&entityId=
router.get('/', async (req, res) => {
  const { entityType, entityId } = req.query;
  const t = await target(entityType, entityId);
  await assertAssociationAccess(req.user, t.associationId);
  const links = await prisma.evidenceLink.findMany({ where: { entityType, entityId }, include: { file: { select: { id: true, fileName: true, fileType: true, fileSize: true } } }, orderBy: { createdAt: 'asc' } });
  res.json({ success: true, data: links.map(l => ({ id: l.id, fileId: l.fileId, fileName: l.file.fileName, note: l.note, createdAt: l.createdAt })) });
});

// GET /api/evidence/files/:fileId — download (access checked through its links)
router.get('/files/:fileId', async (req, res) => {
  const file = await prisma.uploadedFile.findUniqueOrThrow({ where: { id: req.params.fileId }, include: { links: true } });
  if (!isStaff(req.user) && file.uploadedById !== req.user.id) {
    const link = file.links[0] ?? fail('Access denied.', 403);
    const t = await target(link.entityType, link.entityId);
    await assertAssociationAccess(req.user, t.associationId);
  }
  if (!file.content) fail('This file is not stored in the database.', 404);
  res.setHeader('Content-Type', file.fileType);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.fileName)}"`);
  res.send(Buffer.from(file.content));
});

// DELETE /api/evidence/:id — only while the owning record is editable
router.delete('/:id', async (req, res) => {
  const link = await prisma.evidenceLink.findUniqueOrThrow({ where: { id: req.params.id } });
  const t = await target(link.entityType, link.entityId);
  await assertCanAttach(req.user, t);
  if (!t.editable) fail('This evidence is part of the audit trail and cannot be removed.', 403);
  await prisma.evidenceLink.delete({ where: { id: link.id } });
  res.json({ success: true });
});

export default router;
