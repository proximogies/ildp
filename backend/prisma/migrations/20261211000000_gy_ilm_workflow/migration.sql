-- CreateEnum
CREATE TYPE "EntryPathway" AS ENUM ('existing', 'formation');

-- CreateEnum
CREATE TYPE "RegistrationAnswer" AS ENUM ('yes', 'no', 'not_yet_registered');

-- CreateEnum
CREATE TYPE "RoundType" AS ENUM ('baseline', 'reassessment');

-- CreateEnum
CREATE TYPE "LqorStatus" AS ENUM ('draft', 'submitted', 'flagged', 'approved');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('approved', 'flagged');

-- CreateEnum
CREATE TYPE "FormationStatus" AS ENUM ('planning', 'forming', 'formally_constituted', 'newly_operational');

-- CreateEnum
CREATE TYPE "CanvasMode" AS ENUM ('formation', 'existing');

-- CreateEnum
CREATE TYPE "DiagnosisStatus" AS ENUM ('open', 'addressed', 'dismissed');

-- CreateEnum
CREATE TYPE "RecommendationDecision" AS ENUM ('pending', 'accepted', 'amended', 'rejected');

-- AlterTable
ALTER TABLE "associations" ADD COLUMN     "associationType" TEXT,
ADD COLUMN     "entryPathway" "EntryPathway" NOT NULL DEFAULT 'existing',
ADD COLUMN     "leadershipEstablishedAt" TIMESTAMP(3),
ADD COLUMN     "leadershipEstablishedById" TEXT,
ADD COLUMN     "leadershipEstablishedNote" TEXT;

-- AlterTable
ALTER TABLE "assessment_rounds" ADD COLUMN     "period" TEXT,
ADD COLUMN     "roundType" "RoundType" NOT NULL DEFAULT 'baseline';

-- AlterTable
ALTER TABLE "uploaded_files" ADD COLUMN     "content" BYTEA;

-- AlterTable
ALTER TABLE "action_plans" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "baseline" TEXT,
ADD COLUMN     "blueprintId" TEXT,
ADD COLUMN     "canvasModuleNo" INTEGER,
ADD COLUMN     "diagnosisId" TEXT,
ADD COLUMN     "diagnosisRecommendationId" TEXT,
ADD COLUMN     "gap" TEXT,
ADD COLUMN     "indicatorText" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'legacy',
ADD COLUMN     "lqorAssessmentId" TEXT,
ADD COLUMN     "progressPercent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "responsiblePerson" TEXT,
ADD COLUMN     "roundId" TEXT,
ADD COLUMN     "sourceIndicator" TEXT,
ADD COLUMN     "startDate" TIMESTAMP(3),
ADD COLUMN     "target" TEXT,
ADD COLUMN     "timeline" TEXT;

-- AlterTable
ALTER TABLE "action_plan_updates" ADD COLUMN     "changes" JSONB,
ADD COLUMN     "evidence" TEXT;

