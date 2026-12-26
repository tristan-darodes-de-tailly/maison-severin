"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/server/auth/actions";
import { Button, type ButtonProps } from "../ui/button";

/**
 * Déconnexion. Le rechargement complet vide la mémoire du navigateur : aucune
 * page de la session précédente ne reste affichable.
 */
export function SignOutButton({
  children = "Se déconnecter",
  ...props
}: Omit<ButtonProps, "asChild" | "onClick">) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await signOut();
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/connexion");
        })
      }
      {...props}
    >
      <LogOut aria-hidden />
      {children}
    </Button>
  );
}
