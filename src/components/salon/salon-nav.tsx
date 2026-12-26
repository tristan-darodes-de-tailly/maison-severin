"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis } from "lucide-react";
import type { UserRole } from "@/db/schema";
import { cn } from "@/lib/cn";
import { SignOutButton } from "../account/sign-out-button";
import { Dialog, DialogContent, DialogTrigger } from "../ui/dialog";
import { isCurrent, salonLinksFor } from "./navigation";

/** Menu latéral : icônes et libellés courts sur tablette, lignes sur grand écran. */
export function SideNav({ role }: { role: UserRole }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Espace salon">
      <ul className="grid gap-1">
        {salonLinksFor(role).map((link) => {
          const current = isCurrent(link, pathname);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex items-center rounded-md font-medium text-soft transition-colors hover:bg-sunken hover:text-ink",
                  "flex-col gap-1 px-1 py-2.5 text-xs xl:h-11 xl:flex-row xl:gap-3 xl:px-3 xl:py-0 xl:text-base",
                  current && "bg-ink text-paper hover:bg-ink hover:text-paper",
                )}
              >
                <link.icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const PRIMARY_COUNT = 3;

/** Barre basse sur téléphone : trois écrans fréquents, le reste derrière « Plus ». */
export function BottomNav({ role, userName }: { role: UserRole; userName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = salonLinksFor(role);
  const primary = links.slice(0, PRIMARY_COUNT);
  const secondary = links.slice(PRIMARY_COUNT);
  const isSecondaryCurrent = secondary.some((link) => isCurrent(link, pathname));
  const itemStyle = (current: boolean) =>
    cn(
      "relative flex w-full flex-col items-center gap-1 pt-3 pb-2 text-xs font-medium text-muted",
      "focus-visible:-outline-offset-4",
      current &&
        "text-ink before:absolute before:top-0 before:h-[3px] before:w-10 before:rounded-b-full before:bg-ink",
    );

  return (
    <nav
      aria-label="Espace salon"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex *:flex-1">
        {primary.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={isCurrent(link, pathname) ? "page" : undefined}
              className={itemStyle(isCurrent(link, pathname))}
            >
              <link.icon aria-hidden className="size-6" strokeWidth={1.75} />
              {link.label}
            </Link>
          </li>
        ))}
        <li>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger className={itemStyle(isSecondaryCurrent)}>
              <Ellipsis aria-hidden className="size-6" strokeWidth={1.75} />
              Plus
            </DialogTrigger>
            <DialogContent
              title={userName}
              description={role === "owner" ? "Gérant" : "Coiffeur"}
              footer={<SignOutButton variant="outline" className="w-full" />}
            >
              <ul className="-mx-3 grid gap-1">
                {secondary.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onNavigate={() => setOpen(false)}
                      aria-current={isCurrent(link, pathname) ? "page" : undefined}
                      className="flex h-13 items-center gap-3.5 rounded-md px-3 text-lg font-medium hover:bg-canvas aria-[current=page]:bg-canvas"
                    >
                      <link.icon aria-hidden className="size-5.5" strokeWidth={1.75} />
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </DialogContent>
          </Dialog>
        </li>
      </ul>
    </nav>
  );
}