-- CreateTable
CREATE TABLE "association_registrations" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "cacStatus" "RegistrationAnswer" NOT NULL,
    "isSeedProducer" BOOLEAN NOT NULL DEFAULT false,
    "nascStatus" "RegistrationAnswer",
    "nascYear" INTEGER,
    "completedById" TEXT,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "association_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "association_members" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "association_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "round_participants" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "facilitatorId" TEXT,
    "deadline" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "round_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_assessments" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "exceptionReason" TEXT,
    "exceptionById" TEXT,
    "assignedToId" TEXT,
    "createdById" TEXT,
    "status" "LqorStatus" NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "blueprintId" TEXT,
    "baselineAssessmentId" TEXT,
    "associationName" TEXT,
    "associationType" TEXT,
    "adultFemaleMembers" INTEGER,
    "adultMaleMembers" INTEGER,
    "youthFemaleMembers" INTEGER,
    "youthMaleMembers" INTEGER,
    "femalePwdMembers" INTEGER,
    "malePwdMembers" INTEGER,
    "adultFemaleLeaders" INTEGER,
    "adultMaleLeaders" INTEGER,
    "youthFemaleLeaders" INTEGER,
    "youthMaleLeaders" INTEGER,
    "selectionMethod" TEXT,
    "selectionMethodOther" TEXT,
    "youthAgeMin" INTEGER,
    "youthAgeMax" INTEGER,
    "completeness" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3),
    "submittedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lqor_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_leadership_positions" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "holderName" TEXT,
    "sex" TEXT,
    "age" INTEGER,
    "isPwd" BOOLEAN NOT NULL DEFAULT false,
    "keyDecisionRole" INTEGER NOT NULL,

    CONSTRAINT "lqor_leadership_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_responses" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "indicatorNo" INTEGER NOT NULL,
    "score" INTEGER,
    "observation" TEXT,
    "enteredById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lqor_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_links" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_submissions" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completeness" DOUBLE PRECISION NOT NULL,
    "warnings" JSONB,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "lqor_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_reviews" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "comments" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lqor_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lqor_results" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "instrumentVersion" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "itemScores" JSONB NOT NULL,
    "domainA" INTEGER NOT NULL,
    "domainB" INTEGER NOT NULL,
    "domainC" INTEGER NOT NULL,
    "domainD" INTEGER NOT NULL,
    "domainE" INTEGER NOT NULL,
    "domainScores" JSONB NOT NULL,
    "totalScore" INTEGER NOT NULL,
    "band" TEXT NOT NULL,
    "rbetStage" TEXT NOT NULL,
    "womenPct" DOUBLE PRECISION,
    "youthPct" DOUBLE PRECISION,
    "adultWomenPct" DOUBLE PRECISION,
    "pwdPct" DOUBLE PRECISION,
    "structural" JSONB NOT NULL,
    "structuralCategory" TEXT NOT NULL,
    "combinedInterpretation" JSONB NOT NULL,
    "table9" JSONB NOT NULL,
    "inclusionProfile" JSONB NOT NULL,
    "scorecard" JSONB NOT NULL,
    "lacksMeaningfulInfluence" BOOLEAN NOT NULL,
    "mainImprovementArea" TEXT,
    "primaryPriority" TEXT,
    "agreedActions" TEXT,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lqor_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ilm_diagnosis_rules" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "triggerType" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "finding" TEXT NOT NULL,
    "canvasModules" INTEGER[],
    "recommendations" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ilm_diagnosis_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ilm_diagnoses" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "assessmentId" TEXT,
    "roundId" TEXT,
    "ruleId" TEXT,
    "ruleCode" TEXT NOT NULL,
    "ruleVersion" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'rule',
    "sourceIndicator" TEXT NOT NULL,
    "finding" TEXT NOT NULL,
    "canvasModules" INTEGER[],
    "evidence" JSONB,
    "status" "DiagnosisStatus" NOT NULL DEFAULT 'open',
    "statusNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ilm_diagnoses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ilm_diagnosis_recommendations" (
    "id" TEXT NOT NULL,
    "diagnosisId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "ruleVersion" INTEGER NOT NULL,
    "decision" "RecommendationDecision" NOT NULL DEFAULT 'pending',
    "amendedText" TEXT,
    "decisionNote" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "ilm_diagnosis_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formation_profiles" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "proposedName" TEXT NOT NULL,
    "associationType" TEXT NOT NULL,
    "formationStatus" "FormationStatus" NOT NULL DEFAULT 'planning',
    "intendedTotalMembers" INTEGER NOT NULL,
    "intendedAdultFemale" INTEGER NOT NULL,
    "intendedAdultMale" INTEGER NOT NULL,
    "intendedYouthFemale" INTEGER NOT NULL,
    "intendedYouthMale" INTEGER NOT NULL,
    "femalePwd" INTEGER NOT NULL,
    "malePwd" INTEGER NOT NULL,
    "youthAgeMin" INTEGER NOT NULL,
    "youthAgeMax" INTEGER NOT NULL,
    "designTeam" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "formation_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canvas_plans" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "mode" "CanvasMode" NOT NULL,
    "sourceAssessmentId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvingAuthority" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "canvas_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canvas_module_entries" (
    "id" TEXT NOT NULL,
    "canvasPlanId" TEXT NOT NULL,
    "moduleNo" INTEGER NOT NULL,
    "designStage" TEXT NOT NULL DEFAULT 'explore',
    "proposedDesign" TEXT,
    "agreedDesign" TEXT,
    "implementationStatus" TEXT NOT NULL DEFAULT 'not_started',
    "implementationNotes" TEXT,
    "designData" JSONB,
    "currentSituation" TEXT,
    "evidence" TEXT,
    "desiredState" TEXT,
    "gap" TEXT,
    "interventionOptions" TEXT,
    "selectedIntervention" TEXT,
    "responsiblePerson" TEXT,
    "timeline" TEXT,
    "indicator" TEXT,
    "baseline" TEXT,
    "target" TEXT,
    "status" TEXT,
    "progressUpdate" TEXT,
    "implementationEvidence" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "canvas_module_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canvas_module_revisions" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "changedById" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "canvas_module_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canvas_contributions" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "canvas_contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "founding_blueprints" (
    "id" TEXT NOT NULL,
    "associationId" TEXT NOT NULL,
    "canvasPlanId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "approvingAuthority" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "founding_blueprints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "association_registrations_associationId_key" ON "association_registrations"("associationId");

-- CreateIndex
CREATE UNIQUE INDEX "association_members_associationId_userId_key" ON "association_members"("associationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "round_participants_roundId_associationId_key" ON "round_participants"("roundId", "associationId");

-- CreateIndex
CREATE INDEX "lqor_assessments_roundId_idx" ON "lqor_assessments"("roundId");

-- CreateIndex
CREATE UNIQUE INDEX "lqor_assessments_associationId_roundId_attempt_key" ON "lqor_assessments"("associationId", "roundId", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "lqor_responses_assessmentId_indicatorNo_key" ON "lqor_responses"("assessmentId", "indicatorNo");

-- CreateIndex
CREATE INDEX "evidence_links_entityType_entityId_idx" ON "evidence_links"("entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "lqor_submissions_assessmentId_version_key" ON "lqor_submissions"("assessmentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "lqor_results_assessmentId_key" ON "lqor_results"("assessmentId");

-- CreateIndex
CREATE INDEX "lqor_results_roundId_idx" ON "lqor_results"("roundId");

-- CreateIndex
CREATE INDEX "lqor_results_associationId_idx" ON "lqor_results"("associationId");

-- CreateIndex
CREATE UNIQUE INDEX "ilm_diagnosis_rules_code_version_key" ON "ilm_diagnosis_rules"("code", "version");

-- CreateIndex
CREATE INDEX "ilm_diagnoses_associationId_idx" ON "ilm_diagnoses"("associationId");

-- CreateIndex
CREATE UNIQUE INDEX "formation_profiles_associationId_key" ON "formation_profiles"("associationId");

-- CreateIndex
CREATE UNIQUE INDEX "canvas_plans_associationId_key" ON "canvas_plans"("associationId");

-- CreateIndex
CREATE UNIQUE INDEX "canvas_module_entries_canvasPlanId_moduleNo_key" ON "canvas_module_entries"("canvasPlanId", "moduleNo");

-- CreateIndex
CREATE UNIQUE INDEX "founding_blueprints_associationId_version_key" ON "founding_blueprints"("associationId", "version");

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_lqorAssessmentId_fkey" FOREIGN KEY ("lqorAssessmentId") REFERENCES "lqor_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_diagnosisId_fkey" FOREIGN KEY ("diagnosisId") REFERENCES "ilm_diagnoses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "founding_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "association_registrations" ADD CONSTRAINT "association_registrations_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "association_members" ADD CONSTRAINT "association_members_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "association_members" ADD CONSTRAINT "association_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_participants" ADD CONSTRAINT "round_participants_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "assessment_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_participants" ADD CONSTRAINT "round_participants_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_participants" ADD CONSTRAINT "round_participants_facilitatorId_fkey" FOREIGN KEY ("facilitatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_assessments" ADD CONSTRAINT "lqor_assessments_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_assessments" ADD CONSTRAINT "lqor_assessments_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "assessment_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_assessments" ADD CONSTRAINT "lqor_assessments_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_assessments" ADD CONSTRAINT "lqor_assessments_blueprintId_fkey" FOREIGN KEY ("blueprintId") REFERENCES "founding_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_leadership_positions" ADD CONSTRAINT "lqor_leadership_positions_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_responses" ADD CONSTRAINT "lqor_responses_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_links" ADD CONSTRAINT "evidence_links_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "uploaded_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_submissions" ADD CONSTRAINT "lqor_submissions_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_reviews" ADD CONSTRAINT "lqor_reviews_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_reviews" ADD CONSTRAINT "lqor_reviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lqor_results" ADD CONSTRAINT "lqor_results_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilm_diagnoses" ADD CONSTRAINT "ilm_diagnoses_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilm_diagnoses" ADD CONSTRAINT "ilm_diagnoses_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "lqor_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilm_diagnoses" ADD CONSTRAINT "ilm_diagnoses_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ilm_diagnosis_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilm_diagnosis_recommendations" ADD CONSTRAINT "ilm_diagnosis_recommendations_diagnosisId_fkey" FOREIGN KEY ("diagnosisId") REFERENCES "ilm_diagnoses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formation_profiles" ADD CONSTRAINT "formation_profiles_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canvas_plans" ADD CONSTRAINT "canvas_plans_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canvas_module_entries" ADD CONSTRAINT "canvas_module_entries_canvasPlanId_fkey" FOREIGN KEY ("canvasPlanId") REFERENCES "canvas_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canvas_module_revisions" ADD CONSTRAINT "canvas_module_revisions_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "canvas_module_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canvas_contributions" ADD CONSTRAINT "canvas_contributions_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "canvas_module_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canvas_contributions" ADD CONSTRAINT "canvas_contributions_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "founding_blueprints" ADD CONSTRAINT "founding_blueprints_associationId_fkey" FOREIGN KEY ("associationId") REFERENCES "associations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "founding_blueprints" ADD CONSTRAINT "founding_blueprints_canvasPlanId_fkey" FOREIGN KEY ("canvasPlanId") REFERENCES "canvas_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

