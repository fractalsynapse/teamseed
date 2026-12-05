CREATE TABLE public_inquiries (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  browser_digest text NOT NULL,
  topic text NOT NULL CHECK (topic IN ('general', 'project', 'supplier', 'account_access', 'investor')),
  name text NOT NULL,
  email text NOT NULL,
  message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK (topic = 'investor' OR message IS NOT NULL)
);

CREATE INDEX public_inquiries_browser_window ON public_inquiries (workspace_id, browser_digest, received_at);

CREATE TABLE public_inquiry_deliveries (
  inquiry_id text PRIMARY KEY REFERENCES public_inquiries (id),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);

CREATE INDEX public_inquiry_queue ON public_inquiry_deliveries (next_at, inquiry_id) WHERE delivered_at IS NULL;
