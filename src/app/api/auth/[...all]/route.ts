import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";
import { allowAuthEndpoint } from "@/lib/access-policy";

export const runtime = "nodejs";

const handler = toNextJsHandler(auth);
const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

// Visitors share a dedicated fictional session. Never allow them to create,
// change, delete or take over authentication accounts in the demo.
function unavailable() {
  return NextResponse.json({ error: "Action réservée à l’espace opérationnel." }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (!allowAuthEndpoint("GET", new URL(request.url).pathname, demoMode)) return unavailable();
  return handler.GET(request);
}

export async function POST(request: Request) {
  if (!allowAuthEndpoint("POST", new URL(request.url).pathname, demoMode)) return unavailable();
  return handler.POST(request);
}
