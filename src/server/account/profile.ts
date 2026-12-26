import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { getCurrentUser } from "../auth/session";

export interface BookingAccount {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
}

/** Coordonnées du client connecté, ou `null` pour un visiteur ou l'équipe. */
export async function getBookingAccount(): Promise<BookingAccount | null> {
  const user = await getCurrentUser();
  if (user?.role !== "client") return null;
  const [customer] = await db()
    .select({ phone: customers.phone })
    .from(customers)
    .where(eq(customers.userId, user.id));
  const { firstName, lastName, email } = user;
  return { firstName, lastName, email, phone: customer?.phone ?? null };
}
