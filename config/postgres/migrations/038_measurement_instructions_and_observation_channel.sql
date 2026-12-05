ALTER TABLE strategy_measures
  ADD COLUMN measurement_instructions text CHECK (char_length(measurement_instructions) BETWEEN 1 AND 2000);

ALTER TABLE strategy_observations
  ADD COLUMN recorded_via text CHECK (recorded_via IN ('api', 'mcp'));
