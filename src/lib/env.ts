import { z } from "zod";

const flag = z
  .enum(["true", "false", ""])
  .default("false")
  .transform((value) => value === "true");

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  APP_URL: z
    .url()
    .default("http://localhost:3200")
    .transform((url) => url.replace(/\/$/, "")),
  DEMO_MODE: flag,
  DEMO_RESET_SECRET: z
    .union([z.literal(""), z.string().min(24)])
    .optional()
    .transform((secret) => secret || null),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Variables d'environnement validées, lues à la première utilisation. */
export function env(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Configuration invalide (voir .env.example)\n${z.prettifyError(result.error)}`);
  }
  cached = result.data;
  return cached;
}
