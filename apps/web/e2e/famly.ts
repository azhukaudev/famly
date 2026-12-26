#!/usr/bin/env -S vp node
/// <reference types="node" />
// Runs the built app with its own database and browser, and drives it step by step. Coding agents
// check their work with it: see .claude/skills/verify-famly/SKILL.md.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { inspect, stripVTControlCharacters } from "node:util";

import type { BrowserContextOptions, Page } from "@playwright/test";
import { z } from "zod";

const stateSchema = z.object({
  pid: z.number(),
  url: z.string(),
  build: z.string(),
  startedAt: z.number(),
  evidence: z.string(),
});
const replySchema = z.object({ ok: z.boolean(), text: z.string() });
const stepSchema = z.custom<(...values: Array<unknown>) => Promise<string>>(
  (value) => typeof value === "function",
);
type State = z.infer<typeof stateSchema>;
type Reply = z.infer<typeof replySchema>;

const WEB = path.resolve(import.meta.dirname, "..");
const ROOT = path.resolve(WEB, "../..");
const FEATURES = path.join(ROOT, ".claude/skills/verify-famly/features");
const OUTPUT = path.join(WEB, ".cloudflare/output/v1/workers/default");
const IDLE_MS = 60 * 60 * 1000;
const COMPUTER = { width: 1280, height: 800 };
// With touch, or the styles for fingers stay off.
const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };

const [command = "", run = "", argument] = process.argv.slice(2);
// Short, because a socket's path can't be long.
const scratch = path.join(tmpdir(), "famly-verify", run);
const socketPath = path.join(scratch, "s");
const statePath = path.join(scratch, "state.json");
const logPath = path.join(scratch, "log");

function print(text: string) {
  process.stdout.write(`${text}\n`);
}

/** What a step returned, as text. */
function describe(result: unknown) {
  if (result === undefined) {
    return "";
  }
  return typeof result === "string" ? result : inspect(result, { depth: 6 });
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readState(): State | null {
  return fs.existsSync(statePath)
    ? stateSchema.parse(JSON.parse(fs.readFileSync(statePath, "utf8")))
    : null;
}

/** Whether the process is still the one this run started, and not a later one with its number. */
function isOurs(pid: number) {
  try {
    const line = execFileSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" });
    return line.includes("famly.ts") && line.trim().endsWith(`serve ${run}`);
  } catch {
    return false;
  }
}

/** Changes when the app is built from other code: file names hold a hash of what is in them. */
function buildId() {
  const files = fs.readdirSync(OUTPUT, { recursive: true, encoding: "utf8" }).sort();
  const entry = fs.readFileSync(path.join(OUTPUT, "bundle/index.js"));
  return createHash("sha1").update(files.join("\n")).update(entry).digest("hex").slice(0, 10);
}

/** Code changed after the run started, so the run shows an older app. */
function changedSince(time: number) {
  return ["src", "drizzle", "public"].flatMap((folder) =>
    fs
      .readdirSync(path.join(WEB, folder), { recursive: true, encoding: "utf8" })
      .map((file) => path.join(folder, file))
      .filter((file) => !file.includes(".test."))
      .filter((file) => {
        const stat = fs.statSync(path.join(WEB, file));
        return stat.isFile() && stat.mtimeMs > time;
      }),
  );
}

function ask(task: string, body = ""): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath, method: "POST", path: `/${task}` }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        text += chunk;
      });
      response.on("end", () => resolve(replySchema.parse(JSON.parse(text))));
    });
    request.on("error", reject);
    request.end(body);
  });
}

async function start() {
  const old = readState();
  if (old && isOurs(old.pid)) {
    fail(
      `"${run}" is running already, at ${old.url}. Pick another name, or stop it if it's yours.`,
    );
  }
  const startedAt = Date.now();
  const build = spawnSync("vp", ["run", "web#build"], { cwd: ROOT, encoding: "utf8" });
  if (build.status !== 0) {
    fail(`The app doesn't build.\n${build.stdout}\n${build.stderr}`);
  }

  fs.rmSync(scratch, { recursive: true, force: true });
  fs.mkdirSync(scratch, { recursive: true });
  const stamp = new Date(startedAt).toISOString().slice(0, 19).replaceAll(/[-:]/g, "");
  const evidence = path.join(WEB, "reports/verify", `${run}-${stamp}`);
  fs.mkdirSync(evidence, { recursive: true });

  const log = fs.openSync(logPath, "a");
  const child = spawn(process.execPath, [import.meta.filename, "serve", run], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", log, log],
    env: { ...process.env, FAMLY_EVIDENCE: evidence, FAMLY_STARTED_AT: String(startedAt) },
  });
  child.unref();
  for (let tries = 0; tries < 120 && child.exitCode === null; tries += 1) {
    if (readState()) {
      return doctor();
    }
    await wait(250);
  }
  child.kill();
  fail(`The app didn't start.\n${fs.readFileSync(logPath, "utf8")}`);
}

