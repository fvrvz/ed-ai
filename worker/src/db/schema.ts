import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const clients = sqliteTable('clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  isActive: integer('is_active').notNull().default(1),
  subscriptionStatus: text('subscription_status').notNull().default('trial'),
  subscriptionPlan: text('subscription_plan').notNull().default('trial'),
  trialEndsAt: text('trial_ends_at'),
  subscriptionEndsAt: text('subscription_ends_at'),
  disabledAt: text('disabled_at'),
  deletionScheduledAt: text('deletion_scheduled_at'),
  finalExportEmailedAt: text('final_export_emailed_at'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  clientId: text('client_id').references(() => clients.id, { onDelete: 'cascade' }),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  role: text('role').notNull(),
  phone: text('phone'),
  isActive: integer('is_active').notNull().default(1),
  mustResetPassword: integer('must_reset_password').notNull().default(0),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const clientPayments = sqliteTable('client_payments', {
  id: text('id').primaryKey(),
  clientId: text('client_id')
    .notNull()
    .references(() => clients.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  action: text('action').notNull(),
  amount: real('amount').notNull().default(0),
  currency: text('currency').notNull().default('USD'),
  paymentMethod: text('payment_method').default('manual'),
  paymentRef: text('payment_ref'),
  notes: text('notes'),
  periodDays: integer('period_days').notNull().default(365),
  recordedBy: text('recorded_by'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`(datetime('now'))`),
});
