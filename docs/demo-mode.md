# Environnement de démonstration

Cet environnement sert à tester l'application avec un effectif fictif. Il doit utiliser une base Neon distincte de toute base réelle.

## Isolation obligatoire

1. Créer une branche/base Neon dédiée aux tests, à partir d'une base vierge.
2. Configurer les variables Vercel **Preview** sur cette base uniquement : `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (URL de prévisualisation) et `ADMIN_EMAIL`.
3. Définir `NEXT_PUBLIC_DEMO_MODE=true` dans l'environnement Preview. La bannière indique alors clairement que les données sont fictives.
4. Ne jamais copier la `DATABASE_URL` de production dans Preview ou dans un environnement local de test.
5. Appliquer les migrations `0001` à `0005` dans la base dédiée.
6. Exécuter `scripts/seed-demo.sql` dans l'éditeur SQL Neon de cette base. Le script peut être relancé : il réaligne les compétences des matricules `DEMO-*` et met à jour les agents et objectifs de démonstration.
7. Exécuter `scripts/verify-demo.sql`. Le script vérifie les 30 agents, les 10 compétences actives, les liens de compétences, l'absence d'agent sans compétence active, l'absence de lien vers une compétence inactive, les 22 postes, les objectifs et l'absence de feuilles préexistantes. Il contrôle aussi que les 12 agents du scénario restreint (`DEMO-009` à `DEMO-020`) ne possèdent aucune compétence de chef. Il s'arrête avec une erreur si la base ne correspond pas au scénario attendu.
8. Créer le compte de test avec l'adresse configurée dans `ADMIN_EMAIL`. Better Auth lui attribuera le rôle administrateur à l'inscription.

## Jeu de données

- 30 agents fictifs, matricules `DEMO-001` à `DEMO-030`.
- Grades et régimes mélangés (12 h / 24 h).
- Compétences individuelles distinctes, avec des profils complets et des profils volontairement limités.
- Des objectifs annuels 2027 de démonstration, modifiables dans l'application.
- Le fichier [`scripts/demo-presences.csv`](../scripts/demo-presences.csv) contient les 30 agents et sert aux essais complets.
- Le fichier [`scripts/demo-presences-sans-chefs.csv`](../scripts/demo-presences-sans-chefs.csv) contient 12 agents sans compétence de chef et sert à vérifier les postes impossibles à pourvoir. Il doit être importé à une autre date que le CSV complet pour éviter le doublon date/vacation.

## Scénarios de test conseillés

1. Importer `demo-presences.csv` sur une date libre en journée. Vérifier que les 30 matricules sont rapprochés sans saisie manuelle.
2. Générer la journée : vérifier les 13 postes, l'absence de doublon d'agent, les compétences exactes et les grades autorisés sur les postes de chef.
3. Importer le même CSV à la même date en nuit. Vérifier les 9 postes et le traitement indépendant des deux vacations.
4. Comparer les affectations jour/nuit des profils 24 h et vérifier que les préférences VSAV de nuit restent des préférences, jamais une dérogation aux qualifications.
5. Importer `demo-presences-sans-chefs.csv` à une autre date. Générer : les postes de chef doivent rester non pourvus et être signalés, sans inventer de qualification.
6. Sur une feuille brouillon complète, changer manuellement un agent, verrouiller un poste, régénérer : le poste verrouillé doit rester inchangé.
7. Déverrouiller, modifier, puis vérifier l'audit des modifications.
8. Valider une feuille complète. Vérifier que les feuilles validées deviennent non modifiables.
9. Modifier les objectifs annuels et consulter les statistiques par agent et famille, en cumulant jour et nuit.
10. Exporter le CSV des statistiques et imprimer une feuille en PDF depuis le navigateur.

## Limites

La bannière est un indicateur visuel, pas un mécanisme d'isolation. La séparation réelle est assurée par la base Neon distincte et les variables d'environnement Preview. Ne jamais renseigner l'URL Neon de production dans Preview. Vérifier les variables Vercel avant le premier accès et ne pas considérer cet environnement comme une feuille opérationnelle réelle.
