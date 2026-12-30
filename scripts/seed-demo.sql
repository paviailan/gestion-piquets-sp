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
