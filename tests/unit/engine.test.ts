import { describe, expect, it } from "vitest";
import {
  bookedMinutes,
  computeAvailability,
  computeCalendar,
  computeDaySlots,
  findNextSlot,
  findRefusal,
  leastBusyStylist,
  sumServices,
  type BookingChannel,
  type SalonPlanning,
} from "@/domain/booking";
import { addDays, addMinutes, dayBounds, MINUTE } from "@/lib/time";
import { at, between, clock, everyDay, planning, request, stylist, times } from "../support/planning";

const TUESDAY = "2027-01-12";
/** Trois jours avant : ni le délai minimal ni l'horizon n'interviennent. */
const NOW = at("2027-01-09", "10");

const slotsOf = (salon: SalonPlanning, overrides = {}, date = TUESDAY, now = NOW) =>
  times(computeDaySlots(salon, request(overrides), date, now));

describe("horaires", () => {
  it("propose tous les départs qui tiennent dans la plage", () => {
    expect(slotsOf(planning())).toEqual([
      "9:00", "9:15", "9:30", "9:45", "10:00", "10:15", "10:30", "10:45", "11:00",
    ]);
  });

  it("accepte une prestation qui remplit exactement la plage", () => {
    expect(slotsOf(planning(), { blockedMinutes: 180 })).toEqual(["9:00"]);
    expect(slotsOf(planning(), { blockedMinutes: 181 })).toEqual([]);
  });

  it("ne propose rien un jour non travaillé", () => {
    const tuesdayOnly = everyDay(["9", "12"]).filter((range) => range.weekday === 2);
    const salon = planning({ stylists: [stylist("ines", { workingHours: tuesdayOnly })] });
    expect(slotsOf(salon)).toHaveLength(9);
    expect(slotsOf(salon, {}, addDays(TUESDAY, 1))).toEqual([]);
  });

  it("limite les horaires du coiffeur aux heures d'ouverture du salon", () => {
    const salon = planning({
      openingHours: everyDay(["10", "11:30"]),
      stylists: [stylist("ines", { workingHours: everyDay(["8", "20"]) })],
    });
    expect(slotsOf(salon)).toEqual(["10:00", "10:15", "10:30"]);
  });

  it("aligne les créneaux sur la grille même si la plage commence entre deux pas", () => {
    const salon = planning({
      stylists: [stylist("ines", { workingHours: everyDay(["9:10", "10:40"]) })],
    });
    expect(slotsOf(salon)).toEqual(["9:15", "9:30"]);
  });

  it("suit le pas réglé par le salon", () => {
    expect(slotsOf(planning({ rules: { slotStepMinutes: 30 } }))).toEqual([
      "9:00", "9:30", "10:00", "10:30", "11:00",
    ]);
  });
});

describe("pauses", () => {
  const withBreak = planning({
    stylists: [stylist("ines", { workingHours: everyDay(["9", "11"], ["13", "15"]) })],
  });

  it("n'empiète jamais sur la pause", () => {
    expect(slotsOf(withBreak, { blockedMinutes: 90 })).toEqual([
      "9:00", "9:15", "9:30", "13:00", "13:15", "13:30",
    ]);
  });

  it("ne relie pas deux plages séparées pour une prestation longue", () => {
    expect(slotsOf(withBreak, { blockedMinutes: 150 })).toEqual([]);
  });

  it("traite deux plages contiguës comme une seule", () => {
    const salon = planning({
      stylists: [stylist("ines", { workingHours: everyDay(["9", "10"], ["10", "11"]) })],
    });
    expect(slotsOf(salon, { blockedMinutes: 120 })).toEqual(["9:00"]);
  });
});

