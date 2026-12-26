import { NextResponse } from "next/server";
import { db } from "@/db";
import { getRescheduleCalendar } from "@/server/booking/calendar";
import { findByManageToken } from "@/server/booking/service";

/** Créneaux où ce rendez-vous peut être déplacé. */
export async function GET(
  _: Request,
  { params }: RouteContext<"/rendez-vous/[token]/disponibilites">,
) {
  const appointment = await findByManageToken(db(), (await params).token);
  if (!appointment) return NextResponse.json({ message: "Rendez-vous introuvable." }, { status: 404 });
  return NextResponse.json(await getRescheduleCalendar(db(), appointment), {
    headers: { "Cache-Control": "no-store" },
  });
}
