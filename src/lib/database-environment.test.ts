import assert from "node:assert/strict";
import test from "node:test";
import { assertDatabaseEnvironment } from "./database-environment.ts";

test("autorise le rôle dédié lorsque le mode démo est actif", () => {
  assert.doesNotThrow(() =>
    assertDatabaseEnvironment({
      databaseUrl: "postgresql://piquets_demo_app:secret@db.example.test/app",
      demoMode: true,
    }),
  );
});

test("refuse un rôle de production lorsque le mode démo est actif", () => {
  assert.throws(
    () =>
      assertDatabaseEnvironment({
        databaseUrl: "postgresql://production_app:secret@db.example.test/app",
        demoMode: true,
      }),
    /dedicated piquets_demo_app database role/,
  );
});

test("refuse le rôle démo lorsque le mode démo est désactivé", () => {
  assert.throws(
    () =>
      assertDatabaseEnvironment({
        databaseUrl: "postgresql://piquets_demo_app:secret@db.example.test/app",
        demoMode: false,
      }),
    /only be used with NEXT_PUBLIC_DEMO_MODE=true/,
  );
});

test("autorise le rôle de production hors mode démo", () => {
  assert.doesNotThrow(() =>
    assertDatabaseEnvironment({
      databaseUrl: "postgresql://production_app:secret@db.example.test/app",
      demoMode: false,
    }),
  );
});

test("refuse une URL de base invalide", () => {
  assert.throws(
    () => assertDatabaseEnvironment({ databaseUrl: "not-a-url", demoMode: true }),
    /valid PostgreSQL connection URL/,
  );
});
