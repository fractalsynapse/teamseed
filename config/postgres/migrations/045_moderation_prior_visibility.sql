ALTER TABLE proposal_argument_moderation
  ADD COLUMN previous_visibility text CHECK (previous_visibility IN ('visible', 'restricted'));

ALTER TABLE proposal_argument_thread_moderation
  ADD COLUMN previous_visibility text CHECK (previous_visibility IN ('visible', 'restricted'));
