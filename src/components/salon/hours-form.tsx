"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { WeeklyRange } from "@/domain/booking";
import type { ActionResult } from "@/server/salon/action-result";
import { Button } from "../ui/button";
import { ImpactDialog } from "./impact-dialog";
import { useSalonAction } from "./use-salon-action";
import { toDraft, toRanges, WeekHoursEditor } from "./week-hours-editor";

type Ranges = { weekday: number; startMinute: number; endMinute: number }[];

const signature = (ranges: Ranges) =>
  ranges
    .map(({ weekday, startMinute, endMinute }) => `${weekday}:${startMinute}-${endMinute}`)
    .toSorted()
    .join(" ");

/** Semaine type et son bouton d'enregistrement, actif dès qu'elle change. */
export function HoursForm({
  ranges,
  offLabel,
  success,
  onSubmit,
}: {
  ranges: Ranges;
  offLabel: string;
  success: string;
  onSubmit: (ranges: WeeklyRange[], acceptedIds: string[]) => Promise<ActionResult>;
}) {
  const [draft, setDraft] = useState(() => toDraft(ranges));
  const action = useSalonAction();
  const { run, isPending, errors } = action;
  const isChanged = signature(toRanges(draft)) !== signature(ranges);
  return (
    <>
      <WeekHoursEditor value={draft} onChange={setDraft} errors={errors} offLabel={offLabel} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="solid"
          disabled={!isChanged || isPending}
          onClick={() => {
            const next = toRanges(draft);
            run((acceptedIds) => onSubmit(next, acceptedIds), { success });
          }}
        >
          {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
          Enregistrer les horaires
        </Button>
        {isChanged && (
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(toDraft(ranges));
              action.clear();
            }}
          >
            Annuler
          </Button>
        )}
      </div>
      <ImpactDialog action={action} />
    </>
  );
}
