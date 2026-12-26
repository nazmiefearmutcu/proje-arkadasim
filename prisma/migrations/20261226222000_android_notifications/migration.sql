ALTER TABLE "Session" ADD COLUMN "mobileSince" DATETIME;
ALTER TABLE "Session" ADD COLUMN "mobileToken" TEXT;
CREATE UNIQUE INDEX "Session_mobileToken_key" ON "Session"("mobileToken");
