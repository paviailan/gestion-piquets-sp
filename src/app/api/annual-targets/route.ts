import { NextResponse } from "next/server";
import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, annualTargets, assignments, dutySheetAgents, dutySheets, targetAudit } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";
import { aggregateAnnualObjectiveCounts, calculateAnnualObjectiveMetrics } from "@/lib/annual-objectives";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const targetSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  grade: z.enum(["sapeur","caporal","caporal_chef","sergent","sergent_chef","adjudant","adjudant_chef","lieutenant","capitaine","commandant","autre"]),
  family: z.enum(["VSAV","FPT","EPC","VLPC"]),
  mode: z.enum(["count","percentage"]),
  targetCount: z.number().int().min(0).nullable(),
  targetPercent: z.number().int().min(0).max(100).nullable()
}).superRefine((v,ctx)=>{
  if(v.mode==="count" && (v.targetCount===null || v.targetPercent!==null)) ctx.addIssue({code:"custom",message:"Un objectif en nombre doit renseigner uniquement targetCount."});
  if(v.mode==="percentage" && (v.targetPercent===null || v.targetCount!==null)) ctx.addIssue({code:"custom",message:"Un objectif en pourcentage doit renseigner uniquement targetPercent."});
});

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({error:"Authentification requise."},{status:401});
  const year = Number(new URL(request.url).searchParams.get("year") || new Date().getFullYear());
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return NextResponse.json({error:"Année invalide."},{status:400});
  const allRows = await db.select().from(annualTargets).where(eq(annualTargets.year,year));
  const rows = allRows.filter(row=>row.functionName===null&&row.shift===null);
  const legacyObjectiveCount = allRows.length-rows.length;
  const start = String(year) + "-01-01";
  const end = String(year) + "-12-31";
  const roster = await db.select({agentId: agents.id, grade: agents.grade}).from(agents).where(eq(agents.active,true));
  const presenceRows = await db.select({agentId:agents.id,grade:agents.grade})
    .from(dutySheetAgents).innerJoin(agents,eq(agents.id,dutySheetAgents.agentId))
    .innerJoin(dutySheets,eq(dutySheets.id,dutySheetAgents.dutySheetId))
    .where(and(gte(dutySheets.serviceDate,start),lte(dutySheets.serviceDate,end),eq(dutySheets.status,"validated")));
  const assignmentRows = await db.selectDistinct({
    agentId:agents.id,dutySheetId:assignments.dutySheetId,grade:agents.grade,family:assignments.family
  }).from(assignments).innerJoin(agents,eq(agents.id,assignments.agentId))
    .innerJoin(dutySheets,eq(dutySheets.id,assignments.dutySheetId))
    .where(and(gte(dutySheets.serviceDate,start),lte(dutySheets.serviceDate,end),eq(dutySheets.status,"validated")));
  const { presenceCounts, assignmentCounts } = aggregateAnnualObjectiveCounts(presenceRows, assignmentRows);
  const agentsByGrade = new Map<string, Set<string>>();
  for (const agent of [...roster, ...presenceRows, ...assignmentRows]) {
    if (!agentsByGrade.has(agent.grade)) agentsByGrade.set(agent.grade, new Set());
    agentsByGrade.get(agent.grade)!.add(agent.agentId);
  }
  const data = rows.filter(row => row.grade && row.family).map(row => ({
    ...row,
    ...calculateAnnualObjectiveMetrics({
      grade: row.grade!,
      family: row.family!,
      mode: row.mode,
      targetCount: row.targetCount,
      targetPercent: row.targetPercent,
    }, presenceCounts, assignmentCounts),
    agentCount: agentsByGrade.get(row.grade!)?.size || 0,
    ...(row.mode==="count" ? { calculatedTarget: (row.targetCount||0)*(agentsByGrade.get(row.grade!)?.size || 0) } : {}),
  }));
  const assignmentsByFamily: Record<string,number> = {};
  for (const row of assignmentRows) assignmentsByFamily[row.family] = (assignmentsByFamily[row.family] || 0) + 1;
  return NextResponse.json({data,year,legacyObjectiveCount,capacityContext:{
    presenceByGrade:Object.fromEntries(presenceCounts),assignmentsByFamily,
    validatedPresences:presenceRows.length,
  }});
}

export async function PUT(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({error:"Droits administrateur requis."},{status:403});
  const body = await request.json().catch(()=>null);
  const parsed = z.array(targetSchema).max(300).safeParse(body?.targets);
  if (!parsed.success) return NextResponse.json({error:"Objectifs invalides.",details:parsed.error.flatten()},{status:400});
  const seen = new Set<string>();
  for (const item of parsed.data) {
    const key=[item.year,item.grade,item.family].join("|");
    if(seen.has(key)) return NextResponse.json({error:"Un objectif est présent plusieurs fois pour la même catégorie."},{status:400});
    seen.add(key);
  }
  try {
    let saved=0;
    for (const item of parsed.data) {
      const where = and(
        eq(annualTargets.year,item.year), eq(annualTargets.grade,item.grade),
        eq(annualTargets.family,item.family), isNull(annualTargets.functionName),
        isNull(annualTargets.shift)
      );
      const [existing] = await db.select().from(annualTargets).where(where).limit(1);
      const values = {...item,functionName:null,shift:null,updatedAt:new Date()};
      const newValues={mode:item.mode,targetCount:item.targetCount,targetPercent:item.targetPercent};
      if(existing){
        const previousValues={mode:existing.mode,targetCount:existing.targetCount,targetPercent:existing.targetPercent};
        await db.update(annualTargets).set(values).where(eq(annualTargets.id,existing.id));
        await db.insert(targetAudit).values({targetId:existing.id,previousValues,newValues,changedAt:new Date()});
      } else {
        const [created]=await db.insert(annualTargets).values(values).returning({id:annualTargets.id});
        if(created) await db.insert(targetAudit).values({targetId:created.id,previousValues:null,newValues,changedAt:new Date()});
      }
      saved++;
    }
    return NextResponse.json({data:{saved}});
  } catch(error) {
    console.error("Annual targets save error:",error);
    return NextResponse.json({error:"Enregistrement des objectifs impossible."},{status:500});
  }
}
