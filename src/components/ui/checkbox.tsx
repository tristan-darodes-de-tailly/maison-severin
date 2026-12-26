import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface CheckboxProps extends Omit<ComponentProps<"input">, "type"> {
  label: ReactNode;
  hint?: ReactNode;
}

/** Case à cocher native, redessinée. Toute la ligne est cliquable. */
export function Checkbox({ label, hint, className, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "grid cursor-pointer grid-cols-[auto_1fr] gap-x-3 py-1 has-disabled:cursor-default has-disabled:text-muted",
        className,
      )}
    >
      <span className="relative mt-px size-5.5">
        <input
          type="checkbox"
          className={cn(
            "peer size-full appearance-none rounded-sm bg-paper ring-1 ring-inset ring-line-strong transition-colors",
            "checked:bg-ink checked:ring-ink hover:ring-ink disabled:bg-sunken disabled:ring-line",
          )}
          {...props}
        />
        <svg
          aria-hidden
          viewBox="0 0 22 22"
          className="pointer-events-none absolute inset-0 hidden fill-none stroke-paper stroke-[2.5] peer-checked:block"
        >
          <path d="m5.5 11.5 3.8 3.8 7.2-8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="leading-snug">
        {label}
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );
}
