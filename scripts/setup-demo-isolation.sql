-- À exécuter UNE SEULE FOIS avec le rôle propriétaire de la base Neon.
-- Prépare un rôle et un schéma isolés pour l'environnement Preview.
-- Ne crée aucune table applicative et ne touche pas aux données de production.
-- Après exécution, définir un mot de passe fort avec :
-- ALTER ROLE piquets_demo_app WITH PASSWORD 'SECRET_LONG_ET_UNIQUE';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'piquets_demo_app') THEN
    CREATE ROLE piquets_demo_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS demo AUTHORIZATION piquets_demo_app;
ALTER SCHEMA demo OWNER TO piquets_demo_app;
GRANT USAGE, CREATE ON SCHEMA demo TO piquets_demo_app;
ALTER ROLE piquets_demo_app SET search_path TO demo;
REVOKE ALL ON SCHEMA public FROM piquets_demo_app;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM piquets_demo_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM piquets_demo_app;
