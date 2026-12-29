-- Additive PRAVESH upgrade. Apply once to the existing cdac_visitor database.
-- Existing application and pass rows are retained; legacy QR hash columns stay in place.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(100) NOT NULL PRIMARY KEY,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT NOT NULL AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN', 'EMPLOYEE', 'SECURITY') NOT NULL,
  employee_id INT DEFAULT NULL,
  security_guard_id INT DEFAULT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  must_change_password TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_employee (employee_id),
  UNIQUE KEY uq_users_security_guard (security_guard_id),
  CONSTRAINT fk_users_employee
    FOREIGN KEY (employee_id) REFERENCES employees (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_users_security_guard
    FOREIGN KEY (security_guard_id) REFERENCES security_guards (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  last_used_at DATETIME DEFAULT NULL,
  revoked_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_sessions_token_hash (token_hash),
  KEY idx_user_sessions_user_expiry (user_id, expires_at),
  CONSTRAINT fk_user_sessions_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_reset_token_hash (token_hash),
  KEY idx_password_reset_user_expiry (user_id, expires_at),
  CONSTRAINT fk_password_reset_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  actor_user_id BIGINT DEFAULT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(64) DEFAULT NULL,
  details JSON DEFAULT NULL,
  ip_address VARCHAR(45) DEFAULT NULL,
  user_agent VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_logs_entity (entity_type, entity_id, created_at),
  KEY idx_audit_logs_actor (actor_user_id, created_at),
  CONSTRAINT fk_audit_logs_actor
    FOREIGN KEY (actor_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS daily_application_sequences (
  application_date DATE NOT NULL,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (application_date)
) ENGINE=InnoDB;

ALTER TABLE visitor_applications
  ADD COLUMN visit_from DATE DEFAULT NULL,
  ADD COLUMN visit_to DATE DEFAULT NULL,
  ADD COLUMN vehicle_type VARCHAR(30) DEFAULT NULL,
  ADD COLUMN vehicle_number VARCHAR(30) DEFAULT NULL,
  ADD COLUMN driver_name VARCHAR(180) DEFAULT NULL,
  ADD COLUMN driver_mobile VARCHAR(30) DEFAULT NULL,
  ADD COLUMN equipment_details TEXT DEFAULT NULL,
  ADD COLUMN rejection_reason_code VARCHAR(40) DEFAULT NULL,
  ADD COLUMN rejection_reason_text VARCHAR(500) DEFAULT NULL,
  ADD COLUMN rejected_at DATETIME DEFAULT NULL,
  ADD COLUMN approved_by_user_id BIGINT DEFAULT NULL,
  ADD KEY idx_applications_employee_status (employee_id, status, visit_date),
  ADD KEY idx_applications_visit_range (visit_from, visit_to),
  ADD CONSTRAINT fk_applications_approved_by
    FOREIGN KEY (approved_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL;

UPDATE visitor_applications
SET visit_from = visit_date,
    visit_to = visit_date
WHERE visit_from IS NULL OR visit_to IS NULL;

ALTER TABLE application_visitors
  ADD COLUMN aadhaar_ciphertext VARBINARY(64) DEFAULT NULL,
  ADD COLUMN aadhaar_iv BINARY(12) DEFAULT NULL,
  ADD COLUMN aadhaar_auth_tag BINARY(16) DEFAULT NULL,
  ADD COLUMN aadhaar_last4 CHAR(4) DEFAULT NULL;

ALTER TABLE security_guards
  ADD COLUMN user_id BIGINT DEFAULT NULL,
  ADD UNIQUE KEY uq_security_guards_user_id (user_id),
  ADD CONSTRAINT fk_security_guards_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL;

ALTER TABLE visitor_logs
  ADD COLUMN gate_id INT DEFAULT NULL,
  ADD COLUMN security_user_id BIGINT DEFAULT NULL,
  ADD KEY idx_visitor_logs_gate_time (gate_id, occurred_at),
  ADD KEY idx_visitor_logs_security_time (security_user_id, occurred_at),
  ADD CONSTRAINT fk_visitor_logs_gate
    FOREIGN KEY (gate_id) REFERENCES gates (id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_visitor_logs_security_user
    FOREIGN KEY (security_user_id) REFERENCES users (id)
    ON DELETE SET NULL;

ALTER TABLE qr_passes
  ADD UNIQUE KEY uq_qr_passes_visitor (visitor_id),
  ADD UNIQUE KEY uq_qr_passes_details_token (details_token_hash);

INSERT INTO schema_migrations (version)
VALUES ('001_pravesh_upgrade');
