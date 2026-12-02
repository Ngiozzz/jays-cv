-- Proof that a job found by a source is a real, open job: lines copied from the advert itself
ALTER TABLE "InboxItem" ADD COLUMN "proofApply" TEXT;
ALTER TABLE "InboxItem" ADD COLUMN "proofDeadline" TEXT;
ALTER TABLE "InboxItem" ADD COLUMN "postedOn" TEXT;

-- Found jobs still waiting are checked again under the stricter rules (only proven jobs stay)
UPDATE "InboxItem" SET "aiCheckedAt" = NULL
WHERE "state" = 'CHECK' AND "jobSourceId" IS NOT NULL;
