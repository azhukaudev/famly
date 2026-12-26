---
name: verify-period-overlap
description: Check that a Famly family can never have two periods that share a day, by running the real server functions two at a time in every order their database statements can take. Use before and after changing savePeriod, deletePeriod, periodInput, the period table or its migrations, or anything else that inserts, updates or deletes periods, and when two periods with the same dates show up.
---

# Verify that periods never overlap

**The promise:** no day is ever in two periods of one family. `savePeriod` refuses such dates ("These dates overlap …"), and `apps/web/src/db/schema.ts` says so above the `period` table.

**The harm when it breaks:** the same spend, income and bill count in both periods. Overview shows only one of the two, and nothing says which. Neither can be edited anymore, not even renamed, because every save finds the other one.

## Run it

From the repo root, about 20 seconds, nothing to install:

```sh
vp run test:orders overlap
```

It runs the real `savePeriod` and `deletePeriod` on an in-memory SQLite built from the real migrations. It holds back every database statement and lets them go one by one, in every order that two requests can produce. After every step it looks for a day that is in two periods. This is an exhaustive check of a small world, not a sample: a run is the same every time.

All 18 tests should pass. `vp run ready` runs it too, so every commit does.

## Read the result

Each pair of requests (`create and edit`, …) has three tests:

| Test                               | When it fails                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `no shared day, one after another` | The rule itself is wrong. It breaks without any bad timing                               |
| `no shared day, at the same time`  | The rule is right, but another request can change periods between the check and the save |
| `really saves something`           | Every request was refused, so the other two tests prove nothing                          |

A case that already breaks one after another isn't counted again under `at the same time`.

A failure prints the shortest example. This one is from before the triggers:

```text
Before: no periods
A: create 2026-12-30..2026-12-30
B: create 2026-12-30..2026-12-30
  1. A: select family_member
  2. A: select period
  3. A: select period
  4. B: select family_member
  5. B: select period
  6. B: select period
  7. A: insert period
  8. B: insert period
After: 2026-12-30 is in two periods
```

A and B are two requests, such as two people, or two tabs. Each step is one statement, or one batch written with `+`:

| Step                                                     | In the code                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| `select family_member`                                   | `requireMember` in `features/auth/session.ts`                       |
| first `select period`                                    | `refuseOverlap`, called by `savePeriod`                             |
| second `select period`                                   | `savePeriod` looks for the period to copy limits from (create only) |
| `select period` after a refused `insert` or `update`     | `refuseOverlap` again, for the name in the message                  |
| `select period_limit`                                    | `savePeriod` reads those limits                                     |
| `insert period`, with `+ insert period_limit` for limits | The `db.batch` in `savePeriod`                                      |
| `update period`                                          | The edit in `savePeriod`                                            |
| `delete period`                                          | `deletePeriod`                                                      |

So the example says: both looked before either had saved. Both found nothing, and both saved.

## Why it holds

`savePeriod` looks for a clash first, to name it in the message. That look can't be trusted: until 2026-12-24 it was the only check, and two people who pressed `Create period` at once both got their period. Now two triggers on `period`, in `apps/web/drizzle/0002_periods_never_overlap.sql`, refuse a clash in the statement that saves. `savePeriod` turns their error into the usual message.

SQLite drops triggers together with their table. A migration that rebuilds `period` (drizzle-kit does that for many changes) has to create them again. This check fails if it doesn't.

## A real bug, or a mistake in the check?

- Follow the example in the code, one step at a time, with the table above. If you can, it's real.
- `A request waits for something other than the database`: the code now waits for a timer or a network call. The check can't order those. Say so, and don't work around it.
- `a statement ran outside of its request`: the code left work running after it answered.
- An error that isn't a `UserError` stops the run. It's either a bug that people would see as "Something went wrong", or a new message that needs a `UserError`.

## What it covers

Last confirmed at commit `9721cee`:

| File                                       | Covered                                                              |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `apps/web/src/features/periods/api.ts`     | `savePeriod`, `refuseOverlap`, `deletePeriod`                        |
| `apps/web/src/features/periods/schemas.ts` | `periodInput`                                                        |
| `apps/web/src/features/periods/data.ts`    | `periodColumns`, which `refuseOverlap` reads                         |
| `apps/web/src/features/auth/session.ts`    | `requireMember`, `getFamilyOf`                                       |
| `apps/web/src/db/schema.ts`                | `period`, `periodLimit`                                              |
| `apps/web/src/db/index.ts`                 | The connection, which reads from the main database                   |
| `apps/web/src/lib/errors.ts`               | `isPeriodOverlap`                                                    |
| `apps/web/drizzle/*.sql`                   | The `period` and `period_limit` tables, and the triggers on `period` |

The check itself is `apps/web/src/features/periods/overlap.orders.ts`. The part that tries every order is `apps/web/src/test/orders.ts`, with its own tests in `orders.test.ts`. The database is `apps/web/src/test/db.ts`.

See whether covered code changed since then:

```sh
git diff --stat 9721cee -- apps/web/src/features/periods/api.ts apps/web/src/features/periods/schemas.ts apps/web/src/features/periods/data.ts apps/web/src/features/auth/session.ts apps/web/src/db/schema.ts apps/web/src/db/index.ts apps/web/src/lib/errors.ts apps/web/drizzle
```

The check runs the code as it is on disk, so it can't describe an older version. But it knows only the requests it's told about. List everything that writes periods:

```sh
grep -rnE '(insert|update|delete)\((schema\.)?period\)' apps/web/src --include='*.ts' --exclude='*.test.ts'
```

At `9721cee` that is one insert and one update in `savePeriod`, and one delete in `deletePeriod`. Anything more needs its own requests in the check.

## After a change that is meant

1. **A new way to write periods:** add it to `Kind` and `requestsOf` in `overlap.orders.ts`, and its pairs to the list at the bottom.
2. **A new rule about dates:** if periods may share a day now, `sharedDay` is wrong. Change it together with the promise at the top of this file, and only when the user wants the new rule.
3. **See it fail.** Break the code you changed, for example by removing one of the triggers. The check has to fail. Then undo that. Breaking only `refuseOverlap` proves nothing, because the triggers still refuse the clash.
4. Run it once more. When the tables and the list of writers above are true again, put the new commit in place of `9721cee` everywhere in this file. Never move it for a change you didn't look at.

## What it doesn't cover

- **More than two requests at once.**
- **More than 4 days, or more than 2 periods to start with.** Within that, every choice of dates is tried, across the end of a year.
- **Two families.** Periods of different families may share days, and the check has one family.
- **Limits, names and suggested dates.** They're copied or shown, but not checked.
- **D1 itself.** It stands on two things from Cloudflare's docs: a database runs one statement at a time, and a batch is one transaction. It also needs reads to go to the main database, so look again if `db/index.ts` starts to use `withSession`.
- **Periods that overlapped before the triggers.** The migration doesn't look at old rows.
- **The live database.** The check uses the migrations in the repo. It can't tell if they were applied.
