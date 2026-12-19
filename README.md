# Gestion des piquets SP

Application web de préparation, répartition et suivi des piquets opérationnels.

## Stack
- Next.js / TypeScript
- Neon PostgreSQL
- Drizzle ORM
- Better Auth (sessions et mots de passe)
- Vercel (déploiement)

## Configuration initiale
1. Installer les dépendances : `npm install`.
2. Copier `.env.example` vers `.env.local`.
3. Renseigner `DATABASE_URL` avec la chaîne Neon pooled et `DATABASE_URL_UNPOOLED` avec la chaîne Neon directe.
4. Générer un secret robuste (par exemple `openssl rand -base64 32`) et le placer dans `BETTER_AUTH_SECRET`.
5. Définir `BETTER_AUTH_URL` sur l'URL de production du projet, et `ADMIN_EMAIL` sur l'adresse e-mail qui doit obtenir le rôle administrateur.
6. Appliquer `drizzle/0001_initial_schema.sql` puis `drizzle/0002_better_auth.sql` dans le SQL Editor de Neon. Chaque script doit être exécuté une seule fois.
7. Renseigner les mêmes variables dans Vercel pour les environnements Production et Preview (avec l'URL appropriée pour chaque environnement).
8. Déployer puis ouvrir `/sign-in`. Créer le compte avec l'adresse configurée dans `ADMIN_EMAIL` : ce compte reçoit le rôle administrateur à sa création.

## Sécurité
- Les pages du tableau de bord et du personnel exigent une session.
- La création, la modification et l'archivage des agents sont réservés au rôle administrateur.
- Les autres comptes authentifiés ont un accès en lecture seule au personnel.
- Ne jamais publier les secrets ou les chaînes de connexion dans GitHub.

## Règles métier de base
- Jour : 13 postes (VSAV 1, VSAV 2, EPC, VLPC conducteur, FPT).
- Nuit : 9 postes (VSAV 1, VSAV 2, EPC).
- La feuille importée est la source de vérité des agents présents pour chaque vacation.
- Le régime 12h/24h ne sert pas à prédire les présences. Le régime 24h permet de vérifier les affectations jour/nuit d'une même date.
- Les compétences sont individuelles et ne sont jamais déduites du grade.
- Une affectation n'est validable que si toutes les compétences et contraintes obligatoires sont respectées.

## État du développement
Le socle de base de données, l'authentification Better Auth, la protection des routes et les premières opérations de gestion du personnel sont en place dans le code. L'application doit encore être déployée et testée avec les variables et migrations Neon ; la gestion des compétences, les feuilles de garde et le moteur d'optimisation restent à développer.
