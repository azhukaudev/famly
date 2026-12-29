# Famly verification map

What people do in Famly, and how to prove that it works. Read this first, then the file of the feature you need.

## Before every feature

- The run is up and `famly.ts doctor <run>` says `READY`.
- You started that run yourself.
- Each file's first step makes its own new person and household, so files don't depend on each other.

## Conventions

- Each step is a bullet with one `js` block. Give the block to `famly.ts run <run>` as it is, on stdin.
- Steps go in order. A step starts where the one before it ended.
- `famly.ts play <run> <file name without .md>` runs all steps of a file.
- Find things by role, name or label. Never by class or position.
- The steps are for a computer. On a phone, "in the sidebar" is in the menu: choose `Toggle Sidebar` first. [Sidebar](./sidebar.md) has the steps.
- `toContainText` also finds text that is hidden. To check that people can see something, find it by role and use `toBeVisible`.
- Amounts in `insert` and `sql` are in cents. On the page they are in euros.
- `day(0)` is today in UTC. The browser is set to UTC too.

## Proof

- Every file ends with a proof step that takes a `shot`. Add shots of your own change.
- What a step saves is also checked with `sql` or on another page.
- Name the feature ID (like `bill-pay`) and the way in you used.
- If you can't reach something, say what you tried and what was missing. Never report one way in as proof of another.

## A feature file

An H1 and one paragraph, then four H2s in this order:

1. `Sub-features`: short IDs, one line each.
2. `How to get to it (user POV)`: every way in.
3. `Driving it with famly.ts`: `Preconditions:`, then the steps.
4. `Gotchas`: what wastes time or makes a check worthless.

## Features

- [Account and household](./account-and-household.md): signing up, in and out, creating a household, joining one with a code.
- [Periods](./periods.md): creating and changing periods, their numbers, limits per category.
- [Spends and incomes](./spends-and-incomes.md): logging money, changing it, one day's spends from the heatmap.
- [Bills](./bills.md): recurring bills, paying them, another amount for one period.
- [Analytics](./analytics.md): when the money runs out, and where it went, for any period.
- [Categories](./categories.md): adding, changing and deleting them, and what that does to spends, bills and limits.
- [Household settings](./household-settings.md): the household's name and look, its invite code and its members.
- [Profile](./profile.md): a person's name and look, and their password.
- [Sidebar](./sidebar.md): folding it on a computer, the menu on a phone, and the header above every page, with your households.
