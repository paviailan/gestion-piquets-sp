import { getSessionCookie } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const signInUrl = new URL("/sign-in", request.url);
  signInUrl.searchParams.set("callbackURL", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(signInUrl);
}

export const config = {
  matcher: ["/", "/personnel/:path*", "/settings/:path*", "/objectives/:path*", "/sheet/:path*", "/history/:path*", "/statistics/:path*", "/api/annual-targets/:path*", "/api/statistics/:path*", "/api/agents/:path*", "/api/competencies/:path*", "/api/post-templates/:path*", "/api/duty-sheets/:path*"]
};
