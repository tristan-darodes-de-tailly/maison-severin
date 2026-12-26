import { and, eq, sql } from "drizzle-orm";
import type { Executor } from "@/db";
import { customers, type Customer } from "@/db/schema";

export interface ContactDetails {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
}

/** Personne pour qui l'on réserve. */
export type BookingCustomer =
  | { kind: "existing"; customerId: string }
  /** Client connecté : sa fiche est retrouvée par son compte. */
  | { kind: "account"; userId: string; details: ContactDetails }
  | { kind: "guest"; details: ContactDetails };

/**
 * Retrouve ou crée la fiche. Un visiteur est rapproché d'une fiche existante si
 * le courriel *et* le nom concordent ; une coordonnée déjà enregistrée n'est
 * jamais écrasée, puisque rien ne prouve l'identité du visiteur.
 */
export async function resolveCustomer(
  database: Executor,
  customer: BookingCustomer,
  now: Date,
): Promise<Customer | null> {
  if (customer.kind === "existing") {
    const [found] = await database
      .select()
      .from(customers)
      .where(eq(customers.id, customer.customerId));
    return found ?? null;
  }

  const { details } = customer;
  if (customer.kind === "account") {
    const [created] = await database
      .insert(customers)
      .values({ ...details, userId: customer.userId, createdAt: now })
      .onConflictDoUpdate({
        target: customers.userId,
        // Le titulaire du compte complète sa fiche en réservant.
        set: { phone: sql`coalesce(excluded.phone, ${customers.phone})`, updatedAt: now },
      })
      .returning();
    return created;
  }

  if (details.email) {
    const [match] = await database
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.email, details.email),
          sql`lower(${customers.firstName}) = lower(${details.firstName})`,
          sql`lower(${customers.lastName}) = lower(${details.lastName})`,
        ),
      )
      .orderBy(sql`${customers.userId} is null`, customers.createdAt)
      .limit(1);
    if (match) return match;
  }
  const [created] = await database
    .insert(customers)
    .values({ ...details, createdAt: now })
    .returning();
  return created;
}
