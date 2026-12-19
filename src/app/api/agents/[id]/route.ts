import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateInput = z.object({
  matricule: z.string().trim().max(40).nullable().optional(),
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  grade: z.enum(["sapeur", "caporal", "caporal_chef", "sergent", "sergent_chef", "adjudant", "adjudant_chef", "lieutenant", "capitaine", "commandant", "autre"]).optional(),
  regime: z.enum(["12h", "24h"]).optional(),
  active: z.boolean().optional()
}).refine(value => Object.keys(value).length > 0, "Aucune modification fournie.");

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  const parsed = updateInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Données invalides.", details: parsed.error.flatten() }, { status: 400 });
  try {
    const [updated] = await db.update(agents).set({ ...parsed.data, updatedAt: new Date() }).where(eq(agents.id, id)).returning();
    if (!updated) return NextResponse.json({ error: "Agent introuvable." }, { status: 404 });
    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error("Update agent error:", error);
    return NextResponse.json({ error: "Modification impossible. Vérifiez notamment le matricule." }, { status: 409 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  try {
    const [archived] = await db.update(agents).set({ active: false, updatedAt: new Date() }).where(eq(agents.id, id)).returning({ id: agents.id });
    if (!archived) return NextResponse.json({ error: "Agent introuvable." }, { status: 404 });
    return NextResponse.json({ data: archived, archived: true });
  } catch (error) {
    console.error("Archive agent error:", error);
    return NextResponse.json({ error: "Archivage impossible." }, { status: 500 });
  }
}
