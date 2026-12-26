"use client";

import { cn } from "@/lib/cn";

/** Interrupteur : l'effet est immédiat, sans bouton d'enregistrement. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Nom complet pour les lecteurs d'écran. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group relative inline-flex h-11 w-12 shrink-0 items-center rounded-sm disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "flex h-7 w-12 items-center rounded-full p-1 transition-colors",
          checked ? "bg-ink" : "bg-line-strong group-hover:bg-muted",
        )}
      >
        <span
          className={cn(
            "size-5 rounded-full bg-paper transition-transform duration-150",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}
