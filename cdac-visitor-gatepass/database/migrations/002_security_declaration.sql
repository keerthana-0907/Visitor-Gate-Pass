-- Record when the applicant accepts the vehicle/equipment security declaration.

ALTER TABLE visitor_applications
  ADD COLUMN security_declaration_at DATETIME DEFAULT NULL;

INSERT INTO schema_migrations (version)
VALUES ('002_security_declaration');
