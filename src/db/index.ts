import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

export function createDatabase(url: string, options: { max?: number } = {}) {
  // `prepare: false` : compatible avec les poolers en mode transaction
  // (Neon, Supabase), au prix d'un gain négligeable à cette échelle.
  const client = postgres(url, { max: options.max ?? 10, prepare: false, onnotice: () => {} });
  return Object.assign(drizzle(client, { schema }), { close: () => client.end({ timeout: 5 }) });
}

export type Database = ReturnType<typeof createDatabase>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Ce qu'une lecture accepte : la base, ou une transaction en cours. */
export type Executor = Database | Transaction;

// En développement, le rechargement à chaud réévalue ce module : la connexion
// est gardée sur `globalThis` pour ne pas en ouvrir une nouvelle à chaque fois.
const store = globalThis as typeof globalThis & { __database?: Database };

export function db(): Database {
  store.__database ??= createDatabase(env().DATABASE_URL);
  return store.__database;
}
