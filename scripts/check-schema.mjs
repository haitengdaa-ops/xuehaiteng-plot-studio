import { readFile } from "node:fs/promises";

const sql = (await readFile("migrations/001_accounts.sql", "utf8")).trim();
const source = await readFile("src/server/schemaSql.ts", "utf8");
if (!source.includes(sql)) {
  console.error("schema SQL in src/server/schemaSql.ts does not match migrations/001_accounts.sql");
  process.exit(1);
}
console.log("schema: embedded SQL matches migrations/001_accounts.sql");
