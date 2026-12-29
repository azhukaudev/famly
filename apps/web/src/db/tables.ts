import * as authTables from "./auth-schema.ts";
import * as appTables from "./schema.ts";

export const schema = { ...authTables, ...appTables };
