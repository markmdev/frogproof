CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  started INTEGER NOT NULL,
  booked INTEGER,
  cost INTEGER NOT NULL,
  no_credit INTEGER NOT NULL DEFAULT 0 CHECK (no_credit IN (0, 1))
);
CREATE INDEX ledger_day ON ledger (day);
