import "server-only";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// This endpoint is only enabled on the isolated Vercel Preview demo branch.
// The credentials never leave the server and the usual Better Auth session
// and per-route authorization checks remain in place.
export async function POST(request: Request) {
  if (
    process.env.NEXT_PUBLIC_DEMO_MODE !== "true" ||
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "demo/mode-test"
  ) {
    return NextResponse.json({ error: "Mode démo indisponible." }, { status: 404 });
  }

  const email = process.env.DEMO_LOGIN_EMAIL;
  const password = process.env.DEMO_LOGIN_PASSWORD;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!email || !password || !baseURL) {
    return NextResponse.json({ error: "La démonstration n’est pas encore configurée." }, { status: 503 });
  }

  const expectedOrigin = new URL(baseURL).origin;
  if (request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json({ error: "Origine non autorisée." }, { status: 403 });
  }

  try {
    const currentSession = await auth.api.getSession({ headers: request.headers });
    if (currentSession) {
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const response = await auth.api.signInEmail({
      body: { email, password, rememberMe: false },
      headers: request.headers,
      asResponse: true,
    });

    if (!response.ok) {
      return NextResponse.json({ error: "Impossible de démarrer la démonstration." }, { status: 503 });
    }

    // Only the HttpOnly session cookie is returned; the response body from
    // Better Auth (which can include tokens or user fields) is not forwarded.
    const headers = new Headers({ "Cache-Control": "no-store" });
    for (const cookie of response.headers.getSetCookie()) {
      headers.append("Set-Cookie", cookie);
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ error: "Impossible de démarrer la démonstration." }, { status: 503 });
  }
}
