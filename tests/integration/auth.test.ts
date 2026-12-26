import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { MINUTE } from "@/lib/time";
import { authenticate, registerClient } from "@/server/auth/accounts";
import {
  createSession,
  deleteSession,
  findSessionUser,
  SESSION_DURATION,
} from "@/server/auth/sessions";
import { consumeRateLimit } from "@/server/security/rate-limit";
import { emptyDatabase, openTestDatabase } from "../support/salon";

const database = openTestDatabase();
beforeEach(() => emptyDatabase(database));
afterAll(() => database.close());

const NOW = new Date("2027-01-12T09:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);

const account = {
  firstName: "Jeanne",
  lastName: "Fabre",
  email: "jeanne@courriel.example",
  phone: null,
  password: "une phrase de passe",
  address: "203.0.113.7",
};
const register = () => registerClient(database, account, NOW);
const login = (overrides: Partial<typeof account> = {}, now = NOW) =>
  authenticate(database, { ...account, ...overrides }, now);

describe("comptes", () => {
  it("crée un compte client, jamais un compte salon", async () => {
    expect(await register()).toMatchObject({ ok: true, role: "client" });
    const [user] = await database.select().from(schema.users);
    expect(user.passwordHash).not.toContain(account.password);
    expect(await database.select().from(schema.customers)).toHaveLength(1);
  });

  it("refuse une adresse déjà prise sans créer de fiche en double", async () => {
    await register();
    expect(await register()).toEqual({ ok: false, reason: "email_taken" });
    expect(await database.select().from(schema.customers)).toHaveLength(1);
  });

  it("ne rattache pas la fiche d'un visiteur qui a la même adresse", async () => {
    const [guest] = await database
      .insert(schema.customers)
      .values({ firstName: "Jeanne", lastName: "Fabre", email: account.email })
      .returning();
    await register();
    const rows = await database.select().from(schema.customers);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === guest.id)?.userId).toBeNull();
  });
});

describe("connexion", () => {
  beforeEach(register);

  it("accepte le bon mot de passe et répond pareil aux deux erreurs", async () => {
    expect(await login()).toMatchObject({ ok: true });
    const refused = { ok: false, reason: "invalid_credentials" };
    expect(await login({ password: "mauvais mot de passe" })).toEqual(refused);
    expect(await login({ email: "personne@courriel.example" })).toEqual(refused);
  });

  it("bloque après cinq échecs, même avec le bon mot de passe, puis se rouvre", async () => {
    for (let attempt = 0; attempt < 5; attempt++) await login({ password: "faux" });
    expect(await login({}, later(5))).toEqual({
      ok: false,
      reason: "rate_limited",
      retryAfterMinutes: 10,
    });
    expect(await login({}, later(16))).toMatchObject({ ok: true });
  });

  it("ne bloque pas le même compte depuis une autre adresse", async () => {
    for (let attempt = 0; attempt < 6; attempt++) await login({ password: "faux" });
    expect(await login({ address: "198.51.100.4" })).toMatchObject({ ok: true });
  });

  it("remet le compteur à zéro après une réussite", async () => {
    for (let round = 0; round < 3; round++) {
      for (let attempt = 0; attempt < 4; attempt++) await login({ password: "faux" });
      expect(await login()).toMatchObject({ ok: true });
    }
  });
});

describe("limitation de débit", () => {
  it("compte juste sous des appels parallèles", async () => {
    const rule = { name: "essai", limit: 5, windowMinutes: 10 };
    const results = await Promise.all(
      Array.from({ length: 20 }, () => consumeRateLimit(database, rule, "adresse", NOW)),
    );
    expect(results.filter((result) => result.allowed)).toHaveLength(5);
  });

  it("ne garde aucune adresse en clair", async () => {
    await consumeRateLimit(database, { name: "x", limit: 1, windowMinutes: 1 }, "203.0.113.7", NOW);
    const [row] = await database.select().from(schema.rateLimits);
    expect(row.key).not.toContain("203.0.113.7");
  });
});

describe("sessions", () => {
  it("retrouve l'utilisateur, expire et se révoque", async () => {
    const result = await register();
    if (!result.ok) throw new Error("inscription refusée");
    const { token, expiresAt } = await createSession(database, result.userId, NOW);
    expect(expiresAt.getTime() - NOW.getTime()).toBe(SESSION_DURATION);

    expect(await findSessionUser(database, token, NOW)).toMatchObject({
      role: "client",
      firstName: "Jeanne",
      stylistId: null,
    });
    expect(await findSessionUser(database, token, expiresAt)).toBeNull();
    expect(await findSessionUser(database, `${token}x`, NOW)).toBeNull();

    const [stored] = await database.select().from(schema.sessions);
    expect(stored.id).not.toBe(token);

    await deleteSession(database, token);
    expect(await findSessionUser(database, token, NOW)).toBeNull();
  });
});
