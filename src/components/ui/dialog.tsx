"use client";

import { useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import { cn } from "@/lib/cn";
import { Button } from "./button";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

interface DialogContentProps {
  title: string;
  description?: ReactNode;
  /** Boutons, alignés en bas. */
  footer?: ReactNode;
  children?: ReactNode;
  /** `side` : panneau à droite, qui laisse voir l'écran en dessous. */
  placement?: "center" | "side";
  className?: string;
}

const PLACEMENT = {
  center:
    "sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(32rem,calc(100vw-3rem))] sm:animate-dialog-in sm:rounded-xl",
  side: "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[calc(27rem+env(safe-area-inset-right))] sm:pr-[env(safe-area-inset-right)] sm:animate-panel-in sm:rounded-none sm:rounded-l-xl",
};

/** Boîte de dialogue : feuille qui monte du bas sur téléphone, centrée ou latérale ailleurs. */
export function DialogContent({
  title,
  description,
  footer,
  children,
  placement = "center",
  className,
}: DialogContentProps) {
  /** Élément à retrouver en fermant : beaucoup de boîtes s'ouvrent sans déclencheur déclaré. */
  const origin = useRef<HTMLElement | null>(null);

  return (
    <Primitive.Portal>
      <Primitive.Overlay
        className={cn(
          // Même rang que le contenu : une seconde boîte assombrit la première.
          "fixed inset-0 z-50 animate-overlay-in bg-ink/55",
          placement === "side" && "sm:bg-ink/25",
        )}
      />
      <Primitive.Content
        {...(description ? {} : { "aria-describedby": undefined })}
        data-placement={placement}
        onOpenAutoFocus={() => {
          const { activeElement } = document;
          origin.current = activeElement instanceof HTMLElement ? activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          const element = origin.current;
          if (!element?.isConnected || element === document.body) return;
          event.preventDefault();
          element.focus({ preventScroll: true });
        }}
        onEscapeKeyDown={(event) => {
          // Échap ferme d'abord la liste ouverte dans un champ de recherche.
          const { target } = event;
          if (target instanceof HTMLElement && target.role === "combobox" && target.ariaExpanded === "true") {
            event.preventDefault();
          }
        }}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] animate-sheet-in flex-col rounded-t-xl bg-paper shadow-overlay focus:outline-none",
          PLACEMENT[placement],
          className,
        )}
      >
        <header className="flex items-start gap-4 px-6 pt-6 pb-4">
          <div className="grid flex-1 gap-1">
            <Primitive.Title className="text-xl font-semibold tracking-tight">
              {title}
            </Primitive.Title>
            {description && (
              <Primitive.Description className="text-muted">{description}</Primitive.Description>
            )}
          </div>
          <Primitive.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Fermer" className="-mt-2 -mr-3">
              <X aria-hidden />
            </Button>
          </Primitive.Close>
        </header>
        {children && (
          <div
            className={cn(
              "flex-1 overflow-y-auto px-6 pt-1",
              footer ? "pb-6" : "pb-[max(1.5rem,calc(0.5rem+env(safe-area-inset-bottom)))]",
            )}
          >
            {children}
          </div>
        )}
        {footer && (
          <footer className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
            {footer}
          </footer>
        )}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
