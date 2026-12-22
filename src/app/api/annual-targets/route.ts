import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, annualTargets, assignments, dutySheetAgents, dutySheets, targetAudit } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const targetSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  grade: z.enum(["sapeur","caporal","caporal_chef","sergent","sergent_chef","adjudant","adjudant_chef","lieutenant","capitaine","commandant","autre"]),
  family: z.enum(["VSAV","FPT","EPC","VLPC"]),
  functionName: z.enum(["chef","conducteur","equipier"]),
  shift: z.enum(["jour","nuit"]),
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
  const rows = await db.select().from(annualTargets).where(eq(annualTargets.year,year));
  const start = String(year) + "-01-01";
  const end = String(year) + "-12-31";
  const presenceRows = await db.select({grade:agents.grade,shift:dutySheets.shift})
    .from(dutySheetAgents).innerJoin(agents,eq(agents.id,dutySheetAgents.agentId))
    .innerJoin(dutySheets,eq(dutySheets.id,dutySheetAgents.dutySheetId))
    .where(and(gte(dutySheets.serviceDate,start),lte(dutySheets.serviceDate,end),eq(dutySheets.status,"validated")));
  const assignmentRows = await db.select({
    grade:agents.grade,family:assignments.family,functionName:assignments.functionName,shift:dutySheets.shift
  }).from(assignments).innerJoin(agents,eq(agents.id,assignments.agentId))
    .innerJoin(dutySheets,eq(dutySheets.id,assignments.dutySheetId))
    .where(and(gte(dutySheets.serviceDate,start),lte(dutySheets.serviceDate,end),eq(dutySheets.status,"validated")));
  const presenceCounts = new Map<string,number>();
  for(const row of presenceRows){const key=[row.grade,row.shift].join("|");presenceCounts.set(key,(presenceCounts.get(key)||0)+1);}
  const actualCounts = new Map<string,number>();
  for(const row of assignmentRows){const key=[row.grade,row.family,row.functionName,row.shift].join("|");actualCounts.set(key,(actualCounts.get(key)||0)+1);}
  const data = rows.map(row=>{
    const presenceCount = row.grade && row.shift ? (presenceCounts.get([row.grade,row.shift].join("|"))||0) : 0;
    const key=[row.grade,row.family,row.functionName,row.shift].join("|");
    const actualCount=actualCounts.get(key)||0;
    const calculatedTarget=row.mode==="count"?(row.targetCount||0):Math.round(presenceCount*(row.targetPercent||0)/100);
    return {...row,presenceCount,actualCount,calculatedTarget};
  });
  return NextResponse.json({data,year});
}

export async function PUT(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({error:"Droits administrateur requis."},{status:403});
  const body = await request.json().catch(()=>null);
  const parsed = z.array(targetSchema).max(300).safeParse(body?.targets);
  if (!parsed.success) return NextResponse.json({error:"Objectifs invalides.",details:parsed.error.flatten()},{status:400});
  const seen = new Set<string>();
  for (const item of parsed.data) {
    const key=[item.year,item.grade,item.family,item.functionName,item.shift].join("|");
    if(seen.has(key)) return NextResponse.json({error:"Un objectif est présent plusieurs fois pour la même catégorie."},{status:400});
    seen.add(key);
  }
  try {
    let saved=0;
    for (const item of parsed.data) {
      const where = and(
        eq(annualTargets.year,item.year), eq(annualTargets.grade,item.grade),
        eq(annualTargets.family,item.family), eq(annualTargets.functionName,item.functionName),
        eq(annualTargets.shift,item.shift)
      );
      const [existing] = await db.select().from(annualTargets).where(where).limit(1);
      const values = {...item,updatedAt:new Date()};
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
