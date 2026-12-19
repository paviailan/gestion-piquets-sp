import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function isAdministrator() {
  const session = await getCurrentSession();
  return Boolean(session && (session.user as { role?: string }).role === "admin");
}
