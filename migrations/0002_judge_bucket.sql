ALTER TABLE ledger ADD COLUMN bucket TEXT NOT NULL DEFAULT 'public' CHECK (bucket IN ('public', 'judge'));
