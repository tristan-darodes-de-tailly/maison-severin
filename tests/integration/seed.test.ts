import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { DAY, toLocal } from "@/lib/time";
import { seedDemo } from "@/server/demo/seed";
import { openTestDatabase } from "../support/salon";

const database = openTestDatabase();
afterAll(() => database.close());

const snapshot = () =>
  database
    .select({
      reference: schema.appointments.reference,
      customerId: schema.appointments.customerId,
      startsAt: schema.appointments.startsAt,
      status: schema.appointments.status,
    })
    .from(schema.appointments)
    .orderBy(schema.appointments.reference);

describe("peuplement", () => {
  // Un jour ouvert, un dimanche, et les semaines des deux changements d'heure.
  it.each([
    "2027-01-12T13:20:00Z",
    "2026-12-27T08:00:00Z",
    "2027-04-02T09:00:00Z",
    "2027-10-31T10:00:00Z",
  ])("produit des données cohérentes au %s", async (moment) => {
    const now = new Date(moment);
    const summary = await seedDemo(database, now);
    expect(summary.customers).toBe(460);
    expect(summary.upcoming).toBeGreaterThan(50);

    const appointments = await database.select().from(schema.appointments);
    for (const appointment of appointments) {
      const { startsAt, endsAt, createdAt, cancelledAt, status } = appointment;
      expect(createdAt < now && createdAt < startsAt).toBe(true);
      expect(startsAt.getTime()).toBeGreaterThan(now.getTime() - 62 * DAY);
      expect(startsAt.getTime()).toBeLessThan(now.getTime() + 16 * DAY);
      if (status === "completed" || status === "no_show") expect(endsAt <= now).toBe(true);
      if (status === "confirmed") expect(endsAt > now).toBe(true);
      if (cancelledAt) expect(cancelledAt >= createdAt && cancelledAt <= now).toBe(true);
      expect(toLocal(startsAt).minutes % 15).toBe(0);
    }

    const [{ overlapping }] = await database.execute<{ overlapping: number }>(sql`
      select count(*)::int as overlapping
      from appointments a join appointments b
        on a.stylist_id = b.stylist_id and a.id < b.id
       and a.status <> 'cancelled' and b.status <> 'cancelled'
       and tstzrange(a.starts_at, a.blocked_until) && tstzrange(b.starts_at, b.blocked_until)
    `);
    expect(overlapping).toBe(0);

    const [{ absent }] = await database.execute<{ absent: number }>(sql`
      select count(*)::int as absent
      from appointments a join time_off t
        on (t.stylist_id is null or t.stylist_id = a.stylist_id)
       and tstzrange(a.starts_at, a.blocked_until) && tstzrange(t.starts_at, t.ends_at)
    `);
    expect(absent).toBe(0);
  });

  it("donne deux fois le même résultat", async () => {
    const now = new Date("2027-01-12T13:20:00Z");
    await seedDemo(database, now);
    const first = await snapshot();
    await seedDemo(database, now);
    expect(await snapshot()).toEqual(first);
  });
});
