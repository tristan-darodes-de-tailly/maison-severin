import { describe, expect, it } from "vitest";
import {
  ANY_STYLIST,
  bookingHref,
  formatClock,
  isStepReachable,
  parseClock,
  readDraft,
  type BookingDraft,
} from "@/lib/booking-draft";

const TEAM = [
  { slug: "nina", services: ["coupe", "couleur"] },
  { slug: "malo", services: ["coupe", "barbe"] },
];
const read = (query: string) => readDraft(new URLSearchParams(query), TEAM);

const COMPLETE: BookingDraft = {
  step: "coordonnees",
  services: ["coupe", "barbe"],
  stylist: "malo",
  date: "2027-01-12",
  minutes: 870,
};

describe("adresse de réservation", () => {
  it("se relit à l'identique", () => {
    const href = bookingHref(COMPLETE);
    expect(href).toBe(
      "/reserver?prestation=coupe,barbe&coiffeur=malo&jour=2027-01-12&heure=14:30&etape=coordonnees",
    );
    expect(read(href.split("?")[1])).toEqual(COMPLETE);
  });

  it("comprend les liens de l'accueil", () => {
    expect(read("prestation=coupe")).toMatchObject({ services: ["coupe"], step: "prestations" });
    expect(read("coiffeur=malo")).toMatchObject({ stylist: "malo", step: "prestations" });
    expect(bookingHref({})).toBe("/reserver");
  });

  it("ramène à la première étape incomplète", () => {
    expect(read("etape=coordonnees").step).toBe("prestations");
    expect(read("prestation=coupe&etape=coordonnees").step).toBe("coiffeur");
    expect(read("prestation=coupe&coiffeur=malo&etape=coordonnees").step).toBe("horaire");
    expect(read(`prestation=coupe&coiffeur=${ANY_STYLIST}&jour=2027-01-12&etape=coordonnees`).step).toBe(
      "horaire",
    );
  });

  it("ignore ce qui n'existe pas ou plus", () => {
    expect(read("prestation=coupe,permanente,coupe").services).toEqual(["coupe"]);
    expect(read("prestation=coupe&coiffeur=inconnu").stylist).toBeNull();
    expect(read("jour=2027-02-30&heure=10:00")).toMatchObject({ date: null, minutes: null });
    expect(read("heure=10:00").minutes).toBeNull();
    expect(read("etape=paiement").step).toBe("prestations");
  });

  it("écarte une combinaison que personne ne réalise", () => {
    expect(read("prestation=couleur,barbe").services).toEqual(["couleur"]);
    expect(read("prestation=couleur&coiffeur=malo").stylist).toBeNull();
  });

  it("dit quelles étapes sont ouvertes", () => {
    const draft = { ...COMPLETE, minutes: null };
    expect(isStepReachable(draft, "horaire")).toBe(true);
    expect(isStepReachable(draft, "coordonnees")).toBe(false);
  });
});

describe("heures dans l'adresse", () => {
  it("écrit et relit une heure", () => {
    expect(formatClock(545)).toBe("09:05");
    expect(parseClock("09:05")).toBe(545);
    for (const value of ["24:00", "9:05", "09:60", "", "midi"]) expect(parseClock(value)).toBeNull();
  });
});
