ALTER TABLE progress_updates
  ADD COLUMN recorded_via text CHECK (recorded_via IN ('api', 'mcp'));
