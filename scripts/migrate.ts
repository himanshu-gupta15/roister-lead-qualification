import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const sql = readFileSync(join(__dirname, "..", "db", "schema.sql"), "utf8");
  await client.query(sql);
  await client.end();
  console.log("Schema is up to date.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
