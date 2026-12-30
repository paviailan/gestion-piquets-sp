import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { authSchema } from "./auth-schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing. Configure the Neon connection string in the environment.");
}

const sql = neon(connectionString);

export const db = drizzle(sql, { schema: { ...schema, ...authSchema } });
