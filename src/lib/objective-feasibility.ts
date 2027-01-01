import type { AnnualObjectiveDefinition } from "./annual-objectives";

/** Targets express preferences, not mandatory allocations.
 * A >100% grade total is mathematically incompatible with one assignment per
 * presence; historical family capacity is only an indicative comparison, not
 * a forecast of the remaining year. Fixed-count targets are not prorated.
 */
export function assessPercentageObjectives(
  targets: AnnualObjectiveDefinition[],
  presenceByGrade: Record<string,number>,
  assignmentsByFamily: Record<string,number>,
) {
  const sums = new Map<string,number>();
  const demand = new Map<string,number>();
  for (const target of targets) {
    if (target.mode!=="percentage" || (target.targetPercent??0)<=0) continue;
    const percent=target.targetPercent!;
    sums.set(target.grade,(sums.get(target.grade)||0)+percent);
    demand.set(target.family,(demand.get(target.family)||0)+(presenceByGrade[target.grade]||0)*percent/100);
  }
  return {
    grades: [...sums].map(([grade,total])=>({grade,total,over100:total>100})).sort((a,b)=>a.grade.localeCompare(b.grade)),
    families: [...demand].map(([family,required])=>{
      const observed=assignmentsByFamily[family]||0;
      // Preserve fractional targets for calculation and round only in UI.
      return {family,required,observed,shortfall:Math.max(0,required-observed)};
    }).sort((a,b)=>a.family.localeCompare(b.family)),
  };
}
