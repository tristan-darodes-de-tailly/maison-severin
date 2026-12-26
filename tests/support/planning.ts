import type {
  Interval,
  SalonPlanning,
  SlotRequest,
  StylistPlanning,
  WeeklyRange,
} from "@/domain/booking";
import { fromLocal, toLocal, type LocalDate, type Weekday } from "@/lib/time";

/** « 9:30 » vers 570. */
export function clock(time: string): number {
  const [hours, minutes = "0"] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}

export const at = (date: LocalDate, time: string) => fromLocal(date, clock(time));

export const between = (date: LocalDate, start: string, end: string): Interval => ({
  start: at(date, start).getTime(),
  end: at(date, end).getTime(),
});

export function everyDay(...ranges: [start: string, end: string][]): WeeklyRange[] {
  return ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).flatMap((weekday) =>
    ranges.map(([start, end]) => ({ weekday, startMinute: clock(start), endMinute: clock(end) })),
  );
}

export function stylist(id: string, overrides: Partial<StylistPlanning> = {}): StylistPlanning {
  return {
    id,
    position: 0,
    serviceIds: ["coupe"],
    workingHours: everyDay(["9", "12"]),
    absences: [],
    appointments: [],
    ...overrides,
  };
}

type PlanningOverrides = Partial<Omit<SalonPlanning, "rules">> & {
  rules?: Partial<SalonPlanning["rules"]>;
};

export function planning({ rules, ...overrides }: PlanningOverrides = {}): SalonPlanning {
  return {
    rules: {
      timeZone: "Europe/Paris",
      slotStepMinutes: 15,
      minNoticeMinutes: 120,
      horizonDays: 60,
      ...rules,
    },
    openingHours: everyDay(["9", "19"]),
    closures: [],
    stylists: [stylist("ines")],
    ...overrides,
  };
}

export const request = (overrides: Partial<SlotRequest> = {}): SlotRequest => ({
  serviceIds: ["coupe"],
  blockedMinutes: 60,
  stylistId: null,
  ...overrides,
});

/** Affiche des créneaux en heures locales, pour des attentes lisibles. */
export function times(slots: { start: Date }[]): string[] {
  return slots.map(({ start }) => {
    const { minutes } = toLocal(start);
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  });
}
