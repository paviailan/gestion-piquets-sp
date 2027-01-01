// Public visitors may neither create accounts nor access demo authentication mutations.
export function allowAuthEndpoint(method: "GET" | "POST", path: string, demoMode: boolean): boolean {
  const normalized = path.replace(/\/+$/, "");
  if (demoMode) return method === "GET" ? normalized === "/api/auth/get-session" : normalized === "/api/auth/sign-out";
  return !normalized.startsWith("/api/auth/sign-up");
}
