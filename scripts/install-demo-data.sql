-- Uniquement dans Neon : branche preview/demo/mode-test, base neondb.
-- Après les migrations 0001 à 0005. Exécuter tout ce fichier en une fois.
BEGIN;
SET LOCAL ROLE piquets_demo_app;
SET LOCAL search_path TO demo;

DO $$
BEGIN
  IF current_user <> 'piquets_demo_app'
     OR current_schema() IS DISTINCT FROM 'demo'
     OR current_database() <> 'neondb'
  THEN
    RAISE EXCEPTION 'Environnement incorrect';
  END IF;
  IF EXISTS (SELECT 1 FROM demo.agents WHERE matricule IS NULL OR matricule NOT LIKE 'DEMO-%') THEN
    RAISE EXCEPTION 'Des agents non fictifs existent dans demo : installation interrompue.';
  END IF;
  IF EXISTS (SELECT 1 FROM demo.duty_sheets) THEN
    RAISE EXCEPTION 'Des feuilles existent déjà dans demo : installation interrompue.';
  END IF;
END $$;

-- Jeu de données de démonstration pour une BASE NEON DÉDIÉE AUX TESTS.
-- À exécuter après les migrations 0001 à 0005.
-- Ne jamais exécuter sur la base de production.
-- Réexécutable : les matricules DEMO-* sont les clés d'identification.
-- Garde-fou : rôle et schéma réservés à la démonstration.
DO $$ BEGIN
  IF current_user <> 'piquets_demo_app' OR current_schema() IS DISTINCT FROM 'demo' OR current_setting('search_path') <> 'demo' THEN
    RAISE EXCEPTION 'Accès refusé : utiliser le rôle piquets_demo_app dans le schéma demo. Rôle actuel: %, schéma courant: %.', current_user, current_schema();
  END IF;
END $$;

-- Les compétences de démonstration sont réalignées à chaque exécution.

DELETE FROM agent_competencies
WHERE agent_id IN (SELECT id FROM agents WHERE matricule LIKE 'DEMO-%');

WITH demo_agents(matricule, first_name, last_name, grade, regime, competency_codes) AS (
  VALUES
  ('DEMO-001','Alex','Martin','adjudant','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-002','Camille','Bernard','adjudant_chef','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-003','Morgan','Petit','sergent_chef','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-004','Lou','Robert','sergent','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-005','Noa','Richard','adjudant','12h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-006','Sacha','Durand','sergent','12h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-007','Charlie','Moreau','sergent_chef','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-008','Eden','Simon','adjudant_chef','12h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-009','Jules','Laurent','caporal_chef','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-010','Avery','Lefebvre','caporal_chef','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-011','Robin','Michel','caporal','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-012','Sam','Garcia','caporal','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-013','Maxime','David','caporal','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-014','Alix','Bertrand','caporal_chef','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-015','Théo','Roux','caporal','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-016','Léo','Vincent','caporal_chef','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-017','Nina','Fournier','caporal','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-018','Mila','Morel','caporal_chef','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-019','Inès','Girard','caporal','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-020','Lina','André','caporal','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-021','Maël','Lefevre','sapeur','24h',ARRAY['VSAV_EQUIPE','FPT_EQUIPE','EPC_EQUIPE']),
  ('DEMO-022','Zoé','Mercier','sapeur','12h',ARRAY['VSAV_EQUIPE','FPT_EQUIPE']),
  ('DEMO-023','Aaron','Dupont','sapeur','24h',ARRAY['VSAV_EQUIPE','FPT_EQUIPE','EPC_EQUIPE']),
  ('DEMO-024','Iris','Lambert','caporal','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE']),
  ('DEMO-025','Eliott','Bonnet','caporal_chef','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE']),
  ('DEMO-026','Aya','François','sapeur','24h',ARRAY['VSAV_EQUIPE','EPC_EQUIPE']),
  ('DEMO-027','Gabriel','Martinez','caporal','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-028','Manon','Legrand','caporal_chef','24h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','VLPC_CONDUCTEUR']),
  ('DEMO-029','Oscar','Garnier','sergent','24h',ARRAY['VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_CONDUCTEUR','FPT_EQUIPE','EPC_CONDUCTEUR','EPC_EQUIPE']),
  ('DEMO-030','Jade','Faure','caporal','12h',ARRAY['VSAV_CONDUCTEUR','VSAV_EQUIPE','FPT_EQUIPE','EPC_EQUIPE'])
),
inserted_agents AS (
  INSERT INTO agents (matricule, first_name, last_name, grade, regime, active)
  SELECT matricule, first_name, last_name, grade::grade, regime::regime, true FROM demo_agents
  ON CONFLICT (matricule) DO UPDATE SET
    first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name,
    grade=EXCLUDED.grade, regime=EXCLUDED.regime, active=true
  RETURNING id, matricule
)
INSERT INTO agent_competencies (agent_id, competency_id)
SELECT a.id, c.id
FROM inserted_agents a
JOIN demo_agents d ON d.matricule=a.matricule
CROSS JOIN LATERAL unnest(d.competency_codes) AS skill(code)
JOIN competencies c ON c.code=skill.code AND c.active=true
ON CONFLICT (agent_id, competency_id) DO NOTHING;

