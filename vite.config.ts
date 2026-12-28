import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { REACT_DOCTOR_RULE_REGISTRY } from "oxlint-plugin-react-doctor/core";
import { defineConfig } from "vite-plus";

// React Doctor's per-file rules that fit this app, at React Doctor's own levels. Mirrors what
// its CLI enables: default-on rules whose required libraries we use and that the React
// Compiler doesn't make redundant, plus its opt-in Tailwind rules. Whole-project scans need the
// CLI, so they're left out.
const REACT_DOCTOR_STACK = new Set([
  "react",
  "react:19",
  "react:19.2",
  "react-compiler",
  "ssr",
  "tailwind",
  "tailwind:3.4",
  "tailwind:4",
  "radix-ui",
  "shadcn",
  "tanstack-start",
  "tanstack-query",
  "tanstack-form",
  "zod:4",
]);
const REACT_DOCTOR_FRAMEWORKS = new Set(["global", "tanstack-start", "tanstack-query"]);
// React Doctor copies of rules that already run elsewhere: Oxlint's own react and jsx-a11y
// rules, and @tanstack/eslint-plugin-query. The originals run instead.
const REACT_DOCTOR_COPIES = new Set([
  "query-no-rest-destructuring",
  "query-no-void-query-fn",
  "query-stable-query-client",
  "anchor-has-content",
  "anchor-is-valid",
  "aria-activedescendant-has-tabindex",
  "aria-props",
  "aria-proptypes",
  "aria-role",
  "aria-unsupported-elements",
  "autocomplete-valid",
  "click-events-have-key-events",
  "control-has-associated-label",
  "heading-has-content",
  "html-has-lang",
  "iframe-has-title",
  "img-redundant-alt",
  "interactive-supports-focus",
  "label-has-associated-control",
  "lang",
  "media-has-caption",
  "mouse-events-have-key-events",
  "no-access-key",
  "no-aria-hidden-on-focusable",
  "no-autofocus",
  "no-distracting-elements",
  "no-interactive-element-to-noninteractive-role",
  "no-noninteractive-element-interactions",
  "no-noninteractive-element-to-interactive-role",
  "no-noninteractive-tabindex",
  "no-redundant-roles",
  "no-static-element-interactions",
  "prefer-tag-over-role",
  "role-has-required-aria-props",
  "role-supports-aria-props",
  "scope",
  "tabindex-no-positive",
  "forward-ref-uses-ref",
  "no-did-mount-set-state",
  "no-did-update-set-state",
  "no-this-in-sfc",
  "no-unsafe",
  "no-will-update-set-state",
]);
const reactDoctorRules = Object.fromEntries(
  Object.values(REACT_DOCTOR_RULE_REGISTRY)
    .filter(
      (rule) =>
        !rule.isScanRule &&
        !rule.isProjectRule &&
        !REACT_DOCTOR_COPIES.has(rule.id) &&
        (rule.defaultEnabled !== false ||
          (rule.requires ?? []).some((need) => need.startsWith("tailwind"))) &&
        REACT_DOCTOR_FRAMEWORKS.has(rule.framework) &&
        (rule.requires ?? []).every((need) => REACT_DOCTOR_STACK.has(need)) &&
        !(rule.disabledWhen ?? []).some((when) => REACT_DOCTOR_STACK.has(when)),
    )
    .map((rule) => [`react-doctor/${rule.id}`, rule.severity]),
);

// Import walls between features (see SPEC-feature-folders.md).
const FRONT_DOOR = {
  group: ["#/features/*/*", "!#/features/*/server"],
  message: "Use another feature only through its front door: #/features/<name>.",
};
const FRONT_DOOR_BROWSER = {
  group: ["#/features/*/*"],
  message:
    "Browser code uses a feature only through its front door: #/features/<name>. The /server door is for server code.",
};
const NO_PARENT = {
  regex: String.raw`^\.\./`,
  message: "Inside a feature, import with ./ only. Use #/ for shared code.",
};
const NO_FEATURES = {
  group: ["#/features", "#/features/**"],
  message: "Shared code (components, lib, db) must not depend on features.",
};
type Wall = { group?: Array<string>; regex?: string; message: string };
const walls = (...patterns: Array<Wall>) => ({
  "no-restricted-imports": ["error", { patterns }] as ["error", { patterns: Array<Wall> }],
});

