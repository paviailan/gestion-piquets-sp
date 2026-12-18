import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only personnel endpoint.
 * Mutations will be enabled once authentication and role checks are in place.
 */
export async function GET() {
  try {
    const rows = await db
      .select({
        id: agents.id,
        matricule: agents.matricule,
        firstName: agents.firstName,
        lastName: agents.lastName,
        grade: agents.grade,
        regime: agents.regime,
        active: agents.active
      })
      .from(agents)
      .where(eq(agents.active, true))
      .orderBy(asc(agents.lastName), asc(agents.firstName));

    return NextResponse.json({ data: rows, count: rows.length });
  } catch (error) {
    console.error("Personnel API error:", error);
    return NextResponse.json(
      { error: "Impossible de charger le personnel." },
      { status: 503 }
    );
  }
}
