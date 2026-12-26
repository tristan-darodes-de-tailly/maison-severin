import postgres from "postgres";
import { runMigrations } from "@/db/migrate";
import { testDatabaseUrl } from "./test-database";

/** Crée la base de test si besoin, puis applique les migrations. */
export default async function setup(): Promise<void> {
  const url = testDatabaseUrl();
  const name = new URL(url).pathname.slice(1);
  const maintenance = new URL(url);
  maintenance.pathname = "/postgres";

  const sql = postgres(maintenance.href, { max: 1 });
  try {
    const existing = await sql`select 1 from pg_database where datname = ${name}`;
    if (existing.length === 0) await sql`create database ${sql(name)}`;
  } finally {
    await sql.end();
  }
  await runMigrations(url);
}
