---
name: verify-famly
description: Drive the real Famly web app in a browser and capture proof that a change works. Launches the built app with its own throwaway database, then clicks, types and takes screenshots the way a person would. Use after changing anything a person sees or does in Famly (sign-up, families, periods, spends, incomes, bills, analytics, categories, family settings, profile, sidebar and phone menu), when asked to verify, try, reproduce or screenshot something in the app, or before calling UI work done.
---

# Verify Famly

Famly is a family budget web app: TanStack Start on Cloudflare Workers, in `apps/web`. People use it in a browser; there is no other surface.

One helper does everything: `apps/web/e2e/famly.ts`. It runs the **built** app with an empty in-memory database and a hidden Chromium, and holds them between commands. Run it from the repo root. This page writes it as `famly.ts`:

```sh
apps/web/e2e/famly.ts <command> <run name>
```

Give each run its own name (`bills-1`). Runs with different names share nothing: each has its own port, database, browser and evidence folder.

Never drive `http://localhost:3000`. That is the user's own dev server, with their session and data. Don't start one either.

## Launch

```sh
famly.ts start bills-1
```

It builds the app, starts it on a free port, applies the migrations, opens the browser and runs the doctor. The last line is `READY` when it can be used. That takes about 5 seconds, or longer after code changes. No `.env.local`, account or seed data is needed.

First time in a checkout: `vp install`, then `vp exec playwright install chromium` in `apps/web`.

The app doesn't follow code changes. After an edit, `stop` and `start` again.

Stop it when you're done, also after a failure: see Cleanup. A forgotten run stops itself after an hour without commands.

## Doctor

```sh
famly.ts doctor bills-1
```

Only looks, changes nothing. Run it first whenever something looks off. It checks that the process is the one this run started, that the app, database and browser answer, and that neither the code nor the build changed since the start. It also shows the page the browser is on, and every error the pages have logged. Anything but `READY` means: stop, and start again.

## Drive

Read `features/README.md`, then the file of the feature you changed. It has the steps for that feature, ready to run.

A step is JavaScript with Playwright's `page`, as an argument or on stdin:

```sh
famly.ts run bills-1 <<'JS'
await newFamily();
await page.goto("/bills");
await page.getByRole("button", { name: "Add bill" }).click();
return await page.getByRole("dialog").ariaSnapshot();
JS
```

What you `return` is printed. The page stays as it is for the next step; variables don't, but `family` keeps what you put on it. A step fails, with exit code 1 and a screenshot, when it throws or when the page logs an error or answers with a 5xx.

To see what is on a page, return `await page.locator("main").ariaSnapshot()`, or take a `shot` and look at it.

| In a step                             | What it does                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| `page`                                | The browser page. `goto` takes a path and waits until the page can be used         |
| `await newFamily()`                   | Signs in as a new person, alone in a new, empty EUR family. Start most checks here |
| `await signedOut()`                   | Becomes a new visitor, on `/sign-in`, in a window of 1280 by 800                   |
| `await person("Robin")`               | The page of another person's browser, signed out at first                          |
| `await phone()`                       | The same person's phone: another browser, with touch, 390 by 664, signed in        |
| `family`                              | `family.id` and `family.email` of the person signed in by `newFamily`              |
| `await insert([["spend", { … }]])`    | Adds rows, to set up a start. Amounts are in cents                                 |
| `await sql("select …", value)`        | Reads the database, to check what was saved                                        |
| `await shot("name")`                  | Saves evidence. `shot("name", otherPage)` for another page                         |
| `stat(page, "Left")`                  | The value of a labeled number, on Overview, Analytics and a period                 |
| `await pick(page, "#f97316")`         | Picks a color or an icon                                                           |
| `await signIn(page, email, PASSWORD)` | Fills in and sends the sign-in form                                                |
| `day(-3)`, `id()`, `expect`           | A date from today, a new row id, Playwright's `expect`                             |

Find things by role and name (`getByRole("button", { name: "Add bill" })`) or label (`getByLabel("Amount (EUR)")`), never by class or position.

To run every step of a feature file in order, for example to see that you broke nothing:

```sh
famly.ts play bills-1 bills
```

It stops at the first step that fails. It proves only what those steps check, so drive your own change by hand too.

## Evidence

Everything goes to `apps/web/reports/verify/<run>-<time>/`. Git ignores that folder, and nothing deletes it. `start`, `doctor` and `stop` print the path.

- `steps.md`: every step with its code, result and page address, written by itself.
- `01-name.png` and `01-name.aria.txt`: what `shot` saved, with the page's title and address.

What counts as proof:

- **Use the page like a person would.** `insert` is only for the start, never for the thing you are proving. Don't call the app's server functions or API directly.
- **Show the action and what came of it.** Take a `shot` before and after, not only at the end.
- **Check it somewhere else too.** After saving, read the row with `sql`, and look at another page that shows it, such as Overview after a spend.
- **Nothing is mocked.** The app talks to no outside service, so there is no reason to.
- **Look at your screenshots.** A step can pass on a page that looks broken. They show the whole page, so on a long one the sidebar seems to stop halfway. That's the picture, not a bug.
- **Check a phone with `phone()`.** Making `page` narrow shows the narrow layout, but it still has a mouse: what is made bigger for fingers stays small. Neither has a keyboard on the screen. Chromium isn't Safari either, so say that no real phone was used.
- **Cover each way in.** A feature file lists every place a person can start from. If you skipped one, say so.

In your report, name the evidence folder, what you drove, and what you didn't.

## Cleanup

```sh
famly.ts stop bills-1
```

Stops the app and the browser this run started, and removes its database and scratch files. The evidence stays. Always stop by run name; never kill `node`, `workerd` or Chromium by name, because some of them are the user's.

If `start` or `stop` fails, its message names the log.

## Keeping it honest

The feature files describe the app as it is. When a step fails, find out which one is wrong. If the app changed on purpose, fix the step. If the app is broken, report it, and leave the step alone.
