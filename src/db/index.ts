import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { authSchema } from "./auth-schema";
import { assertDatabaseEnvironment } from "../lib/database-environment";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing. Configure the Neon connection string in the environment.");
}

assertDatabaseEnvironment({
  databaseUrl: connectionString,
  demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
});

const sql = neon(connectionString);

export const db = drizzle(sql, { schema: { ...schema, ...authSchema } });
