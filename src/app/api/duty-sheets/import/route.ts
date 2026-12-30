import { NextResponse } from "next/server";
import { db } from "@/db";
import { agents, dutySheets, dutySheetAgents } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputSchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => { const parsed = new Date(value + "T00:00:00.000Z"); return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; }, "Date de garde invalide."),
  shift: z.enum(["jour", "nuit"]),
  sourceFileName: z.string().trim().min(1).max(255),
  agentIds: z.array(z.string().uuid()).min(1).max(300)
});

export async function POST(request: Request) {
  if (!(await isAdministrator())) {
    return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  }

  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Données d’import invalides.", details: parsed.error.flatten() }, { status: 400 });
  }

  const { serviceDate, shift, sourceFileName } = parsed.data;
  const agentIds = [...new Set(parsed.data.agentIds)];
  if (agentIds.length !== parsed.data.agentIds.length) {
    return NextResponse.json({ error: "Un agent ne peut apparaître qu’une seule fois dans la liste des présents." }, { status: 400 });
  }

  let createdSheetId: string | null = null;
  try {
    const activeAgents = await db.select({ id: agents.id }).from(agents)
      .where(and(eq(agents.active, true), inArray(agents.id, agentIds)));
    if (activeAgents.length !== agentIds.length) {
      return NextResponse.json({ error: "Un ou plusieurs agents sont inconnus ou archivés. Actualisez le personnel." }, { status: 400 });
    }

    const [sheet] = await db.insert(dutySheets).values({
      serviceDate,
      shift,
      sourceFileName,
      status: "draft"
    }).returning({ id: dutySheets.id, serviceDate: dutySheets.serviceDate, shift: dutySheets.shift, status: dutySheets.status });

    createdSheetId = sheet.id;
    await db.insert(dutySheetAgents).values(agentIds.map(agentId => ({ dutySheetId: sheet.id, agentId })));
    return NextResponse.json({ data: { ...sheet, presentCount: agentIds.length } }, { status: 201 });
  } catch (error) {
    if (createdSheetId) {
      try { await db.delete(dutySheets).where(eq(dutySheets.id, createdSheetId)); }
      catch (cleanupError) { console.error("Duty sheet import cleanup error:", cleanupError); }
    }
    console.error("Duty sheet import error:", error);
    return NextResponse.json({ error: "Import impossible. Une feuille existe peut-être déjà pour cette date et cette garde." }, { status: 409 });
  }
}