-- Objectifs fictifs de départ : modifiables depuis l'écran Objectifs annuels.
INSERT INTO annual_targets (year, grade, family, function_name, shift, mode, target_percent)
VALUES
(2027,'caporal','VSAV',NULL,NULL,'percentage',55),
(2027,'caporal','FPT',NULL,NULL,'percentage',20),
(2027,'caporal','EPC',NULL,NULL,'percentage',15),
(2027,'caporal_chef','VSAV',NULL,NULL,'percentage',45),
(2027,'caporal_chef','FPT',NULL,NULL,'percentage',25),
(2027,'caporal_chef','EPC',NULL,NULL,'percentage',20),
(2027,'sergent','VSAV',NULL,NULL,'percentage',35),
(2027,'sergent','FPT',NULL,NULL,'percentage',25),
(2027,'sergent','EPC',NULL,NULL,'percentage',20)
ON CONFLICT (year, grade, family) WHERE function_name IS NULL AND shift IS NULL
DO UPDATE SET mode=EXCLUDED.mode, target_percent=EXCLUDED.target_percent, target_count=NULL, updated_at=now();

-- À exécuter dans la base Neon de TEST après les migrations et seed-demo.sql.
-- Ce contrôle ne modifie aucune donnée.
-- Garde-fou : rôle et schéma réservés à la démonstration.
DO $$ BEGIN
  IF current_user <> 'piquets_demo_app' OR current_schema() IS DISTINCT FROM 'demo' OR current_setting('search_path') <> 'demo' THEN
    RAISE EXCEPTION 'Accès refusé : utiliser le rôle piquets_demo_app dans le schéma demo. Rôle actuel: %, schéma courant: %.', current_user, current_schema();
  END IF;
END $$;


DO $$
DECLARE
  agent_count integer;
  competency_count integer;
  mapping_count integer;
  post_count integer;
  target_count integer;
  sheet_count integer;
  agents_without_competencies integer;
  restricted_chief_count integer;
  inactive_mappings integer;
  active_agent_count integer;
  restricted_agent_count integer;
