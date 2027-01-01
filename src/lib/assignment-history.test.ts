import test from "node:test";
import assert from "node:assert/strict";
import { getNightVsavPenalty, getSameDateVsavPenalty, hasSameDateOtherShiftVsav, countNightVsavAssignments, lastAssignedFamilies } from "./assignment-history.ts";

test("la pénalité VSAV nuit augmente avec le nombre de VSAV nuit déjà effectués", () => {
  assert.equal(getNightVsavPenalty({ shift: "nuit", family: "VSAV", grade: "caporal", previousNightVsavCount: 0 }), 0);
  assert.equal(getNightVsavPenalty({ shift: "nuit", family: "VSAV", grade: "caporal", previousNightVsavCount: 3 }), 18);
});

test("la préférence de grade nuit s'ajoute à l'historique sans devenir une interdiction", () => {
  assert.equal(getNightVsavPenalty({ shift: "nuit", family: "VSAV", grade: "adjudant", previousNightVsavCount: 2 }), 14);
  assert.equal(getNightVsavPenalty({ shift: "nuit", family: "VSAV", grade: "sergent", previousNightVsavCount: 2 }), 12);
});

test("aucune pénalité VSAV nuit n'est appliquée en journée ou sur une autre famille", () => {
  assert.equal(getNightVsavPenalty({ shift: "jour", family: "VSAV", grade: "adjudant", previousNightVsavCount: 5 }), 0);
  assert.equal(getNightVsavPenalty({ shift: "nuit", family: "FPT", grade: "adjudant", previousNightVsavCount: 5 }), 0);
});

test("le doublon VSAV du même jour pénalise uniquement les agents 24 h", () => {
  assert.equal(getSameDateVsavPenalty({ regime: "24h", family: "VSAV", hasSameDateOtherShiftVsav: true }), 100);
  assert.equal(getSameDateVsavPenalty({ regime: "12h", family: "VSAV", hasSameDateOtherShiftVsav: true }), 0);
});

test("le doublon de famille hors VSAV ou sans affectation sur l'autre service n'est pas pénalisé", () => {
  assert.equal(getSameDateVsavPenalty({ regime: "24h", family: "FPT", hasSameDateOtherShiftVsav: true }), 0);
  assert.equal(getSameDateVsavPenalty({ regime: "24h", family: "VSAV", hasSameDateOtherShiftVsav: false }), 0);
});


test("la détection du VSAV sur l'autre service fonctionne aussi avec une feuille brouillon", () => {
  const otherShiftAssignments = [
    { agentId: "agent-24h", family: "VSAV" },
    { agentId: "agent-epc", family: "EPC" },
  ];
  assert.equal(hasSameDateOtherShiftVsav(otherShiftAssignments, "agent-24h"), true);
  assert.equal(hasSameDateOtherShiftVsav(otherShiftAssignments, "agent-epc"), false);
  assert.equal(hasSameDateOtherShiftVsav(otherShiftAssignments, "agent-absent"), false);
});


test("le compteur historique additionne les VSAV de nuit sur toutes les périodes et fonctions", () => {
  const history = [
    { shift: "nuit" as const, family: "VSAV" },
    { shift: "nuit" as const, family: "VSAV" },
    { shift: "jour" as const, family: "VSAV" },
    { shift: "nuit" as const, family: "EPC" },
    { shift: "jour" as const, family: "FPT" },
  ];
  assert.equal(countNightVsavAssignments(history), 2);
});


test("la dernière vacation correspond à la chronologie jour/nuit, même si les lignes sont importées hors ordre", () => {
  const historical = [
    {serviceDate:"2026-12-31",shift:"jour" as const,family:"FPT"},
    {serviceDate:"2026-12-30",shift:"nuit" as const,family:"VSAV"},
    {serviceDate:"2026-12-31",shift:"nuit" as const,family:"EPC"},
  ];
  assert.deepEqual([...lastAssignedFamilies(historical)],["EPC"]);
  assert.deepEqual([...lastAssignedFamilies([...historical].reverse())],["EPC"]);
  assert.equal(lastAssignedFamilies([]).size,0);
});
