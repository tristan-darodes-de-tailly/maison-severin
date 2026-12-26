"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { submitNotes } from "@/server/salon/customer-actions";
import { Button } from "../../ui/button";
import { TextAreaField } from "../../ui/field";
import { useSalonAction } from "../use-salon-action";

export function CustomerNotes({ id, notes }: { id: string; notes: string }) {
  const [text, setText] = useState(notes);
  const action = useSalonAction();
  const isChanged = text.trim() !== notes;
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(() => submitNotes({ id, notes: text }), { success: "Notes enregistrées" });
      }}
    >
      <TextAreaField
        label="Ce qu’il faut savoir"
        hint="Formule de couleur, habitudes, allergies. Le client ne les voit pas."
        optional
        rows={5}
        maxLength={1000}
        value={text}
        error={action.errors.notes}
        onChange={(event) => setText(event.currentTarget.value)}
      />
      <div className="mt-3 flex gap-2">
        <Button type="submit" variant="solid" size="sm" disabled={!isChanged || action.isPending}>
          {action.isPending && <LoaderCircle aria-hidden className="animate-spin" />}
          Enregistrer
        </Button>
        {isChanged && (
          <Button size="sm" variant="ghost" onClick={() => setText(notes)}>
            Annuler
          </Button>
        )}
      </div>
    </form>
  );
}