export default defineConfig({
  test: {
    projects: [
      "apps/web/vitest.config.node.ts",
      "apps/web/vitest.config.workers.ts",
      "apps/web/vitest.config.browser.ts",
    ],
  },
  fmt: {
    ignorePatterns: [
      "apps/web/src/routeTree.gen.ts",
      // shadcn components and hooks stay as the shadcn CLI writes them.
      "apps/web/src/components/ui/**",
      "apps/web/src/hooks/**",
      "**/.cloudflare/types/**",
      "**/drizzle/meta/**",
    ],
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [
      "apps/web/src/routeTree.gen.ts",
      "apps/web/src/components/ui/**",
      "apps/web/src/hooks/**",
      ...cloudflare.ignorePatterns,
      "**/.cloudflare/types/**",
    ],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "@tanstack/query", specifier: "@tanstack/eslint-plugin-query" },
      { name: "react-doctor", specifier: "oxlint-plugin-react-doctor" },
      // Design-system rules. None are on yet; add "shadcn/<rule>" entries under rules.
      { name: "shadcn", specifier: "@shadcn/lint" },
    ],
    rules: {
      // Pages may place shadcn components (layout) but not restyle them, with these exceptions.
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            // Cells style their content: muted notes, bold totals, aligned numbers.
            { pattern: "^TableCell$", allow: ["layout", "typography", "color"] },
            { pattern: "^CardTitle$", allow: ["layout", "typography"] },
            // Space between footer buttons.
            { pattern: "^CardFooter$", allow: ["layout", "gap-*"] },
            // Invite codes and amounts.
            { pattern: "^Input$", allow: ["layout", "font-mono", "uppercase", "tabular-nums"] },
          ],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-unknown-classes": "error",
      ...reactDoctorRules,
      // Correctness rules of Oxlint's built-in plugins that the preset leaves off.
      "import/default": "error",
      "import/namespace": "error",
      "jsx-a11y/anchor-has-content": "error",
      "jsx-a11y/anchor-is-valid": "error",
      "jsx-a11y/aria-activedescendant-has-tabindex": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-role": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/autocomplete-valid": "error",
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/control-has-associated-label": "error",
      "jsx-a11y/heading-has-content": "error",
      "jsx-a11y/html-has-lang": "error",
      "jsx-a11y/iframe-has-title": "error",
      "jsx-a11y/img-redundant-alt": "error",
      "jsx-a11y/interactive-supports-focus": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/lang": "error",
      "jsx-a11y/media-has-caption": "error",
      "jsx-a11y/mouse-events-have-key-events": "error",
      "jsx-a11y/no-access-key": "error",
      "jsx-a11y/no-aria-hidden-on-focusable": "error",
      "jsx-a11y/no-autofocus": "error",
      "jsx-a11y/no-distracting-elements": "error",
      "jsx-a11y/no-interactive-element-to-noninteractive-role": "error",
      "jsx-a11y/no-noninteractive-element-interactions": "error",
      "jsx-a11y/no-noninteractive-element-to-interactive-role": "error",
      "jsx-a11y/no-noninteractive-tabindex": "error",
      "jsx-a11y/no-redundant-roles": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/prefer-tag-over-role": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
      "jsx-a11y/scope": "error",
      "jsx-a11y/tabindex-no-positive": "error",
      "oxc/bad-array-method-on-arguments": "error",
      "oxc/bad-match-all-arg": "error",
      "oxc/erasing-op": "error",
      "oxc/only-used-in-recursion": "error",
      "react/forward-ref-uses-ref": "error",
      "react/no-did-mount-set-state": "error",
      "react/no-did-update-set-state": "error",
      "react/no-this-in-sfc": "error",
      "react/no-unsafe": "error",
      "react/no-will-update-set-state": "error",
      "react/void-use-memo": "error",
      "typescript/no-base-to-string": "error",
      "typescript/no-implied-eval": "error",
      "typescript/no-meaningless-void-operator": "error",
      "typescript/no-redundant-type-constituents": "error",
      "typescript/no-this-alias": "error",
      "typescript/no-useless-default-assignment": "error",
      "typescript/no-useless-empty-export": "error",
      "typescript/restrict-template-expressions": "error",
      "unicorn/no-await-in-promise-methods": "error",
      "unicorn/no-empty-file": "error",
      "unicorn/no-new-array": "error",
      "unicorn/no-single-promise-in-promise-methods": "error",
      "unicorn/no-thenable": "error",
      "unicorn/no-unnecessary-await": "error",
      "unicorn/no-useless-fallback-in-spread": "error",
      "unicorn/no-useless-length-check": "error",
      "unicorn/prefer-string-starts-ends-with": "error",
      // Mutations here refresh data through the router or in the caller, which it can't see.
      "react-doctor/query-mutation-missing-invalidation": "off",
      // The plugin's recommended set, plus prefer-query-options to keep queries in queryOptions.
      "@tanstack/query/exhaustive-deps": "error",
      "@tanstack/query/no-rest-destructuring": "warn",
      "@tanstack/query/stable-query-client": "error",
      "@tanstack/query/no-unstable-deps": "error",
      "@tanstack/query/infinite-query-property-order": "error",
      "@tanstack/query/no-void-query-fn": "error",
      "@tanstack/query/mutation-property-order": "error",
      "@tanstack/query/prefer-query-options": "error",
      "no-console": ["error", { allow: ["error", "warn"] }],
      // Flags APIs marked @deprecated in their types, e.g. old TanStack Query options.
      "typescript/no-deprecated": "error",
      "typescript/no-non-null-assertion": "off",
      "vite-plus/prefer-vite-plus-imports": "error",
      ...walls(FRONT_DOOR),
    },
    overrides: [
      // Later overrides win, so the most specific ones come last.
      {
        // Route files and devtools wiring follow their own export shapes.
        files: ["apps/web/src/routes/**", "apps/web/src/integrations/**"],
        rules: { "react-doctor/only-export-components": "off" },
      },
      { files: ["apps/web/src/**/*.tsx"], rules: walls(FRONT_DOOR_BROWSER) },
      { files: ["apps/web/src/features/**/*.ts"], rules: walls(FRONT_DOOR, NO_PARENT) },
      { files: ["apps/web/src/features/**/*.tsx"], rules: walls(FRONT_DOOR_BROWSER, NO_PARENT) },
      {
        files: ["apps/web/src/components/**", "apps/web/src/lib/**", "apps/web/src/db/**"],
        rules: walls(NO_FEATURES),
      },
      { files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"], env: { svelte: true } },
      { files: ["**/*.vue"], env: { vue: true } },
      // Vitest's correctness rules: tests that can't pass, can't fail, or are left skipped.
      {
        files: ["**/*.test.ts", "**/*.test.tsx"],
        rules: {
          "vitest/expect-expect": "error",
          "vitest/hoisted-apis-on-top": "error",
          "vitest/no-conditional-expect": "error",
          "vitest/no-conditional-tests": "error",
          "vitest/no-disabled-tests": "error",
          "vitest/no-focused-tests": "error",
          "vitest/no-standalone-expect": ["error", { additionalTestBlockFunctions: ["test.prop"] }],
          "vitest/prefer-snapshot-hint": "error",
          "vitest/require-awaited-expect-poll": "error",
          "vitest/require-local-test-context-for-concurrent-snapshots": "error",
          "vitest/require-mock-type-parameters": "error",
          "vitest/require-to-throw-message": "error",
          "vitest/valid-describe-callback": "error",
          // Vitest takes a failure message as a second argument: expect(value, "RSD").
          "vitest/valid-expect": ["error", { maxArgs: 2 }],
          "vitest/valid-expect-in-promise": "error",
          "vitest/valid-title": "error",
          "vitest/warn-todo": "error",
        },
      },
      // Design-system pieces: Cards reshaped to hold a table edge to edge, or a chart under a
      // ruled header.
      {
        files: ["apps/web/src/components/table-card.tsx", "apps/web/src/components/chart-card.tsx"],
        rules: { "shadcn/no-restyle": "off" },
      },
      // TanStack Router stops navigation with `throw redirect(...)`, which is not an Error.
      {
        files: ["apps/web/src/routes/**"],
        rules: { "typescript/only-throw-error": "off" },
      },
    ],
  },
  run: {
    cache: true,
  },
});
