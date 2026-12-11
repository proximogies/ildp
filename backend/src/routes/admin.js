// Administration: audit log viewer and manual reminder run (program staff).
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { isStaff, fail, userName } from '../ilm/access.js';
import { runReminders } from '../ilm/reminders.js';

const router = Router();
router.use(authenticate);
router.use((req, res, next) => (isStaff(req.user) ? next() : fail('Only program staff can open administration.', 403)));

// GET /api/admin/audit-logs?entityType=&actionType=&userId=&entityId=&from=&to=&page=
router.get('/audit-logs', async (req, res) => {
  const { entityType, actionType, userId, entityId, from, to } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));
  const where = {
    ...(entityType && { entityType }), ...(actionType && { actionType }), ...(userId && { userId }), ...(entityId && { entityId }),
    ...((from || to) && { createdAt: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(`${to}T23:59:59.999Z`) }) } }),
  };
  const [rows, total, entityTypes, actionTypes] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: userName }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ distinct: ['entityType'], select: { entityType: true }, orderBy: { entityType: 'asc' } }),
    prisma.auditLog.findMany({ distinct: ['actionType'], select: { actionType: true }, orderBy: { actionType: 'asc' } }),
  ]);
  res.json({ success: true, data: rows, meta: { total, page, limit, entityTypes: entityTypes.map(e => e.entityType), actionTypes: actionTypes.map(a => a.actionType) } });
});

// POST /api/admin/reminders/run — send due reminders now
router.post('/reminders/run', async (req, res) => {
  const result = await runReminders();
  res.json({ success: true, data: result });
});

export default router;
