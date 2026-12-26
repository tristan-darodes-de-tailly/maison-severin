"use client";

import { createContext, use, useCallback, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { Toast as Primitive } from "radix-ui";
import { cn } from "@/lib/cn";

interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: "success" | "error";
  /** Geste proposé dans la foulée, par exemple annuler. */
  action?: { label: string; onSelect: () => void };
}

type Notify = (message: Omit<ToastMessage, "id" | "tone"> & { tone?: ToastMessage["tone"] }) => void;

const ToastContext = createContext<Notify | null>(null);

/** Affiche une notification : `const notify = useToast(); notify({ title: "…" })`. */
export function useToast(): Notify {
  const notify = use(ToastContext);
  if (!notify) throw new Error("useToast s’utilise sous un ToastProvider.");
  return notify;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const notify = useCallback<Notify>((message) => {
    // Une seule à la fois : la précédente parle d'un état déjà dépassé.
    setMessages((current) => [
      { tone: "success", ...message, id: (current.at(-1)?.id ?? 0) + 1 },
    ]);
  }, []);
  const remove = (id: number) =>
    setMessages((current) => current.filter((message) => message.id !== id));

  return (
    <ToastContext value={notify}>
      <Primitive.Provider label="Notification" swipeDirection="right" duration={6000}>
        {children}
        {messages.map(({ id, title, description, tone, action }) => (
          <Primitive.Root
            key={id}
            // Une erreur interrompt le lecteur d'écran, une confirmation attend.
            type={tone === "error" ? "foreground" : "background"}
            onOpenChange={(open) => !open && remove(id)}
            className="flex animate-toast-in items-start gap-3 rounded-lg bg-ink p-4 text-paper shadow-overlay data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)"
          >
            {tone === "error" ? (
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-vermilion" />
            ) : (
              <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-[#5fd6ab]" />
            )}
            <div className="flex-1">
              <Primitive.Title className="font-semibold">{title}</Primitive.Title>
              {description && (
                <Primitive.Description className="text-sm text-paper/80">
                  {description}
                </Primitive.Description>
              )}
              {action && (
                <Primitive.Action
                  altText={action.label}
                  onClick={action.onSelect}
                  className="mt-1 rounded-sm font-semibold underline decoration-paper/50 underline-offset-4 hover:decoration-paper focus-visible:outline-paper"
                >
                  {action.label}
                </Primitive.Action>
              )}
            </div>
            <Primitive.Close
              aria-label="Fermer la notification"
              className="-m-1.5 rounded-sm p-1.5 hover:bg-paper/15 focus-visible:outline-paper"
            >
              <X aria-hidden className="size-5" />
            </Primitive.Close>
          </Primitive.Root>
        ))}
        <Primitive.Viewport
          className={cn(
            // En haut sur téléphone, où le bas porte la navigation et les dialogues.
            "fixed inset-x-4 top-[calc(1rem+env(safe-area-inset-top))] z-60 grid gap-2 outline-none",
            "md:inset-x-auto md:top-auto md:right-[max(1.5rem,env(safe-area-inset-right))] md:bottom-[max(1.5rem,env(safe-area-inset-bottom))] md:w-96",
            // À côté d'un panneau latéral ouvert, dont le pied porte les boutons.
            "md:max-lg:[body:has([data-placement=side])_&]:bottom-24",
            "[body:has([data-placement=side])_&]:lg:right-[calc(27rem+1.5rem)]",
          )}
        />
      </Primitive.Provider>
    </ToastContext>
  );
}
