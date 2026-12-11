# Inclusive Leadership Model Digital Platform (ILMDP)

The GY-ILM platform: **Diagnose** inclusion gaps with the Leadership Quality of Representation
(LQoR) tool, **Design** inclusive leadership with the ILM Canvas, and **Improve** through
action plans, monitoring and reassessment. Built to the *Consolidated Digital Platform Workflow
and Developer Handover v2 – New Association Pathway*. Its tables, indicators, scoring bands,
structural calculations, interpretation rules and Canvas content are the specification.

## Stack

- **Frontend**: React + Vite + TailwindCSS + Recharts
- **Backend**: Node.js + Express
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: JWT

## Workflow

Each association is registered on one of two pathways.

**Existing association**

1. **Setup.** The Super Admin creates users and roles and registers the association (CAC Yes/No; for seed producers, NASC Yes/No and year).
2. **Assessment round.** The Program Manager sets the period and type (baseline or reassessment), the participating associations, the assigned facilitators and the deadlines.
3. **LQoR assessment.** One per association per round, unless the PM records an exception reason. It records:
   - Table 1, the leadership profile.
   - Table 2, the Leadership Position Register. The structural calculations update live from it.
   - Tables 4A–4E: 20 indicators scored 1–5, each with observations and evidence.
4. **Submit.** The platform validates the assessment, calculates completeness and timestamps it. The submission is snapshotted and locked.
5. **Review.** Approving the assessment locks and scores it. Flagging it returns it to the assignee with comments as a new version.
6. **Scorecard.** Shows:
   - Domain chart and leadership pyramid.
   - Tables 5–9.
   - The Inclusive Leadership Profile and the inclusion scorecard lights.
7. **Automatic diagnosis.** Configurable, versioned IF/THEN rules link findings to Canvas modules and recommendations. Each recommendation is accepted, amended or rejected.
8. **ILM Canvas.** Ten modules show the LQoR evidence that feeds them and the diagnoses. Each module has planning fields.
9. **Action plan.** Every action links to its indicator or diagnosis, its Canvas module and its round. Changes are timestamped, completion needs evidence, and the PM approves completed actions.
10. **Dashboard, reports and reassessment.** Rounds are immutable. Progress is shown as baseline → intervention → follow up.

**New association (formation pathway)**

1. **Formation Profile.** Stored separately from Table 1.
2. **Canvas in Formation Mode.**
   - Each module moves through Explore → Discuss → Decide → Approve → Implement.
   - Proposed, agreed and implemented states are kept separately, together with member inputs and revision history.
   - Module 1 holds the proposed positions, representation targets, power configuration, the optional gender-balanced co-chair arrangement and the other design elements.
   - Module 4 holds the meeting timing determinants.
3. **Approval.** Produces a versioned **Founding Inclusive Leadership Blueprint** and generates the Founding Action Plan.
4. **Leadership established.** Recorded once real office holders exist. Only then does LQoR open. No LQoR score is ever computed from proposed positions.
5. **First LQoR.** Linked to the blueprint and compares the design intent with the actual structure. After that, the existing pathway applies.

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL (local or a connection string)

### Backend

```bash
cd backend
cp .env.example .env      # set DATABASE_URL, DIRECT_URL (same as DATABASE_URL locally) and JWT_SECRET
npm install
npm run db:migrate:deploy # or: npx prisma migrate dev
npm run db:seed           # roles, permissions, admin user, default diagnosis rules (v1)
npm run dev
```

