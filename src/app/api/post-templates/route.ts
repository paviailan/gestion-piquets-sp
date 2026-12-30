import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { competencies, postTemplates } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  templates: z.array(z.object({
    shift: z.enum(["jour", "nuit"]),
    vehicle: z.string().trim().min(1).max(40),
    family: z.enum(["VSAV", "FPT", "EPC", "VLPC"]),
    functionName: z.enum(["chef", "conducteur", "equipier"]),
    competencyCode: z.string().trim().min(2).max(60),
    sortOrder: z.number().int().min(0).max(1000)
  })).min(1).max(100)
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  try {
    const rows = await db.select().from(postTemplates)
      .where(eq(postTemplates.active, true))
      .orderBy(asc(postTemplates.shift), asc(postTemplates.sortOrder));
    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error("Post templates GET:", error);
    return NextResponse.json({ error: "Impossible de charger le paramétrage. La migration SQL 0003 est-elle appliquée ?" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Paramétrage invalide.", details: parsed.error.flatten() }, { status: 400 });

  const templates = parsed.data.templates;
  const keys = templates.map(item => `${item.shift}|${item.vehicle}|${item.functionName}`);
  if (new Set(keys).size !== keys.length) {
    return NextResponse.json({ error: "Un même poste ne peut pas être configuré deux fois sur une garde." }, { status: 400 });
  }
  const codes = [...new Set(templates.map(item => item.competencyCode))];
  try {
    const valid = await db.select({
      code: competencies.code,
      family: competencies.family,
      functionName: competencies.functionName
    }).from(competencies)
      .where(and(inArray(competencies.code, codes), eq(competencies.active, true)));
    if (valid.length !== codes.length) {
      return NextResponse.json({ error: "Une compétence associée à un poste est inconnue ou inactive." }, { status: 400 });
    }
    const byCode = new Map(valid.map(item => [item.code, item]));
    if (templates.some(item => {
      const competency = byCode.get(item.competencyCode);
      return !competency || competency.family !== item.family || competency.functionName !== item.functionName;
    })) {
      return NextResponse.json({ error: "La compétence requise doit correspondre à la famille et à la fonction du poste." }, { status: 400 });
    }
    const previousTemplates = await db.select().from(postTemplates);
    await db.delete(postTemplates);
    try {
      await db.insert(postTemplates).values(templates.map(item => ({ ...item, active: true })));
    } catch (saveError) {
      // Neon HTTP operations are separate requests: restore the previous
      // configuration if the replacement insert fails after the delete.
      try {
        await db.delete(postTemplates);
        if (previousTemplates.length) await db.insert(postTemplates).values(previousTemplates);
      } catch (restoreError) {
        console.error("Post template save and rollback both failed:", restoreError);
        throw new Error("Le nouveau paramétrage a échoué et l’ancien paramétrage n’a pas pu être restauré.");
      }
      throw saveError;
    }
    return NextResponse.json({ success: true, count: templates.length });
  } catch (error) {
    console.error("Post templates PUT:", error);
    return NextResponse.json({ error: "Enregistrement impossible. Vérifiez que la migration SQL 0003 est appliquée." }, { status: 500 });
  }
}
