-- Replace the legacy company option while preserving its historical references.
UPDATE companies
SET name = CONCAT('Inactive legacy company ', id),
    active = 0
WHERE UPPER(name) LIKE '%TCS%';

UPDATE companies
SET name = 'C-DAC Kolkata',
    active = 1
WHERE name = 'Centre for Development of Advanced Computing (C-DAC), Kolkata';

INSERT INTO companies (name, active)
VALUES
  ('C-DAC Bengaluru', 1),
  ('C-DAC Chennai', 1),
  ('C-DAC Delhi', 1),
  ('C-DAC North East (Guwahati)', 1),
  ('C-DAC Hyderabad', 1),
  ('C-DAC Kolkata', 1),
  ('C-DAC Mohali', 1),
  ('C-DAC Mumbai', 1),
  ('C-DAC Noida', 1),
  ('C-DAC Patna', 1),
  ('C-DAC Pune', 1),
  ('C-DAC Thiruvananthapuram', 1)
ON DUPLICATE KEY UPDATE active = 1;

INSERT INTO schema_migrations (version)
VALUES ('003_cdac_centers');
