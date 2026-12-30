<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Imports

Import `defineConfig` from `vite-plus` in `vite.config.ts`. Import test APIs from `vite-plus/test`, for example `import { describe, expect, it } from 'vite-plus/test'`, not from `vitest`. A single `vite-plus` install provides them.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+ release. Add a tool name to select part of the graph. For example, run `vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use `vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Components

Always use a shadcn component. Don't write your own version of one, and don't add another UI library.

1. **Look in `apps/web/src/components/ui`** for one that is already there.
2. **Look in shadcn's list**: https://ui.shadcn.com/docs/components. Its names can differ from yours: a toast is `sonner`. Add it from `apps/web` with `vpx shadcn@latest add <name>`, which also installs the packages it needs.
3. **Only when shadcn has nothing that fits**, write your own, built from shadcn's components, as `components/form-dialog.tsx` is. Say in your report what was missing.

When shadcn wraps a part of a package, import that part from `#/components/ui`, not from the package: `Toaster` comes from `#/components/ui/sonner.tsx`. What shadcn doesn't wrap, such as `toast()`, comes from the package.

`components/ui` and `hooks` are shadcn's code. Lint skips those two folders, so put nothing of your own there, and never edit shadcn's files. To change one of its components, pass a `className` or another prop where you use it.

# State

Pick the first that fits:

1. **Data from the server**: TanStack Query. **Fields of a form that is sent once**: TanStack Form. **What a link should open**, such as a chosen budget: the URL.
2. **A simple value**, such as whether a dialog is open: `useState`.
3. **A flow whose steps have an order**: a state machine. Something is changed while a save is on its way, a save may have worked without an answer, something has to be ignored at some moments, a state ends by itself after a moment.

## State machines

`lib/amount-fields.machine.ts` and `components/avatar-card.machine.ts` are the examples, and `lib/flash.machine.ts` is a small one.

- **Name the file `{name}.machine.ts`**, and its test `{name}.machine.test.ts`.
- **The machine has the rules**, in its own file, without React, the server or the query client. What a component shows is worked out from its `context` by functions next to it.
- **TanStack Query talks to the server.** The machine declares a `save` actor that fails (`fromPromise(notProvided)`), and the component replaces it with `machine.provide({ actors: { save: fromPromise(({ input }) => mutateAsync(input)) } })`. So a save still ends when the page is closed. Without a connection it fails at once (`networkMode: "always"` in `integrations/tanstack-query/root-provider.tsx`), so nothing is saved after someone pressed `Cancel`. Refresh data in the mutation, not in the machine, because the machine stops with its component.
- **A failed save is always told.** Show `mutation.error` in the component. When that component is gone already, `root-provider.tsx` shows a toast. To do something only while the dialog that saved is still open, such as closing it, pass `onSuccess` to `mutateAsync`, not to `useMutation`.
- **Always handle `onError`** of an `invoke`. Without it, a failed call stops the machine for good.
- Fresh data from a query goes in as an event.
- Give types with `const types: { input?: Input; context?: Context; events?: Event } = {}`, as lint allows no `{} as Context`.
- Test the rules in Node, in `*.machine.test.ts`: send events, end the saves by hand, and move time with `SimulatedClock`. When the order can be anything, test random orders with fast-check.

# Checking Your Work

Run these from the repo root, or add `-w` from any other folder (`vp run -w lint`).

| Command | What it does |
| --- | --- |
| `vp run format` | Format files in place |
| `vp run lint` | Lint and type check, without changing files |
| `vp run test` | Run all tests once. Add a file name to run fewer: `vp run test pace` |
| `vp run test:e2e` | Build, then test the app in a browser. Takes a file name too: `vp run test:e2e money` |
| `vp run fix` | Format, fix what lint can fix, then report what is left, types included |
| `vp run unused` | Find files, exports and packages nobody uses (Knip) |
| `vp run duplicates` | Find copied code (jscpd) |
| `vp run test:mutation` | Break the code in small ways and list the breaks no test notices (Stryker) |
| `vp run test:orders` | Run server functions at the same time, in every order (`*.orders.ts`) |
| `vp run ready` | All of these checks except `test:mutation`, plus the build |

While you work, run `vp run fix` and the tests near your change. Before you say you are done, `vp run ready` must pass. If you edited code that a verification skill covers, run that skill too: see the end of this file.

Every commit runs `vp run ready` first (`.vite-hooks/pre-commit`), and a failing check stops the commit. Fix the cause; never skip the hook with `--no-verify` or `VP_GIT_HOOKS=0`. The checks read the files on disk, not only the staged ones, so when you commit part of your changes, make sure that part works alone. `vp install` turns the hook on. If it doesn't run, look at `vp hooks status`.

Lint follows Ultracite's defaults and its optional `landmines` set, with no rule turned off, no `oxlint-disable` comment and no exception list. When `lint` complains, change the code. To wait for steps one by one, use `Array.fromAsync(items, async (item) => { … })` in place of `await` in a loop.

`landmines` decides how code explains itself and how tests are written:

- **No comments, with one exception**: `/** … */` on something a file exports, columns and config keys included, for what a caller can't see from its name and type. Lint refuses `WARNING:` too. When an easy edit would break something without an error, change the code so the edit can't be made or its name says why, or add a test that fails with that edit. Make the edit once to see it fail.
- **No return types.** TypeScript works them out. To check a value against a type, write `satisfies` behind it.
- **No replaced behavior in tests**: no `vi.mock`, `mockImplementation`, `mockReturnValue` or `vi.fn(() => …)`. Give a component or a machine a function you wrote in the test. An empty `vi.fn<…>()` may record what it was called with.
- **No guessed waits**: wait for a signal, such as a promise the test resolves or XState's `waitFor`, not for some time.
- **No raised time limits and no retries.** Slow setup goes into `beforeAll`. `patches/` teaches `landmines` that `vite-plus/test` is a test import; remove the patch once the package knows it.
- **No `expect` inside an `if`.** Use `fc.pre` in a property test, or compare whole lists.