BEGIN
  SELECT count(*) INTO agent_count FROM agents WHERE matricule LIKE 'DEMO-%';
  IF agent_count <> 30 THEN
    RAISE EXCEPTION 'Jeu de démonstration incomplet : % agents DEMO trouvés, 30 attendus.', agent_count;
  END IF;

  SELECT count(*) INTO active_agent_count
  FROM agents WHERE matricule LIKE 'DEMO-%' AND active = true;
  IF active_agent_count <> 30 THEN
    RAISE EXCEPTION 'Seulement % agents DEMO actifs sur 30 attendus.', active_agent_count;
  END IF;

  SELECT count(*) INTO restricted_agent_count
  FROM agents WHERE matricule BETWEEN 'DEMO-009' AND 'DEMO-020';
  IF restricted_agent_count <> 12 THEN
    RAISE EXCEPTION 'Scénario sans chefs incomplet : % agents sur 12 attendus.', restricted_agent_count;
  END IF;

  SELECT count(*) INTO competency_count
  FROM competencies
  WHERE code IN (
    'VSAV_CHEF','VSAV_CONDUCTEUR','VSAV_EQUIPE',
    'FPT_CHEF','FPT_CONDUCTEUR','FPT_EQUIPE',
    'EPC_CHEF','EPC_CONDUCTEUR','EPC_EQUIPE','VLPC_CONDUCTEUR'
  ) AND active = true;
  IF competency_count <> 10 THEN
    RAISE EXCEPTION 'Référentiel incomplet : % compétences actives sur 10 attendues.', competency_count;
  END IF;

  SELECT count(*) INTO mapping_count
  FROM agent_competencies ac
  JOIN agents a ON a.id = ac.agent_id
  WHERE a.matricule LIKE 'DEMO-%';
  IF mapping_count < 100 THEN
    RAISE EXCEPTION 'Affectations de compétences suspectes : seulement % liens trouvés.', mapping_count;
  END IF;

  SELECT count(*) INTO agents_without_competencies
  FROM agents a
  WHERE a.matricule LIKE 'DEMO-%'
    AND NOT EXISTS (
      SELECT 1 FROM agent_competencies ac
      JOIN competencies c ON c.id = ac.competency_id AND c.active = true
      WHERE ac.agent_id = a.id
    );
  IF agents_without_competencies <> 0 THEN
    RAISE EXCEPTION '% agents DEMO sans aucune compétence active.', agents_without_competencies;
  END IF;

  SELECT count(*) INTO inactive_mappings
  FROM agent_competencies ac
  JOIN agents a ON a.id = ac.agent_id
  JOIN competencies c ON c.id = ac.competency_id
  WHERE a.matricule LIKE 'DEMO-%' AND c.active = false;
  IF inactive_mappings <> 0 THEN
    RAISE EXCEPTION '% liens DEMO pointent vers des compétences inactives.', inactive_mappings;
  END IF;

  SELECT count(*) INTO restricted_chief_count
  FROM agent_competencies ac
  JOIN agents a ON a.id = ac.agent_id
  JOIN competencies c ON c.id = ac.competency_id
  WHERE a.matricule BETWEEN 'DEMO-009' AND 'DEMO-020'
    AND c.code IN ('VSAV_CHEF','FPT_CHEF','EPC_CHEF');
  IF restricted_chief_count <> 0 THEN
    RAISE EXCEPTION 'Le scénario sans chef est invalide : % compétences chef attribuées aux DEMO-009 à DEMO-020.', restricted_chief_count;
  END IF;

  SELECT count(*) INTO post_count FROM post_templates WHERE active = true;
  IF post_count <> 22 THEN
    RAISE EXCEPTION 'Modèles de postes incomplets : % postes actifs trouvés, 22 attendus.', post_count;
  END IF;

  SELECT count(*) INTO target_count
  FROM annual_targets
  WHERE year = 2027 AND function_name IS NULL AND shift IS NULL;
  IF target_count < 9 THEN
    RAISE EXCEPTION 'Objectifs de démonstration incomplets : % trouvés, au moins 9 attendus.', target_count;
  END IF;

  SELECT count(*) INTO sheet_count FROM duty_sheets;
  IF sheet_count <> 0 THEN
    RAISE EXCEPTION 'La base contient déjà % feuilles de garde. Vérifier qu’il s’agit bien de la base de test avant de continuer.', sheet_count;
  END IF;

  RAISE NOTICE 'OK : 30 agents actifs, 10 compétences, % liens, aucun agent sans compétence, 12 agents sans chef, 22 postes, % objectifs. Base vierge.', mapping_count, target_count;
END $$;

SELECT
  (SELECT count(*) FROM demo.agents) AS agents_fictifs,
  (SELECT count(*) FROM demo.competencies WHERE active) AS competences,
  (SELECT count(*) FROM demo.post_templates WHERE active) AS piquets,
  (SELECT count(*) FROM demo.annual_targets WHERE year = 2027) AS objectifs,
  (SELECT count(*) FROM demo.duty_sheets) AS feuilles;
COMMIT;
