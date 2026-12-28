/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";

// What both test databases, db.ts and db.workers.ts, do before a statement of the app runs.

/** A Worker on the free plan may run this many statements per request. */
const MAX_BATCH = 50;

let interruption: { match: RegExp; action: () => Promise<void> } | null = null;

/**
 * Runs `action` once, right before the next statement that matches: someone else changing the
 * data between the app's read and its write.
 */
export function beforeStatement<Result>(match: RegExp, action: () => Result) {
  interruption = {
    match,
    action: async () => {
      await action();
    },
  };
}

export function forgetInterruption() {
  interruption = null;
}

const readOnly = new AsyncLocalStorage<true>();

/** Runs `action` and fails any statement in it that changes data. */
export function withoutWrites<Output>(action: () => Output): Output {
  return readOnly.run(true, action);
}

/** Call it with one statement, or with all of a batch, before they run. */
export async function prepareToRun(statements: Array<string>) {
  if (statements.length > MAX_BATCH) {
    throw new Error(`too many statements in one batch: ${statements.length} (max ${MAX_BATCH})`);
  }
  for (const sql of statements) {
    if (readOnly.getStore() && !/^select\b/i.test(sql)) {
      throw new Error(`a GET server function can't change data: ${sql}`);
    }
  }
  // Nobody else can change data during a batch, only before it.
  const match = interruption?.match;
  if (interruption && statements.some((sql) => match?.test(sql))) {
    const { action } = interruption;
    interruption = null;
    await action();
  }
}
