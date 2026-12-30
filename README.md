# Gestion des piquets SP

Application web de préparation, génération, correction et suivi des feuilles de garde des sapeurs-pompiers.

## Stack technique

- Next.js 15 / React 19 / TypeScript
- PostgreSQL hébergé sur Neon
- Drizzle ORM
- Better Auth (sessions et mots de passe)
- Déploiement Vercel
- Tests automatisés avec `node:test`

## Fonctionnalités présentes dans le code

- Authentification et contrôle du rôle administrateur.
- Gestion du personnel : création, modification, archivage, grade et régime 12 h / 24 h.
- Compétences individuelles indépendantes du grade.
- Paramétrage des postes par vacation, véhicule, famille, fonction et compétence.
- Import de listes de présence au format CSV avec rapprochement par matricule ou identité.
- Création et modification des feuilles de garde jour et nuit.
- Diagnostic des compétences disponibles avant génération.
- Génération automatique avec contraintes de qualification, grade chef, présence et unicité d'affectation.
- Conservation des affectations manuelles et verrouillées lors d'une régénération partielle.
- Modification manuelle, verrouillage et historique des changements.
- Validation définitive des feuilles et archivage.
- Objectifs annuels configurables par grade et famille de véhicule, jour/nuit et fonctions regroupés.
- Statistiques annuelles et export CSV / impression PDF.

## Règles métier

- Jour : 13 postes par défaut (VSAV 1, VSAV 2, EPC, VLPC conducteur et FPT).
- Nuit : 9 postes par défaut (VSAV 1, VSAV 2 et EPC).
- La feuille importée est la source de vérité des agents présents pour chaque vacation.
- Le régime 12 h / 24 h ne sert pas à reconstruire ni à prédire les présences.
- Un agent de 24 h peut figurer sur les feuilles de jour et de nuit d'une même date ; ces deux présences sont traitées séparément.
- Les compétences sont individuelles et ne sont jamais déduites du grade.
- Les compétences requises et les grades autorisés pour les postes de chef sont vérifiés avant validation.
- Les objectifs annuels regroupent jour et nuit ainsi que les fonctions d'une même famille de véhicule.
- Les préférences de rotation et d'équité ne doivent jamais contourner une contrainte obligatoire.

## Moteur de génération

Le moteur utilise une recherche déterministe par retour arrière (backtracking), avec un plafond de 50 000 nœuds explorés. Il cherche d'abord à remplir le plus de postes possible, puis à réduire le coût associé à la rotation, à l'équité historique, aux objectifs annuels et aux préférences jour/nuit.

Cette recherche est bornée : elle ne garantit pas de trouver l'optimum mathématique global dans tous les cas. Les postes impossibles à pourvoir restent vacants et sont signalés ; aucune compétence n'est inventée.

## Environnement de démonstration

Une branche dédiée `demo/mode-test` prépare un environnement avec 30 agents fictifs, des compétences individuelles variées et des objectifs annuels de démonstration.

- Guide : [docs/demo-mode.md](docs/demo-mode.md)
- Jeu de données : [scripts/seed-demo.sql](scripts/seed-demo.sql)
- Contrôle après initialisation : [scripts/verify-demo.sql](scripts/verify-demo.sql)
- CSV de présents : [scripts/demo-presences.csv](scripts/demo-presences.csv)

L'environnement de test utilise le même projet et la même base Neon que la production, mais dans un schéma PostgreSQL `demo` isolé, avec un rôle dédié `piquets_demo_app` et un `search_path` limité à `demo`. Le guide [docs/demo-mode.md](docs/demo-mode.md) détaille la création du rôle et du schéma via [scripts/setup-demo-isolation.sql](scripts/setup-demo-isolation.sql), la configuration Vercel Preview et les migrations. Le seed et la vérification refusent de s'exécuter hors de ce rôle et de ce schéma ; l'application bloque aussi une URL de base incompatible avec le mode démo. Ne jamais utiliser le rôle propriétaire Neon pour Preview ni exécuter le seed en production.

## Configuration locale

1. Installer les dépendances : `npm install`.
2. Copier `.env.example` vers `.env.local`.
3. Renseigner `DATABASE_URL` avec la chaîne Neon pooled et `DATABASE_URL_UNPOOLED` avec la chaîne directe si nécessaire.
4. Générer un secret robuste (par exemple `openssl rand -base64 32`) et le placer dans `BETTER_AUTH_SECRET`.
5. Définir `BETTER_AUTH_URL` sur l'URL de l'application et `ADMIN_EMAIL` sur l'adresse du premier compte administrateur.
6. Appliquer les migrations SQL dans l'ordre indiqué ci-dessous.
7. Lancer `npm run dev`.

## Migrations Neon

Dans le SQL Editor de Neon, exécuter les scripts dans cet ordre, une seule fois chacun :

1. `drizzle/0001_initial_schema.sql`
2. `drizzle/0002_better_auth.sql`
3. `drizzle/0003_post_templates.sql`
4. `drizzle/0004_assignment_audits.sql`
5. `drizzle/0005_family_annual_targets.sql`

La migration 0005 ajoute l'index unique partiel des objectifs annuels par année, grade et famille. Vérifier son application avant de déployer le code qui s'appuie sur cette contrainte.

## Recette fonctionnelle

Le plan de recette détaillé (import, qualifications, rotation, 24 h, régénération, validation, audit et statistiques) est disponible dans [docs/validation-scenarios.md](docs/validation-scenarios.md). À exécuter avec des agents fictifs avant la mise en production.

## Vérifications automatisées

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

GitHub Actions exécute ces quatre contrôles sur la branche de développement et lors des pull requests vers `main`. Les données de CI et les variables d'environnement de compilation sont fictives ; aucun accès à la base Neon de production n'est requis.

## État et limites connus

- L'import opérationnel actuellement disponible est le CSV. L'import direct XLSX et PDF reste à développer.
- L'export des statistiques est un CSV compatible tableur ; ce n'est pas encore un fichier XLSX natif.
- Les opérations de sauvegarde sur Neon HTTP utilisent certains mécanismes de restauration compensatoire. Ce n'est pas équivalent à une transaction atomique multi-requêtes.
- Les évolutions de la branche de développement ne sont pas automatiquement considérées comme déployées en production.
- Ne jamais publier les secrets, les identifiants de connexion ou les données personnelles des agents dans GitHub.

## Environnements

- Production : https://gestion-piquets-sp.vercel.app/
- Dépôt : https://github.com/paviailan/gestion-piquets-sp
- Branche de développement : `feature/statistiques-exports`

Ne pas fusionner la branche de développement dans `main` ni lancer un déploiement de production sans validation explicite.
