-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "position" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Give every existing entry a place within its day: number each book's entries
-- in the order they happened (date, then when they were added), in steps of
-- 1000 so there is room to drop an entry between two others.
UPDATE "Transaction" t
SET "position" = r.rn * 1000
FROM (
  SELECT "id",
         ROW_NUMBER() OVER (PARTITION BY "bookId" ORDER BY "date" ASC, "createdAt" ASC, "id" ASC) AS rn
  FROM "Transaction"
) r
WHERE t."id" = r."id";
