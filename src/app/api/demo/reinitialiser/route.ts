import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { env } from "@/lib/env";
import { seedDemo } from "@/server/demo/seed";
import { CACHE_TAGS } from "@/server/salon/public-data";

/** Le peuplement prend quelques secondes, davantage si la base est lointaine. */
export const maxDuration = 60;

function isAuthorized(request: NextRequest, secret: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const received = request.headers.get("authorization") ?? "";
  return timingSafeEqual(digest(received), digest(`Bearer ${secret}`));
}

/** Remise à zéro nocturne des données. Fermée sans mode démonstration ni secret. */
async function reset(request: NextRequest) {
  const { DEMO_MODE, CRON_SECRET } = env();
  if (!DEMO_MODE || !CRON_SECRET) return new NextResponse(null, { status: 404 });
  if (!isAuthorized(request, CRON_SECRET)) return new NextResponse(null, { status: 401 });

  const summary = await seedDemo(db());
  for (const tag of Object.values(CACHE_TAGS)) revalidateTag(tag, { expire: 0 });
  return NextResponse.json(summary);
}

// Vercel Cron appelle en GET ; POST reste le verbe naturel pour un appel manuel.
export { reset as GET, reset as POST };
