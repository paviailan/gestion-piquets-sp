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
