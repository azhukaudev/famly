---
name: verify-budget-overlap
description: Check that a Famly household can never have two budgets that share a day, by running the real server functions two at a time in every order their database statements can take. Use before and after changing saveBudget, deleteBudget, budgetInput, the budget table or its migrations, or anything else that inserts, updates or deletes budgets, and when two budgets with the same dates show up.
---

# Verify that budgets never overlap

**The promise:** no day is ever in two budgets of one household. `saveBudget` refuses such dates ("These dates overlap …"), and `apps/web/src/db/schema.ts` says so above the `budget` table.

**The harm when it breaks:** the same spend, income and bill count in both budgets. Overview shows only one of the two, and nothing says which. Neither can be edited anymore, not even renamed, because every save finds the other one.

## Run it

From the repo root, about 30 seconds, nothing to install:

```sh
vp run test:orders overlap
```

It runs the real `saveBudget` and `deleteBudget` on an in-memory SQLite built from the real migrations. The person is in two households, and saves in the one on the screen, not the one they opened last. It holds back every database statement and lets them go one by one, in every order that two requests can produce. After every step it looks for a day that is in two budgets. This is an exhaustive check of a small world, not a sample: a run is the same every time.

All 18 tests should pass. `vp run ready` runs it too, so every commit does.

## Read the result

Each pair of requests (`create and edit`, …) has three tests:

| Test | When it fails |
| --- | --- |
| `no shared day, one after another` | The rule itself is wrong. It breaks without any bad timing |
| `no shared day, at the same time` | The rule is right, but another request can change budgets between the check and the save |
| `really saves something` | Every request was refused, so the other two tests prove nothing. Look first at `requireMember`: in the household opened last, a budget covers all the days, so requests that end up there are refused |

A case that already breaks one after another isn't counted again under `at the same time`.

A failure prints the shortest example. This one is from before the triggers:

```text
Before: no budgets
A: create 2026-12-30..2026-12-30
B: create 2026-12-30..2026-12-30
  1. A: select household_member
  2. A: select budget
  3. A: select budget
  4. B: select household_member
  5. B: select budget
  6. B: select budget
  7. A: insert budget
  8. B: insert budget
After: 2026-12-30 is in two budgets
```

A and B are two requests, such as two people, or two tabs. Each step is one statement, or one batch written with `+`:

| Step | In the code |
| --- | --- |
| `select household_member` | `requireMember` in `features/auth/session.ts` |
| first `select budget` of an edit | `findBudget`, for the dates that the edit doesn't change |
| the next `select budget`, or the first of a create | `refuseOverlap`, called by `saveBudget` |
| second `select budget` of a create | `saveBudget` looks for the budget to copy limits from |
| `select budget` after a refused `insert` or `update` | The same looks again, for the name in the message |
| `select budget_limit` | `saveBudget` reads those limits |
| `insert budget`, with `+ insert budget_limit` for limits | The `db.batch` in `saveBudget` |
| `update budget` | The edit in `saveBudget` |
| `delete budget` | `deleteBudget` |

So the example says: both looked before either had saved. Both found nothing, and both saved.

## Why it holds

`saveBudget` looks for a clash first, to name it in the message. That look can't be trusted: until 2026-12-24 it was the only check, and two people who pressed `Create budget` at once both got their budget. Now two triggers on `budget`, in `apps/web/drizzle/0008_budgets.sql`, refuse a clash in the statement that saves. `saveBudget` turns their error into the usual message.

An edit sends only the dates that the person changed, as the dialog does. The other date can change between the look and the save, but a trigger sees the whole row as it will be saved.

SQLite drops triggers together with their table. A migration that rebuilds `budget` (drizzle-kit does that for many changes) has to create them again. This check fails if it doesn't.

## A real bug, or a mistake in the check?

- Follow the example in the code, one step at a time, with the table above. If you can, it's real.
- `A request waits for something other than the database`: the code now waits for a timer or a network call. The check can't order those. Say so, and don't work around it.
- `a statement ran outside of its request`: the code left work running after it answered.
- An error that isn't a `UserError` stops the run. It's either a bug that people would see as "Something went wrong", or a new message that needs a `UserError`.

## What it covers

Last confirmed at commit `eea909b`:

| File | Covered |
| --- | --- |
| `apps/web/src/features/budgets/api.ts` | `saveBudget`, `datesAfter`, `refuseDates`, `refuseOverlap`, `deleteBudget` |
| `apps/web/src/features/budgets/schemas.ts` | `budgetInput` |
| `apps/web/src/features/budgets/data.ts` | `budgetColumns`, which `refuseOverlap` reads, and `findBudget` |
| `apps/web/src/features/auth/session.ts` | `requireMember`, `getHouseholdsOf`: the household that a request names |
| `apps/web/src/db/schema.ts` | `budget`, `budgetLimit` |
| `apps/web/src/db/index.ts` | The connection, which reads from the main database |
| `apps/web/src/lib/errors.ts` | `isBudgetOverlap` |
| `apps/web/drizzle/*.sql` | The `budget` and `budget_limit` tables, and the triggers on `budget` |

The check itself is `apps/web/src/features/budgets/overlap.orders.ts`. The part that tries every order is `apps/web/src/testing/orders.ts`, with its own tests in `orders.test.ts`. The database is `apps/web/src/testing/db.ts`.

See whether covered code changed since then:

```sh
git diff --stat eea909b -- apps/web/src/features/budgets/api.ts apps/web/src/features/budgets/schemas.ts apps/web/src/features/budgets/data.ts apps/web/src/features/auth/session.ts apps/web/src/db/schema.ts apps/web/src/db/index.ts apps/web/src/lib/errors.ts apps/web/drizzle
```

The check runs the code as it is on disk, so it can't describe an older version. But it knows only the requests it's told about. List everything that writes budgets:

```sh
grep -rnE '(insert|update|delete)\((schema\.)?budget\)' apps/web/src --include='*.ts' --exclude='*.test.ts'
```

At `eea909b` that is one insert and one update in `saveBudget`, and one delete in `deleteBudget`. Anything more needs its own requests in the check.

## After a change that is meant

1. **A new way to write budgets:** add it to `Kind` and `requestsOf` in `overlap.orders.ts`, and its pairs to the list at the bottom.
2. **A new rule about dates:** if budgets may share a day now, `sharedDay` is wrong. Change it together with the promise at the top of this file, and only when the user wants the new rule.
3. **See it fail.** Break the code you changed, for example by removing one of the triggers. The check has to fail. Then undo that. Breaking only `refuseOverlap` proves nothing, because the triggers still refuse the clash. After a change to `requireMember`, let it ignore the household that the request names: `really saves something` has to fail.
4. Run it once more. When the tables and the list of writers above are true again, put the new commit in place of `eea909b` everywhere in this file. Never move it for a change you didn't look at.

## What it doesn't cover

- **More than two requests at once.**
- **More than 4 days, or more than 2 budgets to start with.** Within that, every choice of dates is tried, across the end of a year.
- **Requests for two households at once.** Budgets of different households may share days. The second household is only there to see that requests stay out of it.
- **A request that names no household.** It goes to the one opened last. Only a page that is loading sends those, and it saves nothing.
- **Limits, names and suggested dates.** They're copied or shown, but not checked.
- **D1 itself.** It stands on two things from Cloudflare's docs: a database runs one statement at a time, and a batch is one transaction. It also needs reads to go to the main database, so look again if `db/index.ts` starts to use `withSession`.
- **Budgets that overlapped before the triggers.** The migration doesn't look at old rows.
- **The live database.** The check uses the migrations in the repo. It can't tell if they were applied.
