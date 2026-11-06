import { pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Every companion ever created, so no two users end up with the same
 * companion. The fingerprint combines name, voice and personality; it is
 * unique across all users.
 */
export const companions = pgTable(
  'companions',
  {
    id: serial().primaryKey(),
    companionId: text('companion_id').notNull(),
    name: text().notNull(),
    voiceId: text('voice_id').notNull(),
    archetype: text().notNull(),
    fingerprint: text().notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [uniqueIndex('companions_fingerprint_idx').on(t.fingerprint), uniqueIndex('companions_companion_id_idx').on(t.companionId)]
);