describe("congés et fermetures", () => {
  it("retire une absence de quelques heures", () => {
    const salon = planning({
      stylists: [stylist("ines", { absences: [between(TUESDAY, "10", "11")] })],
    });
    expect(slotsOf(salon)).toEqual(["9:00", "11:00"]);
  });

  it("retire tous les jours d'un congé, bornes comprises", () => {
    const vacation = {
      start: dayBounds(TUESDAY).start.getTime(),
      end: dayBounds(addDays(TUESDAY, 2)).end.getTime(),
    };
    const salon = planning({ stylists: [stylist("ines", { absences: [vacation] })] });
    expect(slotsOf(salon, {}, addDays(TUESDAY, -1))).toHaveLength(9);
    expect(slotsOf(salon)).toEqual([]);
    expect(slotsOf(salon, {}, addDays(TUESDAY, 2))).toEqual([]);
    expect(slotsOf(salon, {}, addDays(TUESDAY, 3))).toHaveLength(9);
  });

  it("n'absente que le coiffeur concerné", () => {
    const salon = planning({
      stylists: [
        stylist("ines", { absences: [between(TUESDAY, "0", "24")] }),
        stylist("malo", { position: 1 }),
      ],
    });
    const slots = computeDaySlots(salon, request(), TUESDAY, NOW);
    expect(slots).toHaveLength(9);
    expect(slots.every((slot) => slot.stylistIds.join() === "malo")).toBe(true);
  });

  it("ferme le salon pour toute l'équipe", () => {
    const salon = planning({
      closures: [between(TUESDAY, "0", "24")],
      stylists: [stylist("ines"), stylist("malo")],
    });
    expect(slotsOf(salon)).toEqual([]);
  });

  it("gère une fermeture partielle", () => {
    expect(slotsOf(planning({ closures: [between(TUESDAY, "10:30", "19")] }))).toEqual([
      "9:00", "9:15", "9:30",
    ]);
  });
});

describe("rendez-vous existants et battement", () => {
  it("ne chevauche aucun rendez-vous et accepte de s'y accoler", () => {
    const salon = planning({
      stylists: [stylist("ines", { appointments: [between(TUESDAY, "10", "11")] })],
    });
    expect(slotsOf(salon)).toEqual(["9:00", "11:00"]);
  });

  it("reprend au pas suivant quand un rendez-vous finit entre deux pas", () => {
    const salon = planning({
      stylists: [stylist("ines", { appointments: [between(TUESDAY, "9", "10:20")] })],
    });
    expect(slotsOf(salon)).toEqual(["10:30", "10:45", "11:00"]);
  });

  it("compte le battement dans la place nécessaire", () => {
    const salon = planning({
      stylists: [stylist("ines", { appointments: [between(TUESDAY, "10", "12")] })],
    });
    expect(slotsOf(salon, { blockedMinutes: 60 })).toEqual(["9:00"]);
    expect(slotsOf(salon, { blockedMinutes: 65 })).toEqual([]);
  });

  it("supporte des rendez-vous qui se recouvrent ou débordent des horaires", () => {
    const salon = planning({
      stylists: [
        stylist("ines", {
          appointments: [between(TUESDAY, "8", "9:45"), between(TUESDAY, "9:30", "10:30")],
        }),
      ],
    });
    expect(slotsOf(salon)).toEqual(["10:30", "10:45", "11:00"]);
  });
});

describe("délai minimal", () => {
  it("écarte les départs trop proches et garde celui qui tombe pile", () => {
    expect(slotsOf(planning(), {}, TUESDAY, at(TUESDAY, "8:30"))).toEqual([
      "10:30", "10:45", "11:00",
    ]);
    expect(slotsOf(planning(), {}, TUESDAY, at(TUESDAY, "8:31"))).toEqual(["10:45", "11:00"]);
  });

  it("s'applique aussi à cheval sur minuit", () => {
    const salon = planning({ rules: { minNoticeMinutes: 12 * 60 } });
    const lateMonday = at(addDays(TUESDAY, -1), "22");
    expect(slotsOf(salon, {}, TUESDAY, lateMonday)[0]).toBe("10:00");
  });

  it("peut être nul", () => {
    const salon = planning({ rules: { minNoticeMinutes: 0 } });
    expect(slotsOf(salon, {}, TUESDAY, at(TUESDAY, "10:45"))).toEqual(["10:45", "11:00"]);
  });
});

describe("horizon", () => {
  it("ouvre le dernier jour et ferme le suivant", () => {
    const salon = planning({ rules: { horizonDays: 3 } });
    expect(slotsOf(salon, {}, addDays("2027-01-09", 3))).toHaveLength(9);
    expect(slotsOf(salon, {}, addDays("2027-01-09", 4))).toEqual([]);
  });

  it("ne propose rien dans le passé", () => {
    expect(slotsOf(planning(), {}, "2027-01-08")).toEqual([]);
  });

  it("se fonde sur la date de Paris et non sur celle d'UTC", () => {
    const salon = planning({ rules: { horizonDays: 0, minNoticeMinutes: 0 } });
    // 23 h 30 UTC la veille : à Paris, on est déjà le 12 janvier.
    const now = new Date("2027-01-11T23:30:00Z");
    expect(slotsOf(salon, {}, TUESDAY, now)).toHaveLength(9);
    expect(slotsOf(salon, {}, addDays(TUESDAY, -1), now)).toEqual([]);
  });
});

