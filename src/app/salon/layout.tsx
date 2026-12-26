import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { SalonShell, SalonShellFallback } from "@/components/salon/salon-shell";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = {
  title: { default: "Espace salon", template: "%s | Espace salon" },
};

export default function SalonLayout({ children }: LayoutProps<"/salon">) {
  return (
    <Suspense fallback={<SalonShellFallback />}>
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}

/**
 * La mise en page n'est pas réévaluée à chaque navigation : ce contrôle ne
 * dispense aucune page d'appeler `requireStaff` ou `requireOwner`.
 */
async function ProtectedShell({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  return <SalonShell user={user}>{children}</SalonShell>;
}
