import { runMigrations } from "@/db/migrate";
import { env } from "@/lib/env";

await runMigrations(env().DATABASE_URL);
console.log("Migrations appliquées.");
