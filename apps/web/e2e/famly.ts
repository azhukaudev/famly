#!/usr/bin/env -S vp node
/// <reference types="node" />
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { json, text as readText } from "node:stream/consumers";
import { setInterval as every, setTimeout as wait } from "node:timers/promises";
import { inspect, stripVTControlCharacters } from "node:util";

import type { Page } from "@playwright/test";
import { z } from "zod";

import { ignoreError } from "../src/lib/errors.ts";
import { SERVER_TIME_ZONE } from "./server-time-zone.ts";

const stateSchema = z.object({
  pid: z.number(),
  url: z.string(),
  build: z.string(),
  startedAt: z.number(),
  evidence: z.string(),
});

const replySchema = z.object({ ok: z.boolean(), text: z.string() });

type Step = (...values: unknown[]) => Promise<string>;

const isStep = (value: unknown): value is Step => typeof value === "function";

const stepSchema = z.custom<Step>(isStep);

const resultSchema = z.union([
  z.undefined().transform(() => ""),
  z.string(),
  z.unknown().transform((value) => inspect(value, { depth: 6 })),
]);

type State = z.infer<typeof stateSchema>;

const WEB = path.resolve(import.meta.dirname, "..");
const ROOT = path.resolve(WEB, "../..");
const FEATURES = path.join(ROOT, ".claude/skills/verify-famly/features");
const OUTPUT = path.join(WEB, ".cloudflare/output/v1/workers/default");
const IDLE_MS = 60 * 60 * 1000;
const START_MS = 30_000;
const STOP_MS = 15_000;
const COMPUTER = { width: 1280, height: 800 };

const [command = "", run = "", argument] = process.argv.slice(2);

const shortFolder = path.join(tmpdir(), "famly-verify", run);
const socketPath = path.join(shortFolder, "s");
const statePath = path.join(shortFolder, "state.json");
const logPath = path.join(shortFolder, "log");

const print = (text: string) => {
  process.stdout.write(`${text}\n`);
};

const AsyncFunction = (async () => {
  await wait(0);
}).constructor;

const block = (language: string, content: string) =>
  `\`\`\`${language}\n${content.trim()}\n\`\`\``;

const fail: (message: string) => never = (message) => {
  console.error(message);
  process.exit(1);
};

const withBarsAtTheTop = async (page: Page, act: () => Promise<void>) => {
  const scrollTo = async (position: number) => {
    await page.evaluate((top) => {
      window.scrollTo({ top, behavior: "instant" });
    }, position);
  };

  const scrolled = await page.evaluate(() => window.scrollY);

  if (scrolled === 0) {
    await act();

    return;
  }

  await scrollTo(0);
  await act();
  await scrollTo(scrolled);
};

const failedReply = (cause: unknown) => ({
  ok: false,
  text: String(cause),
});

const readState = () =>
  fs.existsSync(statePath)
    ? stateSchema.parse(JSON.parse(fs.readFileSync(statePath, "utf-8")))
    : null;

const isOurs = (pid: number) => {
  try {
    const line = execFileSync(
      "/bin/ps",
      ["-o", "command=", "-p", String(pid)],
      {
        encoding: "utf-8",
      }
    );

    return line.includes("famly.ts") && line.trim().endsWith(`serve ${run}`);
  } catch {
    return false;
  }
};

const buildId = () => {
  const files = fs
    .readdirSync(OUTPUT, { recursive: true, encoding: "utf-8" })
    .toSorted();

  const entry = fs.readFileSync(path.join(OUTPUT, "bundle/index.js"));

  return createHash("sha1")
    .update(files.join("\n"))
    .update(entry)
    .digest("hex")
    .slice(0, 10);
};

const changedSince = (time: number) =>
  ["src", "drizzle", "public"].flatMap((folder) =>
    fs
      .readdirSync(path.join(WEB, folder), {
        recursive: true,
        encoding: "utf-8",
      })
      .map((file) => path.join(folder, file))
      .filter((file) => !file.includes(".test."))
      .filter((file) => {
        const stat = fs.statSync(path.join(WEB, file));

        return stat.isFile() && stat.mtimeMs > time;
      })
  );

const ask = async (task: string, body = "") => {
  const request = http.request({
    socketPath,
    method: "POST",
    path: `/${task}`,
  });

  const answered = once(request, "response");
  request.end(body);

  const [response] = z
    .tuple([z.instanceof(http.IncomingMessage)])
    .parse(await answered);

  return replySchema.parse(await json(response));
};

