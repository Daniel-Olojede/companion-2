import { pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Every companion ever created, so no two users end up with the same
 * companion. Names and personalities are each unique across all users; the
 * fingerprint also covers the voice.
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
    /** Normalised name. Unique: no two users' companions share a name. */
    nameKey: text('name_key'),
    /** Normalised personality (traits, humour, style, vibe). Unique across users. */
    personalityKey: text('personality_key'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    uniqueIndex('companions_fingerprint_idx').on(t.fingerprint),
    uniqueIndex('companions_companion_id_idx').on(t.companionId),
    uniqueIndex('companions_name_key_idx').on(t.nameKey),
    uniqueIndex('companions_personality_key_idx').on(t.personalityKey),
  ]
);
