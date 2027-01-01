import { sql } from "drizzle-orm";
import type { AssignmentExplanation } from "../lib/assignment-explanation";
import { pgTable, uuid, varchar, text, boolean, timestamp, integer, date, pgEnum, uniqueIndex, index, jsonb } from "drizzle-orm/pg-core";

export const gradeEnum = pgEnum("grade", ["sapeur", "caporal", "caporal_chef", "sergent", "sergent_chef", "adjudant", "adjudant_chef", "lieutenant", "capitaine", "commandant", "autre"]);
export const regimeEnum = pgEnum("regime", ["12h", "24h"]);
export const shiftEnum = pgEnum("shift", ["jour", "nuit"]);
export const familyEnum = pgEnum("vehicle_family", ["VSAV", "FPT", "EPC", "VLPC"]);

export const agents = pgTable("agents", {
  id: uuid("id").defaultRandom().primaryKey(),
  matricule: varchar("matricule", { length: 40 }).unique(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  grade: gradeEnum("grade").notNull(),
  regime: regimeEnum("regime").notNull(),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, table => [index("agents_name_idx").on(table.lastName, table.firstName)]);

export const competencies = pgTable("competencies", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 60 }).notNull().unique(),
  label: varchar("label", { length: 120 }).notNull(),
  family: familyEnum("family"),
  functionName: varchar("function_name", { length: 40 }).notNull(),
  requiresChiefGrade: boolean("requires_chief_grade").notNull().default(false),
  active: boolean("active").notNull().default(true)
});

export const agentCompetencies = pgTable("agent_competencies", {
  id: uuid("id").defaultRandom().primaryKey(),
  agentId: uuid("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  competencyId: uuid("competency_id").notNull().references(() => competencies.id, { onDelete: "cascade" }),
  validatedAt: timestamp("validated_at", { withTimezone: true }).notNull().defaultNow()
}, table => [uniqueIndex("agent_competency_unique").on(table.agentId, table.competencyId)]);

export const dutySheets = pgTable("duty_sheets", {
  id: uuid("id").defaultRandom().primaryKey(),
  serviceDate: date("service_date").notNull(),
  shift: shiftEnum("shift").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  sourceFileName: varchar("source_file_name", { length: 255 }),
  validatedAt: timestamp("validated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, table => [uniqueIndex("duty_sheet_date_shift_unique").on(table.serviceDate, table.shift), index("duty_sheets_date_idx").on(table.serviceDate)]);

export const dutySheetAgents = pgTable("duty_sheet_agents", {
  id: uuid("id").defaultRandom().primaryKey(),
  dutySheetId: uuid("duty_sheet_id").notNull().references(() => dutySheets.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => agents.id),
  sourceRow: integer("source_row")
}, table => [uniqueIndex("duty_sheet_agent_unique").on(table.dutySheetId, table.agentId)]);

export const assignments = pgTable("assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  dutySheetId: uuid("duty_sheet_id").notNull().references(() => dutySheets.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => agents.id),
  family: familyEnum("family").notNull(),
  vehicle: varchar("vehicle", { length: 40 }).notNull(),
  functionName: varchar("function_name", { length: 40 }).notNull(),
  competencyCode: varchar("competency_code", { length: 60 }).notNull(),
  locked: boolean("locked").notNull().default(false),
  manual: boolean("manual").notNull().default(false),
  generationExplanation: jsonb("generation_explanation").$type<AssignmentExplanation>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, table => [index("assignments_agent_idx").on(table.agentId), index("assignments_family_idx").on(table.family)]);

export const annualTargets = pgTable("annual_targets", {
  id: uuid("id").defaultRandom().primaryKey(),
  year: integer("year").notNull(),
  grade: gradeEnum("grade"),
  family: familyEnum("family"),
  functionName: varchar("function_name", { length: 40 }),
  shift: shiftEnum("shift"),
  targetPercent: integer("target_percent"),
  targetCount: integer("target_count"),
  mode: varchar("mode", { length: 20 }).notNull().default("percentage"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, table => [uniqueIndex("annual_targets_family_unique").on(table.year, table.grade, table.family).where(sql`${table.functionName} IS NULL AND ${table.shift} IS NULL`)]);

export const targetAudit = pgTable("target_audit", {
  id: uuid("id").defaultRandom().primaryKey(),
  targetId: uuid("target_id").notNull().references(() => annualTargets.id),
  previousValues: jsonb("previous_values"),
  newValues: jsonb("new_values").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  changedBy: varchar("changed_by", { length: 120 })
});


export const postTemplates = pgTable("post_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  shift: shiftEnum("shift").notNull(),
  vehicle: varchar("vehicle", { length: 40 }).notNull(),
  family: familyEnum("family").notNull(),
  functionName: varchar("function_name", { length: 40 }).notNull(),
  competencyCode: varchar("competency_code", { length: 60 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, table => [uniqueIndex("post_template_unique").on(table.shift, table.vehicle, table.functionName)]);


export const assignmentAudits = pgTable("assignment_audits", {
  id: uuid("id").defaultRandom().primaryKey(),
  dutySheetId: uuid("duty_sheet_id").notNull().references(() => dutySheets.id, { onDelete: "cascade" }),
  assignmentId: uuid("assignment_id").references(() => assignments.id, { onDelete: "set null" }),
  actorUserId: text("actor_user_id"),
  actorEmail: varchar("actor_email", { length: 255 }).notNull(),
  action: varchar("action", { length: 30 }).notNull(),
  previousAgentId: uuid("previous_agent_id").references(() => agents.id, { onDelete: "set null" }),
  newAgentId: uuid("new_agent_id").references(() => agents.id, { onDelete: "set null" }),
  previousLocked: boolean("previous_locked"),
  newLocked: boolean("new_locked"),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow()
}, table => [index("assignment_audits_sheet_idx").on(table.dutySheetId, table.changedAt)]);
