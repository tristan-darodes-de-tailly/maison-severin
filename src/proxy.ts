import { NextResponse, type NextRequest } from "next/server";
import { loginPathFor, SESSION_COOKIE } from "@/lib/auth-routes";

/**
 * Premier filtre : sans cookie de session, on renvoie tout de suite vers la
 * connexion. Ce n'est pas un contrôle d'accès ; la session et le rôle sont
 * vérifiés en base par `requireRole` dans chaque page et chaque action.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(loginPathFor(pathname + search), request.url));
}

export const config = {
  matcher: ["/salon/:path*", "/compte/:path*"],
};
