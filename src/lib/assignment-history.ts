export type NightVsavPenaltyInput = {
  shift: "jour" | "nuit";
  family: string;
  grade: string;
  previousNightVsavCount: number;
};

export function getNightVsavPenalty(input: NightVsavPenaltyInput): number {
  if (input.shift !== "nuit" || input.family !== "VSAV") return 0;
  const gradePreferencePenalty = ["caporal", "caporal_chef", "sergent"].includes(input.grade) ? 0 : 2;
  return Math.max(0, input.previousNightVsavCount) * 6 + gradePreferencePenalty;
}

export type SameDateVsavPenaltyInput = {
  regime: "12h" | "24h";
  family: string;
  hasSameDateOtherShiftVsav: boolean;
};

export function getSameDateVsavPenalty(input: SameDateVsavPenaltyInput): number {
  return input.regime === "24h" && input.family === "VSAV" && input.hasSameDateOtherShiftVsav ? 100 : 0;
}


export type SameDateOtherShiftAssignment = {
  agentId: string;
  family: string;
};

/** True when the agent already has a VSAV assignment on the other shift of this date. */
export function hasSameDateOtherShiftVsav(assignments: SameDateOtherShiftAssignment[], agentId: string): boolean {
  return assignments.some((assignment) => assignment.agentId === agentId && assignment.family === "VSAV");
}


export type HistoricalAssignmentFamily = {
  shift: "jour" | "nuit";
  family: string;
};

/** Counts all historical night VSAV assignments, independently of year or function. */
export function countNightVsavAssignments(history: HistoricalAssignmentFamily[]): number {
  return history.filter((row) => row.shift === "nuit" && row.family === "VSAV").length;
}

export type DatedAssignment = HistoricalAssignmentFamily & {serviceDate:string};

/** Last actual service, not last row inserted in the database. A night shift
 * occurs after the day of the same date even when the latter was created late. */
export function lastAssignedFamilies(history: DatedAssignment[]): Set<string> {
  let latest = "";
  const result = new Set<string>();
  for (const row of history) {
    const key = row.serviceDate + (row.shift==="nuit"?"T1":"T0");
    if (key < latest) continue;
    if (key > latest) {latest=key;result.clear();}
    result.add(row.family);
  }
  return result;
}
