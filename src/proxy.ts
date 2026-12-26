import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { loginPathFor, SESSION_COOKIE } from "@/lib/auth-routes";
import { manageTokenExists } from "@/server/booking/manage-token";

const PERSONAL_LINK = /^\/rendez-vous\/([^/]*)/;

/**
 * Deux filtres avant le rendu :
 * - un lien personnel inconnu répond 404. Une page prérendue commence à partir
 *   avec le code 200 avant d'avoir lu la base : il serait trop tard pour elle ;
 * - sans cookie de session, on renvoie tout de suite vers la connexion. Ce n'est
 *   pas un contrôle d'accès ; la session et le rôle sont vérifiés en base par
 *   `requireRole` dans chaque page et chaque action.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const personalLink = PERSONAL_LINK.exec(pathname);
  if (personalLink) {
    if (await manageTokenExists(db(), personalLink[1])) return NextResponse.next();
    // Aucune page à cette adresse : Next.js rend `not-found.tsx`.
    return NextResponse.rewrite(new URL("/introuvable", request.url), { status: 404 });
  }

  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL(loginPathFor(pathname + search), request.url));
}

export const config = {
  matcher: ["/salon/:path*", "/compte/:path*", "/rendez-vous/:path*"],
};
