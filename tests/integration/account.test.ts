import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { changeCredentials, updateIdentity } from "@/server/account/service";
import { authenticate, registerClient } from "@/server/auth/accounts";
import { createSession, findSessionUser } from "@/server/auth/sessions";
import { emptyDatabase, openTestDatabase } from "../support/salon";

const database = openTestDatabase();
beforeEach(() => emptyDatabase(database));
afterAll(() => database.close());

const NOW = new Date("2027-01-12T09:00:00Z");
const ADDRESS = "203.0.113.7";
const PASSWORD = "une phrase de passe";

async function register(email: string) {
  const result = await registerClient(
    database,
    { firstName: "Jeanne", lastName: "Fabre", email, phone: null, password: PASSWORD, address: ADDRESS },
    NOW,
  );
  if (!result.ok) throw new Error(result.reason);
  const { token } = await createSession(database, result.userId, NOW);
  return { userId: result.userId, sessionToken: token };
}

describe("réglages du compte client", () => {
  it("met à jour la fiche de la personne, et elle seule", async () => {
    const { userId } = await register("jeanne@courriel.example");
    await register("autre@courriel.example");
    await updateIdentity(database, userId, { firstName: "Jeanne", lastName: "Roy", phone: "0639980011" });
    const names = (await database.select().from(schema.customers)).map((row) => row.lastName);
    expect(names.sort()).toEqual(["Fabre", "Roy"]);
  });

  it("change le mot de passe et déconnecte les autres appareils", async () => {
    const mine = await register("jeanne@courriel.example");
    const { token: elsewhere } = await createSession(database, mine.userId, NOW);
    const change = { password: "une autre phrase" };
    expect(
      await changeCredentials(database, { ...mine, currentPassword: PASSWORD, change }, NOW),
    ).toEqual({ ok: true });

    expect(await findSessionUser(database, mine.sessionToken, NOW)).not.toBeNull();
    expect(await findSessionUser(database, elsewhere, NOW)).toBeNull();
    const login = { email: "jeanne@courriel.example", address: ADDRESS };
    expect(await authenticate(database, { ...login, password: PASSWORD }, NOW)).toMatchObject({ ok: false });
    expect(await authenticate(database, { ...login, ...change }, NOW)).toMatchObject({ ok: true });
  });

  it("change le courriel du compte et de la fiche, sauf s'il est déjà pris", async () => {
    const mine = await register("jeanne@courriel.example");
    await register("prise@courriel.example");
    const to = (email: string) =>
      changeCredentials(database, { ...mine, currentPassword: PASSWORD, change: { email } }, NOW);
    expect(await to("prise@courriel.example")).toEqual({ ok: false, reason: "email_taken" });
    expect(await to("nouvelle@courriel.example")).toEqual({ ok: true });
    const emails = (await database.select().from(schema.customers)).map((row) => row.email);
    expect(emails.sort()).toEqual(["nouvelle@courriel.example", "prise@courriel.example"]);
  });

  it("exige le mot de passe actuel et bloque après cinq essais", async () => {
    const mine = await register("jeanne@courriel.example");
    const attempt = (currentPassword: string) =>
      changeCredentials(database, { ...mine, currentPassword, change: { password: "une autre phrase" } }, NOW);
    for (let index = 0; index < 5; index++) {
      expect(await attempt("mauvais")).toEqual({ ok: false, reason: "wrong_password" });
    }
    expect(await attempt(PASSWORD)).toMatchObject({ ok: false, reason: "rate_limited" });
  });
});
