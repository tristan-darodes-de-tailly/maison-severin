"use client";

import { useActionState } from "react";
import { cancelByToken, type CancelState } from "@/server/booking/actions";
import { Alert } from "../ui/alert";
import { Button, type ButtonProps } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "../ui/dialog";
import { SubmitButton } from "../ui/submit-button";

const INITIAL: CancelState = {};

/** Annulation, toujours confirmée : le créneau repart aussitôt en vente. */
export function CancelDialog({
  token,
  when,
  ...props
}: { token: string; /** « mardi 12 janvier à 14:30 » */ when: string } & Omit<ButtonProps, "asChild">) {
  const [{ message }, action] = useActionState(cancelByToken, INITIAL);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" {...props}>
          Annuler
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Annuler ce rendez-vous ?"
        description={`Votre rendez-vous du ${when} sera annulé et le créneau proposé à d’autres clients.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Le garder</Button>
            </DialogClose>
            <form action={action} className="grid">
              <input type="hidden" name="jeton" value={token} />
              <SubmitButton variant="danger">Annuler le rendez-vous</SubmitButton>
            </form>
          </>
        }
      >
        {message && <Alert tone="error">{message}</Alert>}
      </DialogContent>
    </Dialog>
  );
}