Locally, the seed creates `admin@ildp.org` / `Admin@1234` if no super admin exists. In production (`NODE_ENV=production`) it uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` instead (at least 10 characters). It never changes an existing admin's password, so change the default password on any deployment that already has it.

`npm start` runs `prisma migrate deploy`, then the seed, then the server, so migrations apply on every deploy. To deploy to an existing database, run `npm run db:migrate:deploy` before starting the service. With Neon, provide both `DATABASE_URL` and `DIRECT_URL`. The `20261211000000_gy_ilm_workflow` migration only adds tables and columns. Tables from the earlier assessment model are kept but no longer used.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Field and admin features

- **Offline drafts:** the LQoR form keeps unsaved changes in the browser and saves them automatically when the connection returns. If the server copy changed in the meantime, the user chooses which version to keep.
- **Blank paper form:** `/print/lqor-form` gives a printable Table 1, Table 2 and Tables 4A–4E for collecting data on paper first.
- **Bulk import:** Associations → *Import from spreadsheet* takes a CSV (a template is provided). Every row is validated before anything is saved.
- **Review diff:** the review page shows what changed between submitted versions after a flag.
- **Rule preview:** when editing a diagnosis rule, *Preview impact* shows which associations the new version would trigger for.
- **Reminders:** every 6 hours (`REMINDER_INTERVAL_HOURS`) the server checks for assessment deadlines within 3 days, overdue actions and submissions waiting over 3 days for review. It creates in-app notifications and, when `BREVO_API_KEY` is set, emails a digest. Reminders aren't repeated within 3 days. Staff can trigger a run from the Audit Log page.
- **Audit log:** Settings → Audit Log (program staff) lists every create, submit, review, approval, rule change, import and action update, with before and after values.
- **Login protection:** after 10 login attempts per IP and email in 15 minutes, further attempts get HTTP 429. Password reset requests are limited too.

## Tests

```bash
cd backend
npm test             # unit tests: Tables 5–9 scoring, validation, structural calculations, diagnosis rules
# end-to-end (fresh throwaway database; the API must run against it):
DATABASE_URL=postgresql://… API_URL=http://localhost:9100/api npm run test:e2e
```

GitHub Actions (`.github/workflows/ci.yml`) runs the unit tests, the full end-to-end workflow against a Postgres service, and the frontend build on every push and pull request.

## Project Structure

```
backend/
  prisma/schema.prisma        # Data model (LqorAssessment, LeadershipPosition, LqorResult, Canvas*, FoundingBlueprint, Diagnosis*, …)
  src/ilm/instrument.js       # GY-ILM instrument: Tables 1–9, indicators, bands, Canvas modules, formation content
  src/ilm/scoring.js          # Validation, structural calculations, LQoR score, Tables 8/9, profile, lights
  src/ilm/diagnosis.js        # Default IF/THEN rules and rule evaluation
  src/ilm/runDiagnosis.js     # Applies the active rule versions on approval
  src/ilm/access.js           # Role scoping, audit and notification helpers
  src/routes/                 # associations, assessment-rounds, assessments, canvas, diagnoses,
                              # diagnosis-rules, action-plans, evidence, dashboard, reports, users, auth
frontend/src/
  pages/                      # Dashboard, Associations, Formation Profile, Canvas, Blueprint, Rounds,
                              # Assessments, Assessment form, Review, Scorecard, Action Plans, Progress,
                              # Reports, Association report, Diagnosis rules, Users
  components/ilm.jsx          # Pyramid, domain chart, Tables 8/9, profile, lights, evidence
  components/AssessmentRecord.jsx
  lib/instrument.js           # Loads the instrument from GET /api/instrument
```

## Scoring

- Each of the 20 indicators is scored 1–5.
- Domain score = sum of its indicators: A /25, B /20, C /15, D /20, E /20.
- Total = sum of the five domains, out of 100 (Table 5).
- Bands (Table 6):

  | Score | Band | Stage |
  |---|---|---|
  | Below 26 | Weak | Reach |
  | 26–50 | Moderate | Benefit |
  | 51–75 | Good | Empower |
  | 76–100 | Excellent | Transform |

- Youth = ages 18–35. Positions with key decision role 1 (Absent) are excluded. Level 4 = top echelon.
- Table 8 structural category comes from the highest level held by women or youth.
- Table 9 "lacks meaningful influence" = women or youth hold positions AND Domain B ≤ 50%.
- Evidence files are stored in the database, so they survive redeploys on ephemeral hosts.
