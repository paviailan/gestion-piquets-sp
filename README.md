# Gestion des piquets SP

Application web de préparation, répartition et suivi des piquets opérationnels.

## Stack
- Next.js / TypeScript
- Neon PostgreSQL
- Drizzle ORM (schéma et migrations)
- Better Auth (authentification, à configurer)
- Vercel (déploiement)

## Démarrage
1. Installer les dépendances : `npm install`
2. Copier `.env.example` vers `.env.local`
3. Renseigner les variables Neon et Better Auth
4. Appliquer le fichier `drizzle/0001_initial_schema.sql` depuis le SQL Editor de Neon (une seule fois).
5. Lancer : `npm run dev`

## Règles métier de base
- Jour : 13 postes (VSAV 1, VSAV 2, EPC, VLPC conducteur, FPT).
- Nuit : 9 postes (VSAV 1, VSAV 2, EPC).
- La feuille importée est la source de vérité des agents présents pour chaque vacation.
- Le régime 12h/24h ne sert pas à prédire les présences. Le régime 24h permet de vérifier les affectations jour/nuit d'une même date.
- Les compétences sont individuelles et ne sont jamais déduites du grade.
- Une affectation n'est validable que si toutes les compétences et contraintes obligatoires sont respectées.

## État
Socle initial : interface tableau de bord et premier schéma PostgreSQL. L'import réel, l'authentification, les écrans métier et le moteur d'optimisation restent à développer et tester.
