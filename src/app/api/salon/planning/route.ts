import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { isLocalDate } from "@/lib/time";
import { PRIVATE, refuseUnlessStaff } from "@/server/auth/api";
import { loadPlanning, loadSettings } from "@/server/booking/planning";

const uuid = z.uuid();

/**
 * Présence et occupation de l'équipe un jour donné, pour contrôler une heure
 * pendant la saisie : `?jour=2027-01-12&sauf=<rendez-vous à déplacer>`.
 */
export async function GET(request: NextRequest) {
  const refusal = await refuseUnlessStaff();
  if (refusal) return refusal;
  const day = request.nextUrl.searchParams.get("jour") ?? "";
  if (!isLocalDate(day)) return NextResponse.json({ message: "Date invalide." }, { status: 400 });
  const ignored = uuid.safeParse(request.nextUrl.searchParams.get("sauf"));
  const settings = await loadSettings(db());
  const planning = await loadPlanning(db(), settings, {
    from: day,
    to: day,
    ignoreAppointmentId: ignored.data,
  });
  return NextResponse.json(planning, PRIVATE);
}
