"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { ManagedCategory } from "@/server/salon/catalogue";
import { submitSkills } from "@/server/salon/team-actions";
import { Button } from "../../ui/button";
import { Checkbox } from "../../ui/checkbox";
import { ImpactDialog } from "../impact-dialog";
import { useSalonAction } from "../use-salon-action";

/** Prestations réalisées par un coiffeur, rangées comme au catalogue. */
export function SkillsForm({
  stylistId,
  serviceIds,
  catalogue,
}: {
  stylistId: string;
  serviceIds: string[];
  catalogue: ManagedCategory[];
}) {
  const [selected, setSelected] = useState(serviceIds);
  const action = useSalonAction();
  const isChanged =
    selected.length !== serviceIds.length || selected.some((id) => !serviceIds.includes(id));
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {catalogue
          .filter(({ services }) => services.length > 0)
          .map((category) => (
            <fieldset key={category.id} className="min-w-0">
              <legend className="mb-1 text-sm font-semibold text-muted">{category.name}</legend>
              {category.services.map((service) => (
                <Checkbox
                  key={service.id}
                  label={service.name}
                  hint={service.active ? undefined : "Hors ligne"}
                  checked={selected.includes(service.id)}
                  onChange={(event) =>
                    setSelected(
                      event.currentTarget.checked
                        ? [...selected, service.id]
                        : selected.filter((id) => id !== service.id),
                    )
                  }
                />
              ))}
            </fieldset>
          ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          variant="solid"
          disabled={!isChanged || action.isPending}
          onClick={() =>
            action.run(
              (acceptedIds) => submitSkills({ stylistId, serviceIds: selected, acceptedIds }),
              { success: "Prestations enregistrées" },
            )
          }
        >
          {action.isPending && <LoaderCircle aria-hidden className="animate-spin" />}
          Enregistrer les prestations
        </Button>
        {isChanged && (
          <Button variant="ghost" onClick={() => setSelected(serviceIds)}>
            Annuler
          </Button>
        )}
      </div>
      <ImpactDialog action={action} />
    </>
  );
}
