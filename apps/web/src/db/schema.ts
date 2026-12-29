import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { IconName } from "lucide-react/dynamic";

import { user } from "./auth-schema.ts";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
};

export const household = sqliteTable("household", {
  id: id(),
  name: text("name").notNull(),
  /** ISO 4217 code, e.g. "EUR". One currency per household. */
  currency: text("currency").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  /** The household avatar: a Lucide icon name and a hex color, like categories. */
  icon: text("icon").$type<IconName>().notNull().default("house"),
  color: text("color").notNull().default("#64748b"),
  ...timestamps,
});

/** One row per person and household. A person can be in several. */
export const householdMember = sqliteTable(
  "household_member",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    /** A newly loaded page shows the household its person opened last. */
    openedAt: integer("opened_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.householdId] }),
    index("household_member_household_id_idx").on(table.householdId),
  ]
);

export const category = sqliteTable(
  "category",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color"),
    /** Lucide icon name, e.g. "shopping-cart". Render with <DynamicIcon name={icon} />. */
    icon: text("icon").$type<IconName>(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("category_household_id_name_idx").on(
      table.householdId,
      table.name
    ),
  ]
);

export const spend = sqliteTable(
  "spend",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    /** Null means "Uncategorized": deleting a category keeps its spends. */
    categoryId: text("category_id").references(() => category.id, {
      onDelete: "set null",
    }),
    /** Minor units (cents) of the household's currency. */
    amount: integer("amount").notNull(),
    /** Calendar date as "YYYY-MM-DD", so it never shifts with time zones. */
    date: text("date").notNull(),
    note: text("note"),
    /** Null if the person who added it later deleted their account. */
    createdById: text("created_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /** The bill it pays. A bill is paid in a period when one of its spends is dated inside it. */
    billId: text("bill_id").references(() => bill.id, {
      onDelete: "set null",
    }),
    /** Deleting a bill empties billId. This still tells its spends from everyday ones. */
    paidDeletedBill: integer("paid_deleted_bill", { mode: "boolean" })
      .default(false)
      .notNull(),
    ...timestamps,
  },
  (table) => [
    index("spend_household_id_date_idx").on(table.householdId, table.date),
    index("spend_bill_id_date_idx").on(table.billId, table.date),
    index("spend_category_id_idx").on(table.categoryId),
    check("spend_amount_positive", sql`${table.amount} > 0`),
  ]
);

/** Money coming in, logged by hand. No categories: the note says what it was. */
export const income = sqliteTable(
  "income",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    /** Minor units (cents) of the household currency. */
    amount: integer("amount").notNull(),
    /** Calendar date as "YYYY-MM-DD", like spends. */
    date: text("date").notNull(),
    note: text("note"),
    createdById: text("created_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("income_household_id_date_idx").on(table.householdId, table.date),
    check("income_amount_positive", sql`${table.amount} > 0`),
  ]
);

/**
 * A money period with its own category limits. Spends and incomes belong to it by date. No two
 * periods of a household overlap (enforced by triggers in drizzle/0002_periods_never_overlap.sql).
 */
export const period = sqliteTable(
  "period",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    /** Optional; the dates are shown when empty. */
    name: text("name"),
    /** "YYYY-MM-DD", both inclusive. */
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    ...timestamps,
  },
  (table) => [
    index("period_household_id_start_date_idx").on(
      table.householdId,
      table.startDate
    ),
  ]
);

export const periodLimit = sqliteTable(
  "period_limit",
  {
    periodId: text("period_id")
      .notNull()
      .references(() => period.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
    /** Minor units (cents) of the household currency. */
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.periodId, table.categoryId] }),
    index("period_limit_category_id_idx").on(table.categoryId),
    check("period_limit_amount_positive", sql`${table.amount} > 0`),
  ]
);

/** A bill the household pays every period. Periods ending on or after the day it was added have it. */
export const bill = sqliteTable(
  "bill",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Null means "Uncategorized", like spends. */
    categoryId: text("category_id").references(() => category.id, {
      onDelete: "set null",
    }),
    /** The usual amount. Minor units (cents) of the household currency. */
    amount: integer("amount").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("bill_household_id_name_idx").on(table.householdId, table.name),
    index("bill_category_id_idx").on(table.categoryId),
    check("bill_amount_positive", sql`${table.amount} > 0`),
  ]
);

/** Only exists when a period has its own amount for a bill. */
export const periodBill = sqliteTable(
  "period_bill",
  {
    periodId: text("period_id")
      .notNull()
      .references(() => period.id, { onDelete: "cascade" }),
    billId: text("bill_id")
      .notNull()
      .references(() => bill.id, { onDelete: "cascade" }),
    /** This period's amount. Null = the bill's usual amount. */
    amount: integer("amount"),
  },
  (table) => [
    primaryKey({ columns: [table.periodId, table.billId] }),
    index("period_bill_bill_id_idx").on(table.billId),
    check(
      "period_bill_amount_positive",
      sql`${table.amount} is null or ${table.amount} > 0`
    ),
  ]
);

export const householdRelations = relations(household, ({ many }) => ({
  members: many(householdMember),
  categories: many(category),
  spends: many(spend),
  incomes: many(income),
  periods: many(period),
}));

export const householdMemberRelations = relations(
  householdMember,
  ({ one }) => ({
    user: one(user, {
      fields: [householdMember.userId],
      references: [user.id],
    }),
    household: one(household, {
      fields: [householdMember.householdId],
      references: [household.id],
    }),
  })
);

export const categoryRelations = relations(category, ({ one, many }) => ({
  household: one(household, {
    fields: [category.householdId],
    references: [household.id],
  }),
  spends: many(spend),
}));

export const spendRelations = relations(spend, ({ one }) => ({
  household: one(household, {
    fields: [spend.householdId],
    references: [household.id],
  }),
  category: one(category, {
    fields: [spend.categoryId],
    references: [category.id],
  }),
  createdBy: one(user, { fields: [spend.createdById], references: [user.id] }),
}));

export const incomeRelations = relations(income, ({ one }) => ({
  household: one(household, {
    fields: [income.householdId],
    references: [household.id],
  }),
  createdBy: one(user, { fields: [income.createdById], references: [user.id] }),
}));

export const periodRelations = relations(period, ({ one, many }) => ({
  household: one(household, {
    fields: [period.householdId],
    references: [household.id],
  }),
  limits: many(periodLimit),
}));

export const periodLimitRelations = relations(periodLimit, ({ one }) => ({
  period: one(period, {
    fields: [periodLimit.periodId],
    references: [period.id],
  }),
  category: one(category, {
    fields: [periodLimit.categoryId],
    references: [category.id],
  }),
}));
