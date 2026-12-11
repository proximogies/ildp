import { prisma } from '../lib/prisma.js';

// Role permissions defined in the workflow:
//  Super Admin      – setup: users, roles, association registration (everything)
//  Program Manager  – rounds, assessment exceptions, review/approve, action plans, reports
//  Facilitator      – runs assessments, Canvas, action plans for assigned associations
//  Association Leader – runs own association's assessment, Canvas, action plan updates
//  Reviewer         – reviews (approve / flag) submitted assessments
export const isAdmin = u => u.roles.includes('super_admin');
export const isStaff = u => u.roles.some(r => ['super_admin', 'program_manager'].includes(r));
export const isReviewer = u => isStaff(u) || u.roles.includes('reviewer');
export const isFieldUser = u => u.roles.some(r => ['facilitator', 'association_leader'].includes(r));

export const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

// IDs of associations the user is linked to (membership, round facilitation, or assignment).
export async function scopedAssociationIds(user) {
  const [members, rounds, assigned] = await Promise.all([
    prisma.associationMember.findMany({ where: { userId: user.id }, select: { associationId: true } }),
    prisma.roundParticipant.findMany({ where: { facilitatorId: user.id }, select: { associationId: true } }),
    prisma.lqorAssessment.findMany({ where: { assignedToId: user.id }, select: { associationId: true } }),
  ]);
  return [...new Set([...members, ...rounds, ...assigned].map(r => r.associationId))];
}

// Prisma `where` fragment restricting associations to what the user may see.
export async function associationScope(user) {
  if (isReviewer(user)) return {};
  return { id: { in: await scopedAssociationIds(user) } };
}

export async function canAccessAssociation(user, associationId) {
  if (isReviewer(user)) return true;
  return (await scopedAssociationIds(user)).includes(associationId);
}

export async function assertAssociationAccess(user, associationId) {
  if (!(await canAccessAssociation(user, associationId))) fail('You are not assigned to this association.', 403);
}

// Field users may edit association workflow records (formation profile, Canvas, actions).
export async function assertCanEditAssociation(user, associationId) {
  if (isStaff(user)) return;
  if (!isFieldUser(user)) fail('Your role cannot edit this association’s workflow.', 403);
  await assertAssociationAccess(user, associationId);
}

export async function audit(tx, userId, actionType, entityType, entityId, oldValues, newValues) {
  return (tx || prisma).auditLog.create({
    data: { userId, actionType, entityType, entityId, oldValuesJson: oldValues ?? undefined, newValuesJson: newValues ?? undefined },
  });
}

export async function notify(tx, userIds, { title, message, type, relatedModel, relatedId }) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  await (tx || prisma).notification.createMany({
    data: ids.map(userId => ({ userId, title, message, type, relatedModel, relatedId, sentAt: new Date() })),
  });
}

export async function usersWithRoles(codes) {
  const users = await prisma.user.findMany({
    where: { status: 'active', deletedAt: null, userRoles: { some: { role: { code: { in: codes } } } } },
    select: { id: true },
  });
  return users.map(u => u.id);
}

export const userName = { select: { id: true, firstName: true, lastName: true } };
