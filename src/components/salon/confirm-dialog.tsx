"use client";

import { LoaderCircle } from "lucide-react";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent } from "../ui/dialog";

/** Dernière question avant une action qui ne se rattrape pas. */
export function ConfirmDialog({
  title,
  description,
  isPending,
  confirmLabel = "Supprimer",
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  isPending: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={title}
        description={description}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Garder</Button>
            </DialogClose>
            <Button variant="danger" disabled={isPending} onClick={onConfirm}>
              {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
              {confirmLabel}
            </Button>
          </>
        }
      />
    </Dialog>
  );
}
