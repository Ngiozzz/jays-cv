-- CV check goes from KES 10 to KES 25. Sites still on the old default move up; a price an admin set by hand stays.
ALTER TABLE "BusinessSettings" ALTER COLUMN "cvCheckPrice" SET DEFAULT 25;
UPDATE "BusinessSettings" SET "cvCheckPrice" = 25 WHERE "cvCheckPrice" = 10;
