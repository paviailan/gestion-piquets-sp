import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const seed = readFileSync("scripts/seed-demo.sql", "utf8");
const fullCsv = readFileSync("scripts/demo-presences.csv", "utf8");
const restrictedCsv = readFileSync("scripts/demo-presences-sans-chefs.csv", "utf8");

const seededAgents = [...seed.matchAll(/^\\s*\\('(DEMO-\\d{3})','[^']*','[^']*','[^']*','(?:12h|24h)',ARRAY\\[(.*?)\\]\\),?$/gm)]
  .map(match => ({ id: match[1], skills: [...match[2].matchAll(/'([^']+)'/g)].map(skill => skill[1]) }));

function csvIds(content) {
  return content.replace(/^\\uFEFF/, "").trim().split(/\\r?\\n/).slice(1).map(line => line.split(";")[0].trim()).filter(Boolean);
}

const seedIds = seededAgents.map(agent => agent.id);
const fullIds = csvIds(fullCsv);
const restrictedIds = csvIds(restrictedCsv);

assert.equal(seededAgents.length, 30, "Le seed doit contenir exactement 30 agents.");
assert.equal(new Set(seedIds).size, 30, "Les matricules du seed doivent être uniques.");
assert.deepEqual(fullIds, seedIds, "Le CSV complet doit contenir exactement les 30 agents du seed, dans le même ordre.");
assert.equal(new Set(fullIds).size, 30, "Le CSV complet ne doit pas contenir de doublon.");
assert.equal(restrictedIds.length, 12, "Le scénario sans chefs doit contenir exactement 12 agents.");
assert.equal(new Set(restrictedIds).size, 12, "Le CSV restreint ne doit pas contenir de doublon.");
assert.deepEqual(restrictedIds, seedIds.slice(8, 20), "Le CSV restreint doit correspondre aux matricules DEMO-009 à DEMO-020.");

const restrictedAgents = seededAgents.filter(agent => restrictedIds.includes(agent.id));
const chiefSkills = new Set(["VSAV_CHEF", "FPT_CHEF", "EPC_CHEF"]);
for (const agent of restrictedAgents) {
  assert.equal(agent.skills.some(skill => chiefSkills.has(skill)), false, `${agent.id} ne doit posséder aucune compétence de chef.`);
}

console.log("OK : 30 agents alignés entre seed et CSV, 12 agents restreints sans compétence de chef.");
