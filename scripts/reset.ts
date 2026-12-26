import { sql } from "drizzle-orm";
import { db } from "@/db";
import { runMigrations } from "@/db/migrate";
import { env } from "@/lib/env";
import { seedDemo } from "@/server/demo/seed";

if (!env().DEMO_MODE) {
  throw new Error("La remise à zéro supprime le schéma entier : elle exige DEMO_MODE=true.");
}
await db().execute(sql`drop schema if exists drizzle cascade`);
await db().execute(sql`drop schema public cascade`);
await db().execute(sql`create schema public`);
await runMigrations(env().DATABASE_URL);
const summary = await seedDemo(db());
await db().close();
console.log(`Base recréée : ${summary.customers} clients, ${summary.appointments} rendez-vous.`);
