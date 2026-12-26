"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Plus, RotateCw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { AppointmentStatus } from "@/db/schema";
import { startOfWeek } from "@/lib/agenda-link";
import { cn } from "@/lib/cn";
import {
  capitalize,
  formatDay,
  formatLocalDate,
  formatLocalDateShort,
  formatTime,
  formatWeekdayShort,
  plural,
} from "@/lib/format";
import { addDays, localDateOf, toLocal, weekdayOf, type LocalDate } from "@/lib/time";
import type { AgendaAbsence, AgendaAppointment } from "@/server/salon/agenda";
import { cancelBySalon, markAttendance, moveAppointment } from "@/server/salon/agenda-actions";
import type { CustomerSuggestion } from "@/server/salon/customers";
import type { CatalogueCategory } from "@/server/salon/public-data";
import { StylistPortrait } from "../../brand/stylist-portrait";
import { Alert } from "../../ui/alert";
import { Button } from "../../ui/button";
import { useToast } from "../../ui/toast";
import { useNow } from "../use-now";
import { callAction } from "../use-salon-action";
import { AgendaHeader } from "./agenda-header";
import { nameOf } from "./appointment-look";
import { AppointmentPanel } from "./appointment-panel";
import { AbsenceDialog, BlockPanel } from "./block-panel";
import { BookingPanel, type BookingDraft } from "./booking-panel";
import { CancelledList } from "./cancelled-list";
import { DayList } from "./day-list";
import { loadOf, markOf, workOf } from "./geometry";
import { MovePanel } from "./move-panel";
import { TimeGrid, type DropRequest, type GridColumn } from "./time-grid";
import { useAgenda, type AgendaSeed, type DatedView } from "./use-agenda";
import { WeekList } from "./week-list";
import { WeekOverview } from "./week-overview";

export interface AgendaUser {
  isOwner: boolean;
  stylistId: string | null;
}

type Panel =
  | { kind: "detail"; id: string }
  | { kind: "move"; appointment: AgendaAppointment }
  | { kind: "create"; draft: BookingDraft }
  | { kind: "block" }
  | { kind: "absence"; absence: AgendaAbsence };

type Change = Partial<AgendaAppointment> & { id: string };

