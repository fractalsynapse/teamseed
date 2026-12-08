CREATE TABLE strategy_measures (
  id text PRIMARY KEY,
  document_id text NOT NULL REFERENCES governance_books(id),
  title text NOT NULL,
  unit text NOT NULL
);
