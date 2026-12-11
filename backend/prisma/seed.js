import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_RULES } from '../src/ilm/diagnosis.js';

const prisma = new PrismaClient();
// Legacy generic-instrument seed data (domains, indicators, questions, score bands) was
// removed: the GY-ILM instrument lives in src/ilm/instrument.js.

async function main() {
  console.log('Seeding database...');

  // ── Roles ──────────────────────────────────────────────────────────────────
  const roles = await Promise.all([
    prisma.role.upsert({ where: { code: 'super_admin' }, update: {}, create: { name: 'Super Admin', code: 'super_admin', description: 'Full system access' } }),
    prisma.role.upsert({ where: { code: 'program_manager' }, update: {}, create: { name: 'Program Manager', code: 'program_manager', description: 'Oversees assessments across associations' } }),
    prisma.role.upsert({ where: { code: 'facilitator' }, update: {}, create: { name: 'Facilitator', code: 'facilitator', description: 'Supports associations in completing assessments' } }),
    prisma.role.upsert({ where: { code: 'association_leader' }, update: {}, create: { name: 'Association Leader', code: 'association_leader', description: 'Completes self-assessments for their association' } }),
    prisma.role.upsert({ where: { code: 'reviewer' }, update: {}, create: { name: 'Reviewer', code: 'reviewer', description: 'Validates submitted assessments' } }),
  ]);
  console.log('✓ Roles seeded');

  // ── Permissions ────────────────────────────────────────────────────────────
  const permissionDefs = [
    { name: 'Create Association', code: 'create_association', module: 'associations' },
    { name: 'Edit Association', code: 'edit_association', module: 'associations' },
    { name: 'Delete Association', code: 'delete_association', module: 'associations' },
    { name: 'View Association', code: 'view_association', module: 'associations' },
    { name: 'Create Assessment', code: 'create_assessment', module: 'assessments' },
    { name: 'Submit Assessment', code: 'submit_assessment', module: 'assessments' },
    { name: 'Review Assessment', code: 'review_assessment', module: 'assessments' },
    { name: 'Approve Assessment', code: 'approve_assessment', module: 'assessments' },
    { name: 'Manage Reports', code: 'manage_reports', module: 'reports' },
    { name: 'Manage Settings', code: 'manage_settings', module: 'settings' },
    { name: 'Manage Users', code: 'manage_users', module: 'users' },
    { name: 'View Dashboard', code: 'view_dashboard', module: 'dashboard' },
    { name: 'Manage Action Plans', code: 'manage_action_plans', module: 'action_plans' },
  ];

  const createdPermissions = {};
  for (const p of permissionDefs) {
    const perm = await prisma.permission.upsert({ where: { code: p.code }, update: {}, create: p });
    createdPermissions[p.code] = perm;
  }
  console.log('✓ Permissions seeded');

  // ── Role → Permission mappings ─────────────────────────────────────────────
  const superAdminRole = roles.find(r => r.code === 'super_admin');
  const programManagerRole = roles.find(r => r.code === 'program_manager');
  const facilitatorRole = roles.find(r => r.code === 'facilitator');
  const assocLeaderRole = roles.find(r => r.code === 'association_leader');
  const reviewerRole = roles.find(r => r.code === 'reviewer');

  const rolePermMap = {
    super_admin: Object.keys(createdPermissions), // all permissions
    program_manager: ['create_association','edit_association','view_association','create_assessment','submit_assessment','review_assessment','approve_assessment','manage_reports','view_dashboard','manage_action_plans'],
    facilitator: ['view_association','create_assessment','submit_assessment','view_dashboard','manage_action_plans'],
    association_leader: ['view_association','submit_assessment','view_dashboard','manage_action_plans'],
    reviewer: ['view_association','review_assessment','approve_assessment','view_dashboard'],
  };

  const roleMap = { super_admin: superAdminRole, program_manager: programManagerRole, facilitator: facilitatorRole, association_leader: assocLeaderRole, reviewer: reviewerRole };

  for (const [roleCode, permCodes] of Object.entries(rolePermMap)) {
    const role = roleMap[roleCode];
    for (const permCode of permCodes) {
      const perm = createdPermissions[permCode];
      if (!perm) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }
  console.log('✓ Role permissions seeded');

  // ── GY-ILM diagnosis rules ─────────────────────────────────────────────────
  // Seeds version 1 of each default rule only when the rule code does not exist yet, so
  // thresholds edited in Settings → Diagnosis rules are never overwritten on restart.
  for (const rule of DEFAULT_RULES) {
    const exists = await prisma.diagnosisRule.findFirst({ where: { code: rule.code } });
    if (!exists) await prisma.diagnosisRule.create({ data: { ...rule, version: 1, isActive: true } });
  }
  console.log('✓ GY-ILM diagnosis rules seeded');

  // ── Super Admin User ───────────────────────────────────────────────────────
  // Created only when the platform has no super admin yet; an existing admin's password is
  // never touched. In production the initial credentials must come from the environment.
  const adminRole = roles.find(r => r.code === 'super_admin');
  const existingAdmin = await prisma.userRole.findFirst({ where: { roleId: adminRole.id, user: { deletedAt: null } } });
  if (existingAdmin) {
    console.log('✓ Super admin already exists (unchanged)');
  } else {
    const production = process.env.NODE_ENV === 'production';
    const email = process.env.ADMIN_EMAIL || 'admin@ildp.org';
    const password = process.env.ADMIN_PASSWORD || (production ? null : 'Admin@1234');
    if (!password) {
      console.warn('⚠ No super admin exists and ADMIN_PASSWORD is not set — skipping. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart.');
    } else {
      if (production && password.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters.');
      const admin = await prisma.user.upsert({
        where: { email },
        update: {},
        create: { firstName: 'System', lastName: 'Admin', email, passwordHash: await bcrypt.hash(password, 10), status: 'active' },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
        update: {},
        create: { userId: admin.id, roleId: adminRole.id },
      });
      console.log(`✓ Super admin created (${email})${process.env.ADMIN_PASSWORD ? '' : ' with the local development password'}`);
    }
  }
  console.log('\nSeeding complete!');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
