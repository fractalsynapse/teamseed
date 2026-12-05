ALTER TABLE verified_organization_roles
  ADD COLUMN verified_source text CHECK (verified_source IN ('employee_system', 'platfolio', 'investor_admission'));
