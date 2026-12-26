import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { agendaRange, readAgendaView } from "@/lib/agenda-link";
import { PRIVATE, refuseUnlessStaff } from "@/server/auth/api";
import { getAgenda } from "@/server/salon/agenda";

/** Agenda d'un jour ou d'une semaine : `?jour=2027-01-12&vue=semaine`. */
export async function GET(request: NextRequest) {
  const refusal = await refuseUnlessStaff();
  if (refusal) return refusal;
  const { date, mode } = readAgendaView(request.nextUrl.searchParams);
  if (!date) return NextResponse.json({ message: "Date invalide." }, { status: 400 });
  return NextResponse.json(await getAgenda(db(), agendaRange(mode, date)), PRIVATE);
}
