import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth-routes";
import { formatDuration, formatMinuteOfDay, formatPhone, formatPrice, formatTime } from "@/lib/format";
import { groupBy } from "@/lib/group-by";
import { emailAddress, fieldErrors, customerDetails, personName, phoneNumber } from "@/lib/validation";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createManageToken, createReference } from "@/server/booking/identifiers";
import { renderEmail, type EmailContext } from "@/server/mail/templates";

/** `Intl` insère des espaces insécables : on les ramène à des espaces simples. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

describe("formats", () => {
  it("écrit les prix, durées, heures et téléphones à la française", () => {
    expect(plain(formatPrice(3200))).toBe("32 €");
    expect(plain(formatPrice(3250))).toBe("32,50 €");
    expect(plain(formatPrice(123456))).toBe("1 234,56 €");
    expect(plain(formatDuration(45))).toBe("45 min");
    expect(plain(formatDuration(60))).toBe("1 h");
    expect(plain(formatDuration(125))).toBe("2 h 05");
    expect(plain(formatMinuteOfDay(570))).toBe("9 h 30");
    expect(formatPhone("0465710017")).toBe("04 65 71 00 17");
    expect(formatPhone("+41791234567")).toBe("+41791234567");
  });

  it("affiche l'heure du salon quel que soit le serveur", () => {
    expect(formatTime(new Date("2027-07-06T07:00:00Z"))).toBe("09:00");
  });
});

describe("validation", () => {
  it.each([
    ["06 12 34 56 78", "0612345678"],
    ["+33 6 12 34 56 78", "0612345678"],
    ["+33 (0)6.12.34.56.78", "0612345678"],
    ["0033612345678", "0612345678"],
    ["+41 79 123 45 67", "+41791234567"],
  ])("normalise le téléphone %s", (input, expected) => {
    expect(phoneNumber.parse(input)).toBe(expected);
  });

  it.each(["", "12", "0012345678", "061234567", "bonjour"])("refuse le téléphone « %s »", (input) => {
    expect(phoneNumber.safeParse(input).success).toBe(false);
  });

  it("normalise les courriels et accepte les noms réels", () => {
    expect(emailAddress.parse("  Jeanne@Courriel.EXAMPLE ")).toBe("jeanne@courriel.example");
    for (const name of ["Anne-Lise", "D’Arcy", "O'Neil", "Zoé", "Le Goff"]) {
      expect(personName.parse(name)).toBe(name);
    }
    expect(personName.safeParse("<script>").success).toBe(false);
  });

  it("rend un message par champ", () => {
    const result = customerDetails.safeParse({ firstName: "", lastName: "Fabre", email: "x", phone: "1" });
    expect(Object.keys(fieldErrors(result.error!)).sort()).toEqual(["email", "firstName", "phone"]);
  });
});

describe("redirection après connexion", () => {
  it("n'accepte que les pages du site", () => {
    expect(safeNextPath("/salon/agenda?jour=2027-01-12")).toBe("/salon/agenda?jour=2027-01-12");
    for (const next of ["//evil.example", "/\\evil.example", "https://evil.example", "salon", "", null, "/\t/evil.example"]) {
      expect(safeNextPath(next)).toBeNull();
    }
  });

  it.each(["/.//evil.example", "/a/..//evil.example", "/%2e//evil.example", "/./\\evil.example"])(
    "refuse %s, qui devient une adresse externe une fois normalisée",
    (next) => {
      expect(safeNextPath(next)).toBeNull();
    },
  );
});

describe("mots de passe", () => {
  it("vérifie l'empreinte et sale chaque mot de passe", async () => {
    const [first, second] = await Promise.all([hashPassword("été à Lyon"), hashPassword("été à Lyon")]);
    expect(first).not.toBe(second);
    expect(await verifyPassword("été à Lyon", first)).toBe(true);
    // Même texte, accents décomposés : certains claviers les envoient ainsi.
    expect(await verifyPassword("été à Lyon".normalize("NFD"), first)).toBe(true);
    expect(await verifyPassword("ete a Lyon", first)).toBe(false);
    expect(await verifyPassword("x", "n'importe quoi")).toBe(false);
  });
});

describe("identifiants", () => {
  it("produit des références lisibles et des jetons longs", () => {
    expect(createReference()).toMatch(/^MS-[2-9A-HJKMNP-Z]{6}$/);
    expect(createManageToken()).toMatch(/^[\w-]{43}$/);
    expect(new Set(Array.from({ length: 1000 }, createManageToken)).size).toBe(1000);
  });
});

describe("courriels", () => {
  const context: EmailContext = {
    salon: { name: "Maison Séverin", phone: "0465710017", address: "Lyon 1er" },
    customer: { firstName: "Jeanne" },
    stylistName: "Inès",
    startsAt: new Date("2027-01-12T09:00:00Z"),
    durationMinutes: 45,
    totalPriceCents: 3200,
    serviceNames: ["Coupe"],
    reference: "MS-7K4D2Q",
    manageUrl: "https://exemple.test/rendez-vous/jeton",
    cancellationLimitMinutes: 720,
  };

  it("échappe ce qui vient des utilisateurs", () => {
    const { html, text } = renderEmail("confirmation", {
      ...context,
      customer: { firstName: '<img src="x">' },
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(text).toContain('<img src="x">');
  });

  it("n'invite pas à gérer un rendez-vous annulé", () => {
    expect(renderEmail("cancellation", context).html).not.toContain(context.manageUrl);
    expect(renderEmail("reminder", context).text).toContain(context.manageUrl);
  });

  it("rappelle l'ancien horaire lors d'un déplacement", () => {
    const { text } = renderEmail("reschedule", {
      ...context,
      previousStartsAt: new Date("2027-01-08T14:30:00Z"),
    });
    expect(text).toContain("vendredi 8 janvier 2027 à 15:30");
  });
});

describe("regroupement", () => {
  it("garde l'ordre d'arrivée des groupes et de leurs éléments", () => {
    const groups = groupBy([3, 1, 5, 2], (value) => (value % 2 === 0 ? "pair" : "impair"));
    expect([...groups]).toEqual([
      ["impair", [3, 1, 5]],
      ["pair", [2]],
    ]);
  });
});
