ALTER TYPE "ChannelProvider" ADD VALUE IF NOT EXISTS 'META';

ALTER TABLE "ChannelConnection" ADD COLUMN "metaWabaId" TEXT;
ALTER TABLE "ChannelConnection" ADD COLUMN "metaPhoneNumberId" TEXT;
ALTER TABLE "ChannelConnection" ADD COLUMN "metaAccessToken" TEXT;
