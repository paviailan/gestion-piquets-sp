# Plan de recette fonctionnelle

Ce document décrit les scénarios à exécuter avant d'intégrer la branche de développement en production. Utiliser uniquement des agents fictifs dans un environnement de test.

## Préparation

Créer des agents de test avec des compétences individuelles :

- Alex Martin — Caporal — 24 h — équipier VSAV, conducteur VSAV.
- Camille Durand — Caporal-chef — 24 h — équipier VSAV, conducteur VSAV, équipier FPT.
- Jordan Bernard — Sergent — 12 h — chef VSAV, chef EPC, conducteur EPC.
- Sam Leroy — Sergent-chef — 12 h — chef VSAV, conducteur VSAV, chef FPT.
- Noa Petit — Adjudant — 24 h — chef FPT, conducteur FPT, équipier FPT.
- Léa Robert — Caporal — 12 h — équipier EPC, conducteur EPC, conducteur VLPC.

Adapter les compétences au catalogue réellement paramétré. Ne jamais attribuer une compétence uniquement en raison du grade.

## Scénarios de recette

### 1. Import et rapprochement

- Importer un CSV avec matricules, noms et prénoms.
- Importer un CSV avec une colonne identité.
- Importer un CSV avec séparateur virgule, point-virgule et tabulation.
- Vérifier les accents, guillemets, lignes vides et doublons.
- Vérifier qu'un agent inconnu doit être associé manuellement avant enregistrement.
- Vérifier qu'une feuille déjà créée pour la même date et la même vacation est refusée.

Résultat attendu : aucun agent absent du référentiel ne doit être ajouté automatiquement et aucun doublon ne doit être enregistré.

### 2. Contraintes obligatoires de génération

- Fournir suffisamment d'agents qualifiés pour tous les postes.
- Retirer volontairement la seule compétence disponible pour un poste.
- Affecter un grade non autorisé à une compétence de chef.
- Présenter un agent archivé sur une ancienne feuille.
- Réduire volontairement le nombre de présents.

Résultat attendu : le moteur n'invente aucune qualification, ne double aucun agent et laisse vacant tout poste impossible à pourvoir. Le diagnostic et le résultat de génération doivent expliquer les postes non pourvus.

### 3. Rotation et équité

- Générer plusieurs feuilles validées successives avec les mêmes agents.
- Vérifier que l'historique de famille de véhicule influence la génération suivante.
- Vérifier que la préférence de nuit prend en compte les anciennes affectations VSAV de nuit.
- Vérifier qu'un objectif annuel par grade et famille influence le choix sans bloquer une affectation nécessaire.
- Vérifier qu'un objectif à 0 ne donne pas de préférence artificielle.

Résultat attendu : les préférences orientent le choix mais ne contournent jamais les contraintes obligatoires.

### 4. Gardes de 24 h et vacations distinctes

- Créer une feuille de jour et une feuille de nuit pour la même date.
- Faire figurer le même agent de 24 h sur les deux listes de présence.
- Générer d'abord la feuille de jour, puis la feuille de nuit.
- Recommencer en inversant l'ordre de génération.
- Comparer avec un agent de 12 h présent uniquement sur une vacation.

Résultat attendu : la présence est toujours déterminée par les feuilles importées, jamais déduite du régime. Pour un agent de 24 h, le moteur évite autant que possible le VSAV sur les deux vacations de la même date, sans rendre cette préférence bloquante.

### 5. Régénération partielle

- Générer une feuille complète.
- Modifier manuellement un agent et laisser le poste déverrouillé.
- Verrouiller un autre poste.
- Relancer la génération.
- Vérifier que les postes manuels et verrouillés restent inchangés.
- Vérifier qu'un agent protégé n'est pas réutilisé ailleurs.
- Créer volontairement un conflit dans les affectations protégées en environnement de test.

Résultat attendu : les affectations protégées sont conservées ; les conflits sont signalés avant suppression des anciennes affectations générées.

### 6. Validation définitive

- Tenter de valider une feuille incomplète.
- Tenter de valider une feuille avec un agent en doublon.
- Tenter de valider une feuille avec une compétence retirée.
- Tenter de valider une feuille dont un poste ne correspond plus au modèle actif.
- Valider une feuille complète et conforme.
- Tenter ensuite de modifier la feuille validée.

Résultat attendu : seules les feuilles complètes et conformes sont validées ; une feuille validée devient non modifiable depuis les API de gestion.

### 7. Historique et audit

- Modifier manuellement une affectation.
- Verrouiller puis déverrouiller un poste.
- Vérifier l'agent précédent, le nouvel agent, l'auteur, la date et l'action dans l'historique.
- Vérifier que l'archivage d'un agent ne supprime pas les feuilles historiques.

Résultat attendu : les changements d'affectation sont traçables et les anciennes feuilles restent consultables.

### 8. Objectifs et statistiques

- Créer un objectif en pourcentage par grade et famille.
- Ajouter plusieurs affectations de la même famille avec des fonctions différentes.
- Ajouter des feuilles de jour et de nuit.
- Vérifier que les deux vacations alimentent le même objectif.
- Vérifier le pourcentage individuel : affectations de la famille / présences validées de l'agent.
- Vérifier les exports CSV et l'impression PDF.

Résultat attendu : les calculs ne séparent ni jour/nuit ni chef/conducteur/équipier pour les objectifs par famille.

## Contrôles techniques avant déploiement

- Vérifier GitHub Actions : tests, TypeScript, ESLint et build Next.js au vert sur le dernier commit.
- Vérifier que les variables d'environnement Production sont présentes dans Vercel.
- Vérifier que les migrations Neon 0001 à 0005 sont appliquées dans l'ordre.
- Faire une sauvegarde Neon avant toute migration ou mise en production.
- Vérifier les parcours avec un compte administrateur et un compte lecture seule.
- Vérifier le rendu mobile et l'impression.
- Ne pas fusionner dans `main` ni déployer en production avant validation explicite.
