import test from "node:test";
import assert from "node:assert/strict";
import { parseDutySheetCsv } from "./parse-duty-sheet-csv.ts";

test("lit un CSV séparé par des points-virgules avec matricule", () => {
  assert.deepEqual(parseDutySheetCsv("Matricule;Nom;Prenom\n001;Martin;Alex\n002;Durand;Camille"), ["001", "002"]);
});
test("reconnaît les colonnes prénom et nom sans matricule", () => {
  assert.deepEqual(parseDutySheetCsv("Nom;Prénom\nMartin;Alex\nDurand;Camille"), ["Alex Martin", "Camille Durand"]);
});
test("reconnaît une colonne identité", () => {
  assert.deepEqual(parseDutySheetCsv("Identité\nAlex Martin\nCamille Durand"), ["Alex Martin", "Camille Durand"]);
});
test("gère le BOM UTF-8 et les fins de ligne Windows", () => {
  assert.deepEqual(parseDutySheetCsv("\uFEFFMatricule;Nom\r\n001;Martin\r\n"), ["001"]);
});
test("gère les virgules dans un champ entre guillemets", () => {
  assert.deepEqual(parseDutySheetCsv('Agent,Grade\n"Martin, Alex",Caporal'), ["Martin, Alex"]);
});
test("gère les guillemets échappés", () => {
  assert.deepEqual(parseDutySheetCsv('Agent\n"Alex ""dit le rapide"" Martin"'), ['Alex "dit le rapide" Martin']);
});
test("détecte le séparateur tabulation", () => {
  assert.deepEqual(parseDutySheetCsv("Matricule\tNom\tPrenom\n001\tMartin\tAlex"), ["001"]);
});
test("accepte un fichier sans en-tête", () => {
  assert.deepEqual(parseDutySheetCsv("Alex Martin\nCamille Durand"), ["Alex Martin", "Camille Durand"]);
});
test("ignore les lignes vides et les cellules vides", () => {
  assert.deepEqual(parseDutySheetCsv("Matricule;Nom\n001;Martin\n\n002;\n"), ["001", "002"]);
});
test("retourne une liste vide pour un fichier vide", () => {
  assert.deepEqual(parseDutySheetCsv("  \r\n"), []);
});
import { normalizeDutySheetValue } from "./parse-duty-sheet-csv.ts";

test("normalise les accents et les séparateurs pour rapprocher les matricules et noms", () => {
  assert.equal(normalizeDutySheetValue("Élodie-D'Ávila"), "elodiedavila");
  assert.equal(normalizeDutySheetValue("  MARTIN Alex "), "martinalex");
});

test("reconnaît les intitulés français Nom complet et Prénom et Nom", () => {
  assert.deepEqual(parseDutySheetCsv("Nom complet\nAlex Martin"), ["Alex Martin"]);
  assert.deepEqual(parseDutySheetCsv("Prénom et Nom\nCamille Durand"), ["Camille Durand"]);
});
