/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";

const MAX_BATCH = 50;

let interruption: { match: RegExp; action: () => Promise<void> } | null = null;

/**
 * Runs `action` once, right before the next statement that matches: someone else changing the
 * data between the app's read and its write.
 */
export const beforeStatement = (match: RegExp, action: () => Promise<void>) => {
  interruption = { match, action };
};

export const forgetInterruption = () => {
  interruption = null;
};

/** Whether a migration file comes before `stop`. All do when there is no `stop`. */
export const isBefore = (name: string, stop?: string) =>
  stop === undefined || name < stop;

const readOnly = new AsyncLocalStorage<true>();

/** Runs `action` and fails any statement in it that changes data. */
export const withoutWrites = <Output>(action: () => Output) =>
  readOnly.run(true, action);

/** Call it with one statement, or with all of a batch, before they run. */
export const prepareToRun = async (statements: string[]) => {
  if (statements.length > MAX_BATCH) {
    throw new Error(
      `too many statements in one batch: ${statements.length} (max ${MAX_BATCH})`
    );
  }

  for (const sql of statements) {
    if (readOnly.getStore() && !/^select\b/iu.test(sql)) {
      throw new Error(`a GET server function can't change data: ${sql}`);
    }
  }

  const match = interruption?.match;

  if (interruption && statements.some((sql) => match?.test(sql) === true)) {
    const { action } = interruption;
    interruption = null;
    await action();
  }
};
