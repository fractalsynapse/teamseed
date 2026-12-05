ALTER TABLE governance_editions ADD COLUMN review_visible boolean NOT NULL DEFAULT false;
ALTER TABLE governance_editions ADD COLUMN participant_visible boolean NOT NULL DEFAULT false;
