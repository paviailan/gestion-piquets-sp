-- À exécuter UNE SEULE FOIS avec le rôle propriétaire de la base Neon.
-- Prépare un rôle et un schéma isolés pour l'environnement Preview.
-- Ne crée aucune table applicative et ne touche pas aux données de production.
-- Après exécution, définir un mot de passe fort avec :
-- ALTER ROLE piquets_demo_app WITH PASSWORD 'SECRET_LONG_ET_UNIQUE';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'piquets_demo_app') THEN
    RAISE EXCEPTION 'Le rôle piquets_demo_app existe déjà. Vérifier manuellement ses privilèges avant de réutiliser ce script.';
  END IF;
  EXECUTE 'CREATE ROLE piquets_demo_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT';
END
$$;

CREATE SCHEMA demo AUTHORIZATION piquets_demo_app;
GRANT USAGE, CREATE ON SCHEMA demo TO piquets_demo_app;

-- Appliqué à chaque connexion de ce rôle, y compris via Neon HTTP.
ALTER ROLE piquets_demo_app SET search_path TO demo;

-- Retire les éventuels droits directs préexistants sur les objets de production.
REVOKE ALL ON SCHEMA public FROM piquets_demo_app;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM piquets_demo_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM piquets_demo_app;
