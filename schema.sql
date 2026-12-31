CREATE TABLE IF NOT EXISTS registrations (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  slot TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  confirmed_at TEXT
);

CREATE INDEX IF NOT EXISTS registrations_status_idx
  ON registrations(status);

CREATE TABLE IF NOT EXISTS analytics_fixed_expenses (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  expenses TEXT NOT NULL,
  version INTEGER NOT NULL
);

INSERT OR IGNORE INTO analytics_fixed_expenses (id, expenses, version) VALUES (1,
  '[{"id":"condiments","name":"Condiments-Paket","note":"Bacon, Schnittlauch, Salsa & Rotkohl","amount":15,"included":true},{"id":"torches","name":"Fackeln","note":"Bereits ausgegeben","amount":22,"included":true},{"id":"ice","name":"Eis","note":"","amount":35,"included":true},{"id":"lamp-oil","name":"Lampenöl","note":"","amount":17,"included":true},{"id":"garnishes","name":"Zitronen, Garnishes","note":"","amount":15,"included":true},{"id":"pizza","name":"Pizza","note":"","amount":60,"included":true}]',
  1
);
