import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const players = sqliteTable(
  'players',
  {
    userId: text('user_id').primaryKey(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    xp: integer('xp').notNull().default(0),
    level: integer('level').notNull().default(1),
    streakDays: integer('streak_days').notNull().default(0),
    longestStreak: integer('longest_streak').notNull().default(0),
    totalSessions: integer('total_sessions').notNull().default(0),
    totalMinutes: integer('total_minutes').notNull().default(0),
    totalDetails: integer('total_details').notNull().default(0),
    secretsFound: text('secrets_found').notNull().default('[]'),
    lastSessionDate: text('last_session_date'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_players_email').on(table.email)],
);

export const focusSessions = sqliteTable(
  'focus_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => players.userId, { onDelete: 'cascade' }),
    durationSeconds: integer('duration_seconds').notNull(),
    focusMinutes: integer('focus_minutes').notNull(),
    xpEarned: integer('xp_earned').notNull(),
    detailsBuilt: integer('details_built').notNull().default(24),
    mode: text('mode').notNull().default('focus'),
    biome: text('biome').notNull().default('meadow'),
    taskTitle: text('task_title'),
    townSummary: text('town_summary'),
    dateKey: text('date_key').notNull(),
    completedAt: text('completed_at').notNull(),
  },
  (table) => [
    index('idx_focus_sessions_user_date').on(table.userId, table.dateKey),
    index('idx_focus_sessions_user_completed').on(
      table.userId,
      table.completedAt,
    ),
  ],
);

export const biomeProgress = sqliteTable(
  'biome_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => players.userId, { onDelete: 'cascade' }),
    biome: text('biome').notNull(),
    sessions: integer('sessions').notNull().default(0),
    minutes: integer('minutes').notNull().default(0),
    details: integer('details').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.biome] })],
);

export const worldState = sqliteTable('world_state', {
  userId: text('user_id')
    .primaryKey()
    .references(() => players.userId, { onDelete: 'cascade' }),
  stateJson: text('state_json').notNull(),
  updatedAt: text('updated_at').notNull(),
  revision: integer('revision').notNull().default(0),
});

export const guestProgressImports = sqliteTable(
  'guest_progress_imports',
  {
    userId: text('user_id')
      .notNull()
      .references(() => players.userId, { onDelete: 'cascade' }),
    sourceId: text('source_id').notNull(),
    revision: integer('revision').notNull(),
    stateJson: text('state_json').notNull(),
    worldStateJson: text('world_state_json'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.sourceId] })],
);

export const worldMutations = sqliteTable(
  'world_mutations',
  {
    userId: text('user_id')
      .notNull()
      .references(() => players.userId, { onDelete: 'cascade' }),
    mutationId: text('mutation_id').notNull(),
    revision: integer('revision').notNull(),
    desiredStateJson: text('desired_state_json').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.mutationId] })],
);

export const authSessions = sqliteTable(
  'auth_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    createdAt: text('created_at').notNull(),
    expiresAt: text('expires_at').notNull(),
  },
  (table) => [
    index('idx_auth_sessions_expires').on(table.expiresAt),
    index('idx_auth_sessions_user').on(table.userId),
  ],
);

export const oauthFlows = sqliteTable(
  'oauth_flows',
  {
    stateHash: text('state_hash').primaryKey(),
    codeVerifier: text('code_verifier').notNull(),
    nonce: text('nonce').notNull(),
    returnTo: text('return_to').notNull().default('/'),
    createdAt: text('created_at').notNull(),
    expiresAt: text('expires_at').notNull(),
  },
  (table) => [index('idx_oauth_flows_expires').on(table.expiresAt)],
);
