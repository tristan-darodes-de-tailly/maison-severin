import type { ReactNode } from "react";
import { CircleAlert, Info } from "lucide-react";
import { cn } from "@/lib/cn";

/** Message lié à un formulaire ou à une page. Une erreur est annoncée d'elle-même. */
export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "error";
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2.5 rounded-md px-4 py-3",
        tone === "error" ? "bg-danger-wash font-medium text-danger" : "bg-canvas text-soft",
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
