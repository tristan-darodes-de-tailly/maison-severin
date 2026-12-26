/** Prépare la base de test, construit l'application et la sert sur le port 3201. */
import { spawn, type ChildProcess } from "node:child_process";
import { createDatabase } from "@/db";
import { seedDemo } from "@/server/demo/seed";
import prepareDatabase from "../support/global-setup";
import { testDatabaseUrl } from "../support/test-database";

const environment = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl(),
  APP_URL: "http://localhost:3201",
  DEMO_MODE: "true",
  NEXT_DIST_DIR: ".next/e2e",
  NODE_ENV: "production" as const,
};

await prepareDatabase();
const database = createDatabase(environment.DATABASE_URL);
await seedDemo(database);
await database.close();

let running: ChildProcess | undefined;
const next = (...parameters: string[]) => {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...parameters], {
    env: environment,
    stdio: "inherit",
  });
  running = child;
  return new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? 1)));
};
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => running?.kill(signal));

const built = await next("build");
process.exitCode = built === 0 ? await next("start", "--port", "3201") : built;
