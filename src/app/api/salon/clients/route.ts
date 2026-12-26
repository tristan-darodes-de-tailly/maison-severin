import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { PRIVATE, refuseUnlessStaff } from "@/server/auth/api";
import { suggestCustomers } from "@/server/salon/customers";

/** Suggestions de clients pendant la saisie : `?q=helene`. */
export async function GET(request: NextRequest) {
  const refusal = await refuseUnlessStaff();
  if (refusal) return refusal;
  const search = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  return NextResponse.json(await suggestCustomers(db(), search), PRIVATE);
}
