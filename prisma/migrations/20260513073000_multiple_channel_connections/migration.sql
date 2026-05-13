ALTER TABLE "ChannelConnection" ADD COLUMN "name" TEXT NOT NULL DEFAULT 'WhatsApp sender';

ALTER TABLE "Campaign" ADD COLUMN "channelConnectionId" TEXT;

UPDATE "Campaign" c
SET "channelConnectionId" = cc."id"
FROM "ChannelConnection" cc
WHERE c."organizationId" = cc."organizationId"
  AND cc."provider" = 'TWILIO'
  AND c."channelConnectionId" IS NULL;

DROP INDEX IF EXISTS "ChannelConnection_organizationId_provider_key";

CREATE INDEX "ChannelConnection_organizationId_provider_idx" ON "ChannelConnection"("organizationId", "provider");
CREATE INDEX "Campaign_channelConnectionId_idx" ON "Campaign"("channelConnectionId");

ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_channelConnectionId_fkey"
FOREIGN KEY ("channelConnectionId") REFERENCES "ChannelConnection"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
