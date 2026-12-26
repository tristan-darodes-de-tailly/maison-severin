import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { MAX_SERVICES } from "@/lib/booking-draft";
import { getBookingCalendar } from "@/server/booking/calendar";
import { getCatalogue } from "@/server/salon/public-data";

/** Créneaux libres pour une sélection : `?prestation=coupe-homme,barbe`. */
export async function GET(request: NextRequest) {
  const slugs = (request.nextUrl.searchParams.get("prestation") ?? "").split(",").slice(0, MAX_SERVICES);
  const services = (await getCatalogue()).flatMap((category) => category.services);
  const serviceIds = slugs.flatMap((slug) => services.find((service) => service.slug === slug)?.id ?? []);
  if (serviceIds.length === 0 || serviceIds.length !== slugs.length) {
    return NextResponse.json({ message: "Prestation inconnue." }, { status: 400 });
  }
  return NextResponse.json(await getBookingCalendar(db(), serviceIds), {
    headers: { "Cache-Control": "no-store" },
  });
}
