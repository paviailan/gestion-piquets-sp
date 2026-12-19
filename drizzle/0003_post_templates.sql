-- Configurable day/night post templates. Execute once in Neon SQL Editor.
CREATE TABLE post_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift shift NOT NULL,
  vehicle varchar(40) NOT NULL,
  family vehicle_family NOT NULL,
  function_name varchar(40) NOT NULL,
  competency_code varchar(60) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT post_template_unique UNIQUE (shift, vehicle, function_name)
);

INSERT INTO post_templates (shift, vehicle, family, function_name, competency_code, sort_order) VALUES
('jour','VSAV 1','VSAV','chef','VSAV_CHEF',1),
('jour','VSAV 1','VSAV','conducteur','VSAV_CONDUCTEUR',2),
('jour','VSAV 1','VSAV','equipier','VSAV_EQUIPE',3),
('jour','VSAV 2','VSAV','chef','VSAV_CHEF',4),
('jour','VSAV 2','VSAV','conducteur','VSAV_CONDUCTEUR',5),
('jour','VSAV 2','VSAV','equipier','VSAV_EQUIPE',6),
('jour','EPC','EPC','chef','EPC_CHEF',7),
('jour','EPC','EPC','conducteur','EPC_CONDUCTEUR',8),
('jour','EPC','EPC','equipier','EPC_EQUIPE',9),
('jour','VLPC','VLPC','conducteur','VLPC_CONDUCTEUR',10),
('jour','FPT','FPT','chef','FPT_CHEF',11),
('jour','FPT','FPT','conducteur','FPT_CONDUCTEUR',12),
('jour','FPT','FPT','equipier','FPT_EQUIPE',13),
('nuit','VSAV 1','VSAV','chef','VSAV_CHEF',1),
('nuit','VSAV 1','VSAV','conducteur','VSAV_CONDUCTEUR',2),
('nuit','VSAV 1','VSAV','equipier','VSAV_EQUIPE',3),
('nuit','VSAV 2','VSAV','chef','VSAV_CHEF',4),
('nuit','VSAV 2','VSAV','conducteur','VSAV_CONDUCTEUR',5),
('nuit','VSAV 2','VSAV','equipier','VSAV_EQUIPE',6),
('nuit','EPC','EPC','chef','EPC_CHEF',7),
('nuit','EPC','EPC','conducteur','EPC_CONDUCTEUR',8),
('nuit','EPC','EPC','equipier','EPC_EQUIPE',9);
