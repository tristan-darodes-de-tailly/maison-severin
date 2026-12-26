import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/cn";

const TONES = {
  info: { icon: Info, className: "bg-canvas text-soft" },
  success: { icon: CircleCheck, className: "bg-completed-wash font-medium text-completed" },
  error: { icon: CircleAlert, className: "bg-danger-wash font-medium text-danger" },
} as const;

/** Message lié à un formulaire ou à une page. Une erreur est annoncée d'elle-même. */
export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: colors } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2.5 rounded-md px-4 py-3",
        colors,
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