/** Holds the app, its database and the browser until `stop`. */
async function serve() {
  const evidence = process.env.FAMLY_EVIDENCE ?? fail("Use `start`.");
  // Loaded here, because the other commands don't need them and should answer at once.
  const { chromium } = await import("@playwright/test");
  const { addFamily, startApp } = await import("./app.ts");
  const { day, expect, PASSWORD, pick, prepare, signIn, signUp, stat, visitorHeaders } =
    await import("./fixtures.ts");

  const app = await startApp();
  const browser = await chromium.launch();
  const errors: Array<string> = [];
  const others = new Map<string, Page>();
  const family = { id: "", email: "" };

  async function newPage(options?: BrowserContextOptions) {
    const context = await browser.newContext({
      baseURL: app.url,
      // The server's today is the UTC date, so the browser's has to match.
      timezoneId: "UTC",
      viewport: COMPUTER,
      permissions: ["clipboard-read", "clipboard-write"],
      extraHTTPHeaders: visitorHeaders(app.url),
      ...options,
    });
    context.setDefaultTimeout(5000);
    const created = await context.newPage();
    prepare(created, errors);
    return created;
  }
  const page = await newPage();

  let shots = 0;
  const helpers = {
    page,
    family,
    expect,
    stat,
    pick,
    day,
    signIn,
    PASSWORD,
    id: () => crypto.randomUUID(),
    insert: app.insert,
    /** Reads the database, to check what the app saved. */
    sql: async (query: string, ...values: Array<string | number>) => {
      if (!/^\s*select\b/i.test(query)) {
        throw new Error(
          "sql only reads. Use `insert` to set up a start, and the page for the rest.",
        );
      }
      return (
        await app.db
          .prepare(query)
          .bind(...values)
          .all()
      ).results;
    },
    /** Signs out and becomes a new visitor. */
    signedOut: async () => {
      await Promise.all([...others.values()].map((other) => other.context().close()));
      others.clear();
      await page.context().clearCookies();
      // An earlier step may have made it a phone.
      await page.setViewportSize(COMPUTER);
      await page.context().setExtraHTTPHeaders(visitorHeaders(app.url));
      await page.goto("/sign-in");
    },
    /** Signs in as a new person, alone in a new, empty EUR family. */
    newFamily: async () => {
      await helpers.signedOut();
      const user = await signUp(page.context(), "Test");
      family.id = await addFamily(app, user.id);
      family.email = user.email;
      return family;
    },
    /** Another person's browser, signed out at first. The same name gives the same browser. */
    person: async (name: string) => {
      const known = others.get(name) ?? (await newPage());
      others.set(name, known);
      return known;
    },
    /** The phone of the person who is signed in on `page`. The same phone until they sign out. */
    phone: async () => {
      const storageState = await page.context().storageState();
      const known = others.get("(phone)") ?? (await newPage({ ...PHONE, storageState }));
      others.set("(phone)", known);
      return known;
    },
    /** Saves what the page shows: a picture, and its text as a screen reader gets it. */
    shot: async (name: string, of: Page = page) => {
      shots += 1;
      const file = path.join(evidence, `${String(shots).padStart(2, "0")}-${name}`);
      // From the top, or the bars that stay in place cover the middle of the picture.
      const scrolled = await of.evaluate(() => window.scrollY);
      if (scrolled > 0) {
        await of.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
      await of.screenshot({ path: `${file}.png`, fullPage: true });
      if (scrolled > 0) {
        await of.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), scrolled);
      }
      const text = await of.locator("body").ariaSnapshot();
      fs.writeFileSync(`${file}.aria.txt`, `${await of.title()}\n${of.url()}\n\n${text}\n`);
      return `${file}.png`;
    },
  };

  async function drive(code: string): Promise<Reply> {
    const seen = errors.length;
    let ok = true;
    let text: string;
    try {
      const compiled: unknown = Reflect.construct(async function () {}.constructor, [
        "describe",
        ...Object.keys(helpers),
        `return describe(await (async () => {\n${code}\n})());`,
      ]);
      text = await stepSchema.parse(compiled)(describe, ...Object.values(helpers));
    } catch (error) {
      ok = false;
      const reason = stripVTControlCharacters(
        error instanceof Error ? error.message : String(error),
      );
      const pictures: Array<string> = [];
      for (const open of [page, ...others.values()]) {
        pictures.push(await helpers.shot("failed", open).catch(() => "no picture"));
      }
      text = `FAILED: ${reason}\n${pictures.join("\n")}`;
    }
    if (errors.length > seen) {
      ok = false;
      text += `\nERRORS ON THE PAGE:\n${errors.slice(seen).join("\n")}`;
    }
    const step = `## ${new Date().toISOString()} ${ok ? "ok" : "FAILED"}\n\n\`\`\`js\n${code.trim()}\n\`\`\`\n\n${page.url()}\n\n${text ? `\`\`\`\n${text.trim()}\n\`\`\`\n\n` : ""}`;
    fs.appendFileSync(path.join(evidence, "steps.md"), step);
    return { ok, text: text.trim() };
  }

  async function check(): Promise<Reply> {
    const response = await fetch(new URL("/sign-in", app.url));
    const tables = await helpers.sql(
      "select count(*) as tables from sqlite_master where type = 'table'",
    );
    const text = [
      `page     ${response.status} from ${app.url}/sign-in`,
      `database ${JSON.stringify(tables[0])}`,
      `browser  ${browser.isConnected() ? "at" : "GONE, was at"} ${page.url()}`,
      `family   ${family.id || "none yet"}`,
      `errors   ${errors.length === 0 ? "none" : errors.join("\n         ")}`,
    ].join("\n");
    return { ok: response.ok && browser.isConnected(), text };
  }

  async function stopAll() {
    server.close();
    await browser.close();
    await app.stop();
    fs.rmSync(scratch, { recursive: true, force: true });
    process.exit(0);
  }
  process.on("SIGTERM", () => void stopAll());
  const stopLater = () => setTimeout(() => void stopAll(), IDLE_MS);
  let idle = stopLater();

  let last: Promise<unknown> = Promise.resolve();
  const server = http.createServer((request, response) => {
    clearTimeout(idle);
    idle = stopLater();
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      // One at a time: there is one page.
      last = last.then(async () => {
        const task = request.url === "/run" ? drive(body) : check();
        const reply = await task.catch((error: unknown) => ({ ok: false, text: String(error) }));
        response.end(JSON.stringify(reply));
      });
    });
  });
  server.listen(socketPath, () => {
    const state: State = {
      pid: process.pid,
      url: app.url,
      build: buildId(),
      startedAt: Number(process.env.FAMLY_STARTED_AT),
      evidence,
    };
    fs.writeFileSync(`${statePath}.new`, JSON.stringify(state));
    fs.renameSync(`${statePath}.new`, statePath);
  });
}

/** Only looks: is this run up, ours, on the current code and healthy? */
async function doctor() {
  const state = readState() ?? fail(`"${run}" isn't running. Start it: famly.ts start ${run}`);
  const problems: Array<string> = [];
  const report = [`run      ${run}, process ${state.pid}`];
  if (!isOurs(state.pid)) {
    fail(`"${run}" is gone, but left files behind. Clean up: famly.ts stop ${run}`);
  }
  const reply = await ask("check").catch((error: unknown) => ({ ok: false, text: String(error) }));
  report.push(reply.text);
  if (!reply.ok) {
    problems.push("The app or its browser doesn't answer.");
  }
  if (buildId() !== state.build) {
    problems.push("The app was built again since the start, so pages may miss files.");
  }
  const changed = changedSince(state.startedAt);
  if (changed.length > 0) {
    problems.push(`This run shows older code. Changed since: ${changed.slice(0, 5).join(", ")}`);
  }
  report.push(`evidence ${state.evidence}`);
  print(report.join("\n"));
  if (problems.length > 0) {
    fail(`NOT READY\n${problems.join("\n")}\nStop it and start again.`);
  }
  print("READY");
}