const start = async () => {
  const old = readState();

  if (old && isOurs(old.pid)) {
    fail(
      `"${run}" is running already, at ${old.url}. Pick another name, or stop it if it's yours.`
    );
  }

  const startedAt = Date.now();

  const build = spawnSync(
    path.join(ROOT, "node_modules/.bin/vp"),
    ["run", "web#build"],
    {
      cwd: ROOT,
      encoding: "utf-8",
    }
  );

  if (build.status !== 0) {
    fail(`The app doesn't build.\n${build.stdout}\n${build.stderr}`);
  }

  fs.rmSync(shortFolder, { recursive: true, force: true });
  fs.mkdirSync(shortFolder, { recursive: true });

  const stamp = new Date(startedAt)
    .toISOString()
    .slice(0, 19)
    .replaceAll(/[-:]/gu, "");

  const evidence = path.join(WEB, "reports/verify", `${run}-${stamp}`);
  fs.mkdirSync(evidence, { recursive: true });

  const log = fs.openSync(logPath, "a");

  const child = spawn(process.execPath, [import.meta.filename, "serve", run], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", log, log],
    env: {
      ...process.env,
      FAMLY_EVIDENCE: evidence,
      FAMLY_STARTED_AT: String(startedAt),
    },
  });

  child.unref();

  const giveUpAt = Date.now() + START_MS;

  for await (const _ of every(250)) {
    if (readState()) {
      await doctor();

      return;
    }

    if (child.exitCode !== null || Date.now() > giveUpAt) {
      break;
    }
  }

  child.kill();
  fail(`The app didn't start.\n${fs.readFileSync(logPath, "utf-8")}`);
};

