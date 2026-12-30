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
