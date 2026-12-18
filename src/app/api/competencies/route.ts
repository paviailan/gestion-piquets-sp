import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { competencies } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns the active competency catalogue. */
export async function GET() {
  try {
    const rows = await db
      .select({
        id: competencies.id,
        code: competencies.code,
        label: competencies.label,
        family: competencies.family,
        functionName: competencies.functionName,
        requiresChiefGrade: competencies.requiresChiefGrade
      })
      .from(competencies)
      .where(eq(competencies.active, true))
      .orderBy(asc(competencies.family), asc(competencies.functionName));

    return NextResponse.json({ data: rows, count: rows.length });
  } catch (error) {
    console.error("Competencies API error:", error);
    return NextResponse.json(
      { error: "Impossible de charger les compétences." },
      { status: 503 }
    );
  }
}
