import { sql } from "drizzle-orm";
import { createDatabase, type Database } from "@/db";
import * as schema from "@/db/schema";
import { testDatabaseUrl } from "./test-database";
import { clock } from "./planning";

export function openTestDatabase(): Database {
  return createDatabase(testDatabaseUrl(), { max: 8 });
}

export async function emptyDatabase(database: Database): Promise<void> {
  await database.execute(sql`
    truncate users, sessions, rate_limits, salon_settings, opening_hours, stylists,
      working_hours, time_off, service_categories, services, stylist_services,
      customers, appointments, appointment_lines, emails cascade
  `);
}

/**
 * Salon minimal : Inès (coupe, couleur) et Malo (coupe, barbe), du mardi au
 * samedi, de 9 h à 12 h puis de 13 h à 18 h.
 */
export async function createSalon(database: Database) {
  await emptyDatabase(database);
  await database.insert(schema.salonSettings).values({
    name: "Maison Séverin",
    phone: "0465710017",
    email: "bonjour@maison-severin.example",
    address: "Lyon 1er",
  });
  const weekdays = [2, 3, 4, 5, 6];
  await database.insert(schema.openingHours).values(
    weekdays.map((weekday) => ({ weekday, startMinute: clock("9"), endMinute: clock("19") })),
  );

  const [ines, malo] = await database
    .insert(schema.stylists)
    .values([
      { slug: "ines", firstName: "Inès", lastName: "Morvan", title: "Coloriste", position: 1 },
      { slug: "malo", firstName: "Malo", lastName: "Kerdoncuff", title: "Barbier", position: 2 },
    ])
    .returning();
  await database.insert(schema.workingHours).values(
    [ines, malo].flatMap((stylist) =>
      weekdays.flatMap((weekday) => [
        { stylistId: stylist.id, weekday, startMinute: clock("9"), endMinute: clock("12") },
        { stylistId: stylist.id, weekday, startMinute: clock("13"), endMinute: clock("18") },
      ]),
    ),
  );

  const [category] = await database
    .insert(schema.serviceCategories)
    .values({ slug: "salon", name: "Salon" })
    .returning();
  const [cut, color, beard] = await database
    .insert(schema.services)
    .values([
      { slug: "coupe", name: "Coupe", durationMinutes: 45, bufferMinutes: 5, priceCents: 3200 },
      { slug: "couleur", name: "Couleur", durationMinutes: 90, bufferMinutes: 10, priceCents: 7200 },
      { slug: "barbe", name: "Barbe", durationMinutes: 20, bufferMinutes: 5, priceCents: 1800 },
    ].map((service) => ({ ...service, categoryId: category.id })))
    .returning();
  await database.insert(schema.stylistServices).values([
    { stylistId: ines.id, serviceId: cut.id },
    { stylistId: ines.id, serviceId: color.id },
    { stylistId: malo.id, serviceId: cut.id },
    { stylistId: malo.id, serviceId: beard.id },
  ]);

  return { ines, malo, cut, color, beard };
}

export type TestSalon = Awaited<ReturnType<typeof createSalon>>;