const serve = async () => {
  const evidence = process.env.FAMLY_EVIDENCE ?? fail("Use `start`.");
  const { chromium } = await import("@playwright/test");
  const { addHousehold, startApp } = await import("./app.ts");

  const {
    day,
    expect,
    PASSWORD,
    pick,
    prepare,
    signIn,
    signUp,
    stat,
    visitorHeaders,
  } = await import("./app.fixture.ts");

  const app = await startApp();
  const browser = await chromium.launch();
  const errors: string[] = [];
  const others = new Map<string, Page>();
  const household = { id: "", email: "" };

  const newPage = async () => {
    const context = await browser.newContext({
      baseURL: app.url,
      timezoneId: SERVER_TIME_ZONE,
      viewport: COMPUTER,
      permissions: ["clipboard-read", "clipboard-write"],
      extraHTTPHeaders: visitorHeaders(app.url),
    });

    context.setDefaultTimeout(5000);
    const created = await context.newPage();
    prepare(created, errors);

    return created;
  };

  const page = await newPage();

  let shots = 0;

  const helpers = {
    page,
    household,
    expect,
    stat,
    pick,
    day,
    signIn,
    PASSWORD,
    id: () => crypto.randomUUID(),
    insert: app.insert,
    sql: async (query: string, ...values: (string | number)[]) => {
      if (!/^\s*select\b/iu.test(query)) {
        throw new Error(
          "sql only reads. Use `insert` to set up a start, and the page for the rest."
        );
      }

      const { results } = await app.db
        .prepare(query)
        .bind(...values)
        .all();

      return results;
    },
    signedOut: async () => {
      await Promise.all(
        [...others.values()].map(async (other) => {
          await other.context().close();
        })
      );
      others.clear();
      await page.context().clearCookies();
      await page.setViewportSize(COMPUTER);
      await page.context().setExtraHTTPHeaders(visitorHeaders(app.url));
      await page.goto("/sign-in");
    },
    newHousehold: async () => {
      await helpers.signedOut();
      const user = await signUp(page.context(), "Test");
      household.id = await addHousehold(app, user.id);
      household.email = user.email;

      return household;
    },
    person: async (name: string) => {
      const known = others.get(name) ?? (await newPage());
      others.set(name, known);

      return known;
    },
    shot: async (name: string, of: Page = page) => {
      shots += 1;

      const file = path.join(
        evidence,
        `${String(shots).padStart(2, "0")}-${name}`
      );

      await withBarsAtTheTop(of, async () => {
        await of.screenshot({ path: `${file}.png`, fullPage: true });
      });

      const text = await of.locator("body").ariaSnapshot();
      fs.writeFileSync(
        `${file}.aria.txt`,
        `${await of.title()}\n${of.url()}\n\n${text}\n`
      );

      return `${file}.png`;
    },
  };

  const drive = async (code: string) => {
    const seen = errors.length;
    let ok = true;
    let text: string;

    try {
      const compiled: unknown = Reflect.construct(AsyncFunction, [
        "resultSchema",
        ...Object.keys(helpers),
        `return resultSchema.parse(await (async () => {\n${code}\n})());`,
      ]);

      text = await stepSchema.parse(compiled)(
        resultSchema,
        ...Object.values(helpers)
      );
    } catch (error) {
      ok = false;

      const reason = stripVTControlCharacters(
        error instanceof Error ? error.message : String(error)
      );

      const pictures = await Promise.all(
        [page, ...others.values()].map(
          async (open) =>
            await helpers.shot("failed", open).catch(() => "no picture")
        )
      );

      text = `FAILED: ${reason}\n${pictures.join("\n")}`;
    }

    if (errors.length > seen) {
      ok = false;
      text += `\nERRORS ON THE PAGE:\n${errors.slice(seen).join("\n")}`;
    }

    const addresses = [page, ...others.values()]
      .map((open) => open.url())
      .join("\n");

    const step = [
      `## ${new Date().toISOString()} ${ok ? "ok" : "FAILED"}`,
      block("js", code),
      addresses,
      ...(text === "" ? [] : [block("", text)]),
    ].join("\n\n");

    fs.appendFileSync(path.join(evidence, "steps.md"), `${step}\n\n`);

    return { ok, text: text.trim() };
  };

  const check = async () => {
    const response = await fetch(new URL("/sign-in", app.url));

    const tables = await helpers.sql(
      "select count(*) as tables from sqlite_master where type = 'table'"
    );

    const text = [
      `page     ${response.status} from ${app.url}/sign-in`,
      `database ${JSON.stringify(tables[0])}`,
      `browser  ${browser.isConnected() ? "at" : "GONE, was at"} ${page.url()}`,
      `household   ${household.id || "none yet"}`,
      `errors   ${errors.length === 0 ? "none" : errors.join("\n         ")}`,
    ].join("\n");

    return { ok: response.ok && browser.isConnected(), text };
  };

  const stopAll = async () => {
    server.close();
    await browser.close();
    await app.stop();
    fs.rmSync(shortFolder, { recursive: true, force: true });
    process.exit(0);
  };

  const stopNow = () => {
    void stopAll();
  };

  process.on("SIGTERM", stopNow);
  const stopLater = () => setTimeout(stopNow, IDLE_MS);
  let idle = stopLater();

  let last: Promise<unknown> = Promise.resolve();

  const answer = async (
    request: http.IncomingMessage,
    response: http.ServerResponse,
    before: Promise<unknown>
  ) => {
    const body = await readText(request);
    await before;
    const task = request.url === "/run" ? drive(body) : check();
    response.end(JSON.stringify(await task.catch(failedReply)));
  };

  const server = http.createServer((request, response) => {
    clearTimeout(idle);
    idle = stopLater();
    last = answer(request, response, last).catch(ignoreError);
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
};

const doctor = async () => {
  const state =
    readState() ??
    fail(`"${run}" isn't running. Start it: famly.ts start ${run}`);

  const problems: string[] = [];
  const report = [`run      ${run}, process ${state.pid}`];

  if (!isOurs(state.pid)) {
    fail(
      `"${run}" is gone, but left files behind. Clean up: famly.ts stop ${run}`
    );
  }

  const reply = await ask("check").catch(failedReply);

  report.push(reply.text);

  if (!reply.ok) {
    problems.push("The app or its browser doesn't answer.");
  }

  if (buildId() !== state.build) {
    problems.push(
      "The app was built again since the start, so pages may miss files."
    );
  }

  const changed = changedSince(state.startedAt);

  if (changed.length > 0) {
    problems.push(
      `This run shows older code. Changed since: ${changed.slice(0, 5).join(", ")}`
    );
  }

  report.push(`evidence ${state.evidence}`);
  print(report.join("\n"));

  if (problems.length > 0) {
    fail(`NOT READY\n${problems.join("\n")}\nStop it and start again.`);
  }

  print("READY");
};

const drive = async (code: string) => {
  if (!readState()) {
    fail(`"${run}" isn't running. Start it: famly.ts start ${run}`);
  }

  const reply = await ask("run", code);

  if (reply.text) {
    print(reply.text);
  }

  return reply.ok;
};

const play = async (feature: string) => {
  const file = path.join(FEATURES, `${feature}.md`);
  const text = fs.readFileSync(file, "utf-8");

  const items = text.split(/^- \*\*/mu).slice(1);

  await Array.fromAsync(items, async (item) => {
    const [title = ""] = item.split("**", 1);
    const [, code] = item.split(/```js\n|```/u, 2);

    if (code === undefined) {
      return;
    }

    const ok = await drive(code.replaceAll(/^ {2}/gmu, ""));
    print(`${ok ? "ok    " : "FAILED"} ${title}`);

    if (!ok) {
      process.exit(1);
    }
  });
};

const stop = async () => {
  const state = readState();

  if (!state) {
    fail(`"${run}" isn't running.`);
  }

  if (isOurs(state.pid)) {
    process.kill(state.pid, "SIGTERM");

    const giveUpAt = Date.now() + STOP_MS;

    for await (const _ of every(250)) {
      if (!isOurs(state.pid) || Date.now() > giveUpAt) {
        break;
      }
    }

    if (isOurs(state.pid)) {
      fail(`Process ${state.pid} doesn't stop. Its log: ${logPath}`);
    }
  }

  fs.rmSync(shortFolder, { recursive: true, force: true });
  print(`Stopped. Evidence: ${state.evidence}`);
};

if (!/^[a-z0-9-]{1,30}$/u.test(run)) {
  fail("Usage: famly.ts start|doctor|run|play|stop <run name, like bills-1>");
}

switch (command) {
  case "start": {
    await start();
    break;
  }

  case "serve": {
    await serve();
    break;
  }

  case "doctor": {
    await doctor();
    break;
  }

  case "run": {
    process.exitCode = (await drive(argument ?? fs.readFileSync(0, "utf-8")))
      ? 0
      : 1;
    break;
  }

  case "play": {
    await play(argument ?? fail("Which feature? See features/README.md."));
    break;
  }

  case "stop": {
    await stop();
    break;
  }

  default: {
    fail(`No command "${command}".`);
  }
}
