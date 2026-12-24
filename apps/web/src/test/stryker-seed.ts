import { fc } from "@fast-check/vitest";

// Property tests have their random seed in their name, and Stryker finds tests by name. Without
// a fixed seed it would skip them all and list the breaks they catch as survivors.
if (process.env.STRYKER_MUTATOR_WORKER !== undefined) {
  fc.configureGlobal({ seed: 1 });
}
