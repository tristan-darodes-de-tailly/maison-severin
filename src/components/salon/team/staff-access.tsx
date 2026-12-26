"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import type { StaffCredentials, StaffMember } from "@/server/salon/team";
import { renewPassword } from "@/server/salon/team-actions";
import { Button } from "../../ui/button";
import { CopyButton } from "../../ui/copy-button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { ConfirmDialog } from "../confirm-dialog";
import { useSalonAction } from "../use-salon-action";

/** Identifiants à transmettre. Le mot de passe ne sera plus jamais affiché. */
export function CredentialsDialog({
  title,
  credentials: { email, password },
  onClose,
}: {
  title: string;
  credentials: StaffCredentials;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={title}
        description="Transmettez ces identifiants vous-même. Le mot de passe ne sera plus affiché."
        footer={
          <DialogClose asChild>
            <Button variant="solid">C’est noté</Button>
          </DialogClose>
        }
      >
        <div className="flex items-end justify-between gap-4 rounded-md bg-canvas p-4">
          <dl className="grid min-w-0 gap-3">
            <div>
              <dt className="text-sm text-muted">Courriel</dt>
              <dd className="font-medium break-words select-all">{email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Mot de passe</dt>
              <dd className="text-lg font-semibold select-all">{password}</dd>
            </div>
          </dl>
          <CopyButton text={`${email}\n${password}`} copied="Identifiants copiés" />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Compte d'un coiffeur : son adresse, et un nouveau mot de passe s'il l'a perdu. */
export function StaffAccess({ member }: { member: StaffMember }) {
  const { run, isPending } = useSalonAction();
  const [isConfirming, setIsConfirming] = useState(false);
  const [credentials, setCredentials] = useState<StaffCredentials | null>(null);
  const { firstName, active, user } = member;

  if (!user) return <p className="text-muted">Aucun compte rattaché.</p>;
  return (
    <>
      <p className="font-medium break-words">{user.email}</p>
      <p className="mt-0.5 text-sm text-muted">
        {user.role === "owner"
          ? "Gérant : tout l’espace salon."
          : active
            ? "Coiffeur : l’agenda et les clients."
            : "Accès coupé tant que le coiffeur est inactif."}
      </p>
      {user.role === "staff" && active && (
        <Button variant="outline" className="mt-4" onClick={() => setIsConfirming(true)}>
          <KeyRound aria-hidden />
          Nouveau mot de passe
        </Button>
      )}
      {isConfirming && (
        <ConfirmDialog
          title={`Changer le mot de passe de ${firstName} ?`}
          description="L’ancien ne marchera plus et ses appareils seront déconnectés."
          confirmLabel="Changer"
          isPending={isPending}
          onClose={() => setIsConfirming(false)}
          onConfirm={() =>
            run(() => renewPassword(member.id), {
              onSuccess: (data) => {
                setIsConfirming(false);
                setCredentials(data.credentials);
              },
            })
          }
        />
      )}
      {credentials && (
        <CredentialsDialog
          title={`Nouveau mot de passe de ${firstName}`}
          credentials={credentials}
          onClose={() => setCredentials(null)}
        />
      )}
    </>
  );
}
