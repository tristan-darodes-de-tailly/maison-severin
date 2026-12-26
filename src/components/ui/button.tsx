import type { ComponentProps } from "react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/cn";

const VARIANTS = {
  /** Action principale : une seule par écran. */
  primary:
    "bg-vermilion text-ink hover:bg-vermilion-bright active:bg-vermilion disabled:bg-sunken disabled:text-muted",
  solid: "bg-ink text-paper hover:bg-soft disabled:bg-sunken disabled:text-muted",
  outline:
    "bg-paper text-ink ring-1 ring-inset ring-line-strong hover:bg-canvas hover:ring-ink disabled:text-muted disabled:ring-line",
  ghost: "text-ink hover:bg-sunken disabled:text-muted",
  danger: "bg-danger text-paper hover:bg-danger/90 disabled:bg-sunken disabled:text-muted",
} as const;

const SIZES = {
  sm: "h-9 gap-1.5 rounded-sm px-3 text-sm",
  md: "h-11 gap-2 rounded-md px-4.5 text-base",
  lg: "h-14 gap-2.5 rounded-md px-7 text-lg max-[22.4rem]:px-4.5 max-[22.4rem]:text-base",
  icon: "size-11 rounded-md",
} as const;

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Applique l'apparence à l'enfant, par exemple un `Link`. */
  asChild?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  asChild = false,
  className,
  type,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      type={asChild ? undefined : (type ?? "button")}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap select-none",
        "transition-[background-color,box-shadow,transform] duration-150 active:translate-y-px disabled:pointer-events-none",
        "[&_svg]:size-[1.15em] [&_svg]:shrink-0",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
