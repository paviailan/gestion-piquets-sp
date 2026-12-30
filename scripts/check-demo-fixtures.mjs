import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const seed = readFileSync("scripts/seed-demo.sql", "utf8");
const fullCsv = readFileSync("scripts/demo-presences.csv", "utf8");
const restrictedCsv = readFileSync("scripts/demo-presences-sans-chefs.csv", "utf8");
const isolationSetup = readFileSync("scripts/setup-demo-isolation.sql", "utf8");
const verifySql = readFileSync("scripts/verify-demo.sql", "utf8");

const seededAgents = [...seed.matchAll(/^\s*\('(DEMO-\d{3})','[^']*','[^']*','[^']*','(?:12h|24h)',ARRAY\[(.*?)\]\),?$/gm)]
  .map(match => ({ id: match[1], skills: [...match[2].matchAll(/'([^']+)'/g)].map(skill => skill[1]) }));

function csvIds(content) {
  return content.replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1).map(line => line.split(";")[0].trim()).filter(Boolean);
}

const seedIds = seededAgents.map(agent => agent.id);
const fullIds = csvIds(fullCsv);
const restrictedIds = csvIds(restrictedCsv);

assert.ok(isolationSetup.includes("ALTER ROLE piquets_demo_app SET search_path TO demo"), "Le rôle de démonstration doit être limité au schéma demo.");
assert.ok(isolationSetup.includes("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM piquets_demo_app"), "Le rôle démo doit être privé des droits directs sur les tables public.");
assert.ok(seed.includes("current_user") && seed.includes("current_schema()") && seed.includes("search_path"), "Le seed doit vérifier le rôle, le schéma et le search_path.");
assert.ok(verifySql.includes("current_user") && verifySql.includes("current_schema()") && verifySql.includes("search_path"), "La vérification SQL doit vérifier le rôle, le schéma et le search_path.");
assert.equal(seededAgents.length, 30, "Le seed doit contenir exactement 30 agents.");
assert.equal(new Set(seedIds).size, 30, "Les matricules du seed doivent être uniques.");
const allowedSkills = new Set(["VSAV_CHEF", "VSAV_CONDUCTEUR", "VSAV_EQUIPE", "FPT_CHEF", "FPT_CONDUCTEUR", "FPT_EQUIPE", "EPC_CHEF", "EPC_CONDUCTEUR", "EPC_EQUIPE", "VLPC_CONDUCTEUR"]);
for (const agent of seededAgents) {
  assert.ok(agent.skills.length > 0, agent.id + " doit avoir au moins une compétence.");
  assert.equal(new Set(agent.skills).size, agent.skills.length, agent.id + " contient une compétence en doublon.");
  for (const skill of agent.skills) {
    assert.equal(allowedSkills.has(skill), true, "Compétence inconnue dans le seed : " + skill);
  }
}
assert.deepEqual(fullIds, seedIds, "Le CSV complet doit contenir exactement les 30 agents du seed, dans le même ordre.");
assert.equal(new Set(fullIds).size, 30, "Le CSV complet ne doit pas contenir de doublon.");
assert.equal(restrictedIds.length, 12, "Le scénario sans chefs doit contenir exactement 12 agents.");
assert.equal(new Set(restrictedIds).size, 12, "Le CSV restreint ne doit pas contenir de doublon.");
assert.deepEqual(restrictedIds, seedIds.slice(8, 20), "Le CSV restreint doit correspondre aux matricules DEMO-009 à DEMO-020.");

const restrictedAgents = seededAgents.filter(agent => restrictedIds.includes(agent.id));
const chiefSkills = new Set(["VSAV_CHEF", "FPT_CHEF", "EPC_CHEF"]);
for (const agent of restrictedAgents) {
  assert.equal(agent.skills.some(skill => chiefSkills.has(skill)), false, agent.id + " ne doit posséder aucune compétence de chef.");
}

console.log("OK : isolation SQL contrôlée, 30 agents alignés entre seed et CSV, 12 agents restreints sans compétence de chef.");
