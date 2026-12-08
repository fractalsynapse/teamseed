ALTER TABLE strategy_observations ADD COLUMN observed_at_utc text;

UPDATE strategy_observations
SET observed_at_utc = to_char(observed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS')
  || rtrim(right(to_char(observed_at AT TIME ZONE 'UTC', 'US'), 3), '0');

ALTER TABLE strategy_observations ALTER COLUMN observed_at_utc SET NOT NULL;