export function Agenda({
  seed,
  user,
  catalogue,
  customer,
}: {
  seed: AgendaSeed;
  user: AgendaUser;
  catalogue: CatalogueCategory[];
  /** Client pour qui l'on vient prendre rendez-vous, depuis sa fiche. */
  customer: CustomerSuggestion | null;
}) {
  const params = useSearchParams();
  const [panel, setPanel] = useState<Panel | null>(() => {
    const requested = params.get("rdv");
    if (requested) return { kind: "detail", id: requested };
    if (!customer) return null;
    const draft = { date: seed.landing, stylistId: null, minutes: null, customer };
    return { kind: "create", draft };
  });
  const [highlightedId, setHighlightedId] = useState(params.get("rdv"));
  const [isDragging, setIsDragging] = useState(false);
  const { view, navigate, data, shownMode, status, retry, reload } = useAgenda(seed, {
    isPaused: isDragging,
  });
  const now = useNow(seed.data.readAt);

  // Après un déplacement ou une création au clavier, on se retrouve sur le bloc.
  const isPanelOpen = panel !== null;
  useEffect(() => {
    if (isPanelOpen || !highlightedId) return;
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const blocks = document.querySelectorAll<HTMLElement>(`[data-appointment="${highlightedId}"]`);
      [...blocks].find((block) => block.offsetParent)?.focus({ preventScroll: true });
    }, 50);
    return () => clearTimeout(timer);
  }, [isPanelOpen, highlightedId]);

  const notify = useToast();
  const [isPending, startTransition] = useTransition();
  const [appointments, applyChange] = useOptimistic(
    data.appointments,
    (current: AgendaAppointment[], change: Change) =>
      current
        .map((one) => (one.id === change.id ? { ...one, ...change } : one))
        .sort((a, b) => a.start - b.start),
  );
  const shown = { ...data, appointments };

  const stylistOf = (id: string) => data.stylists.find((stylist) => stylist.id === id);
  const own = user.stylistId ? (stylistOf(user.stylistId) ?? null) : null;
  // Un coiffeur arrive sur sa colonne ; le gérant, sur toute l'équipe.
  const requested =
    view.stylist === "tous"
      ? null
      : (data.stylists.find(({ slug }) => slug === view.stylist) ?? (user.isOwner ? null : own));

  const go = (next: Partial<DatedView>) => {
    setHighlightedId(null);
    navigate({ ...view, ...next });
  };

  /* ------------------------------------------------------------ Écritures */

  /** L'écran change tout de suite ; un refus du serveur le ramène en arrière. */
  const change = (
    optimistic: Change,
    work: Parameters<typeof callAction>[0],
    onSuccess: () => void,
    refusal: string,
  ) =>
    startTransition(async () => {
      applyChange(optimistic);
      const result = await callAction(work);
      if (result.ok) onSuccess();
      else notify({ tone: "error", title: refusal, description: result.message });
      await reload();
    });

  const move = ({ appointment, stylistId, start }: DropRequest, isUndo = false) => {
    const shift = start - appointment.start;
    const { date, minutes } = toLocal(start);
    setPanel(null);
    setHighlightedId(appointment.id);
    change(
      {
        id: appointment.id,
        stylistId,
        start,
        end: appointment.end + shift,
        blockedUntil: appointment.blockedUntil + shift,
      },
      () => moveAppointment({ id: appointment.id, stylistId, slot: { date, minutes } }),
      () => {
        if (date !== localDateOf(appointment.start) && view.mode === "day") navigate({ ...view, date });
        const back = { ...appointment, start, end: appointment.end + shift, blockedUntil: appointment.blockedUntil + shift, stylistId };
        notify({
          title: isUndo ? "Déplacement annulé" : "Rendez-vous déplacé",
          description: `${nameOf(appointment)}, ${formatDay(start)} à ${formatTime(start)} avec ${stylistOf(stylistId)?.firstName}`,
          action: isUndo
            ? undefined
            : {
                label: "Remettre où il était",
                onSelect: () =>
                  move({ appointment: back, stylistId: appointment.stylistId, start: appointment.start }, true),
              },
        });
      },
      "Déplacement refusé, le rendez-vous est revenu à sa place",
    );
  };

  const point = (appointment: AgendaAppointment, next: Exclude<AppointmentStatus, "cancelled">) =>
    change(
      { id: appointment.id, status: next },
      () => markAttendance({ id: appointment.id, status: next }),
      () =>
        notify({
          title: { completed: "Honoré", no_show: "Noté non honoré", confirmed: "Pointage corrigé" }[next],
          description: nameOf(appointment),
          action:
            next === "confirmed"
              ? undefined
              : { label: "Corriger", onSelect: () => point({ ...appointment, status: next }, "confirmed") },
        }),
      "Pointage refusé",
    );

  const cancel = (appointment: AgendaAppointment) => {
    setPanel(null);
    change(
      { id: appointment.id, status: "cancelled", cancelledBy: "salon" },
      () => cancelBySalon(appointment.id),
      () =>
        notify({
          title: "Rendez-vous annulé",
          description: `${nameOf(appointment)}, le créneau de ${formatTime(appointment.start)} est libre.`,
        }),
      "Annulation refusée",
    );
  };

  /* -------------------------------------------------------------- Colonnes */

  const isDay = shownMode === "day";
  const allDates = Array.from({ length: isDay ? 1 : 7 }, (_, index) => addDays(data.from, index));
  const hasActivity = (date: LocalDate) =>
    data.planning.openingHours.some(({ weekday }) => weekday === weekdayOf(date)) ||
    appointments.some(({ start }) => localDateOf(start) === date);
  const openDates = allDates.filter(hasActivity);
  const dates = openDates.length > 0 ? openDates : allDates;

  const columns: GridColumn[] = isDay
    ? data.stylists.map((stylist) => {
        const column = { key: stylist.id, date: data.from, stylistId: stylist.id };
        const { count, rate } = loadOf(shown, column);
        const isOwnColumn = !user.isOwner && stylist.id === user.stylistId;
        return {
          ...column,
          isOwn: isOwnColumn,
          name: `${stylist.firstName}, ${plural(count, "rendez-vous", "rendez-vous")}`,
          header: (
            <span className="flex min-w-0 items-center gap-2.5">
              <StylistPortrait
                slug={`agenda-${stylist.slug}`}
                firstName={stylist.firstName}
                pattern={stylist.pattern}
                className="w-9 shrink-0 rounded-sm"
              />
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-semibold">
                  {stylist.firstName}
                  {isOwnColumn && <span className="font-normal text-muted"> (vous)</span>}
                </span>
                <span className="block truncate text-xs text-muted tabular-nums">
                  {count} rdv{rate !== null && `, ${Math.round(rate * 100)}\u00a0%`}
                </span>
              </span>
            </span>
          ),
        };
      })
    : requested
      ? dates.map((date) => {
          const column = { key: date, date, stylistId: requested.id };
          const { count, rate } = loadOf(shown, column);
          return {
            ...column,
            name: `${formatLocalDate(date)}, ${plural(count, "rendez-vous", "rendez-vous")}`,
            header: (
              <button
                type="button"
                onClick={() => go({ mode: "day", date })}
                className="-mx-1.5 min-w-0 rounded-md px-1.5 py-1 text-left leading-tight hover:bg-canvas"
              >
                <span className="flex items-baseline gap-1.5">
                  <span
                    className={cn("font-semibold", date === data.today && "rounded-sm bg-vermilion px-1.5")}
                  >
                    {Number(date.slice(8))}
                  </span>
                  <span className="text-sm">{formatWeekdayShort(date)}</span>
                </span>
                <span className="block text-xs text-muted tabular-nums">
                  {count} rdv{rate !== null && `, ${Math.round(rate * 100)}\u00a0%`}
                </span>
              </button>
            ),
          };
        })
      : [];

  /* ------------------------------------------------------------- Résumé */

  const counted =
    !isDay && requested
      ? appointments.filter(({ stylistId }) => stylistId === requested.id)
      : appointments;
  const live = counted.filter((one) => one.status !== "cancelled");
  const cancelled = counted.filter((one) => one.status === "cancelled");
  const toCheck = live.filter((one) => markOf(data, one, now) === "to_check").length;
  const toReplace = live.filter((one) => markOf(data, one, now) === "to_replace").length;
  const isClosed = isDay && data.stylists.every(({ id }) => workOf(data, { key: "", date: data.from, stylistId: id }).length === 0);
  const closure = data.absences.find(({ stylistId }) => stylistId === null);

  const title =
    view.mode === "day"
      ? capitalize(formatLocalDate(view.date))
      : `Semaine du ${formatWeek(startOfWeek(view.date))}`;
  const summary = [
    plural(live.length, "rendez-vous", "rendez-vous"),
    toCheck > 0 && `${toCheck}\u00a0à pointer`,
    toReplace > 0 && `${toReplace}\u00a0à replacer`,
    cancelled.length > 0 && plural(cancelled.length, "annulé"),
  ].filter(Boolean);

  const openDetail = (appointment: AgendaAppointment) =>
    setPanel({ kind: "detail", id: appointment.id });
  const startCreation = (draft: Partial<BookingDraft> = {}) =>
    setPanel({
      kind: "create",
      draft: {
        date: view.date,
        stylistId: view.mode === "week" ? (requested?.id ?? null) : user.isOwner ? null : (own?.id ?? null),
        minutes: null,
        customer: null,
        ...draft,
      },
    });
  const close = () => setPanel(null);
  const detail = panel?.kind === "detail" ? appointments.find(({ id }) => id === panel.id) : undefined;
  const blockable = data.stylists.filter(({ id, active }) => active && (user.isOwner || id === user.stylistId));

  return (
    <>
      <AgendaHeader
        view={view}
        today={data.today}
        title={title}
        summary={status === "loading" ? "Lecture de l’agenda…" : summary.join(", ")}
        stylists={data.stylists}
        stylist={requested}
        canBlock={blockable.length > 0}
        onNavigate={go}
        onBlock={() => setPanel({ kind: "block" })}
        onCreate={() => startCreation()}
      />

      {status === "error" && (
        <Alert tone="error" className="mb-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            Cette date ne se charge pas. L’affichage précédent est resté à l’écran.
            <Button size="sm" variant="outline" onClick={retry}>
              <RotateCw aria-hidden />
              Réessayer
            </Button>
          </div>
        </Alert>
      )}
      {status === "ready" && isClosed && (
        <Alert className="mb-4 bg-paper ring-1 ring-line">
          {closure?.reason ? `Salon fermé : ${closure.reason}.` : "Le salon est fermé ce jour-là."}
        </Alert>
      )}

      <div
        aria-busy={status === "loading"}
        className={cn("transition-opacity duration-150", status !== "ready" && "opacity-50")}
      >
        {isDay && (
          <div className="md:hidden">
            <DayList
              data={shown}
              appointments={appointments}
              now={now}
              stylist={requested}
              onSelectStylist={(next) => go({ stylist: next?.slug ?? "tous" })}
              onOpen={openDetail}
              onAttendance={point}
            />
          </div>
        )}
        {!isDay && (
          <div className="md:hidden">
            <WeekList
              data={shown}
              dates={dates}
              now={now}
              stylist={requested}
              onOpenDay={(date) => go({ mode: "day", date })}
              onOpen={openDetail}
            />
          </div>
        )}
        {columns.length > 0 ? (
          <div className="max-md:hidden">
            <TimeGrid
              data={shown}
              appointments={appointments}
              columns={columns}
              now={now}
              highlightedId={highlightedId}
              onOpen={openDetail}
              onOpenAbsence={(absence) => setPanel({ kind: "absence", absence })}
              onCreate={startCreation}
              onDragChange={setIsDragging}
              onDrop={move}
              onRefusedDrop={(message) =>
                notify({ tone: "error", title: "Déplacement impossible", description: message })
              }
            />
          </div>
        ) : (
          <div className="max-md:hidden">
            <WeekOverview
              data={shown}
              dates={dates}
              onOpenDay={(date, stylistId) =>
                go({ mode: "day", date, stylist: (stylistId && stylistOf(stylistId)?.slug) || view.stylist })
              }
            />
          </div>
        )}
      </div>

      {isDay && cancelled.length > 0 && (
        <CancelledList appointments={cancelled} stylistOf={stylistOf} onOpen={openDetail} />
      )}

      {/* Au téléphone, la saisie reste sous le pouce. */}
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mt-5 flex justify-end gap-2 md:hidden">
        <Button className="h-13 shadow-raised" onClick={() => startCreation()}>
          <Plus aria-hidden />
          Rendez-vous
        </Button>
      </div>

      {detail && (
        <AppointmentPanel
          appointment={detail}
          stylist={stylistOf(detail.stylistId)}
          mark={markOf(data, detail, now)}
          now={now}
          isPending={isPending}
          onAttendance={(next) => point(detail, next)}
          onMove={() => setPanel({ kind: "move", appointment: detail })}
          onCancel={() => cancel(detail)}
          onClose={close}
        />
      )}
      {panel?.kind === "move" && (
        <MovePanel
          appointment={panel.appointment}
          team={data.stylists}
          now={now}
          today={data.today}
          onMove={move}
          onClose={close}
        />
      )}
      {panel?.kind === "create" && (
        <BookingPanel
          draft={panel.draft}
          catalogue={catalogue}
          team={data.stylists}
          now={now}
          today={data.today}
          onClose={close}
          onCreated={({ id, start, name }) => {
            close();
            setHighlightedId(id);
            notify({ title: "Rendez-vous enregistré", description: `${name}, ${formatDay(start)} à ${formatTime(start)}` });
            const date = localDateOf(start);
            if (date !== view.date && view.mode === "day") navigate({ ...view, date });
            else void reload();
          }}
        />
      )}
      {panel?.kind === "block" && (
        <BlockPanel
          date={view.date < data.today ? data.today : view.date}
          stylists={blockable}
          stylistId={requested?.id ?? user.stylistId}
          onClose={close}
          onDone={(date) => {
            close();
            if (date !== view.date && view.mode === "day") navigate({ ...view, date });
            else void reload();
          }}
        />
      )}
      {panel?.kind === "absence" && (
        <AbsenceDialog
          absence={panel.absence}
          stylist={stylistOf(panel.absence.stylistId ?? "")}
          canRemove={
            user.isOwner ||
            (panel.absence.stylistId === user.stylistId && panel.absence.kind !== "vacation")
          }
          onClose={close}
          onDone={() => {
            close();
            void reload();
          }}
        />
      )}
    </>
  );
}

/** « 28 déc. » : la date courte, sans le jour de la semaine et sans coupure de ligne. */
const shortDay = (date: LocalDate) =>
  formatLocalDateShort(date).replace(/^\S+\s/, "").replace(" ", "\u00a0");
function formatWeek(monday: LocalDate): string {
  const sunday = addDays(monday, 6);
  const isSameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return `${isSameMonth ? Number(monday.slice(8)) : shortDay(monday)} au ${shortDay(sunday)}`;
}