async function drive(code: string) {
  if (!readState()) {
    fail(`"${run}" isn't running. Start it: famly.ts start ${run}`);
  }
  const reply = await ask("run", code);
  if (reply.text) {
    print(reply.text);
  }
  return reply.ok;
}

/** Runs every `js` block of a feature file, in order. */
async function play(feature: string) {
  const file = path.join(FEATURES, `${feature}.md`);
  const text = fs.readFileSync(file, "utf8");
  for (const [, title = "", code = ""] of text.matchAll(
    /^- \*\*(.+?)\*\*(?:(?!^- \*\*)[\s\S])*?```js\n([\s\S]*?)```/gm,
  )) {
    const ok = await drive(code.replaceAll(/^ {2}/gm, ""));
    print(`${ok ? "ok    " : "FAILED"} ${title}`);
    if (!ok) {
      process.exit(1);
    }
  }
}

async function stop() {
  const state = readState();
  if (!state) {
    fail(`"${run}" isn't running.`);
  }
  if (isOurs(state.pid)) {
    process.kill(state.pid, "SIGTERM");
    for (let tries = 0; tries < 60 && isOurs(state.pid); tries += 1) {
      await wait(250);
    }
    if (isOurs(state.pid)) {
      fail(`Process ${state.pid} doesn't stop. Its log: ${logPath}`);
    }
  }
  fs.rmSync(scratch, { recursive: true, force: true });
  print(`Stopped. Evidence: ${state.evidence}`);
}

if (!/^[a-z0-9-]{1,30}$/.test(run)) {
  fail("Usage: famly.ts start|doctor|run|play|stop <run name, like bills-1>");
}
switch (command) {
  case "start":
    await start();
    break;
  case "serve":
    await serve();
    break;
  case "doctor":
    await doctor();
    break;
  case "run":
    process.exitCode = (await drive(argument ?? fs.readFileSync(0, "utf8"))) ? 0 : 1;
    break;
  case "play":
    await play(argument ?? fail("Which feature? See features/README.md."));
    break;
  case "stop":
    await stop();
    break;
  default:
    fail(`No command "${command}".`);
}
