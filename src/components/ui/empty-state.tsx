import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { CombMark } from "../brand/logo";

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  /** Ce que la personne peut faire ensuite. */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, children, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "grid justify-items-start gap-3 rounded-lg border border-dashed border-line-strong p-6 sm:p-10",
        className,
      )}
    >
      <CombMark className="h-7 text-line-strong" />
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {children && <div className="max-w-prose text-muted">{children}</div>}
      {action && <div className="mt-3 flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}
