# Environnement de démonstration

Cet environnement sert à tester l'application avec un effectif fictif. Il doit utiliser une base Neon distincte de toute base réelle.

## Isolation obligatoire

1. Créer une branche/base Neon dédiée aux tests, à partir d'une base vierge.
2. Configurer les variables Vercel **Preview** sur cette base uniquement : `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (URL de prévisualisation) et `ADMIN_EMAIL`.
3. Définir `NEXT_PUBLIC_DEMO_MODE=true` dans l'environnement Preview. La bannière indique alors clairement que les données sont fictives.
4. Ne jamais copier la `DATABASE_URL` de production dans Preview ou dans un environnement local de test.
5. Appliquer les migrations `0001` à `0005` dans la base dédiée.
6. Exécuter `scripts/seed-demo.sql` dans l'éditeur SQL Neon de cette base.
7. Créer le compte de test avec l'adresse configurée dans `ADMIN_EMAIL`. Better Auth lui attribuera le rôle administrateur à l'inscription.

## Jeu de données

- 30 agents fictifs, matricules `DEMO-001` à `DEMO-030`.
- Grades et régimes mélangés (12 h / 24 h).
- Compétences individuelles distinctes, avec des profils complets et des profils volontairement limités.
- Des objectifs annuels 2027 de démonstration, modifiables dans l'application.
- Le fichier `demo-presences.csv` peut servir à tester l'import d'une liste de présents. Il ne contient que des identités fictives.

## Scénarios de test

- Importer le CSV et vérifier la correspondance par matricule.
- Générer une garde de jour puis une garde de nuit.
- Vérifier les postes de chef et l'éligibilité des grades.
- Tester les agents partiellement qualifiés et les affectations impossibles.
- Modifier, verrouiller, déverrouiller puis régénérer des postes.
- Valider une feuille et vérifier son historique.
- Modifier les objectifs et comparer les statistiques après plusieurs gardes.

## Limites

La bannière est un indicateur visuel, pas un mécanisme d'isolation. La séparation réelle est assurée par la base Neon distincte et les variables d'environnement Preview. Ne pas considérer cet environnement comme une feuille opérationnelle réelle.