describe("plusieurs prestations", () => {
  const services = [
    { durationMinutes: 45, bufferMinutes: 5, priceCents: 3200 },
    { durationMinutes: 20, bufferMinutes: 10, priceCents: 1800 },
  ];

  it("cumule durées, battements et prix", () => {
    expect(sumServices(services)).toEqual({
      durationMinutes: 65,
      blockedMinutes: 80,
      priceCents: 5000,
    });
    expect(sumServices([])).toEqual({ durationMinutes: 0, blockedMinutes: 0, priceCents: 0 });
  });

  it("exige un coiffeur qui réalise toutes les prestations", () => {
    const salon = planning({
      stylists: [
        stylist("ines", { serviceIds: ["coupe", "couleur"] }),
        stylist("malo", { serviceIds: ["coupe", "barbe"], position: 1 }),
      ],
    });
    const who = (serviceIds: string[]) =>
      computeDaySlots(salon, request({ serviceIds }), TUESDAY, NOW)[0]?.stylistIds ?? [];
    expect(who(["coupe"])).toEqual(["ines", "malo"]);
    expect(who(["coupe", "barbe"])).toEqual(["malo"]);
    expect(who(["couleur", "barbe"])).toEqual([]);
  });

  it("ne propose rien sans prestation", () => {
    expect(slotsOf(planning(), { serviceIds: [] })).toEqual([]);
  });

  it("refuse une durée absurde", () => {
    expect(() => slotsOf(planning(), { blockedMinutes: 0 })).toThrow(RangeError);
    expect(() => slotsOf(planning(), { blockedMinutes: 12.5 })).toThrow(RangeError);
  });
});

describe("sans préférence", () => {
  const team = planning({
    stylists: [
      stylist("ines", { position: 0, appointments: [between(TUESDAY, "9", "11")] }),
      stylist("malo", { position: 1, appointments: [between(TUESDAY, "10", "10:30")] }),
      stylist("lila", { position: 2, serviceIds: ["couleur"] }),
    ],
  });

  it("propose l'union des créneaux, sans doublon et dans l'ordre", () => {
    const slots = computeDaySlots(team, request(), TUESDAY, NOW);
    expect(times(slots)).toEqual(["9:00", "10:30", "10:45", "11:00"]);
    expect(slots.at(-1)?.stylistIds).toEqual(["ines", "malo"]);
  });

  it("se restreint au coiffeur demandé", () => {
    expect(slotsOf(team, { stylistId: "ines" })).toEqual(["11:00"]);
    expect(slotsOf(team, { stylistId: "lila" })).toEqual([]);
    expect(slotsOf(team, { stylistId: "inconnu" })).toEqual([]);
  });

  it("attribue le coiffeur qui a le moins de minutes réservées ce jour-là", () => {
    expect(leastBusyStylist(team, ["ines", "malo"], TUESDAY)).toBe("malo");
  });

  it("n'attribue que parmi les coiffeurs libres", () => {
    expect(leastBusyStylist(team, ["ines"], TUESDAY)).toBe("ines");
    expect(leastBusyStylist(team, [], TUESDAY)).toBeNull();
  });

  it("ignore la charge des autres jours", () => {
    const salon = planning({
      stylists: [
        stylist("ines", { position: 0, appointments: [between(TUESDAY, "9", "9:30")] }),
        stylist("malo", {
          position: 1,
          appointments: [between(addDays(TUESDAY, 1), "9", "12")],
        }),
      ],
    });
    expect(leastBusyStylist(salon, ["ines", "malo"], TUESDAY)).toBe("malo");
    expect(bookedMinutes(salon, salon.stylists[1], TUESDAY)).toBe(0);
  });

  it("départage à charge égale par l'ordre d'affichage", () => {
    const salon = planning({
      stylists: [stylist("zoe", { position: 1 }), stylist("abel", { position: 2 })],
    });
    expect(leastBusyStylist(salon, ["abel", "zoe"], TUESDAY)).toBe("zoe");
  });
});

