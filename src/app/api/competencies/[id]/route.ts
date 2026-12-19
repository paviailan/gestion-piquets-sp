import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { competencies } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateInput = z.object({
  label: z.string().trim().min(2).max(120).optional(),
  family: z.enum(["VSAV", "FPT", "EPC", "VLPC"]).nullable().optional(),
  functionName: z.string().trim().min(2).max(40).optional(),
  requiresChiefGrade: z.boolean().optional(),
  active: z.boolean().optional()
}).refine(value => Object.keys(value).length > 0, "Aucune modification fournie.");

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  const parsed = updateInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Données invalides.", details: parsed.error.flatten() }, { status: 400 });
  try {
    const [updated] = await db.update(competencies).set(parsed.data).where(eq(competencies.id, id)).returning();
    if (!updated) return NextResponse.json({ error: "Compétence introuvable." }, { status: 404 });
    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error("Update competency error:", error);
    return NextResponse.json({ error: "Modification impossible." }, { status: 500 });
  }
}
