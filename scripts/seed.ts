import { db } from "@/db";
import { env } from "@/lib/env";
import { seedDemo } from "@/server/demo/seed";

if (!env().DEMO_MODE) {
  throw new Error("Le peuplement efface toutes les données : il exige DEMO_MODE=true.");
}
const summary = await seedDemo(db());
await db().close();
console.log(
  `${summary.customers} clients, ${summary.appointments} rendez-vous dont ${summary.upcoming} à venir, ${summary.emails} courriels.`,
);
