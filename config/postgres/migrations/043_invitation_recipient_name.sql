ALTER TABLE membership_invitations
  ADD COLUMN recipient_display_name text CHECK (char_length(recipient_display_name) BETWEEN 1 AND 240);