describe("changements d'heure", () => {
  const SPRING = "2027-03-28";
  const AUTUMN = "2027-10-31";
  const isoOf = (date: string, salon = planning()) =>
    computeDaySlots(salon, request(), date, at(addDays(date, -2), "10")).map((slot) =>
      slot.start.toISOString(),
    );

  it("garde les mêmes heures murales la veille et le jour du passage à l'été", () => {
    expect(isoOf(addDays(SPRING, -1))[0]).toBe("2027-03-27T08:00:00.000Z");
    expect(isoOf(SPRING)[0]).toBe("2027-03-28T07:00:00.000Z");
    expect(slotsOf(planning(), {}, SPRING, at("2027-03-26", "10"))).toHaveLength(9);
  });

  it("garde les mêmes heures murales la veille et le jour du passage à l'hiver", () => {
    expect(isoOf(addDays(AUTUMN, -1))[0]).toBe("2027-10-30T07:00:00.000Z");
    expect(isoOf(AUTUMN)[0]).toBe("2027-10-31T08:00:00.000Z");
    expect(slotsOf(planning(), {}, AUTUMN, at("2027-10-29", "10"))).toHaveLength(9);
  });

  const nightShift = planning({
    openingHours: everyDay(["0", "24"]),
    stylists: [stylist("ines", { workingHours: everyDay(["1", "4"]) })],
  });

  it("ne propose pas l'heure qui n'existe pas en mars", () => {
    expect(slotsOf(nightShift, {}, SPRING, at("2027-03-26", "10"))).toEqual([
      "1:00", "1:15", "1:30", "1:45", "3:00",
    ]);
  });

  it("dispose d'une heure réelle de plus en octobre", () => {
    const starts = isoOf(AUTUMN, nightShift);
    expect(starts).toHaveLength(13);
    expect(new Set(starts).size).toBe(13);
    expect(starts[0]).toBe("2027-10-30T23:00:00.000Z");
    expect(starts.at(-1)).toBe("2027-10-31T02:00:00.000Z");
  });

  it("mesure le délai minimal en temps réel, pas en heures murales", () => {
    const salon = planning({
      rules: { minNoticeMinutes: 9 * 60 },
      stylists: [stylist("ines", { workingHours: everyDay(["9", "12"]) })],
    });
    // De minuit à 9 h, il ne s'écoule que 8 heures le jour du passage à l'été.
    expect(slotsOf(salon, {}, SPRING, at(SPRING, "0"))[0]).toBe("10:00");
    expect(slotsOf(salon, {}, AUTUMN, at(AUTUMN, "0"))[0]).toBe("9:00");
  });

  it("place l'horizon sur des jours de calendrier malgré l'heure perdue", () => {
    const salon = planning({ rules: { horizonDays: 1 } });
    expect(slotsOf(salon, {}, SPRING, at("2027-03-27", "23:30"))).toHaveLength(9);
    expect(slotsOf(salon, {}, addDays(SPRING, 1), at("2027-03-27", "23:30"))).toEqual([]);
  });
});

describe("calendrier et prochain créneau", () => {
  const salon = planning({ closures: [between(TUESDAY, "0", "24")] });

  it("compte les créneaux de chaque jour", () => {
    expect(computeAvailability(salon, request(), "2027-01-11", "2027-01-13", NOW)).toEqual([
      { date: "2027-01-11", slotCount: 9 },
      { date: "2027-01-12", slotCount: 0 },
      { date: "2027-01-13", slotCount: 9 },
    ]);
  });

  it("saute les jours fermés pour trouver le prochain créneau", () => {
    const next = findNextSlot(salon, request(), TUESDAY, NOW);
    expect(next?.start).toEqual(at("2027-01-13", "9"));
  });

  it("part d'aujourd'hui si la date demandée est passée", () => {
    expect(findNextSlot(salon, request(), "2026-01-01", NOW)?.start).toEqual(at("2027-01-10", "9"));
  });

  it("renvoie null quand rien n'est libre jusqu'à l'horizon", () => {
    expect(findNextSlot(planning({ openingHours: [] }), request(), TUESDAY, NOW)).toBeNull();
  });
});

