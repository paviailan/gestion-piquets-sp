import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { annualTargets, targetAudit } from "@/db/schema";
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
  return NextResponse.json({data:rows,year});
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
      if(existing){
        const previousValues={mode:existing.mode,targetCount:existing.targetCount,targetPercent:existing.targetPercent};
        const newValues={mode:item.mode,targetCount:item.targetCount,targetPercent:item.targetPercent};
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
