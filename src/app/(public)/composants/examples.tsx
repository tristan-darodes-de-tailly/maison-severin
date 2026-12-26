"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SegmentedButtons } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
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

export function SwitchExample() {
  const [isOn, setIsOn] = useState(true);
  const [view, setView] = useState("jour");
  return (
    <div className="flex flex-wrap items-center gap-6">
      <SegmentedButtons
        label="Vue"
        options={[
          { key: "jour", label: "Jour", current: view === "jour", onSelect: () => setView("jour") },
          { key: "semaine", label: "Semaine", current: view === "semaine", onSelect: () => setView("semaine") },
        ]}
      />
      <Switch label="Prestation en ligne" checked={isOn} onChange={setIsOn} />
    </div>
  );
}
