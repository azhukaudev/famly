import format from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import drizzle from "ultracite/oxlint/drizzle/js-plugins";
import { jsPluginSettings, selectJsPlugins } from "ultracite/oxlint/js-plugins";
import landmines from "ultracite/oxlint/landmines";
import { scopePlaywright } from "ultracite/oxlint/playwright/js-plugins";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";
import tanstack from "ultracite/oxlint/tanstack";
import tanstackPlugins from "ultracite/oxlint/tanstack/js-plugins";
import vitest from "ultracite/oxlint/vitest";
import { defineConfig } from "vite-plus";

const REACT_DOCTOR_EXTRAS = Object.fromEntries(
  [
    "anchor-target-exists",
    "design-no-redundant-size-axes",
    "no-arbitrary-px-font-size",
    "no-deprecated-tailwind-class",
    "no-dynamic-tailwind-class-fragment",
    "no-generic-purple-blue-icon-gradient",
    "no-high-complexity-react-function",
    "no-inert-pointer-affordance",
    "no-invisible-focus-control",
    "no-nested-card-surface",
    "no-pulsing-status-dot",
    "no-redundant-display-class",
    "no-spread-accumulator-in-reduce",
    "no-tiny-uppercase-tracked-label",
    "no-transitioned-composite-widget-state",
    "no-ungated-tailwind-animation",
    "no-unowned-async-error-clear",
    "no-uppercase-mono-label",
    "prefer-dvh-over-vh",
    "radix-dialog-content-requires-title",
    "radix-tabs-trigger-requires-list",
    "shadcn-command-item-state-variant-requires-value",
    "shadcn-dialog-content-requires-title",
    "shadcn-form-item-requires-label",
    "shadcn-icon-button-requires-label",
    "shadcn-input-group-no-raw-controls",
    "shadcn-tabs-trigger-requires-list",
    "tanstack-form-on-submit-requires-prevent-default",
  ].map((rule) => [`react-doctor/${rule}`, "error" as const])
);

const TESTS = ["**/*.test.ts", "**/*.test.tsx"];

const FRONT_DOOR = {
  group: ["#/features/*/*", "!#/features/*/server"],
  message:
    "Use another feature only through its front door: #/features/<name>.",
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

interface Wall {
  group?: string[];
  regex?: string;
  message: string;
}

const walls = (...patterns: Wall[]) =>
  ({
    "no-restricted-imports": ["error", { patterns }],
  }) satisfies { "no-restricted-imports": ["error", { patterns: Wall[] }] };

const WALLS_BROADEST_FIRST = [
  { files: ["apps/web/src/**/*.tsx"], rules: walls(FRONT_DOOR_BROWSER) },
  {
    files: ["apps/web/src/features/**/*.ts"],
    rules: walls(FRONT_DOOR, NO_PARENT),
  },
  {
    files: ["apps/web/src/features/**/*.tsx"],
    rules: walls(FRONT_DOOR_BROWSER, NO_PARENT),
  },
  {
    files: [
      "apps/web/src/components/**",
      "apps/web/src/lib/**",
      "apps/web/src/db/**",
    ],
    rules: walls(NO_FEATURES),
  },
];

export default defineConfig({
  test: {
    silent: "passed-only",
    projects: [
      "apps/web/vitest.config.node.ts",
      "apps/web/vitest.config.workers.ts",
      "apps/web/vitest.config.browser.ts",
    ],
  },
  fmt: {
    ...format,
    ignorePatterns: [
      ...format.ignorePatterns,
      "apps/web/src/components/ui/**",
      "apps/web/src/hooks/**",
      "**/.cloudflare/types/**",
      "**/drizzle/meta/**",
    ],
  },
  lint: {
    extends: [
      core,
      react,
      vitest,
      tanstack,
      tanstackPlugins,
      selectJsPlugins(["react-doctor", "sonarjs"]),
      antiSlop,
      landmines,
      drizzle,
      shadcn,
      scopePlaywright({ files: ["apps/web/e2e/**/*.e2e.ts"] }),
    ],
    /** `extends` takes only rules and plugins, so these three are passed on by hand. */
    env: core.env,
    settings: jsPluginSettings,
    ignorePatterns: [
      ...core.ignorePatterns,
      "apps/web/src/components/ui/**",
      "apps/web/src/hooks/**",
      "**/.cloudflare/types/**",
    ],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "@tanstack/query", specifier: "@tanstack/eslint-plugin-query" },
    ],
    rules: {
      ...REACT_DOCTOR_EXTRAS,
      "landmines/no-comments": ["error", { allow: [] }],
      /** Ultracite's own terms and one more, wherever they stand in a comment. */
      "no-warning-comments": [
        "error",
        {
          location: "anywhere",
          terms: ["todo", "fixme", "xxx", "@todo", "warning:"],
        },
      ],
      /** The TanStack Query rules React Doctor has no copy of. */
      "@tanstack/query/exhaustive-deps": "error",
      "@tanstack/query/no-unstable-deps": "error",
      "@tanstack/query/infinite-query-property-order": "error",
      "@tanstack/query/mutation-property-order": "error",
      "@tanstack/query/prefer-query-options": "error",
      "vite-plus/prefer-vite-plus-imports": "error",
      ...walls(FRONT_DOOR),
    },
    overrides: [
      ...WALLS_BROADEST_FIRST,
      {
        files: TESTS,
        plugins: ["vitest"],
        rules: {
          /** Tells the rule that `test.prop` is a test too, one that runs with random inputs. */
          "vitest/no-standalone-expect": [
            "error",
            { additionalTestBlockFunctions: ["test.prop"] },
          ],
        },
      },
    ],
  },
  run: {
    cache: true,
  },
});
