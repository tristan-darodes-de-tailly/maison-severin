import { existsSync } from "node:fs";

/** Adresse de la base de test. Refuse toute base dont le nom ne finit pas par `_test`. */
export function testDatabaseUrl(): string {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const url =
    process.env.TEST_DATABASE_URL ?? "postgres://rdv:rdv_local_dev@127.0.0.1:54329/rdv_test";
  if (!new URL(url).pathname.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL doit désigner une base dont le nom finit par « _test ».");
  }
  return url;
}