When `unused` complains, delete the code: Git remembers it. Never add an ignore to `knip.json` just to pass; do it only when Knip can't see a real use. A feature's `index.ts` exports only what other features or routes import.

When `duplicates` complains, share the code, usually as a component or function next to its first user. Form dialogs are built from `components/form-dialog.tsx` and `components/form-fields.tsx`. No copy is allowed, so don't add a baseline. Tests, generated files and `components/ui` aren't checked.

Pick the smallest kind of test that can catch the bug:

- **`*.test.ts`**: logic and server functions, in Node. No DOM, and no jsdom or happy-dom.
  - When a rule holds for every input (nothing gets lost, a round trip gives the same value), test the rule with random inputs instead of more examples: `test.prop([amount(), currency()])("…", (value, code) => { … })`. Import `fc` and `test` from `@fast-check/vitest`, and keep `it` from `vite-plus/test` for examples. Shared inputs are in `apps/web/src/testing/arbitraries.ts`.
  - A failing rule prints the smallest input that breaks it (`Counterexample`). Add that input as an example test, then fix the code. To repeat the exact run, pass the printed seed: `test.prop([…], { seed })`. Don't rerun until it passes.
- **`*.db.test.ts`**: server functions with a database. They run twice: in the Workers runtime on a real local D1, and in Node on `node:sqlite`, where Stryker needs them. Import `sql`, `beforeStatement` and `resetTestDb` from `#/testing/db.ts`; the `workers` project swaps in `db.workers.ts`. The Vite plugin in `src/testing/stand-ins.ts` puts the test database, sign-in and server functions in place of the app's. Await everything that touches the database, and call `resetTestDb` in `beforeEach`, because tests in one file share a database.
- **`*.browser.test.tsx`**: one component in real Chromium, with the app's CSS (Vitest browser mode). Use it for focus, hover, scrolling, layout and anything else the browser does. Never mock a browser API here. A component to test gets what asks the server as a prop, such as `onSave`, and its page passes the server function. Import `page` and `userEvent` from `vite-plus/test/browser/context`, and `render` from `vitest-browser-react`.
- **`apps/web/e2e/*.e2e.ts`**: the whole built app, server and database included (Playwright).

`vp run test` runs all but the last. Run only one group with `vp run test --project node`, `--project workers` or `--project "browser*"`.

After you write or change tests for logic, check them with Stryker, one file at a time: `vp run test:mutation --mutate src/lib/money.ts` (the path starts in `apps/web`). It takes seconds; the whole app takes about a minute. Each `Survived` entry is a change to the code that every test still passed with. Add a test that fails with that change, then run it again. Skip a change that makes no difference to anyone, such as one to a cache, and don't chase 100%. Code that fills a cache can survive by mistake, because Stryker runs only the first test that filled it: make the change by hand to see if a test fails. `NoCoverage` means that no Node test runs the line. Stryker runs only the `*.test.ts` tests, so browser and end-to-end tests may still cover it. The full report is in `apps/web/reports/mutation/mutation.html`.

End-to-end tests live in `apps/web/e2e`. Each one signs in a new user on a throwaway in-memory database, so tests can run side by side and never touch local data. Import `test` from `./app.fixture.ts`: ask for `household` to start signed in, and use `household.insert` to add rows. Ask for `otherPage` when a second person is involved. A test that needs an app of its own starts it in `beforeAll`. Any error on the page fails the test. Every page is opened already; add a test when you add something people do on it.

When a browser test fails, its output says where the screenshot is. End-to-end tests also leave an `error-context.md` in `apps/web/test-results`. If component tests fail with `Cannot read properties of null (reading 'useState')` right after a package was added, run them again: Vite still had the old packages prepared. If Playwright can't find its browser, run `vp exec playwright install chromium` in `apps/web`.

## Verification skills

Two skills check what the tests can't. When you edit code that one of them covers, run it without being asked, after your last edit and before you say you are done. An edit can need both. Skip them when you changed only tests, docs or formatting.

**`verify-famly`** (`.claude/skills/verify-famly/SKILL.md`) drives the real app in a browser. Use it when you change what a person sees or does, server functions included. Play the guide of every feature you touched, then drive your own change by hand and look at the screenshots.

| Code in `apps/web/src` | Guide |
| --- | --- |
| `features/auth`, `onboarding-page.tsx` and `use-opening.ts` in `features/household` | `account-and-household` |
| `app-header.tsx`, `app-layout.tsx` and `app-sidebar.tsx` in `features/household` | `sidebar` |
| The rest of `features/household` | `household-settings` |
| `features/overview` | `transactions`, `bills` and `budgets` |
| `features/transactions`, `budgets`, `bills`, `analytics`, `categories`, `profile` | The one with the same name |
| `routes`, `components`, `lib`, `db` | Those of the features that use what you changed |

**`verify-budget-overlap`** (`.claude/skills/verify-budget-overlap/SKILL.md`) checks that no two budgets of a household share a day. Use it when you change a file listed under "What it covers" there, such as `features/budgets/api.ts`, `features/auth/session.ts`, `db/schema.ts` or a migration, or when anything new writes to `budget`. `vp run ready` already runs its check, but a pass can be about code that has changed since. So also follow "After a change that is meant", and see the check fail once.

When a guide or a check no longer fits the code because you changed the app on purpose, update the skill in the same change. When it fails for another reason, the app is broken: fix the app, not the skill. In your report, say which skills you ran, what they showed and where the evidence is.