describe("motif de refus", () => {
  const salon = planning({
    closures: [between("2027-01-14", "0", "24")],
    stylists: [
      stylist("ines", {
        workingHours: everyDay(["9", "12"], ["14", "18"]),
        absences: [between(TUESDAY, "9", "10")],
        appointments: [between(TUESDAY, "15", "16")],
      }),
    ],
  });
  const refusal = (
    start: Date,
    options: {
      serviceIds?: string[];
      stylistId?: string;
      channel?: BookingChannel;
      now?: Date;
    } = {},
  ) => {
    const { serviceIds = ["coupe"], stylistId = "ines", channel, now = NOW } = options;
    return findRefusal(salon, { serviceIds, stylistId, blockedMinutes: 60 }, start, now, channel);
  };

  it("accepte un créneau libre", () => {
    expect(refusal(at(TUESDAY, "10"))).toBeNull();
    expect(refusal(at(TUESDAY, "16"))).toBeNull();
  });

  it.each([
    ["10:20", "off_grid"],
    ["9:30", "stylist_absent"],
    ["11:30", "outside_hours"],
    ["13:30", "outside_hours"],
    ["17:15", "outside_hours"],
    ["14:30", "slot_taken"],
    ["15:45", "slot_taken"],
  ])("refuse %s : %s", (time, reason) => {
    expect(refusal(at(TUESDAY, time))).toBe(reason);
  });

  it("nomme les autres raisons", () => {
    expect(refusal(at("2027-01-14", "10"))).toBe("salon_closed");
    expect(refusal(at("2027-06-01", "10"))).toBe("too_far");
    expect(refusal(at(TUESDAY, "10"), { now: at(TUESDAY, "8:01") })).toBe("too_soon");
    expect(refusal(at(TUESDAY, "10"), { serviceIds: ["couleur"] })).toBe("not_qualified");
    expect(refusal(at(TUESDAY, "10"), { stylistId: "inconnu" })).toBe("unknown_stylist");
  });

  it("laisse le salon passer outre le délai, l'horizon et la grille", () => {
    const channel = "salon" as const;
    expect(refusal(at(TUESDAY, "10:20"), { channel })).toBeNull();
    expect(refusal(at("2027-06-01", "10"), { channel })).toBeNull();
    expect(refusal(at(TUESDAY, "10"), { channel, now: at(TUESDAY, "10:30") })).toBeNull();
  });

  it("n'autorise le salon ni à doubler un rendez-vous ni à écrire la veille", () => {
    const channel = "salon" as const;
    expect(refusal(at(TUESDAY, "15:30"), { channel })).toBe("slot_taken");
    expect(refusal(at(TUESDAY, "10"), { channel, now: at("2027-01-13", "9") })).toBe("too_soon");
  });

  it("s'accorde avec la liste des créneaux sur toute la journée", () => {
    const team = planning({
      closures: [between(TUESDAY, "17:30", "19")],
      stylists: [
        salon.stylists[0],
        stylist("malo", {
          position: 1,
          workingHours: everyDay(["9:20", "13:05"], ["13:50", "19"]),
          appointments: [between(TUESDAY, "9:20", "10:05"), between(TUESDAY, "14:25", "15:10")],
        }),
      ],
    });
    const now = at(TUESDAY, "7:40");
    for (const blockedMinutes of [20, 35, 60, 95, 150]) {
      const slots = computeDaySlots(team, request({ blockedMinutes }), TUESDAY, now);
      const listed = new Set(
        slots.flatMap((slot) => slot.stylistIds.map((id) => `${id}@${slot.start.getTime()}`)),
      );
      for (const { id } of team.stylists) {
        for (let minutes = 0; minutes < clock("24"); minutes += 5) {
          const start = addMinutes(dayBounds(TUESDAY).start, minutes);
          const reason = findRefusal(
            team,
            { serviceIds: ["coupe"], blockedMinutes, stylistId: id },
            start,
            now,
          );
          expect(listed.has(`${id}@${start.getTime()}`), `${id} ${minutes / 60} ${reason}`).toBe(
            reason === null,
          );
        }
      }
      expect(slots.every((slot) => slot.start.getTime() % (15 * MINUTE) === 0)).toBe(true);
    }
  });
});

describe("calendrier", () => {
  it("couvre tout l'horizon et explique les jours sans créneau", () => {
    const sunday = addDays(TUESDAY, 5);
    const salon = planning({
      rules: { horizonDays: 10 },
      openingHours: everyDay(["9", "19"]).filter((range) => range.weekday !== 7),
      closures: [between(addDays(TUESDAY, 1), "0", "24")],
      stylists: [
        stylist("ines", { appointments: [between(TUESDAY, "9", "12")] }),
        stylist("malo", { absences: [between(TUESDAY, "0", "24")], position: 1 }),
      ],
    });
    const days = computeCalendar(salon, request(), NOW);
    const on = (date: string) => days.find((day) => day.date === date);

    expect(days).toHaveLength(11);
    expect(days[0].date).toBe("2027-01-09");
    // Complet : Inès travaille, sans un trou. Malo est absent.
    expect(on(TUESDAY)).toMatchObject({ isOpen: true, presentIds: ["ines"], slots: [] });
    expect(on(addDays(TUESDAY, 1))).toMatchObject({ isOpen: false, presentIds: [] });
    expect(on(sunday)?.isOpen).toBe(false);
    expect(on(addDays(TUESDAY, 2))?.slots[0].stylistIds).toEqual(["ines", "malo"]);
  });
});
