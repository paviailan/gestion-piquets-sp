# Environnement de démonstration

L'environnement de démonstration utilise **le même projet Neon que la production**, mais sur la branche Neon `preview/demo/mode-test` et dans le schéma PostgreSQL `demo`, avec un rôle SQL dédié. Il ne partage ni les tables opérationnelles ni les comptes Better Auth de production.

## Principe d'isolation

- Production continue d'utiliser son rôle et ses tables dans `public`.
- Preview utilise le rôle `piquets_demo_app`, dont le `search_path` PostgreSQL est limité à `demo`.
- Toutes les tables applicatives et Better Auth créées par les migrations de Preview sont donc dans `demo`.
- Le rôle Preview n'est ni propriétaire des objets de production, ni membre du rôle de production. Il ne reçoit aucun droit direct sur les tables et séquences de `public`.
- Le seed et le script de vérification refusent de s'exécuter si le rôle courant ou le schéma courant ne correspondent pas à l'environnement de démonstration.

**Ne pas utiliser le rôle propriétaire Neon / neondb_owner dans l'application Preview.**

## 1. Préparer le rôle et le schéma (une seule fois)

Dans le SQL Editor Neon connecté avec le rôle propriétaire de la base, exécuter le contenu de `scripts/setup-demo-isolation.sql`.

Ce script crée le rôle restreint `piquets_demo_app`, crée le schéma `demo`, lui attribue ce rôle, configure `search_path = demo` au niveau du rôle et retire les éventuels droits directs de ce rôle sur les objets de `public`.

Ensuite, définir un mot de passe fort et unique pour `piquets_demo_app` depuis le SQL Editor administrateur :

```sql
ALTER ROLE piquets_demo_app WITH PASSWORD 'REMPLACER_PAR_UN_SECRET_LONG_ET_UNIQUE';
```

Ne jamais réutiliser le mot de passe de production. Ne jamais le committer dans Git.

## 2. Configurer Vercel Preview

Dans les variables d'environnement **Preview uniquement** :

- `DEMO_DATABASE_URL` : chaîne Neon poolée de la branche de test, avec l'utilisateur `piquets_demo_app` et son mot de passe. Ce secret est distinct de `DATABASE_URL`, gérée automatiquement par l'intégration Neon.
- `BETTER_AUTH_SECRET` : secret distinct de production.
- `BETTER_AUTH_URL` : URL de prévisualisation Vercel.
- `ADMIN_EMAIL` : adresse du compte administrateur de test.
- `NEXT_PUBLIC_DEMO_MODE=true`.

Ne pas modifier les variables **Production**. Ne pas utiliser la chaîne de connexion du rôle propriétaire Neon dans Preview.

Le `search_path` est défini au niveau du rôle PostgreSQL, et non par un `SET search_path` envoyé dans une requête HTTP. Cela évite de dépendre d'un état de session qui ne serait pas conservé entre deux requêtes serverless.

## 3. Appliquer les migrations dans le schéma demo

Se connecter à Neon avec le rôle `piquets_demo_app` (et non le rôle propriétaire), puis exécuter dans l'ordre les fichiers SQL suivants depuis le SQL Editor :

1. `drizzle/0001_initial_schema.sql`
2. `drizzle/0002_better_auth.sql`
3. `drizzle/0003_post_templates.sql`
4. `drizzle/0004_assignment_audits.sql`
5. `drizzle/0005_family_annual_targets.sql`
6. `drizzle/0006_assignment_explanation.sql`

Le rôle possède le schéma `demo` : les créations non qualifiées des tables, index et types se font dans ce schéma. Les objets de production dans `public` ne sont pas modifiés. Avant de poursuivre, vérifier :

```sql
SELECT current_user, current_schema(), current_setting('search_path');
```

Résultat attendu : `piquets_demo_app`, `demo`, `demo`.

## 4. Charger et vérifier les données fictives

Toujours connecté en tant que `piquets_demo_app` :

1. Exécuter `scripts/seed-demo.sql`. Le script peut être relancé : il réaligne les compétences des matricules `DEMO-*` et met à jour les agents et objectifs de démonstration.
2. Exécuter `scripts/verify-demo.sql`. Le script vérifie les 30 agents, les 10 compétences actives, les liens de compétences, l'absence d'agent sans compétence active, l'absence de lien vers une compétence inactive, les 22 postes, les objectifs et l'absence de feuilles préexistantes. Il contrôle aussi que les 12 agents du scénario restreint (`DEMO-009` à `DEMO-020`) ne possèdent aucune compétence de chef. Il s'arrête avec une erreur si le scénario n'est pas conforme.
3. Créer le compte de test avec l'adresse configurée dans `ADMIN_EMAIL`. Better Auth utilisera ses tables du schéma `demo`.

## Jeu de données

- 30 agents fictifs, matricules `DEMO-001` à `DEMO-030`.
- Grades et régimes mélangés (12 h / 24 h).
- Compétences individuelles distinctes, avec des profils complets et des profils volontairement limités.
- Des objectifs annuels 2027 de démonstration, modifiables dans l'application.
- [`scripts/demo-presences.csv`](../scripts/demo-presences.csv) contient les 30 agents et sert aux essais complets.
- [`scripts/demo-presences-sans-chefs.csv`](../scripts/demo-presences-sans-chefs.csv) contient 12 agents sans compétence de chef et sert à vérifier les postes impossibles à pourvoir. L'importer à une autre date que le CSV complet pour éviter le doublon date/vacation.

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

## Protection supplémentaire côté application

Au démarrage, l'application utilise exclusivement `DEMO_DATABASE_URL` en mode démo, sans repli vers `DATABASE_URL`. Elle contrôle le rôle contenu dans l'URL choisie : seul `piquets_demo_app` est accepté en mode démo ; hors mode démo, ce rôle est refusé. Un déploiement Git `demo/mode-test` sans activation explicite du mode démo est également bloqué. Une mauvaise association entre environnement Vercel et identifiants SQL bloque donc l'initialisation de la base au lieu d'exposer les données de production. Ce contrôle complète les privilèges PostgreSQL ; il ne remplace pas la configuration du `search_path` et les vérifications SQL.

## Limites

La bannière est un indicateur visuel, pas le mécanisme de sécurité. L'isolation réelle repose sur le rôle PostgreSQL restreint et le schéma `demo`. Avant le premier accès Preview, contrôler les variables Vercel et vérifier la connexion SQL avec `current_user`, `current_schema()` et `current_setting('search_path')`. Ne pas considérer cet environnement comme une feuille opérationnelle réelle.
