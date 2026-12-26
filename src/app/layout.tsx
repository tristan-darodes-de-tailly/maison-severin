import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import { ServiceWorker } from "@/components/service-worker";
import { ToastProvider } from "@/components/ui/toast";
import { env } from "@/lib/env";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-bricolage",
});

export const metadata: Metadata = {
  metadataBase: new URL(env().APP_URL),
  title: { default: "Maison Séverin, coiffeur et barbier à Lyon", template: "%s | Maison Séverin" },
  description:
    "Réservez votre coupe, votre couleur ou votre barbe en ligne, à toute heure. Salon fictif, application de démonstration.",
  appleWebApp: { title: "Séverin", statusBarStyle: "default" },
  // Le salon n'existe pas : inutile de le faire apparaître dans les moteurs.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  // Sans quoi les marges `env(safe-area-inset-*)` valent zéro sur iPhone.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // L’attribut suspend le défilement doux pendant un changement de page.
    <html lang="fr" data-scroll-behavior="smooth" className={`${geist.variable} ${bricolage.variable}`}>
      <body>
        <a
          href="#contenu"
          className="sr-only z-60 rounded-md bg-ink font-semibold text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-3"
        >
          Aller au contenu
        </a>
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
