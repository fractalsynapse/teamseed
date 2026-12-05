ALTER TABLE strategy_measures ADD COLUMN reporting_source_label text;

ALTER TABLE strategy_observations
  ADD COLUMN reporting_source_label_at_observation text,
  ADD COLUMN target_comparison_at_observation text CHECK (target_comparison_at_observation IN ('at_most', 'at_least', 'equal_to')),
  ADD COLUMN target_result_at_observation text CHECK (target_result_at_observation IN ('within_target', 'above_target', 'below_target', 'outside_target')),
  ADD CHECK ((target_comparison_at_observation IS NULL) = (target_result_at_observation IS NULL));
