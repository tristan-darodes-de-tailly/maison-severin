"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "./button";

/** Bouton d'envoi d'un formulaire à action serveur : se verrouille pendant l'envoi. */
export function SubmitButton({ children, disabled, ...props }: Omit<ButtonProps, "asChild">) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={disabled || pending} aria-busy={pending} {...props}>
      {pending && <LoaderCircle aria-hidden className="animate-spin" />}
      {children}
    </Button>
  );
}
