# Recette annuelle du moteur — 1er janvier 2027

## Méthode

Simulation déterministe hors base de données : 54 agents fictifs répartis en trois équipes, 16 présents par vacation, grades et qualifications variés, gardes de 12 h et de 24 h, 13 postes jour et 9 postes nuit. Une feuille complète est validée dans la simulation ; les présences et les affectations alimentent immédiatement l'historique de la suivante. Aucun nom ni historique réel. Une année de 365 jours représente 730 feuilles et 8 030 postes.

Ancien moteur : commit 4a25755817c071a8c86f11c0cf460bd19990b06e (avant refonte de l'optimiseur). Comparaison sur la même séquence de présences et les mêmes règles. Temps du solveur seul, mesuré localement ; ne préjuge pas de la latence HTTP/Neon. Les unités de travail ne sont plus identiques (nœud de backtracking vs inspection de sommet).

| Mesure (scénario équilibré) | Ancien moteur | Nouveau moteur |
|---|---:|---:|
| Feuilles complètes | 730/730 | 730/730 |
| Postes pourvus | 8 030/8 030 | 8 030/8 030 |
| Contraintes obligatoires violées | 0 | 0 |
| Doubles VSAV sur 24 h | 0 | 0 |
| Feuilles sans preuve de coût optimal | 730 | 0 |
| Coût de calcul moyen par feuille | 70,03 ms | 1,44 ms |
| Écart absolu moyen aux cibles individuelles (204 cibles) | 4,47 points | 4,45 points |
| Écart absolu moyen aux cibles VSAV | 9,09 points | 9,11 points |
| Déficit moyen, excédents comptés à zéro | 2,22 points | 2,21 points |
| Répétitions de famille entre deux affectations | 15,12 % | 14,29 % |
| VSAV de nuit attribués aux caporaux, caporaux-chefs, sergents | 60,00 % | 61,74 % |

## Scénario ambitieux (70 % VSAV pour les caporaux et caporaux-chefs)

730/730 feuilles, 8 030/8 030 postes, zéro violation, zéro double VSAV, zéro limite de recherche. Écart absolu moyen aux 204 cibles : 7,25 points ; écart absolu moyen VSAV : 19,70 points. Les cibles VSAV cumulées nécessiteraient 5 986 affectations pour seulement 4 380 postes VSAV sur l’année (déficit théorique de 1 606). Il est mathématiquement impossible de respecter toutes ces cibles sur ce scénario, quel que soit le solveur ; cela ne signifie pas que les 70 % sont impossibles dans une autre caserne.

## Interprétation et limites

- Contrôle indépendant par énumération exhaustive sur 250 petits graphes : coût lexicographique et couverture identiques à l'oracle.
- Test de matrice dense à 13 postes / 30 agents ; test d'interruption qui garantit la couverture même sans preuve du meilleur coût ; test de réaffectation résiduelle et de déterminisme.
- Les simulations ne prouvent pas l'équilibre annuel sur toutes les configurations opérationnelles : l'écart VSAV du scénario équilibré, par exemple, n'a pas diminué.
- Les données synthétiques ne représentent pas les contraintes individuelles et les absences d'une caserne réelle. Le moteur ne doit pas être utilisé en opération avant recette/validation du responsable.
- Pour rejouer : `npm run simulate:year -- --year=2027 --scenario=balanced`. Une version antérieure du module peut être passée en argument `--optimizer=chemin/assignment-optimizer.ts`.
