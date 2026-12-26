"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

export function DialogExample() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Ouvrir un dialogue</Button>
      </DialogTrigger>
      <DialogContent
        title="Annuler ce rendez-vous ?"
        description="Le créneau sera proposé à d’autres clients."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Garder le rendez-vous</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button variant="danger">Annuler le rendez-vous</Button>
            </DialogClose>
          </>
        }
      />
    </Dialog>
  );
}

export function ToastExample() {
  const notify = useToast();
  return (
    <>
      <Button
        variant="outline"
        onClick={() => notify({ title: "Rendez-vous déplacé", description: "Mardi 12 janvier à 15:00" })}
      >
        Notifier une réussite
      </Button>
      <Button
        variant="outline"
        onClick={() => notify({ tone: "error", title: "Créneau déjà pris" })}
      >
        Notifier une erreur
      </Button>
    </>
  );
}
