import path from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDatabase } from ".";

export async function runMigrations(url: string): Promise<void> {
  const database = createDatabase(url, { max: 1 });
  try {
    await migrate(database, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  } finally {
    await database.close();
  }
}
