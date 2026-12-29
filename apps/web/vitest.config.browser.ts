import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

/**
 * Component tests (*.browser.test.tsx) run in real Chromium: real layout, focus, scrolling and CSS.
 * The plugins are the app's own from vite.config.ts, without the server ones.
 */
export default defineConfig({
  plugins: [
    tailwindcss(),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  test: {
    name: "browser",
    include: ["src/**/*.browser.test.tsx"],
    setupFiles: ["src/testing/browser-setup.ts"],
    expect: { poll: { timeout: 3000 } },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({ actionTimeout: 3000 }),
      instances: [{ browser: "chromium" }],
      viewport: { width: 1280, height: 800 },
    },
  },
});
