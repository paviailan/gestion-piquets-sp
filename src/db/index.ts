import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { authSchema } from "./auth-schema";
import { assertDatabaseEnvironment } from "../lib/database-environment";

const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

// Fail closed: the demonstration branch must never use Neon's automatically
// managed DATABASE_URL, which may contain the owner role on a cloned branch.
if (process.env.VERCEL_GIT_COMMIT_REF === "demo/mode-test" && !demoMode) {
  throw new Error("The demonstration branch requires NEXT_PUBLIC_DEMO_MODE=true.");
}

const connectionString = demoMode ? process.env.DEMO_DATABASE_URL : process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(demoMode
    ? "DEMO_DATABASE_URL is missing. Refusing to fall back to DATABASE_URL."
    : "DATABASE_URL is missing. Configure the Neon connection string in the environment.");
}

assertDatabaseEnvironment({ databaseUrl: connectionString, demoMode });

const sql = neon(connectionString);

export const db = drizzle(sql, { schema: { ...schema, ...authSchema } });
