CREATE TABLE assignment_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duty_sheet_id uuid NOT NULL REFERENCES duty_sheets(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  actor_user_id text,
  actor_email varchar(255) NOT NULL,
  action varchar(30) NOT NULL,
  previous_agent_id uuid REFERENCES agents(id) ON DELETE SET NULL,
  new_agent_id uuid REFERENCES agents(id) ON DELETE SET NULL,
  previous_locked boolean,
  new_locked boolean,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignment_audits_sheet_idx ON assignment_audits(duty_sheet_id, changed_at);
