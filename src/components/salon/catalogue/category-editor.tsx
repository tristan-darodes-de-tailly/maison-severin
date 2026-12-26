"use client";

import { useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { removeCategory, submitCategory } from "@/server/salon/catalogue-actions";
import type { ManagedCategory } from "@/server/salon/catalogue";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { TextField } from "../../ui/field";
import { useFocusFirstError } from "../../ui/use-focus-first-error";
import { ConfirmDialog } from "../confirm-dialog";
import { useSalonAction } from "../use-salon-action";

export function CategoryEditor({
  category,
  onClose,
}: {
  category?: ManagedCategory;
  onClose: () => void;
}) {
  const { run, isPending, errors, failure } = useSalonAction();
  const form = useFocusFirstError(failure?.errors);
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          title={category ? "Modifier la catégorie" : "Nouvelle catégorie"}
          description={category ? undefined : "Elle apparaît sur le site dès sa première prestation."}
          footer={
            <>
              {category && category.services.length === 0 && (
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
              <Button type="submit" form="categorie" disabled={isPending}>
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                Enregistrer
              </Button>
            </>
          }
        >
          <form
            ref={form}
            id="categorie"
            noValidate
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              run(
                () =>
                  submitCategory({
                    id: category?.id,
                    name: String(data.get("name")),
                    description: String(data.get("description")),
                  }),
                {
                  success: category ? "Catégorie modifiée" : "Catégorie créée",
                  onSuccess: onClose,
                },
              );
            }}
          >
            <TextField
              label="Nom"
              name="name"
              maxLength={60}
              defaultValue={category?.name}
              error={errors.name}
            />
            <TextField
              label="Description"
              name="description"
              optional
              maxLength={160}
              defaultValue={category?.description}
              error={errors.description}
            />
          </form>
        </DialogContent>
      </Dialog>
      {isDeleting && category && (
        <ConfirmDialog
          title={`Supprimer « ${category.name} » ?`}
          description="Cette catégorie est vide."
          isPending={isPending}
          onClose={() => setIsDeleting(false)}
          onConfirm={() =>
            run(() => removeCategory(category.id), {
              success: "Catégorie supprimée",
              onSuccess: onClose,
            })
          }
        />
      )}
    </>
  );
}
