import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Tailles propres au projet, à ne pas confondre avec des couleurs `text-*`.
const merge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["title", "display"] }] } },
});

/** Assemble des classes ; la dernière l'emporte en cas de conflit. */
export function cn(...classes: ClassValue[]): string {
  return merge(clsx(classes));
}
