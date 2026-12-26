/** Codes d'erreur PostgreSQL traités par l'application. */
export const PG = {
  uniqueViolation: "23505",
  exclusionViolation: "23P01",
  deadlockDetected: "40P01",
} as const;

interface PostgresErrorFields {
  code: string;
  constraint?: string;
}

/** Retrouve l'erreur PostgreSQL d'origine, que Drizzle enveloppe dans `cause`. */
export function postgresError(error: unknown): PostgresErrorFields | null {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string" && /^[0-9A-Z]{5}$/.test(current.code)) {
      const constraint = "constraint_name" in current ? String(current.constraint_name) : undefined;
      return { code: current.code, constraint };
    }
  }
  return null;
}
