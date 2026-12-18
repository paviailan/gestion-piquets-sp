CREATE TYPE grade AS ENUM ('sapeur','caporal','caporal_chef','sergent','sergent_chef','adjudant','adjudant_chef','lieutenant','capitaine','commandant','autre');
CREATE TYPE regime AS ENUM ('12h','24h');
CREATE TYPE shift AS ENUM ('jour','nuit');
CREATE TYPE vehicle_family AS ENUM ('VSAV','FPT','EPC','VLPC');

CREATE TABLE agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricule varchar(40) UNIQUE,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  grade grade NOT NULL,
  regime regime NOT NULL,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agents_name_idx ON agents(last_name, first_name);

CREATE TABLE competencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  label varchar(120) NOT NULL,
  family vehicle_family,
  function_name varchar(40) NOT NULL,
  requires_chief_grade boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE agent_competencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  competency_id uuid NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
  validated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agent_competency_unique ON agent_competencies(agent_id, competency_id);

CREATE TABLE duty_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_date date NOT NULL,
  shift shift NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'draft',
  source_file_name varchar(255),
  validated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX duty_sheet_date_shift_unique ON duty_sheets(service_date, shift);
CREATE INDEX duty_sheets_date_idx ON duty_sheets(service_date);

CREATE TABLE duty_sheet_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duty_sheet_id uuid NOT NULL REFERENCES duty_sheets(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES agents(id),
  source_row integer
);
CREATE UNIQUE INDEX duty_sheet_agent_unique ON duty_sheet_agents(duty_sheet_id, agent_id);

CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duty_sheet_id uuid NOT NULL REFERENCES duty_sheets(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES agents(id),
  family vehicle_family NOT NULL,
  vehicle varchar(40) NOT NULL,
  function_name varchar(40) NOT NULL,
  competency_code varchar(60) NOT NULL,
  locked boolean NOT NULL DEFAULT false,
  manual boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignments_agent_idx ON assignments(agent_id);
CREATE INDEX assignments_family_idx ON assignments(family);

CREATE TABLE annual_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year integer NOT NULL,
  grade grade,
  family vehicle_family,
  function_name varchar(40),
  shift shift,
  target_percent integer,
  target_count integer,
  mode varchar(20) NOT NULL DEFAULT 'percentage',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE target_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid NOT NULL REFERENCES annual_targets(id),
  previous_values jsonb,
  new_values jsonb NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by varchar(120)
);

INSERT INTO competencies (code, label, family, function_name, requires_chief_grade) VALUES
('VSAV_CHEF','Chef VSAV','VSAV','chef',true),
('VSAV_CONDUCTEUR','Conducteur VSAV','VSAV','conducteur',false),
('VSAV_EQUIPE','Équipier VSAV','VSAV','equipier',false),
('FPT_CHEF','Chef FPT','FPT','chef',true),
('FPT_CONDUCTEUR','Conducteur FPT','FPT','conducteur',false),
('FPT_EQUIPE','Équipier FPT','FPT','equipier',false),
('EPC_CHEF','Chef EPC','EPC','chef',true),
('EPC_CONDUCTEUR','Conducteur EPC','EPC','conducteur',false),
('EPC_EQUIPE','Équipier EPC','EPC','equipier',false),
('VLPC_CONDUCTEUR','Conducteur VLPC','VLPC','conducteur',false)
ON CONFLICT (code) DO NOTHING;
