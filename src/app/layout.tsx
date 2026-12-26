import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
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
  // Le salon n'existe pas : inutile de le faire apparaître dans les moteurs.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geist.variable} ${bricolage.variable}`}>
      <body>
        <a
          href="#contenu"
          className="fixed top-3 left-3 z-60 -translate-y-20 rounded-md bg-ink px-4 py-3 font-semibold text-paper focus:translate-y-0"
        >
          Aller au contenu
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
