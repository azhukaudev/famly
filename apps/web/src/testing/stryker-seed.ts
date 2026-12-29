import { fc } from "@fast-check/vitest";

const isStryker = process.env.STRYKER_MUTATOR_WORKER !== undefined;
const SEED_THAT_KEEPS_TEST_NAMES_THE_SAME = 1;

if (isStryker) {
  fc.configureGlobal({ seed: SEED_THAT_KEEPS_TEST_NAMES_THE_SAME });
}
