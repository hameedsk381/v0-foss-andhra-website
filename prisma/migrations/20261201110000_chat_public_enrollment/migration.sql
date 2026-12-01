-- Legacy public channel memberships did not record how they were granted.
UPDATE "ChatMember" AS member
SET "role" = 'public-auto'
FROM "ChatChannel" AS channel
WHERE member."channelId" = channel."id" AND channel."kind" = 'channel'
  AND channel."isPublic" AND member."role" = 'member';

CREATE INDEX "ChatMessage_channelId_deletedAt_idx" ON "ChatMessage"("channelId", "deletedAt");
