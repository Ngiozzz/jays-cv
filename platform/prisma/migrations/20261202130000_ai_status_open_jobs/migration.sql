-- "Open until filled" jobs close by themselves; "Keep open" restarts the clock
ALTER TABLE "Job" ADD COLUMN "keptOpenAt" TIMESTAMP(3);

-- Paid CV checks wait and retry when the AI is down, instead of failing
ALTER TABLE "CvCheck" ADD COLUMN "tries" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CvCheck" ADD COLUMN "triedAt" TIMESTAMP(3);

-- Whether the AI account is answering (one row for the whole app)
CREATE TABLE "AiStatus" (
    "id" TEXT NOT NULL DEFAULT 'ai',
    "downSince" TIMESTAMP(3),
    "reason" TEXT NOT NULL DEFAULT '',
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "AiStatus_pkey" PRIMARY KEY ("id")
);
