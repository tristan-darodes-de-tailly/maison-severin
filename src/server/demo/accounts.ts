/** Comptes de démonstration. Mot de passe public : ces données sont fictives. */
export const DEMO_PASSWORD = "maison-severin";

export const DEMO_ACCOUNTS = {
  owner: "severin@maison-severin.example",
  staff: "malo@maison-severin.example",
  client: "camille.vasseur@courriel.example",
} as const;

export type DemoProfile = keyof typeof DEMO_ACCOUNTS;
