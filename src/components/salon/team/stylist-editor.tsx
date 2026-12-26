"use client";

import { LoaderCircle } from "lucide-react";
import type { StaffCredentials } from "@/server/salon/team";
import { submitStylist } from "@/server/salon/team-actions";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { TextField } from "../../ui/field";
import { useFocusFirstError } from "../../ui/use-focus-first-error";
import { useSalonAction } from "../use-salon-action";

export interface CreatedStylist {
  stylistId: string;
  firstName: string;
  credentials: StaffCredentials;
}

/** Nouveau coiffeur : son identité et l'adresse qui lui servira à se connecter. */
export function StylistEditor({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (created: CreatedStylist) => void;
}) {
  const { run, isPending, errors, failure } = useSalonAction();
  const form = useFocusFirstError(failure?.errors);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Nouveau coiffeur"
        description="Il sera réservable une fois ses horaires et ses prestations réglés."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Annuler</Button>
            </DialogClose>
            <Button type="submit" form="coiffeur" disabled={isPending}>
              {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
              Ajouter
            </Button>
          </>
        }
      >
        <form
          ref={form}
          id="coiffeur"
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const read = (name: string) => String(data.get(name));
            const firstName = read("firstName").trim();
            run(
              () =>
                submitStylist({
                  firstName,
                  lastName: read("lastName"),
                  title: read("title"),
                  email: read("email"),
                }),
              { onSuccess: (data) => onCreated({ ...data, firstName }) },
            );
          }}
        >
          <TextField label="Prénom" name="firstName" maxLength={80} autoComplete="off" error={errors.firstName} />
          <TextField label="Nom" name="lastName" maxLength={80} autoComplete="off" error={errors.lastName} />
          <TextField
            label="Spécialité"
            name="title"
            maxLength={60}
            hint="Affichée sur le site, comme « Coloriste »."
            className="sm:col-span-2"
            error={errors.title}
          />
          <TextField
            label="Courriel"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            hint="Pour se connecter à l’espace salon."
            className="sm:col-span-2"
            error={errors.email}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
