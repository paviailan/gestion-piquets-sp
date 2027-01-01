export type DatabaseEnvironment = {
  databaseUrl: string;
  demoMode: boolean;
};

export function assertDatabaseEnvironment({ databaseUrl, demoMode }: DatabaseEnvironment): void {
  let username: string;

  try {
    username = new URL(databaseUrl).username;
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if (demoMode && username !== "piquets_demo_app") {
    throw new Error(
      "DEMO mode requires the dedicated piquets_demo_app database role. Refusing to start to protect production data.",
    );
  }

  if (!demoMode && username === "piquets_demo_app") {
    throw new Error(
      "The piquets_demo_app role can only be used with NEXT_PUBLIC_DEMO_MODE=true.",
    );
  }
}
