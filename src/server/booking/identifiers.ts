import { randomBytes, randomInt } from "node:crypto";

/** Sans 0, 1, I, L ni O, qui se confondent à l'oral ou à l'écrit. */
export const REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const REFERENCE_LENGTH = 6;

export function createReference(pick: (max: number) => number = randomInt): string {
  const code = Array.from(
    { length: REFERENCE_LENGTH },
    () => REFERENCE_ALPHABET[pick(REFERENCE_ALPHABET.length)],
  );
  return `MS-${code.join("")}`;
}

/** 256 bits d'aléa : le lien personnel ne se devine pas. */
export function createManageToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Écarte sans requête un jeton qui n'a pas la bonne forme. */
export function isManageToken(token: string): boolean {
  return /^[\w-]{43}$/.test(token);
}
