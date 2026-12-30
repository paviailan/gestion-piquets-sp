import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { competencies } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const competencyInput = z.object({
  code: z.string().trim().min(2).max(60).regex(/^[A-Z0-9_]+$/),
  label: z.string().trim().min(2).max(120),
  family: z.enum(["VSAV", "FPT", "EPC", "VLPC"]).nullable(),
  functionName: z.string().trim().min(2).max(40),
  requiresChiefGrade: z.boolean().default(false)
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  try {
    const rows = await db.select({
      id: competencies.id, code: competencies.code, label: competencies.label,
      family: competencies.family, functionName: competencies.functionName,
      requiresChiefGrade: competencies.requiresChiefGrade
    }).from(competencies).where(eq(competencies.active, true))
      .orderBy(asc(competencies.family), asc(competencies.functionName));
    return NextResponse.json({ data: rows, count: rows.length });
  } catch (error) {
    console.error("Competencies API error:", error);
    return NextResponse.json({ error: "Impossible de charger les compétences." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const parsed = competencyInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Données invalides.", details: parsed.error.flatten() }, { status: 400 });
  try {
    const [created] = await db.insert(competencies).values(parsed.data).returning();
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    console.error("Create competency error:", error);
    return NextResponse.json({ error: "Création impossible. Le code existe peut-être déjà." }, { status: 409 });
  }
}
