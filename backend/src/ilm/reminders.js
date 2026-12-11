// Scheduled reminders: assessment deadlines, overdue actions and assessments waiting for
// review. Each reminder is recorded as an in-app notification (at most once per item per
// REPEAT_DAYS) and, when Brevo is configured, emailed to the user as a daily digest.
import { prisma } from '../lib/prisma.js';
import { sendReminderEmail } from '../services/emailService.js';
import { usersWithRoles } from './access.js';

const DAY = 24 * 60 * 60 * 1000;
const DEADLINE_WARNING_DAYS = 3;
const REVIEW_WAIT_DAYS = 3;
const REPEAT_DAYS = 3;
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export async function collectReminders(now = new Date()) {
  const out = [];
  // 1. Round deadlines approaching or passed with no submitted assessment.
  const participants = await prisma.roundParticipant.findMany({
    where: { deadline: { lte: new Date(now.getTime() + DEADLINE_WARNING_DAYS * DAY) }, round: { status: 'active' }, association: { deletedAt: null } },
    include: { round: { select: { id: true, title: true } }, association: { select: { id: true, name: true } } },
  });
  for (const p of participants) {
    const a = await prisma.lqorAssessment.findFirst({ where: { roundId: p.roundId, associationId: p.associationId }, orderBy: { attempt: 'desc' } });
    if (a && ['submitted', 'approved'].includes(a.status)) continue;
    const users = [p.facilitatorId, a?.assignedToId].filter(Boolean);
    const overdue = p.deadline < now;
    for (const userId of new Set(users)) {
      out.push({
        userId, type: overdue ? 'deadline_passed' : 'deadline_approaching', relatedModel: a ? 'LqorAssessment' : 'RoundParticipant', relatedId: a?.id ?? p.id,
        title: overdue ? 'Assessment deadline passed' : 'Assessment deadline approaching',
        message: `${p.association.name} — ${p.round.title}: deadline ${fmt(p.deadline)}${a ? ` (status: ${a.status})` : ' (not started)'}.`,
      });
    }
  }
  // 2. Overdue actions.
  const actions = await prisma.actionPlan.findMany({
    where: { kind: { in: ['founding', 'improvement'] }, status: { not: 'completed' }, dueDate: { lt: now }, assignedToId: { not: null }, association: { deletedAt: null } },
    include: { association: { select: { name: true } } },
  });
  for (const x of actions) {
    out.push({ userId: x.assignedToId, type: 'action_overdue', relatedModel: 'ActionPlan', relatedId: x.id, title: 'Action overdue', message: `${x.title} (${x.association.name}) was due ${fmt(x.dueDate)}.` });
  }
  // 3. Assessments waiting for review.
  const waiting = await prisma.lqorAssessment.findMany({
    where: { status: 'submitted', submittedAt: { lt: new Date(now.getTime() - REVIEW_WAIT_DAYS * DAY) } },
    include: { association: { select: { name: true } }, round: { select: { title: true } } },
  });
  if (waiting.length) {
    const reviewers = await usersWithRoles(['reviewer', 'program_manager']);
    for (const a of waiting) for (const userId of reviewers) {
      out.push({ userId, type: 'review_waiting', relatedModel: 'LqorAssessment', relatedId: a.id, title: 'Assessment awaiting review', message: `${a.association.name} — ${a.round.title} has waited since ${fmt(a.submittedAt)}.` });
    }
  }
  return out;
}

export async function runReminders(now = new Date()) {
  const candidates = await collectReminders(now);
  const since = new Date(now.getTime() - REPEAT_DAYS * DAY);
  const fresh = [];
  for (const r of candidates) {
    const seen = await prisma.notification.findFirst({ where: { userId: r.userId, type: r.type, relatedId: r.relatedId, createdAt: { gte: since } } });
    if (!seen) fresh.push(r);
  }
  if (fresh.length) await prisma.notification.createMany({ data: fresh.map(r => ({ ...r, sentAt: now })) });
  let emailed = 0;
  const byUser = Map.groupBy ? Map.groupBy(fresh, r => r.userId) : fresh.reduce((m, r) => m.set(r.userId, [...(m.get(r.userId) || []), r]), new Map());
  for (const [userId, items] of byUser) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, firstName: true, status: true } });
    if (!u || u.status !== 'active') continue;
    try {
      if (await sendReminderEmail({ to: u.email, firstName: u.firstName, items, appUrl: process.env.FRONTEND_URL || 'http://localhost:5173' })) emailed++;
    } catch (e) { console.error('Reminder email failed:', e.message); }
  }
  return { candidates: candidates.length, created: fresh.length, emailed };
}

export function scheduleReminders(intervalHours = Number(process.env.REMINDER_INTERVAL_HOURS || 6)) {
  if (process.env.REMINDERS_DISABLED === 'true') return;
  const tick = () => runReminders().then(r => r.created && console.log(`Reminders: ${r.created} created, ${r.emailed} emailed`)).catch(e => console.error('Reminders failed:', e.message));
  setTimeout(tick, 30 * 1000).unref();
  setInterval(tick, intervalHours * 60 * 60 * 1000).unref();
}
