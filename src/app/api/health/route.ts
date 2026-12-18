import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1 as ok`);
    return NextResponse.json({
      status: "ok",
      database: "connected",
      service: "gestion-piquets-sp"
    });
  } catch (error) {
    console.error("Health check database error:", error);
    return NextResponse.json(
      {
        status: "error",
        database: "unavailable",
        service: "gestion-piquets-sp"
      },
      { status: 503 }
    );
  }
}
