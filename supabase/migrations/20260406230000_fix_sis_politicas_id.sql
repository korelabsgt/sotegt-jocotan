CREATE TABLE IF NOT EXISTS condiciones (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE
);

INSERT INTO condiciones (nombre) VALUES
  ('Discapacidad'),
  ('Desnutrición'),
  ('Adulto mayor'),
  ('Madre soltera')
ON CONFLICT (nombre) DO NOTHING;

SELECT setval(
  pg_get_serial_sequence('sis_politicas', 'id'),
  COALESCE((SELECT MAX(id) FROM sis_politicas), 0) + 1,
  false
);

SELECT setval(
  pg_get_serial_sequence('sis_politicas_sub', 'id'),
  COALESCE((SELECT MAX(id) FROM sis_politicas_sub), 0) + 1,
  false
);
