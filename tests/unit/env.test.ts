import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** `env()` garde sa première lecture : chaque test recharge le module. */
async function read(variables: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(variables)) vi.stubEnv(name, value);
  return (await import("@/lib/env")).env();
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", "postgres://rdv:rdv@127.0.0.1/rdv");
  vi.stubEnv("APP_URL", "https://salon.example/");
  vi.stubEnv("DEMO_MODE", undefined);
  vi.stubEnv("CRON_SECRET", undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("configuration", () => {
  it("ferme par défaut le mode démonstration et la remise à zéro", async () => {
    expect(await read({})).toMatchObject({
      APP_URL: "https://salon.example",
      DEMO_MODE: false,
      CRON_SECRET: null,
    });
  });

  it("refuse de démarrer sans adresse publique, dont dépend le cookie de session", async () => {
    await expect(read({ APP_URL: undefined })).rejects.toThrow("APP_URL");
  });

  it("n'accepte http que sur le poste local", async () => {
    await expect(read({ APP_URL: "http://salon.example" })).rejects.toThrow("https");
    vi.resetModules();
    await expect(read({ APP_URL: "http://localhost:3200" })).resolves.toBeDefined();
  });

  it("refuse un secret trop court", async () => {
    await expect(read({ CRON_SECRET: "court" })).rejects.toThrow("CRON_SECRET");
  });
});
