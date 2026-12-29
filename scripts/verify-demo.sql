-- À exécuter dans la base Neon de TEST après les migrations et seed-demo.sql.
-- Ce contrôle ne modifie aucune donnée.

DO $$
DECLARE
  agent_count integer;
  competency_count integer;
  mapping_count integer;
  post_count integer;
  target_count integer;
  sheet_count integer;
BEGIN
  SELECT count(*) INTO agent_count FROM agents WHERE matricule LIKE 'DEMO-%';
  IF agent_count <> 30 THEN
    RAISE EXCEPTION 'Jeu de démonstration incomplet : % agents DEMO trouvés, 30 attendus.', agent_count;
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

  RAISE NOTICE 'OK : 30 agents, 10 compétences, % liens de compétences, 22 postes, % objectifs. Base sans feuille de garde.', mapping_count, target_count;
END $$;
