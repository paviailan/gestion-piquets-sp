import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL) {
  console.warn("DATABASE_URL_UNPOOLED ou DATABASE_URL manquant : les migrations ne pourront pas être exécutées.");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || ""
  },
  strict: true,
  verbose: true
});
