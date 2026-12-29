CREATE DATABASE IF NOT EXISTS cdac_visitor
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cdac_visitor;

CREATE TABLE companies (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(180) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_companies_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO companies (name)
VALUES
  ('C-DAC Bengaluru'),
  ('C-DAC Chennai'),
  ('C-DAC Delhi'),
  ('C-DAC North East (Guwahati)'),
  ('C-DAC Hyderabad'),
  ('C-DAC Kolkata'),
  ('C-DAC Mohali'),
  ('C-DAC Mumbai'),
  ('C-DAC Noida'),
  ('C-DAC Patna'),
  ('C-DAC Pune'),
  ('C-DAC Thiruvananthapuram')
ON DUPLICATE KEY UPDATE active = 1;

CREATE TABLE departments (
  id INT NOT NULL AUTO_INCREMENT,
  company_id INT NOT NULL,
  name VARCHAR(180) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_department_company (company_id, name),
  CONSTRAINT fk_departments_company
    FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employees (
  id INT NOT NULL AUTO_INCREMENT,
  department_id INT NOT NULL,
  name VARCHAR(180) NOT NULL,
  designation VARCHAR(180) DEFAULT NULL,
  email VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_employees_email (email),
  KEY idx_employees_department (department_id),
  CONSTRAINT fk_employees_department
    FOREIGN KEY (department_id) REFERENCES departments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE gates (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_gates_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE security_guards (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(180) NOT NULL,
  email VARCHAR(255) NOT NULL,
  gate_id INT NOT NULL,
  shift_start TIME NOT NULL,
  shift_end TIME NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_security_guards_gate (gate_id),
  CONSTRAINT fk_security_guards_gate
    FOREIGN KEY (gate_id) REFERENCES gates (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE visitor_applications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  application_no VARCHAR(40) DEFAULT NULL,
  company_id INT NOT NULL,
  department_id INT NOT NULL,
  employee_id INT NOT NULL,
  visitor_name VARCHAR(180) NOT NULL,
  visitor_email VARCHAR(255) NOT NULL,
  visitor_mobile VARCHAR(30) NOT NULL,
  agency_name VARCHAR(180) DEFAULT NULL,
  purpose TEXT NOT NULL,
  visit_date DATE NOT NULL,
  visit_time TIME NOT NULL,
  duration_minutes INT DEFAULT 60,
  status ENUM('PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED')
    NOT NULL DEFAULT 'PENDING',
  approval_token_hash CHAR(64) DEFAULT NULL,
  approval_token_expires DATETIME DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  id_proof_path VARCHAR(500) DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_visitor_applications_number (application_no),
  KEY idx_visitor_applications_company (company_id),
  KEY idx_visitor_applications_department (department_id),
  CONSTRAINT fk_visitor_applications_company
    FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_visitor_applications_department
    FOREIGN KEY (department_id) REFERENCES departments (id),
  CONSTRAINT fk_visitor_applications_employee
    FOREIGN KEY (employee_id) REFERENCES employees (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE application_visitors (
  id BIGINT NOT NULL AUTO_INCREMENT,
  application_id BIGINT NOT NULL,
  visitor_name VARCHAR(180) NOT NULL,
  visitor_email VARCHAR(255) NOT NULL,
  visitor_mobile VARCHAR(30) NOT NULL,
  gender VARCHAR(20) DEFAULT NULL,
  age INT DEFAULT NULL,
  id_proof_path VARCHAR(500) DEFAULT NULL,
  visitor_photo_path VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  id_proof_type VARCHAR(50) DEFAULT NULL,
  document_verification_status VARCHAR(30) DEFAULT 'PENDING',
  live_image_path VARCHAR(500) DEFAULT NULL,
  consent_given TINYINT(1) DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_application_id (application_id),
  CONSTRAINT fk_application_visitors_application
    FOREIGN KEY (application_id) REFERENCES visitor_applications (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE qr_passes (
  id BIGINT NOT NULL AUTO_INCREMENT,
  application_id BIGINT NOT NULL,
  details_token_hash CHAR(64) NOT NULL,
  in_token_hash CHAR(64) NOT NULL,
  out_token_hash CHAR(64) NOT NULL,
  valid_from DATETIME NOT NULL,
  valid_to DATETIME NOT NULL,
  entry_at DATETIME DEFAULT NULL,
  exit_at DATETIME DEFAULT NULL,
  visitor_id BIGINT DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_qr_passes_application_id (application_id),
  KEY idx_qr_passes_visitor_id (visitor_id),
  CONSTRAINT fk_qr_passes_application
    FOREIGN KEY (application_id) REFERENCES visitor_applications (id),
  CONSTRAINT fk_qr_passes_visitor
    FOREIGN KEY (visitor_id) REFERENCES application_visitors (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE visitor_logs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  application_id BIGINT NOT NULL,
  visitor_id BIGINT DEFAULT NULL,
  action ENUM('IN','OUT') NOT NULL,
  gate_name VARCHAR(120) NOT NULL,
  guard_name VARCHAR(180) DEFAULT NULL,
  occurred_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_visitor_logs_application_id (application_id),
  KEY idx_visitor_logs_visitor_id (visitor_id),
  CONSTRAINT fk_visitor_logs_application
    FOREIGN KEY (application_id) REFERENCES visitor_applications (id),
  CONSTRAINT fk_visitor_logs_visitor
    FOREIGN KEY (visitor_id) REFERENCES application_visitors (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;