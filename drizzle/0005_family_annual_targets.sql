-- Objectifs annuels calculés par grade et famille de véhicule.
-- Les anciens objectifs détaillés par fonction/période restent conservés
-- mais ne sont plus utilisés par le nouveau moteur.
CREATE UNIQUE INDEX IF NOT EXISTS annual_targets_family_unique
  ON annual_targets (year, grade, family)
  WHERE function_name IS NULL AND shift IS NULL;
