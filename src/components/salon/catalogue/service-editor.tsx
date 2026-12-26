"use client";

import { useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { removeService, submitService } from "@/server/salon/catalogue-actions";
import type { ManagedCategory, ManagedService } from "@/server/salon/catalogue";
import { Button } from "../../ui/button";
import { Checkbox } from "../../ui/checkbox";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { SelectField, TextField } from "../../ui/field";
import { useFocusFirstError } from "../../ui/use-focus-first-error";
import { ConfirmDialog } from "../confirm-dialog";
import { ImpactDialog } from "../impact-dialog";
import { useSalonAction } from "../use-salon-action";

export interface TeamOption {
  id: string;
  firstName: string;
  active: boolean;
}

const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    useGrouping: false,
  });

/** Création ou modification d'une prestation. */
export function ServiceEditor({
  service,
  categoryId,
  categories,
  team,
  onClose,
}: {
  /** Absente : nouvelle prestation. */
  service?: ManagedService;
  categoryId: string;
  categories: ManagedCategory[];
  team: TeamOption[];
  onClose: () => void;
}) {
  const action = useSalonAction();
  const { run, isPending, errors, failure } = action;
  const form = useFocusFirstError(failure?.errors);
  const [stylistIds, setStylistIds] = useState(service?.stylistIds ?? []);
  const [isDeleting, setIsDeleting] = useState(false);

  const submit = (data: FormData) => {
    const read = (name: string) => String(data.get(name) ?? "");
    const number = (name: string) => (read(name).trim() === "" ? Number.NaN : Number(read(name)));
    run(
      (acceptedIds) =>
        submitService({
          id: service?.id,
          categoryId: read("categoryId"),
          name: read("name"),
          description: read("description"),
          durationMinutes: number("durationMinutes"),
          bufferMinutes: number("bufferMinutes"),
          price: read("price"),
          stylistIds,
          acceptedIds,
        }),
      {
        success: service ? "Prestation modifiée" : "Prestation créée",
        description: "Le site public est à jour.",
        onSuccess: onClose,
      },
    );
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          placement="side"
          title={service ? "Modifier la prestation" : "Nouvelle prestation"}
          description={
            service && service.bookings > 0
              ? "Les rendez-vous déjà pris gardent leur durée et leur prix."
              : undefined
          }
          footer={
            <>
              {service && service.bookings === 0 && (
                <Button
                  variant="ghost"
                  className="text-danger sm:mr-auto"
                  disabled={isPending}
                  onClick={() => setIsDeleting(true)}
                >
                  <Trash2 aria-hidden />
                  Supprimer
                </Button>
              )}
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              <Button type="submit" form="prestation" disabled={isPending}>
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                Enregistrer
              </Button>
            </>
          }
        >
          <form
            ref={form}
            id="prestation"
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit(new FormData(event.currentTarget));
            }}
          >
            <TextField
              label="Nom"
              name="name"
              maxLength={80}
              defaultValue={service?.name}
              error={errors.name}
            />
            <TextField
              label="Description"
              name="description"
              optional
              maxLength={160}
              hint="Une phrase courte, visible sur le site."
              defaultValue={service?.description}
              error={errors.description}
            />
            <SelectField
              label="Catégorie"
              name="categoryId"
              defaultValue={categoryId}
              error={errors.categoryId}
            >
              {categories.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
            <div className="grid grid-cols-3 gap-3">
              <TextField
                label="Prix (€)"
                name="price"
                inputMode="decimal"
                defaultValue={service && euros(service.priceCents)}
                error={errors.price}
              />
              <TextField
                label="Durée (min)"
                name="durationMinutes"
                type="number"
                step={5}
                min={5}
                max={480}
                defaultValue={service?.durationMinutes ?? 30}
                error={errors.durationMinutes}
              />
              <TextField
                label="Battement"
                name="bufferMinutes"
                type="number"
                step={5}
                min={0}
                max={120}
                defaultValue={service?.bufferMinutes ?? 5}
                error={errors.bufferMinutes}
              />
            </div>
            <p className="-mt-2 text-sm text-muted">
              Le battement, en minutes, sert à nettoyer le poste. Le client ne le voit pas.
            </p>
            <fieldset>
              <legend className="text-sm font-semibold">Réalisée par</legend>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                {team.map((stylist) => (
                  <Checkbox
                    key={stylist.id}
                    label={stylist.firstName}
                    hint={stylist.active ? undefined : "Inactif"}
                    checked={stylistIds.includes(stylist.id)}
                    onChange={(event) =>
                      setStylistIds(
                        event.currentTarget.checked
                          ? [...stylistIds, stylist.id]
                          : stylistIds.filter((id) => id !== stylist.id),
                      )
                    }
                  />
                ))}
              </div>
              {stylistIds.length === 0 && (
                <p className="mt-2 text-sm text-muted">
                  Sans coiffeur, la prestation s’affiche mais ne se réserve pas.
                </p>
              )}
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
      <ImpactDialog action={action} />
      {isDeleting && service && (
        <ConfirmDialog
          title={`Supprimer « ${service.name} » ?`}
          description="Elle n’a jamais été réservée : rien d’autre ne sera perdu."
          isPending={isPending}
          onClose={() => setIsDeleting(false)}
          onConfirm={() =>
            run(() => removeService(service.id), { success: "Prestation supprimée", onSuccess: onClose })
          }
        />
      )}
    </>
  );
}
