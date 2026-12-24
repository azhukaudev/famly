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

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Checking Your Work

Run these from the repo root, or add `-w` from any other folder (`vp run -w lint`).

| Command                | What it does                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `vp run format`        | Format files in place                                                                 |
| `vp run lint`          | Lint and type check, without changing files                                           |
| `vp run test`          | Run all tests once. Add a file name to run fewer: `vp run test pace`                  |
| `vp run test:e2e`      | Build, then test the app in a browser. Takes a file name too: `vp run test:e2e money` |
| `vp run fix`           | Format, fix what lint can fix, then report what is left, types included               |
| `vp run unused`        | Find files, exports and packages nobody uses (Knip)                                   |
| `vp run duplicates`    | Find newly copied code (jscpd)                                                        |
| `vp run test:mutation` | Break the code in small ways and list the breaks no test notices (Stryker)            |
| `vp run ready`         | All of these checks except `test:mutation`, plus the build                            |

While you work, run `vp run fix` and the tests near your change. Before you say you are done, `vp run ready` must pass.

Every commit runs `vp run ready` first (`.vite-hooks/pre-commit`), and a failing check stops the commit. Fix the cause; never skip the hook with `--no-verify` or `VP_GIT_HOOKS=0`. The checks read the files on disk, not only the staged ones, so when you commit part of your changes, make sure that part works alone. `vp install` turns the hook on. If it doesn't run, look at `vp hooks status`.

When `unused` complains, delete the code: Git remembers it. Never add an ignore to `knip.json` just to pass; do it only when Knip can't see a real use. A feature's `index.ts` exports only what other features or routes import.

When `duplicates` complains, share the code, usually as a component or function next to its first user. Form dialogs are built from `components/form-dialog.tsx` and `components/form-fields.tsx`. `.jscpd-baseline.json` lists the copies that were there before the check. After you remove or change one of those, refresh the list with `vp exec jscpd --update-baseline`, and never to let a new copy through. Tests, generated files and `components/ui` aren't checked.

Pick the smallest kind of test that can catch the bug:

- **`*.test.ts`**: logic and server functions, in Node. No DOM, and no jsdom or happy-dom.
  - When a rule holds for every input (nothing gets lost, a round trip gives the same value), test the rule with random inputs instead of more examples: `test.prop([amount(), currency()])("…", (value, code) => { … })`. Import `fc` and `test` from `@fast-check/vitest`, and keep `it` from `vite-plus/test` for examples. Shared inputs are in `apps/web/src/test/arbitraries.ts`.
  - A failing rule prints the smallest input that breaks it (`Counterexample`). Add that input as an example test, then fix the code. To repeat the exact run, pass the printed seed: `test.prop([…], { seed })`. Don't rerun until it passes.
- **`*.browser.test.tsx`**: one component in real Chromium, with the app's CSS (Vitest browser mode). Use it for focus, hover, scrolling, layout and anything else the browser does. Never mock a browser API here. If a component calls the server, mock only its `./api.ts`. Import `page` and `userEvent` from `vite-plus/test/browser/context`, and `render` from `vitest-browser-react`.
- **`apps/web/e2e/*.e2e.ts`**: the whole built app, server and database included (Playwright).

`vp run test` runs the first two. Run only one group with `vp run test --project node` or `--project "browser*"`.

After you write or change tests for logic, check them with Stryker, one file at a time: `vp run test:mutation --mutate src/lib/money.ts` (the path starts in `apps/web`). It takes seconds; the whole app takes about a minute. Each `Survived` entry is a change to the code that every test still passed with. Add a test that fails with that change, then run it again. Skip a change that makes no difference to anyone, such as one to a cache, and don't chase 100%. Code that fills a cache can survive by mistake, because Stryker runs only the first test that filled it: make the change by hand to see if a test fails. `NoCoverage` means that no Node test runs the line. Stryker runs only the `*.test.ts` tests, so browser and end-to-end tests may still cover it. The full report is in `apps/web/reports/mutation/mutation.html`.

End-to-end tests live in `apps/web/e2e`. Each one signs in a new user on a throwaway in-memory database, so tests can run side by side and never touch local data. Import `test` from `./fixtures.ts`: ask for `family` to start signed in, and use `family.insert` to add rows. Ask for `otherPage` when a second person is involved. Any error on the page fails the test. Every page is opened already; add a test when you add something people do on it.

When a browser test fails, its output says where the screenshot is. End-to-end tests also leave an `error-context.md` in `apps/web/test-results`. If Playwright can't find its browser, run `vp exec playwright install chromium` in `apps/web`.
