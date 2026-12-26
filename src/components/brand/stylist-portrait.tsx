import type { ReactNode } from "react";
import type { StylistPattern } from "@/db/schema";
import { cn } from "@/lib/cn";

/**
 * Portrait sans photo : l'initiale du coiffeur, dessinée avec la matière qu'il
 * travaille (raide, ondulée, dégradée, bouclée).
 */
const LOOKS: Record<StylistPattern, { ground: string; letter: string }> = {
  straight: { ground: "bg-vermilion", letter: "fill-ink" },
  wave: { ground: "bg-ink", letter: "fill-paper" },
  fade: { ground: "bg-[#cdd5de]", letter: "fill-ink" },
  curl: { ground: "bg-sunken", letter: "fill-vermilion" },
};

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Mèches retirées de la lettre, tracées en noir dans un masque. */
const STRANDS: Record<StylistPattern, ReactNode> = {
  straight: range(17).map((index) => (
    <path key={index} d={`M${index * 12} 0V220`} strokeWidth="2.6" />
  )),
  wave: range(20).map((index) => (
    <path
      key={index}
      d={`M-10 ${index * 13} q 17 -13 34 0 t 34 0 t 34 0 t 34 0 t 34 0 t 34 0 t 34 0`}
      strokeWidth="2.8"
    />
  )),
  // De plus en plus épaisses vers le bas, comme un dégradé de nuque.
  fade: range(19).map((index) => (
    <path key={index} d={`M0 ${20 + index * 11.5}H200`} strokeWidth={0.4 + index * 0.55} />
  )),
  curl: range(11).flatMap((row) =>
    range(10).map((column) => (
      <circle
        key={`${row}-${column}`}
        cx={column * 22 + (row % 2) * 11}
        cy={row * 22}
        r="7.4"
        strokeWidth="3"
      />
    )),
  ),
};

export function StylistPortrait({
  slug,
  firstName,
  pattern,
  className,
}: {
  slug: string;
  firstName: string;
  pattern: StylistPattern;
  className?: string;
}) {
  const { ground, letter } = LOOKS[pattern];
  const maskId = `meches-${slug}`;
  return (
    <svg aria-hidden viewBox="0 0 200 220" className={cn("block h-auto w-full", ground, className)}>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="220">
        <rect width="200" height="220" fill="white" />
        <g fill="none" stroke="black">
          {STRANDS[pattern]}
        </g>
      </mask>
      <g mask={`url(#${maskId})`}>
        <text
          x="100"
          y="186"
          textAnchor="middle"
          className={cn("font-display text-[224px] font-extrabold", letter)}
        >
          {firstName.charAt(0)}
        </text>
      </g>
    </svg>
  );
}
