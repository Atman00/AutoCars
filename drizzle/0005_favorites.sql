CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL REFERENCES users(id),
  car_id TEXT NOT NULL REFERENCES cars(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, car_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id, created_at);
