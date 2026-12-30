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

import { TRANSACTION_KINDS } from "../lib/transaction-kinds.ts";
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

/** Money that went out (a spend) or came in (an income), logged by hand. */
export const transaction = sqliteTable(
  "transaction",
  {
    id: id(),
    householdId: text("household_id")
      .notNull()
      .references(() => household.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
    /**
     * Only for spends. Null means "Uncategorized": deleting a category keeps its spends. For an
     * income, the note says what it was.
     */
    categoryId: text("category_id").references(() => category.id, {
      onDelete: "set null",
    }),
    /** Minor units (cents) of the household's currency, above zero for both kinds. */
    amount: integer("amount").notNull(),
    /** Calendar date as "YYYY-MM-DD", so it never shifts with time zones. */
    date: text("date").notNull(),
    note: text("note"),
    /** Null if the person who added it later deleted their account. */
    createdById: text("created_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /**
     * Only for spends: the bill it pays. A bill is paid in a budget when one of its spends is dated
     * inside it.
     */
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
    index("transaction_household_id_date_idx").on(
      table.householdId,
      table.date
    ),
    index("transaction_household_id_kind_date_idx").on(
      table.householdId,
      table.kind,
      table.date
    ),
    index("transaction_bill_id_date_idx").on(table.billId, table.date),
    index("transaction_category_id_idx").on(table.categoryId),
    check("transaction_amount_positive", sql`${table.amount} > 0`),
    check("transaction_kind", sql`${table.kind} in ('spend', 'income')`),
    check(
      "transaction_income_is_plain",
      sql`${table.kind} = 'spend' or (${table.categoryId} is null and ${table.billId} is null and not ${table.paidDeletedBill})`
    ),
  ]
);

/**
 * A stretch of days with its own category limits. Spends and incomes belong to it by date. No two
 * budgets of a household overlap (enforced by triggers in drizzle/0008_budgets.sql).
 */
export const budget = sqliteTable(
  "budget",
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
    index("budget_household_id_start_date_idx").on(
      table.householdId,
      table.startDate
    ),
  ]
);

export const budgetLimit = sqliteTable(
  "budget_limit",
  {
    budgetId: text("budget_id")
      .notNull()
      .references(() => budget.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
    /** Minor units (cents) of the household currency. */
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.budgetId, table.categoryId] }),
    index("budget_limit_category_id_idx").on(table.categoryId),
    check("budget_limit_amount_positive", sql`${table.amount} > 0`),
  ]
);

/** A bill to pay in every budget that ends on or after the day it was added. */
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

/** Only exists when a budget has its own amount for a bill. */
export const budgetBill = sqliteTable(
  "budget_bill",
  {
    budgetId: text("budget_id")
      .notNull()
      .references(() => budget.id, { onDelete: "cascade" }),
    billId: text("bill_id")
      .notNull()
      .references(() => bill.id, { onDelete: "cascade" }),
    /** This budget's amount. Null = the bill's usual amount. */
    amount: integer("amount"),
  },
  (table) => [
    primaryKey({ columns: [table.budgetId, table.billId] }),
    index("budget_bill_bill_id_idx").on(table.billId),
    check(
      "budget_bill_amount_positive",
      sql`${table.amount} is null or ${table.amount} > 0`
    ),
  ]
);

export const householdRelations = relations(household, ({ many }) => ({
  members: many(householdMember),
  categories: many(category),
  transactions: many(transaction),
  budgets: many(budget),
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
  transactions: many(transaction),
}));

export const transactionRelations = relations(transaction, ({ one }) => ({
  household: one(household, {
    fields: [transaction.householdId],
    references: [household.id],
  }),
  category: one(category, {
    fields: [transaction.categoryId],
    references: [category.id],
  }),
  createdBy: one(user, {
    fields: [transaction.createdById],
    references: [user.id],
  }),
}));

export const budgetRelations = relations(budget, ({ one, many }) => ({
  household: one(household, {
    fields: [budget.householdId],
    references: [household.id],
  }),
  limits: many(budgetLimit),
}));

export const budgetLimitRelations = relations(budgetLimit, ({ one }) => ({
  budget: one(budget, {
    fields: [budgetLimit.budgetId],
    references: [budget.id],
  }),
  category: one(category, {
    fields: [budgetLimit.categoryId],
    references: [category.id],
  }),
}));
