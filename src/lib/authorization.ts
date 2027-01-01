import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export async function getCurrentSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  // Until an explicit authorised staff directory exists, only administrator accounts may read or change operational data.
  return session && (session.user as { role?: string }).role === "admin" ? session : null;
}

export async function isAdministrator() {
  const session = await getCurrentSession();
  return Boolean(session && (session.user as { role?: string }).role === "admin");
}
