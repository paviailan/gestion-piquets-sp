import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const agentInput = z.object({
  matricule: z.string().trim().max(40).optional().nullable(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  grade: z.enum(["sapeur", "caporal", "caporal_chef", "sergent", "sergent_chef", "adjudant", "adjudant_chef", "lieutenant", "capitaine", "commandant", "autre"]),
  regime: z.enum(["12h", "24h"])
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  try {
    const rows = await db.select({
      id: agents.id, matricule: agents.matricule, firstName: agents.firstName,
      lastName: agents.lastName, grade: agents.grade, regime: agents.regime, active: agents.active
    }).from(agents).where(eq(agents.active, true)).orderBy(asc(agents.lastName), asc(agents.firstName));
    return NextResponse.json({ data: rows, count: rows.length });
  } catch (error) {
    console.error("Personnel API error:", error);
    return NextResponse.json({ error: "Impossible de charger le personnel." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  try {
    const parsed = agentInput.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Données invalides.", details: parsed.error.flatten() }, { status: 400 });
    const data = parsed.data;
    const [created] = await db.insert(agents).values({
      matricule: data.matricule || null,
      firstName: data.firstName,
      lastName: data.lastName,
      grade: data.grade,
      regime: data.regime
    }).returning();
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    console.error("Create agent error:", error);
    return NextResponse.json({ error: "Création impossible. Vérifiez notamment que le matricule n’existe pas déjà." }, { status: 409 });
  }
}
