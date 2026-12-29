import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { promisify } from 'node:util';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';

import pool from './db.js';
import { sendMail } from './mailer.js';
import { generatePassPdf } from './generatePass.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDir = path.resolve(
  process.env.PRIVATE_UPLOAD_DIR || path.join(__dirname, '../private_uploads')
);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const app = express();
const scryptAsync = promisify(crypto.scrypt);
const SESSION_COOKIE = 'pravesh_session';
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

app.use(cors({
  origin: [
    process.env.APP_BASE_URL,
    'http://localhost:5173',
    'http://localhost:5174'
  ].filter(Boolean),
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// =====================================================
// FILE UPLOAD CONFIGURATION
// =====================================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 30
  },

  fileFilter: (req, file, cb) => {
    const allowed = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.pdf': 'application/pdf'
    };

    const ext = path.extname(file.originalname).toLowerCase();

    if (allowed[ext] === file.mimetype) {
      cb(null, true);
    } else {
      cb(new Error(
        'Only JPG, JPEG, PNG and PDF files are allowed.'
      ));
    }
  }
});

// Delete one uploaded file
function deleteUploadedFile(file) {
  try {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  } catch (error) {
    console.error('File cleanup error:', error.message);
  }
}

// Delete multiple uploaded files
function deleteUploadedFiles(files = []) {
  files.forEach(deleteUploadedFile);
}

// Accept multiple files with visitor-specific field names
function handleVisitorUploads(req, res, next) {
  upload.any()(req, res, err => {
    if (err) {
      // Clean up files already uploaded before the error
      deleteUploadedFiles(req.files || []);

      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'Each uploaded file must not exceed 5 MB.'
        });
      }

      return res.status(400).json({
        error: err.message || 'File upload failed.'
      });
    }

    next();
  });
}

// Find an uploaded file by field name
function getUploadedFile(req, fieldName) {
  return (req.files || []).find(file => file.fieldname === fieldName);
}

// =====================================================
// GENERAL HELPERS
// =====================================================

const sha = value =>
  crypto.createHash('sha256').update(value).digest('hex');

const randomToken = () =>
  crypto.randomBytes(32).toString('hex');

const base = () =>
  process.env.APP_BASE_URL || 'http://localhost:5173';

const apiBase = () =>
  process.env.API_BASE_URL || 'http://localhost:5000';

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '');
}

function normalizeVehicleNumber(value) {
  return String(value || '').toUpperCase().replace(/[\s-]/g, '');
}

function validIndianVehicleNumber(value) {
  const normalized = normalizeVehicleNumber(value);
  return /^(?:(?:AN|AP|AR|AS|BR|CH|CG|DD|DL|DN|GA|GJ|HR|HP|JK|JH|KA|KL|LD|LA|MP|MH|MN|ML|MZ|NL|OD|PY|PB|RJ|SK|TN|TR|TS|UP|UK|UA|WB)\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(normalized);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function validPassword(password) {
  return typeof password === 'string' &&
    password.length >= 12 &&
    password.length <= 256;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(derivedKey).toString('hex')}`;
}

async function verifyPassword(password, encodedHash) {
  const [algorithm, saltHex, keyHex] = String(encodedHash || '').split('$');
  if (
    algorithm !== 'scrypt' ||
    !/^[0-9a-f]{32}$/i.test(saltHex || '') ||
    !/^[0-9a-f]{128}$/i.test(keyHex || '')
  ) {
    return false;
  }

  const expected = Buffer.from(keyHex, 'hex');
  const actual = Buffer.from(
    await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length)
  );
  return crypto.timingSafeEqual(actual, expected);
}

function getSessionToken(req) {
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`));

  return cookie ? cookie.slice(SESSION_COOKIE.length + 1) : '';
}

function setSessionCookie(res, token, maxAgeSeconds) {
  const attributes = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];

  if (process.env.NODE_ENV === 'production') {
    attributes.push('Secure');
  }

  res.setHeader('Set-Cookie', attributes.join('; '));
}

function clearSessionCookie(res) {
  setSessionCookie(res, '', 0);
}

async function findSessionUser(token) {
  const [rows] = await pool.query(
    `SELECT
      u.id,
      u.email,
      u.role,
      u.employee_id,
      u.must_change_password,
      e.name AS employee_name,
      g.name AS guard_name,
      g.id AS security_guard_id,
      g.gate_id AS security_gate_id,
      gt.name AS security_gate_name,
      s.token_hash
     FROM user_sessions s
     JOIN users u ON u.id=s.user_id
     LEFT JOIN employees e ON e.id=u.employee_id
     LEFT JOIN security_guards g ON g.id=u.security_guard_id
     LEFT JOIN gates gt ON gt.id=g.gate_id
     WHERE s.token_hash=?
       AND s.expires_at > NOW()
       AND s.revoked_at IS NULL
       AND u.active=1
       AND (
         u.role <> 'SECURITY'
         OR (g.active=1 AND gt.active=1)
       )
     LIMIT 1`,
    [sha(token)]
  );
  return rows[0] || null;
}

async function requireAuth(req, res, next) {
  const token = getSessionToken(req);
  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const user = await findSessionUser(token);
    if (!user) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Session is invalid or expired.' });
    }

    req.authUser = user;
    next();
  } catch (error) {
    console.error('Authentication lookup failed:', error);
    res.status(500).json({ error: 'Could not verify the session.' });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (req.authUser?.must_change_password) {
      return res.status(403).json({
        error: 'Change the temporary password before using this feature.'
      });
    }

    if (!req.authUser || !roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }

    next();
  };
}

async function writeAuditLog(
  req,
  action,
  entityType,
  entityId,
  details = {},
  database = pool,
  actorUserId = req.authUser?.id || null
) {
  await database.query(
    `INSERT INTO audit_logs
      (actor_user_id, action, entity_type, entity_id, details, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      actorUserId,
      action,
      entityType,
      entityId ? String(entityId) : null,
      JSON.stringify(details),
      req.ip || null,
      String(req.get('user-agent') || '').slice(0, 500) || null
    ]
  );
}

function validMeetingTime(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) {
    return false;
  }

  return time >= '09:00' && time <= '18:00';
}

const rejectionReasons = [
  { code: 'INCOMPLETE_INFORMATION', label: 'Incomplete or inaccurate information' },
  { code: 'INVALID_DOCUMENTS', label: 'Invalid or insufficient identity documents' },
  { code: 'PURPOSE_NOT_APPROVED', label: 'Purpose does not meet visitor requirements' },
  { code: 'SCHEDULE_CONFLICT', label: 'Requested date or time is unavailable' },
  { code: 'SECURITY_CONCERN', label: 'Security or policy concern' },
  { code: 'OTHER', label: 'Other' }
];

function validISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function getAadhaarEncryptionKey() {
  const value = process.env.AADHAAR_ENCRYPTION_KEY || '';

  if (!/^[0-9a-f]{64}$/i.test(value)) {
    return null;
  }

  return Buffer.from(value, 'hex');
}

function encryptAadhaarNumber(value, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final()
  ]);

  return {
    ciphertext,
    iv,
    authTag: cipher.getAuthTag(),
    last4: value.slice(-4)
  };
}

function adminOnly(req, res, next) {
  if (
    !process.env.ADMIN_API_KEY ||
    req.header('x-admin-key') !== process.env.ADMIN_API_KEY
  ) {
    return res.status(401).json({
      error: 'Unauthorized admin request'
    });
  }

  next();
}

// Validate visitor information
function validateVisitor(visitor) {
  return (
    visitor &&
    typeof visitor.visitorName === 'string' &&
    visitor.visitorName.trim() &&
    validEmail(visitor.visitorEmail) &&
    typeof visitor.visitorMobile === 'string' &&
    /^\d{10}$/.test(visitor.visitorMobile) &&
    /^\d{1,3}$/.test(String(visitor.age ?? '')) &&
    Number(visitor.age) >= 1 &&
    Number(visitor.age) <= 120 &&
    ['AADHAAR', 'VOTER_ID'].includes(
      String(visitor.idProofType || '').toUpperCase()
    ) &&
    (
      String(visitor.idProofType || '').toUpperCase() !== 'AADHAAR' ||
      /^\d{12}$/.test(visitor.aadhaarNumber || '')
    ) &&
    visitor.consentGiven === true
  );
}

// =====================================================
// HEALTH CHECK
// =====================================================

app.get('/api/health', (_, res) => {
  res.json({
    ok: true,
    service: 'C-DAC Visitor API'
  });
});

app.post('/api/auth/bootstrap-admin', async (req, res) => {
  const configuredKey = process.env.ADMIN_API_KEY || '';
  if (!configuredKey || req.header('x-admin-key') !== configuredKey) {
    return res.status(401).json({ error: 'Unauthorized bootstrap request.' });
  }

  const { email, password } = req.body || {};
  if (!validEmail(email) || !validPassword(password)) {
    return res.status(400).json({
      error: 'Enter a valid email and a password of at least 12 characters.'
    });
  }

  let connection;
  let lockAcquired = false;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    const [[lock]] = await connection.query(
      'SELECT GET_LOCK(?, 10) AS acquired',
      ['pravesh_bootstrap_admin']
    );
    if (Number(lock.acquired) !== 1) {
      return res.status(503).json({
        error: 'Could not acquire the initial administrator setup lock.'
      });
    }
    lockAcquired = true;

    await connection.beginTransaction();
    transactionStarted = true;
    const [[count]] = await connection.query(
      'SELECT COUNT(*) AS total FROM users'
    );
    if (Number(count.total) > 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({
        error: 'Administrator bootstrap has already been completed.'
      });
    }

    const passwordHash = await hashPassword(password);
    const [result] = await connection.query(
      `INSERT INTO users (email, password_hash, role, must_change_password)
       VALUES (?, ?, 'ADMIN', 1)`,
      [email.trim().toLowerCase(), passwordHash]
    );
    await writeAuditLog(
      req,
      'ADMIN_BOOTSTRAPPED',
      'user',
      result.insertId,
      { role: 'ADMIN' },
      connection
    );
    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      success: true,
      message: 'Initial administrator account created. Sign in to continue.'
    });
  } catch (error) {
    console.error('Administrator bootstrap failed:', error);
    if (connection && transactionStarted) {
      await connection.rollback();
      transactionStarted = false;
    }
    return res.status(500).json({
      error: 'Could not create the initial administrator account.'
    });
  } finally {
    if (connection) {
      if (transactionStarted) {
        await connection.rollback();
      }
      if (lockAcquired) {
        await connection.query(
          'SELECT RELEASE_LOCK(?)',
          ['pravesh_bootstrap_admin']
        );
      }
      connection.release();
    }
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!validEmail(email) || typeof password !== 'string' || password.length > 256) {
    return res.status(400).json({ error: 'Enter a valid email and password.' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, email, password_hash, role, active, must_change_password
       FROM users
       WHERE email=?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    if (
      !rows.length ||
      !rows[0].active ||
      !await verifyPassword(password, rows[0].password_hash)
    ) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const token = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [sessionResult] = await connection.query(
        `INSERT INTO user_sessions (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [rows[0].id, sha(token), expiresAt]
      );
      await writeAuditLog(
        req,
        'LOGIN_SUCCESS',
        'user_session',
        sessionResult.insertId,
        {},
        connection,
        rows[0].id
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    setSessionCookie(res, token, SESSION_DURATION_MS / 1000);
    res.json({
      user: {
        id: rows[0].id,
        email: rows[0].email,
        role: rows[0].role,
        mustChangePassword: Boolean(rows[0].must_change_password)
      }
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Could not sign in.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  const token = getSessionToken(req);
  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return res.json({ user: null });
  }

  try {
    const user = await findSessionUser(token);
    if (!user) {
      clearSessionCookie(res);
      return res.json({ user: null });
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        employeeId: user.employee_id,
        mustChangePassword: Boolean(user.must_change_password),
        employeeName: user.employee_name,
        guardName: user.guard_name,
        gateName: user.security_gate_name
      }
    });
  } catch (error) {
    console.error('Current user lookup failed:', error);
    res.status(500).json({ error: 'Could not load the current user.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = getSessionToken(req);
  try {
    if (/^[0-9a-f]{64}$/i.test(token)) {
      await pool.query(
        `UPDATE user_sessions
         SET revoked_at=NOW()
         WHERE token_hash=? AND revoked_at IS NULL`,
        [sha(token)]
      );
    }
    clearSessionCookie(res);
    res.json({ success: true });
  } catch (error) {
    console.error('Logout failed:', error);
    res.status(500).json({ error: 'Could not sign out.' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    !validPassword(newPassword)
  ) {
    return res.status(400).json({
      error: 'New password must contain between 12 and 256 characters.'
    });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      'SELECT password_hash FROM users WHERE id=? AND active=1 FOR UPDATE',
      [req.authUser.id]
    );
    if (!rows.length || !await verifyPassword(currentPassword, rows[0].password_hash)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await hashPassword(newPassword);
    await connection.query(
      `UPDATE users
       SET password_hash=?, must_change_password=0
       WHERE id=?`,
      [newHash, req.authUser.id]
    );
    await connection.query(
      `UPDATE user_sessions
       SET revoked_at=NOW()
       WHERE user_id=? AND token_hash<>? AND revoked_at IS NULL`,
      [req.authUser.id, req.authUser.token_hash]
    );
    await writeAuditLog(
      req,
      'PASSWORD_CHANGED',
      'user',
      req.authUser.id,
      {},
      connection
    );
    await connection.commit();
    transactionStarted = false;
    res.json({ success: true });
  } catch (error) {
    console.error('Password change failed:', error);
    if (connection && transactionStarted) {
      await connection.rollback();
      transactionStarted = false;
    }
    res.status(500).json({ error: 'Could not change the password.' });
  } finally {
    if (connection) connection.release();
  }
});

app.post('/api/auth/request-password-reset', async (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase();
  if (!validEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }

  try {
    const [users] = await pool.query(
      'SELECT id, email FROM users WHERE email=? AND active=1 LIMIT 1',
      [email]
    );
    if (users.length) {
      const token = randomToken();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      const tokenHash = sha(token);
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [users[0].id, tokenHash, expiresAt]
      );

      const resetUrl = `${base()}/?resetToken=${encodeURIComponent(token)}`;
      if (
        process.env.NODE_ENV !== 'production' &&
        users[0].email.toLowerCase().endsWith('.local')
      ) {
        return res.json({
          message: 'This local development account cannot receive email. Use the reset link below within 30 minutes.',
          resetUrl
        });
      }

      try {
        await sendMail({
          to: users[0].email,
          subject: 'PRAVESH password reset',
          html: `<p>Use this link within 30 minutes to reset your PRAVESH password:</p><p><a href="${resetUrl}">Reset password</a></p>`
        });
      } catch (mailError) {
        await pool.query(
          'DELETE FROM password_reset_tokens WHERE token_hash=?',
          [tokenHash]
        );
        console.error('Password reset email failed:', mailError);
        return res.status(502).json({
          error: 'The reset email could not be sent. Check the account email address or contact the administrator.'
        });
      }
    }

    res.json({
      message: 'If an active account matches that email, a reset link will be sent.'
    });
  } catch (error) {
    console.error('Password reset request failed:', error);
    res.status(500).json({ error: 'Could not process the password reset request.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  const { token, newPassword } = req.body || {};
  if (!/^[0-9a-f]{64}$/i.test(token || '') || !validPassword(newPassword)) {
    return res.status(400).json({
      error: 'The reset link or new password is invalid.'
    });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [rows] = await connection.query(
      `SELECT id, user_id
       FROM password_reset_tokens
       WHERE token_hash=? AND expires_at>NOW() AND used_at IS NULL
       FOR UPDATE`,
      [sha(token)]
    );
    if (!rows.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({
        error: 'The reset link is invalid, expired, or already used.'
      });
    }

    const passwordHash = await hashPassword(newPassword);
    const [updatedUser] = await connection.query(
      `UPDATE users
       SET password_hash=?, must_change_password=0
       WHERE id=? AND active=1`,
      [passwordHash, rows[0].user_id]
    );
    if (!updatedUser.affectedRows) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({
        error: 'The reset link is invalid, expired, or already used.'
      });
    }
    await connection.query(
      'UPDATE password_reset_tokens SET used_at=NOW() WHERE id=?',
      [rows[0].id]
    );
    await connection.query(
      `UPDATE user_sessions
       SET revoked_at=NOW()
       WHERE user_id=? AND revoked_at IS NULL`,
      [rows[0].user_id]
    );
    await writeAuditLog(
      req,
      'PASSWORD_RESET',
      'user',
      rows[0].user_id,
      {},
      connection
    );

    await connection.commit();
    transactionStarted = false;
    clearSessionCookie(res);
    res.json({ success: true, message: 'Password reset. You can now sign in.' });
  } catch (error) {
    console.error('Password reset failed:', error);
    if (connection && transactionStarted) {
      await connection.rollback();
    }
    res.status(500).json({ error: 'Could not reset the password.' });
  } finally {
    if (connection) connection.release();
  }
});

app.get(
  '/api/admin/directory',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res) => {
    try {
      const [[companies], [departments], [employees], [guards]] =
        await Promise.all([
          pool.query('SELECT id, name FROM companies WHERE active=1 ORDER BY name'),
          pool.query('SELECT id, company_id, name FROM departments WHERE active=1 ORDER BY name'),
          pool.query('SELECT id, department_id, name, email FROM employees WHERE active=1 ORDER BY name'),
          pool.query(
            `SELECT id, gate_id, name, email
             FROM security_guards
             WHERE active=1
             ORDER BY name`
          )
        ]);
      res.json({ companies, departments, employees, guards });
    } catch (error) {
      console.error('Admin directory lookup failed:', error);
      res.status(500).json({ error: 'Could not load the user assignment directory.' });
    }
  }
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res) => {
    try {
      const [users] = await pool.query(
        `SELECT
          u.id,
          u.email,
          u.role,
          u.employee_id,
          u.security_guard_id,
          u.active,
          u.must_change_password,
          e.name AS employee_name,
          g.name AS guard_name
         FROM users u
         LEFT JOIN employees e ON e.id=u.employee_id
         LEFT JOIN security_guards g ON g.id=u.security_guard_id
         ORDER BY u.email`
      );
      res.json(users);
    } catch (error) {
      console.error('Admin user list failed:', error);
      res.status(500).json({ error: 'Could not load user accounts.' });
    }
  }
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res) => {
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const role = String(body.role || '').toUpperCase();
    const employeeId = body.employee_id ? Number(body.employee_id) : null;
    const guardId = body.security_guard_id
      ? Number(body.security_guard_id)
      : null;
    const password = body.temporary_password;

    if (
      !validEmail(email) ||
      !validPassword(password) ||
      !['ADMIN', 'EMPLOYEE', 'SECURITY'].includes(role) ||
      (role === 'EMPLOYEE' && (!Number.isInteger(employeeId) || guardId)) ||
      (role === 'SECURITY' && (!Number.isInteger(guardId) || employeeId)) ||
      (role === 'ADMIN' && (employeeId || guardId))
    ) {
      return res.status(400).json({
        error: 'Provide a valid email, role, role assignment, and temporary password (at least 12 characters).'
      });
    }

    let connection;
    let transactionStarted = false;
    try {
      if (role === 'EMPLOYEE') {
        const [matches] = await pool.query(
          'SELECT id FROM employees WHERE id=? AND LOWER(email)=LOWER(?) AND active=1',
          [employeeId, email]
        );
        if (!matches.length) {
          return res.status(400).json({
            error: 'Employee account email must match the selected active employee.'
          });
        }
      } else if (role === 'SECURITY') {
        const [matches] = await pool.query(
          'SELECT id FROM security_guards WHERE id=? AND LOWER(email)=LOWER(?) AND active=1',
          [guardId, email]
        );
        if (!matches.length) {
          return res.status(400).json({
            error: 'Security account email must match the selected active guard.'
          });
        }
      }

      const passwordHash = await hashPassword(password);
      connection = await pool.getConnection();
      await connection.beginTransaction();
      transactionStarted = true;
      const [result] = await connection.query(
        `INSERT INTO users
          (email, password_hash, role, employee_id, security_guard_id, must_change_password)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [email, passwordHash, role, role === 'EMPLOYEE' ? employeeId : null, role === 'SECURITY' ? guardId : null]
      );
      await writeAuditLog(
        req,
        'USER_CREATED',
        'user',
        result.insertId,
        { role },
        connection
      );
      await connection.commit();
      transactionStarted = false;
      res.status(201).json({ id: result.insertId, email, role });
    } catch (error) {
      if (connection && transactionStarted) {
        await connection.rollback();
        transactionStarted = false;
      }
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'An account already exists for that email or assignment.'
        });
      }
      console.error('Admin user creation failed:', error);
      res.status(500).json({ error: 'Could not create the user account.' });
    } finally {
      if (connection) connection.release();
    }
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRoles('ADMIN'),
  async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (
      body.active !== undefined &&
      typeof body.active !== 'boolean'
    ) {
      return res.status(400).json({ error: 'Active must be true or false.' });
    }

    let connection;
    let transactionStarted = false;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      transactionStarted = true;
      const [currentUsers] = await connection.query(
        `SELECT id, email, role, employee_id, security_guard_id, active,
                must_change_password
         FROM users
         WHERE id=?
         FOR UPDATE`,
        [id]
      );
      if (!currentUsers.length) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ error: 'User account not found.' });
      }

      const current = currentUsers[0];
      const email = String(body.email ?? current.email).trim().toLowerCase();
      const role = String(body.role ?? current.role).toUpperCase();
      const employeeId = role === 'EMPLOYEE'
        ? Number(body.employee_id ?? current.employee_id)
        : null;
      const guardId = role === 'SECURITY'
        ? Number(body.security_guard_id ?? current.security_guard_id)
        : null;
      const active = body.active === undefined
        ? Boolean(current.active)
        : body.active;

      if (
        !validEmail(email) ||
        !['ADMIN', 'EMPLOYEE', 'SECURITY'].includes(role) ||
        (role === 'EMPLOYEE' && !Number.isInteger(employeeId)) ||
        (role === 'SECURITY' && !Number.isInteger(guardId)) ||
        (id === Number(req.authUser.id) && !active)
      ) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(400).json({
          error: 'Provide a valid email, role assignment, and active status. You cannot deactivate your own account.'
        });
      }

      if (role === 'EMPLOYEE') {
        const [matches] = await connection.query(
          'SELECT id FROM employees WHERE id=? AND LOWER(email)=LOWER(?) AND active=1',
          [employeeId, email]
        );
        if (!matches.length) {
          await connection.rollback();
          transactionStarted = false;
          return res.status(400).json({
            error: 'Employee account email must match the selected active employee.'
          });
        }
      } else if (role === 'SECURITY') {
        const [matches] = await connection.query(
          'SELECT id FROM security_guards WHERE id=? AND LOWER(email)=LOWER(?) AND active=1',
          [guardId, email]
        );
        if (!matches.length) {
          await connection.rollback();
          transactionStarted = false;
          return res.status(400).json({
            error: 'Security account email must match the selected active guard.'
          });
        }
      }

      let passwordHash = null;
      if (body.temporary_password !== undefined) {
        if (!validPassword(body.temporary_password)) {
          await connection.rollback();
          transactionStarted = false;
          return res.status(400).json({
            error: 'Temporary password must contain between 12 and 256 characters.'
          });
        }
        passwordHash = await hashPassword(body.temporary_password);
      }

      await connection.query(
        `UPDATE users
         SET email=?,
             role=?,
             employee_id=?,
             security_guard_id=?,
             active=?,
             password_hash=COALESCE(?, password_hash),
             must_change_password=IF(? IS NULL, must_change_password, 1)
         WHERE id=?`,
        [
          email,
          role,
          employeeId,
          guardId,
          active,
          passwordHash,
          passwordHash,
          id
        ]
      );
      await writeAuditLog(
        req,
        'USER_UPDATED',
        'user',
        id,
        { role, active },
        connection
      );
      await connection.commit();
      transactionStarted = false;
      res.json({ success: true });
    } catch (error) {
      if (connection && transactionStarted) {
        await connection.rollback();
        transactionStarted = false;
      }
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'An account already exists for that email or assignment.'
        });
      }
      console.error('Admin user update failed:', error);
      res.status(500).json({ error: 'Could not update the user account.' });
    } finally {
      if (connection) connection.release();
    }
  }
);

app.get(
  '/api/security/dashboard',
  requireAuth,
  requireRoles('SECURITY'),
  async (req, res) => {
    try {
      const [visitors] = await pool.query(
        `SELECT
          v.id AS visitor_id,
          v.visitor_name,
          v.visitor_mobile,
          (v.visitor_photo_path IS NOT NULL) AS has_visitor_photo,
          a.application_no,
          a.status AS application_status,
          p.valid_from,
          p.valid_to,
          p.entry_at,
          p.exit_at,
          CASE
            WHEN p.exit_at IS NOT NULL THEN 'EXIT RECORDED'
            WHEN p.entry_at IS NOT NULL THEN 'ENTRY RECORDED'
            WHEN NOW() < p.valid_from THEN 'APPROVED'
            WHEN NOW() > p.valid_to THEN 'EXPIRED'
            ELSE 'APPROVED'
          END AS pass_status
         FROM qr_passes p
         JOIN visitor_applications a ON a.id=p.application_id
         JOIN application_visitors v ON v.id=p.visitor_id
         WHERE a.status IN ('APPROVED', 'COMPLETED')
           AND p.valid_from <= DATE_ADD(NOW(), INTERVAL 7 DAY)
           AND p.valid_to >= DATE_SUB(NOW(), INTERVAL 1 DAY)
           AND EXISTS (
             SELECT 1
             FROM security_guards g
             WHERE g.id=?
               AND g.gate_id=?
               AND g.active=1
               AND (
                 (
                   g.shift_start <= g.shift_end
                   AND TIME(a.visit_time) >= g.shift_start
                   AND TIME(a.visit_time) < g.shift_end
                 )
                 OR
                 (
                   g.shift_start > g.shift_end
                   AND (
                     TIME(a.visit_time) >= g.shift_start
                     OR TIME(a.visit_time) < g.shift_end
                   )
                 )
               )
           )
         ORDER BY p.valid_from, v.visitor_name
           LIMIT 100`,
        [req.authUser.security_guard_id, req.authUser.security_gate_id]
      );
      res.json({
        gateName: req.authUser.security_gate_name,
        visitors: visitors.map(visitor => ({
          ...visitor,
          visitorPhotoUrl: visitor.has_visitor_photo
            ? `/api/private-files/visitor-photo/${visitor.visitor_id}`
            : null
        }))
      });
    } catch (error) {
      console.error('Security dashboard lookup failed:', error);
      res.status(500).json({ error: 'Could not load the security dashboard.' });
    }
  }
);

app.get(
  '/api/security/history',
  requireAuth,
  requireRoles('SECURITY'),
  async (req, res) => {
    try {
      const [history] = await pool.query(
        `SELECT
          l.id,
          l.action,
          l.occurred_at,
          l.gate_name,
          l.guard_name,
          a.application_no,
          COALESCE(v.visitor_name, a.visitor_name) AS visitor_name,
          COALESCE(v.visitor_mobile, a.visitor_mobile) AS visitor_mobile
         FROM visitor_logs l
         JOIN visitor_applications a ON a.id=l.application_id
         LEFT JOIN application_visitors v ON v.id=l.visitor_id
         WHERE l.security_user_id=?
           AND l.gate_id=?
         ORDER BY l.occurred_at DESC
         LIMIT 100`,
        [req.authUser.id, req.authUser.security_gate_id]
      );
      res.json(history);
    } catch (error) {
      console.error('Security history lookup failed:', error);
      res.status(500).json({ error: 'Could not load security scan history.' });
    }
  }
);

app.get(
  '/api/private-files/visitor-photo/:visitorId',
  requireAuth,
  requireRoles('ADMIN', 'EMPLOYEE', 'SECURITY'),
  async (req, res) => {
    const visitorId = Number(req.params.visitorId);
    if (!Number.isInteger(visitorId) || visitorId < 1) {
      return res.status(400).json({ error: 'Invalid visitor ID.' });
    }

    try {
      const [rows] = await pool.query(
        `SELECT
          v.visitor_photo_path,
          a.employee_id,
          a.status,
          a.visit_time,
          p.valid_from,
          p.valid_to,
          EXISTS (
            SELECT 1
            FROM security_guards g
            WHERE g.id=?
              AND g.gate_id=?
              AND g.active=1
              AND (
                (
                  g.shift_start <= g.shift_end
                  AND TIME(a.visit_time) >= g.shift_start
                  AND TIME(a.visit_time) < g.shift_end
                )
                OR
                (
                  g.shift_start > g.shift_end
                  AND (
                    TIME(a.visit_time) >= g.shift_start
                    OR TIME(a.visit_time) < g.shift_end
                  )
                )
              )
          ) AS assigned_security_guard
         FROM application_visitors v
         JOIN visitor_applications a ON a.id=v.application_id
         LEFT JOIN qr_passes p ON p.visitor_id=v.id
         WHERE v.id=?
         LIMIT 1`,
        [
           req.authUser.security_guard_id || null,
           req.authUser.security_gate_id || null,
          visitorId
        ]
      );
      if (!rows.length || !rows[0].visitor_photo_path) {
        return res.status(404).json({ error: 'Visitor photograph not found.' });
      }

      const record = rows[0];
      if (
        req.authUser.role === 'EMPLOYEE' &&
        Number(record.employee_id) !== Number(req.authUser.employee_id)
      ) {
        return res.status(403).json({ error: 'You cannot access this photograph.' });
      }
      if (
        req.authUser.role === 'SECURITY' &&
        (
          !['APPROVED', 'COMPLETED'].includes(record.status) ||
          !record.assigned_security_guard ||
          !record.valid_to ||
          new Date(record.valid_to) < new Date(Date.now() - 24 * 60 * 60 * 1000) ||
          !record.valid_from ||
          new Date(record.valid_from) > new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        )
      ) {
        return res.status(403).json({ error: 'This photograph is not available for your assigned security role.' });
      }

      const fileName = path.basename(record.visitor_photo_path);
      const filePath = path.resolve(uploadDir, fileName);
      if (
        fileName !== record.visitor_photo_path ||
        !filePath.startsWith(`${path.resolve(uploadDir)}${path.sep}`) ||
        !fs.existsSync(filePath)
      ) {
        return res.status(404).json({ error: 'Visitor photograph is unavailable.' });
      }

      await writeAuditLog(
        req,
        'VISITOR_PHOTO_ACCESSED',
        'application_visitor',
        visitorId
      );
      const contentType = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png'
      }[path.extname(fileName).toLowerCase()];
      if (!contentType) {
        return res.status(415).json({ error: 'Unsupported photograph format.' });
      }

      res.setHeader('Cache-Control', 'private, no-store');
      res.type(contentType).sendFile(filePath, error => {
        if (error) {
          console.error('Visitor photograph delivery failed:', error);
          if (!res.headersSent) {
            res.status(500).json({ error: 'Could not deliver the photograph.' });
          }
        }
      });
    } catch (error) {
      console.error('Visitor photograph access failed:', error);
      res.status(500).json({ error: 'Could not access the photograph.' });
    }
  }
);

// =====================================================
// COMPANY, DEPARTMENT AND EMPLOYEE ROUTES
// =====================================================

// Get companies
app.get('/api/companies', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name FROM companies WHERE active=1 ORDER BY name'
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: 'Could not load companies.'
    });
  }
});

// Get departments
app.get('/api/departments/:companyId', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name
       FROM departments
       WHERE company_id=? AND active=1
       ORDER BY name`,
      [req.params.companyId]
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: 'Could not load departments.'
    });
  }
});

// Get employees
app.get('/api/employees/:departmentId', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, designation, email
       FROM employees
       WHERE department_id=? AND active=1
       ORDER BY name`,
      [req.params.departmentId]
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: 'Could not load employees.'
    });
  }
});
// =====================================================
// MULTIPLE VISITOR APPLICATION SUBMISSION
// =====================================================

app.post(
  '/api/applications',
  handleVisitorUploads,
  async (req, res) => {

    const uploadedFiles = req.files || [];
    let connection;
    let transactionStarted = false;
    let applicationCommitted = false;

    try {

      const {
        companyId,
        departmentId,
        employeeId,
        agencyName,
        purpose,
        visitDate,
        visitTime,
        durationMinutes,
        vehicleType,
        vehicleNumber,
        driverName,
        driverMobile,
        equipmentDetails,
        securityDeclaration
      } = req.body;

      const startDate = visitDate;
      const endDate = visitDate;

      // -----------------------------------------------
      // 1. READ VISITOR DETAILS
      // -----------------------------------------------

      let visitors;

      try {
        visitors = JSON.parse(req.body.visitors || '[]');
      } catch {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Invalid visitor information.'
        });
      }

      if (
        !Array.isArray(visitors) ||
        visitors.length < 1 ||
        visitors.length > 10
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'An application must contain between 1 and 10 visitors.'
        });
      }

      const containsAadhaar = visitors.some(
        visitor =>
          String(visitor?.idProofType || '').toUpperCase() === 'AADHAAR'
      );
      const aadhaarEncryptionKey = containsAadhaar
        ? getAadhaarEncryptionKey()
        : null;

      if (containsAadhaar && !aadhaarEncryptionKey) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(503).json({
          error: 'Aadhaar encryption is not configured. Configure a 32-byte AADHAAR_ENCRYPTION_KEY before accepting Aadhaar numbers.'
        });
      }

      // -----------------------------------------------
      // 2. VALIDATE APPLICATION DETAILS
      // -----------------------------------------------

      if (
        !companyId ||
        !departmentId ||
        !employeeId ||
        !purpose?.trim() ||
        !startDate ||
        !endDate ||
        !visitTime
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Please complete all required application fields.'
        });
      }

      if (!validISODate(startDate)) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Visit date must be a valid date.'
        });
      }

      if (!validMeetingTime(visitTime)) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Meeting time must be between 9:00 AM and 6:00 PM.'
        });
      }

      const vehicleFields = [
        vehicleNumber,
        driverName,
        driverMobile
      ];
      const validVehicleTypes = ['CAR', 'BUS', 'BIKE', 'OTHER'];

      if (
        (vehicleType && !validVehicleTypes.includes(String(vehicleType).toUpperCase())) ||
        (vehicleType && vehicleFields.some(value => !String(value || '').trim())) ||
        (!vehicleType && vehicleFields.some(value => String(value || '').trim()))
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Provide a valid vehicle type, number, driver name, and driver mobile; leave all vehicle fields empty if no vehicle is used.'
        });
      }

      if (vehicleType && !validIndianVehicleNumber(vehicleNumber)) {
        deleteUploadedFiles(uploadedFiles);
        return res.status(400).json({
          error: 'Enter a valid Indian vehicle registration, such as WB02AB1234 or 22BH1234AA.'
        });
      }

      if (vehicleType && !/^\d{10}$/.test(String(driverMobile || ''))) {
        deleteUploadedFiles(uploadedFiles);
        return res.status(400).json({
          error: 'Driver mobile number must contain exactly 10 digits.'
        });
      }

      const normalizedVehicleNumber = vehicleType
        ? normalizeVehicleNumber(vehicleNumber)
        : '';

      if (
        typeof equipmentDetails === 'string' &&
        equipmentDetails.length > 10000
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Equipment details cannot exceed 10,000 characters.'
        });
      }

      if (securityDeclaration !== 'true') {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Confirm the security and equipment declaration before submitting.'
        });
      }

      const duration = Number(durationMinutes || 60);

      if (
        !Number.isInteger(duration) ||
        duration < 15 ||
        duration > 480
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Visit duration must be between 15 minutes and 8 hours.'
        });
      }

      // -----------------------------------------------
      // 3. VALIDATE EACH VISITOR
      // -----------------------------------------------

      for (let i = 0; i < visitors.length; i++) {
        const visitor = visitors[i];

        if (!/^\d{10}$/.test(String(visitor?.visitorMobile || ''))) {
          deleteUploadedFiles(uploadedFiles);
          return res.status(400).json({
            error: `Visitor ${i + 1} mobile number must contain exactly 10 digits.`
          });
        }

        if (
          !/^\d{1,3}$/.test(String(visitor?.age ?? '')) ||
          Number(visitor.age) < 1 ||
          Number(visitor.age) > 120
        ) {
          deleteUploadedFiles(uploadedFiles);
          return res.status(400).json({
            error: `Visitor ${i + 1} age must be a number from 1 to 120 with no more than 3 digits.`
          });
        }

        if (!validateVisitor(visitor)) {
          deleteUploadedFiles(uploadedFiles);

          return res.status(400).json({
            error: `Please check the required details and consent for visitor ${i + 1}.`
          });
        }

        const idProof = getUploadedFile(req, `idProof_${i}`);
        const passportPhoto = getUploadedFile(req, `passportPhoto_${i}`);
        const liveImage = getUploadedFile(req, `liveImage_${i}`);

        if (!idProof || !passportPhoto || !liveImage) {
          deleteUploadedFiles(uploadedFiles);

          return res.status(400).json({
            error: `ID proof, passport photo and live image are required for visitor ${i + 1}.`
          });
        }

        if (
          !passportPhoto.mimetype.startsWith('image/') ||
          !liveImage.mimetype.startsWith('image/')
        ) {
          deleteUploadedFiles(uploadedFiles);

          return res.status(400).json({
            error: `Passport photo and live image must be image files for visitor ${i + 1}.`
          });
        }
      }

      // -----------------------------------------------
      // 4. CHECK UPLOAD FIELD NAMES
      // -----------------------------------------------

      const expectedFields = new Set();

      for (let i = 0; i < visitors.length; i++) {
        expectedFields.add(`idProof_${i}`);
        expectedFields.add(`passportPhoto_${i}`);
        expectedFields.add(`liveImage_${i}`);
      }

      if (
        uploadedFiles.some(
          file => !expectedFields.has(file.fieldname)
        )
      ) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Unexpected upload field received.'
        });
      }

      // -----------------------------------------------
      // 5. VERIFY COMPANY, DEPARTMENT AND EMPLOYEE
      // -----------------------------------------------

      const [match] = await pool.query(
        `SELECT
          e.email,
          e.name AS employee_name,
          c.name AS company_name,
          d.name AS department_name
         FROM employees e
         JOIN departments d ON d.id = e.department_id
         JOIN companies c ON c.id = d.company_id
         WHERE e.id = ?
           AND d.id = ?
           AND c.id = ?
           AND e.active = 1
           AND d.active = 1
           AND c.active = 1`,
        [employeeId, departmentId, companyId]
      );

      if (!match.length) {
        deleteUploadedFiles(uploadedFiles);

        return res.status(400).json({
          error: 'Selected company, department and employee do not match.'
        });
      }

      // -----------------------------------------------
      // 6. CREATE APPROVAL TOKEN
      // -----------------------------------------------

      const approvalToken = randomToken();

      const expires = new Date(
        Date.now() + 48 * 60 * 60 * 1000
      );

      const firstVisitor = visitors[0];
      const firstIdProof = getUploadedFile(req, 'idProof_0');

      // -----------------------------------------------
      // 7. START DATABASE TRANSACTION
      // -----------------------------------------------

      connection = await pool.getConnection();

      await connection.beginTransaction();
      transactionStarted = true;

      const [[applicationDateRow]] = await connection.query(
        'SELECT CURRENT_DATE() AS application_date'
      );
      const applicationDate = applicationDateRow.application_date;

      await connection.query(
        `INSERT INTO daily_application_sequences
          (application_date, last_number)
         VALUES (?, 0)
         ON DUPLICATE KEY UPDATE
          last_number = daily_application_sequences.last_number`,
        [applicationDate]
      );

      const [[sequence]] = await connection.query(
        `SELECT last_number
         FROM daily_application_sequences
         WHERE application_date = ?
         FOR UPDATE`,
        [applicationDate]
      );

      const serial = sequence.last_number + 1;

      await connection.query(
        `UPDATE daily_application_sequences
         SET last_number = ?
         WHERE application_date = ?`,
        [serial, applicationDate]
      );

      const applicationNo =
        `${String(applicationDate).replace(/-/g, '')}KOL1${String(serial).padStart(3, '0')}`;

      // -----------------------------------------------
      // 8. INSERT MAIN APPLICATION
      // -----------------------------------------------

      const [applicationResult] = await connection.query(
        `INSERT INTO visitor_applications
        (
          company_id,
          department_id,
          employee_id,
          visitor_name,
          visitor_email,
          visitor_mobile,
          agency_name,
          purpose,
          visit_date,
          visit_from,
          visit_to,
          visit_time,
          duration_minutes,
          vehicle_type,
          vehicle_number,
          driver_name,
          driver_mobile,
          equipment_details,
          security_declaration_at,
          approval_token_hash,
          approval_token_expires,
          id_proof_path
        )
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),?,?,?)`,
        [
          companyId,
          departmentId,
          employeeId,
          firstVisitor.visitorName.trim(),
          firstVisitor.visitorEmail.trim(),
          firstVisitor.visitorMobile.trim(),
          agencyName || null,
          purpose.trim(),
          startDate,
          startDate,
          endDate,
          visitTime,
          duration,
          vehicleType ? String(vehicleType).toUpperCase() : null,
          normalizedVehicleNumber || null,
          driverName?.trim() || null,
          driverMobile?.trim() || null,
          equipmentDetails?.trim() || null,
          sha(approvalToken),
          expires,
          firstIdProof.filename
        ]
      );

      const applicationId = applicationResult.insertId;

      await connection.query(
        `UPDATE visitor_applications
         SET application_no = ?
         WHERE id = ?`,
        [applicationNo, applicationId]
      );

      // -----------------------------------------------
      // 9. INSERT ALL VISITORS
      // -----------------------------------------------

      const savedVisitors = [];

      for (let i = 0; i < visitors.length; i++) {

        const visitor = visitors[i];

        const idProof = getUploadedFile(req, `idProof_${i}`);
        const passportPhoto = getUploadedFile(req, `passportPhoto_${i}`);
        const liveImage = getUploadedFile(req, `liveImage_${i}`);
        const visitorIdType = String(visitor.idProofType).toUpperCase();
        const aadhaar = visitorIdType === 'AADHAAR'
          ? encryptAadhaarNumber(
              visitor.aadhaarNumber,
              aadhaarEncryptionKey
            )
          : null;

        const [visitorResult] = await connection.query(
          `INSERT INTO application_visitors
          (
            application_id,
            visitor_name,
            visitor_email,
            visitor_mobile,
            gender,
            age,
            id_proof_path,
            visitor_photo_path,
            id_proof_type,
            document_verification_status,
            live_image_path,
            consent_given,
            aadhaar_ciphertext,
            aadhaar_iv,
            aadhaar_auth_tag,
            aadhaar_last4
          )
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            applicationId,
            visitor.visitorName.trim(),
            visitor.visitorEmail.trim(),
            visitor.visitorMobile.trim(),
            visitor.gender || null,
            visitor.age || null,
            idProof.filename,
            passportPhoto.filename,
            visitorIdType,
            'MANUAL_REVIEW',
            liveImage.filename,
            true,
            aadhaar?.ciphertext || null,
            aadhaar?.iv || null,
            aadhaar?.authTag || null,
            aadhaar?.last4 || null
          ]
        );

        savedVisitors.push({
          visitorId: visitorResult.insertId,
          visitorName: visitor.visitorName.trim(),
          visitorEmail: visitor.visitorEmail.trim()
        });
      }

      // -----------------------------------------------
      // 10. COMMIT DATABASE TRANSACTION
      // -----------------------------------------------

      await connection.commit();

      applicationCommitted = true;
      transactionStarted = false;

      connection.release();
      connection = null;

      // -----------------------------------------------
      // 11. NOTIFY SELECTED OFFICER
      // -----------------------------------------------

      let notificationSent = true;

      const approveUrl =
        `${apiBase()}/api/officer/decision/${approvalToken}?action=approve`;

      const rejectUrl =
        `${apiBase()}/api/officer/decision/${approvalToken}?action=reject`;

      const visitorList = savedVisitors.map((visitor, index) =>
        `<li>
          ${index + 1}. ${escapeHtml(visitor.visitorName)}
          (${escapeHtml(visitor.visitorEmail)})
        </li>`
      ).join('');

      const vehicleSummary = vehicleType
        ? `${String(vehicleType).toUpperCase()} — ${normalizedVehicleNumber}; ${driverName.trim()}; ${driverMobile.trim()}`
        : 'None';

      try {

        await sendMail({
          to: match[0].email,

          subject: `Visitor meeting request: ${applicationNo}`,

          html: `
            <h2>C-DAC Kolkata – Visitor Meeting Request</h2>

            <p>A group of visitors has requested a meeting with you.</p>

            <p>
              <b>Application:</b> ${applicationNo}<br>
              <b>Company:</b> ${escapeHtml(match[0].company_name)}<br>
              <b>Department:</b> ${escapeHtml(match[0].department_name)}<br>
              <b>Purpose:</b> ${escapeHtml(purpose)}<br>
              <b>Visit date:</b> ${startDate}<br>
              <b>Meeting time:</b> ${visitTime}<br>
              <b>Duration:</b> ${duration / 60} hours<br>
              <b>Vehicle / driver:</b> ${escapeHtml(vehicleSummary)}<br>
              <b>Equipment:</b> ${escapeHtml(equipmentDetails || 'None').replace(/\r?\n/g, '<br>')}<br>
              <b>Total visitors:</b> ${visitors.length}
            </p>

            <h3>Visitor list</h3>
            <ol>${visitorList}</ol>

            <p>
              <b>Manual identity review required:</b>
              before granting entry, compare each visitor in person with their
              original ID and submitted photo. Any automated facial similarity
              estimate is advisory and does not authenticate the ID.
            </p>

            <p>
              <a href="${approveUrl}">PROCEED / ACCEPT</a>
              &nbsp; | &nbsp;
              <a href="${rejectUrl}">REJECT</a>
            </p>

            <p>These links expire in 48 hours.</p>
          `
        });

      } catch (mailError) {

        notificationSent = false;

        console.error(
          'Officer notification email failed:',
          mailError
        );
      }

      // -----------------------------------------------
      // 12. SEND SUCCESS RESPONSE
      // -----------------------------------------------

      return res.status(201).json({
        success: true,

        message: notificationSent
          ? 'Group application submitted successfully. The selected officer has been notified.'
          : 'Group application submitted successfully, but the officer notification email could not be sent.',

        notificationSent,

        applicationNo,

        totalVisitors: savedVisitors.length,

        visitors: savedVisitors
      });

    } catch (error) {

      console.error('Application submission error:', error);

      if (connection) {

        if (transactionStarted) {
          await connection.rollback();
        }

        connection.release();
      }

      if (!applicationCommitted) {
        deleteUploadedFiles(uploadedFiles);
      }

      return res.status(500).json({
        error: 'Could not submit visitor application. Please try again.'
      });
    }
  }
);
// =====================================================
// OFFICER APPROVAL / REJECTION
// =====================================================

app.get('/api/officer/decision/:token', async (req, res) => {

  let connection;
  let transactionStarted = false;
  let applicationCommitted = false;

  try {

    const action = req.query.action;

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).send('Invalid action.');
    }

    // -----------------------------------------------
    // 1. FIND APPLICATION
    // -----------------------------------------------

    const [rows] = await pool.query(
      `SELECT
        a.*,
        e.name AS officer_name,
        e.email AS officer_email,
        d.name AS department_name,
        c.name AS company_name
       FROM visitor_applications a
       JOIN employees e ON e.id = a.employee_id
       JOIN departments d ON d.id = a.department_id
       JOIN companies c ON c.id = a.company_id
       WHERE a.approval_token_hash = ?
         AND a.approval_token_expires > NOW()
         AND a.status = 'PENDING'`,
      [sha(req.params.token)]
    );

    if (!rows.length) {
      return res.status(410).send(
        'This approval link is invalid, expired, or already used.'
      );
    }

    const application = rows[0];

    if (action === 'reject') {
      const options = rejectionReasons.map(reason =>
        `<option value="${reason.code}">${escapeHtml(reason.label)}</option>`
      ).join('');

      return res.type('html').send(`
        <!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Reject visitor application</title>
          </head>
          <body style="font:16px Arial,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#172033">
            <h1>Reject visitor application</h1>
            <p>Application: <strong>${escapeHtml(application.application_no)}</strong></p>
            <p>Select the rejection reason. Add a short remark if more detail is needed.</p>
            <form id="rejectionForm" method="post" action="/api/officer/decision/${encodeURIComponent(req.params.token)}/reject">
              <label for="reasonCode">Rejection reason *</label><br>
              <select id="reasonCode" name="reasonCode" required style="display:block;width:100%;padding:10px;margin:8px 0 16px">
                <option value="">Choose a reason</option>
                ${options}
              </select>
              <label for="reasonText">Remark <span>(required for “Other”; maximum 500 characters)</span></label>
              <textarea id="reasonText" name="reasonText" maxlength="500" rows="4" style="display:block;width:100%;padding:10px;margin:8px 0 16px"></textarea>
              <button type="submit" style="padding:10px 18px">Confirm rejection</button>
            </form>
            <script>
              const reason = document.getElementById('reasonCode');
              const remark = document.getElementById('reasonText');
              reason.addEventListener('change', () => {
                remark.required = reason.value === 'OTHER';
              });
            </script>
          </body>
        </html>
      `);
    }

    // -----------------------------------------------
    // 2. GET ALL VISITORS
    // -----------------------------------------------

    const [visitors] = await pool.query(
      `SELECT *
       FROM application_visitors
       WHERE application_id = ?
       ORDER BY id`,
      [application.id]
    );

    if (!visitors.length) {
      return res.status(400).send(
        'No visitor records were found for this application.'
      );
    }

    // -----------------------------------------------
    // 4. FIND MATCHING SECURITY GUARDS
    // -----------------------------------------------

    const [guards] = await pool.query(
      `SELECT
        g.name,
        g.email,
        gt.name AS gate_name
       FROM security_guards g
       JOIN gates gt ON gt.id = g.gate_id
       WHERE g.active = 1
         AND gt.active = 1
         AND (
           (
             g.shift_start <= g.shift_end
             AND TIME(?) >= g.shift_start
             AND TIME(?) < g.shift_end
           )
           OR
           (
             g.shift_start > g.shift_end
             AND (
               TIME(?) >= g.shift_start
               OR TIME(?) < g.shift_end
             )
           )
         )`,
      [
        application.visit_time,
        application.visit_time,
        application.visit_time,
        application.visit_time
      ]
    );

    // -----------------------------------------------
    // 5. CALCULATE PASS VALIDITY
    // -----------------------------------------------

    const visitFrom =
      application.visit_from || application.visit_date;
    const visitTo =
      application.visit_to || application.visit_date;
    const visitDateDisplay =
      visitFrom === visitTo
        ? visitFrom
        : `${visitFrom} to ${visitTo}`;
    const start =
      `${visitFrom} ${application.visit_time}`;

    const endDate = new Date(
      `${String(visitTo).slice(0, 10)}T${application.visit_time}`
    );

    endDate.setMinutes(
      endDate.getMinutes() +
      Number(application.duration_minutes || 60)
    );

    const validTo =
      `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')} ${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}:00`;

    // -----------------------------------------------
    // 6. START APPROVAL TRANSACTION
    // -----------------------------------------------

    connection = await pool.getConnection();

    await connection.beginTransaction();
    transactionStarted = true;

    const [lockedApplications] = await connection.query(
      `SELECT id, status
       FROM visitor_applications
       WHERE id = ?
       FOR UPDATE`,
      [application.id]
    );

    if (
      !lockedApplications.length ||
      lockedApplications[0].status !== 'PENDING'
    ) {

      await connection.rollback();
      transactionStarted = false;

      connection.release();
      connection = null;

      return res.status(409).send(
        'This application has already been processed.'
      );
    }

    // -----------------------------------------------
    // 7. UPDATE APPLICATION STATUS
    // -----------------------------------------------

    await connection.query(
      `UPDATE visitor_applications
       SET status = 'APPROVED',
           approved_at = NOW(),
           approval_token_hash = NULL
       WHERE id = ?`,
      [application.id]
    );

    // -----------------------------------------------
    // 8. CREATE ONE UNIQUE QR PASS PER VISITOR
    // -----------------------------------------------

    const visitorPasses = [];

    for (const visitor of visitors) {

      const visitorToken = randomToken();
      const tokenHash = sha(visitorToken);

      await connection.query(
        `INSERT INTO qr_passes
        (
          application_id,
          visitor_id,
          details_token_hash,
          in_token_hash,
          out_token_hash,
          valid_from,
          valid_to
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          application.id,
          visitor.id,
          tokenHash,
          tokenHash,
          tokenHash,
          start,
          validTo
        ]
      );

      visitorPasses.push({
        visitor,
        token: visitorToken
      });
    }

    // -----------------------------------------------
    // 9. COMMIT APPROVAL
    // -----------------------------------------------

    await connection.commit();

    transactionStarted = false;
    applicationCommitted = true;

    connection.release();
    connection = null;

    // -----------------------------------------------
    // 10. GENERATE AND EMAIL INDIVIDUAL PASSES
    // -----------------------------------------------

    let visitorEmailsSent = 0;
    let visitorEmailFailures = 0;

    for (const item of visitorPasses) {

      const visitor = item.visitor;

      try {

        const scanUrl =
          `${apiBase()}/api/scan/${item.token}`;

        const qr = await QRCode.toDataURL(scanUrl);

        const pdfBuffer = await generatePassPdf({

          applicationNo: application.application_no,

          visitorName: visitor.visitor_name,
          mobile: visitor.visitor_mobile,

          agencyName:
            application.agency_name ||
            application.company_name,

          employeeName: application.officer_name,
          departmentName: application.department_name,

          purpose: application.purpose,

          visitDate: visitDateDisplay,
          visitFrom,
          visitTo,
          liveImagePath: visitor.live_image_path,
          visitTime: application.visit_time,
          durationMinutes: Number(application.duration_minutes || 60),
          vehicleSummary: application.vehicle_type
            ? `${application.vehicle_type} — ${application.vehicle_number}; ${application.driver_name}; ${application.driver_mobile}`
            : 'None',
          equipmentDetails: application.equipment_details || 'None',

          validFrom: start,
          validTo,

          qr

        });

        await sendMail({

          to: visitor.visitor_email,

          subject:
            `Approved visitor pass: ${application.application_no}`,

          html: `
            <h2>C-DAC Kolkata – Visitor Gate Pass</h2>

            <p>Dear ${escapeHtml(visitor.visitor_name)},</p>

            <p>Your visitor application has been approved.</p>

            <p>
              <b>Application:</b>
              ${escapeHtml(application.application_no)}<br>

              <b>Visitor:</b>
              ${escapeHtml(visitor.visitor_name)}<br>

              <b>Officer:</b>
              ${escapeHtml(application.officer_name)}<br>

              <b>Department:</b>
              ${escapeHtml(application.department_name)}<br>

              <b>Purpose:</b>
              ${escapeHtml(application.purpose)}<br>

              <b>Visit date:</b>
              ${escapeHtml(visitDateDisplay)}<br>

              <b>Time:</b>
              ${escapeHtml(application.visit_time)}<br>

              <b>Duration:</b>
              ${Number(application.duration_minutes || 60) / 60} hours<br>

              <b>Vehicle / driver:</b>
              ${escapeHtml(application.vehicle_type
                ? `${application.vehicle_type} — ${application.vehicle_number}; ${application.driver_name}; ${application.driver_mobile}`
                : 'None')}<br>

              <b>Equipment:</b>
              ${escapeHtml(application.equipment_details || 'None').replace(/\r?\n/g, '<br>')}
            </p>

            <h3>Your Individual QR Code</h3>

            <img src="cid:visitorqr" width="200">

            <p>
              First scan: ENTRY (IN)<br>
              Second scan: EXIT (OUT)
            </p>

            <p>Please carry your original ID proof.</p>
          `,

          attachments: [
            {
              filename: 'visitor-qr.png',

              content: Buffer.from(
                qr.split(',')[1],
                'base64'
              ),

              cid: 'visitorqr'
            },

            {
              filename:
                `CDAC_Visitor_Gate_Pass_${application.application_no}_${visitor.id}.pdf`,

              content: pdfBuffer,

              contentType: 'application/pdf'
            }
          ]
        });

        visitorEmailsSent++;

      } catch (mailError) {

        visitorEmailFailures++;

        console.error(
          `Visitor pass email failed for ${visitor.visitor_email}:`,
          mailError
        );
      }
    }

    // -----------------------------------------------
    // 11. NOTIFY SECURITY GUARDS
    // -----------------------------------------------

    let guardEmailsSent = 0;

    const visitorList = visitors.map((visitor, index) =>
      `<li>
        ${index + 1}. ${visitor.visitor_name}
        - ${visitor.visitor_mobile}
      </li>`
    ).join('');

    for (const guard of guards) {

      try {

        await sendMail({

          to: guard.email,

          subject:
            `Approved group visitor arrival – ${application.application_no}`,

          html: `
            <h2>C-DAC Kolkata – Visitor Arrival Notice</h2>

            <p>
              <b>Application:</b>
              ${application.application_no}<br>

              <b>Officer:</b>
              ${application.officer_name}<br>

              <b>Department:</b>
              ${application.department_name}<br>

              <b>Purpose:</b>
              ${application.purpose}<br>

              <b>Visit date:</b>
              ${escapeHtml(visitDateDisplay)}<br>

              <b>Arrival time:</b>
              ${application.visit_time}<br>

              <b>Duration:</b>
              ${Number(application.duration_minutes || 60) / 60} hours<br>

              <b>Vehicle / driver:</b>
              ${escapeHtml(application.vehicle_type
                ? `${application.vehicle_type} — ${application.vehicle_number}; ${application.driver_name}; ${application.driver_mobile}`
                : 'None')}<br>

              <b>Equipment:</b>
              ${escapeHtml(application.equipment_details || 'None').replace(/\r?\n/g, '<br>')}<br>

              <b>Gate:</b>
              ${escapeHtml(guard.gate_name)}
            </p>

            <h3>Expected Visitors</h3>

            <ol>${visitorList}</ol>

            <p>Each visitor has a separate QR code.</p>
          `
        });

        guardEmailsSent++;

      } catch (mailError) {

        console.error(
          `Guard notification failed for ${guard.email}:`,
          mailError
        );
      }
    }

    // -----------------------------------------------
    // 12. FINAL APPROVAL RESPONSE
    // -----------------------------------------------

    return res.send(`
      <h2>Meeting approved successfully</h2>

      <p>
        Application:
        ${application.application_no}
      </p>

      <p>
        ${visitors.length} individual QR passes created.
      </p>

      <p>
        Visitor emails sent:
        ${visitorEmailsSent} / ${visitors.length}
      </p>

      <p>
        Visitor email failures:
        ${visitorEmailFailures}
      </p>

      <p>
        Security guard notifications sent:
        ${guardEmailsSent} / ${guards.length}
      </p>

      <p>The application has been approved successfully.</p>
    `);

  } catch (error) {

    console.error('Approval/rejection error:', error);

    if (connection) {

      if (transactionStarted) {
        await connection.rollback();
      }

      connection.release();
      connection = null;
    }

    // Do not report that approval failed if it was
    // already committed successfully.
    if (applicationCommitted) {
      return res.status(200).send(
        'The application was processed successfully, but a later notification step encountered an error.'
      );
    }

    return res.status(500).send(
      'An error occurred while processing the application.'
    );
  }
});

app.post('/api/officer/decision/:token/reject', async (req, res) => {
  let connection;
  let transactionStarted = false;
  let applicationCommitted = false;

  try {
    const reasonCode = String(req.body.reasonCode || '');
    const selectedReason = rejectionReasons.find(
      reason => reason.code === reasonCode
    );
    const reasonText = typeof req.body.reasonText === 'string'
      ? req.body.reasonText.trim()
      : '';

    if (
      !selectedReason ||
      reasonText.length > 500 ||
      (reasonCode === 'OTHER' && !reasonText)
    ) {
      return res.status(400).send(
        'Choose a valid rejection reason and provide a remark for “Other”.'
      );
    }

    const tokenHash = sha(req.params.token);
    const [applications] = await pool.query(
      `SELECT id, application_no
       FROM visitor_applications
       WHERE approval_token_hash = ?
         AND approval_token_expires > NOW()
         AND status = 'PENDING'`,
      [tokenHash]
    );

    if (!applications.length) {
      return res.status(410).send(
        'This approval link is invalid, expired, or already used.'
      );
    }

    const application = applications[0];
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [lockedApplications] = await connection.query(
      `SELECT id
       FROM visitor_applications
       WHERE id = ?
         AND status = 'PENDING'
         AND approval_token_hash = ?
         AND approval_token_expires > NOW()
       FOR UPDATE`,
      [application.id, tokenHash]
    );

    if (!lockedApplications.length) {
      await connection.rollback();
      transactionStarted = false;
      connection.release();
      connection = null;
      return res.status(409).send(
        'This application has already been processed.'
      );
    }

    await connection.query(
      `UPDATE visitor_applications
       SET status = 'REJECTED',
           approval_token_hash = NULL,
           rejection_reason_code = ?,
           rejection_reason_text = ?,
           rejected_at = NOW()
       WHERE id = ?`,
      [reasonCode, reasonText || null, application.id]
    );

    await connection.commit();
    transactionStarted = false;
    applicationCommitted = true;
    connection.release();
    connection = null;

    const [visitors] = await pool.query(
      `SELECT visitor_name, visitor_email
       FROM application_visitors
       WHERE application_id = ?
       ORDER BY id`,
      [application.id]
    );

    let notifiedCount = 0;
    for (const visitor of visitors) {
      try {
        await sendMail({
          to: visitor.visitor_email,
          subject: `Visitor request ${application.application_no} rejected`,
          html: `
            <h2>C-DAC Kolkata</h2>
            <p>Dear ${escapeHtml(visitor.visitor_name)},</p>
            <p>
              Your visitor request
              <b>${escapeHtml(application.application_no)}</b>
              has been rejected by the concerned officer.
            </p>
            <p><b>Reason:</b> ${escapeHtml(selectedReason.label)}</p>
            ${reasonText
              ? `<p><b>Remark:</b> ${escapeHtml(reasonText).replace(/\r?\n/g, '<br>')}</p>`
              : ''}
          `
        });
        notifiedCount++;
      } catch (mailError) {
        console.error(
          `Rejection email failed for ${visitor.visitor_email}:`,
          mailError
        );
      }
    }

    return res.send(`
      <h2>Application rejected</h2>
      <p>Application: ${escapeHtml(application.application_no)}</p>
      <p>Reason: ${escapeHtml(selectedReason.label)}</p>
      ${reasonText
        ? `<p>Remark: ${escapeHtml(reasonText).replace(/\r?\n/g, '<br>')}</p>`
        : ''}
      <p>Rejection notifications sent: ${notifiedCount} / ${visitors.length}</p>
    `);
  } catch (error) {
    console.error('Application rejection error:', error);

    if (connection) {
      if (transactionStarted) {
        await connection.rollback();
      }
      connection.release();
    }

    if (applicationCommitted) {
      return res.status(200).send(
        'The application was rejected, but a later notification step failed.'
      );
    }

    return res.status(500).send(
      'An error occurred while rejecting the application.'
    );
  }
});

// =====================================================
// VISITOR PASS DETAILS
// =====================================================

app.get('/api/pass/:token', requireAuth, requireRoles('SECURITY'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
        a.application_no,
        COALESCE(v.visitor_name,a.visitor_name) AS visitor_name,
        COALESCE(v.visitor_email,a.visitor_email) AS visitor_email,
        COALESCE(v.visitor_mobile,a.visitor_mobile) AS visitor_mobile,
        v.visitor_photo_path,
        v.id_proof_type,
        a.purpose,
        a.visit_date,
        COALESCE(a.visit_from, a.visit_date) AS visit_from,
        COALESCE(a.visit_to, a.visit_date) AS visit_to,
        a.visit_time,
        a.duration_minutes,
        a.rejection_reason_code,
        a.rejection_reason_text,
        a.vehicle_type,
        a.vehicle_number,
        a.driver_name,
        a.driver_mobile,
        a.equipment_details,
        a.status,
        e.name AS officer_name,
        d.name AS department_name,
        c.name AS company_name,
        p.valid_from,
        p.valid_to,
        p.entry_at,
        p.exit_at
       FROM qr_passes p
       JOIN visitor_applications a
         ON a.id=p.application_id
       LEFT JOIN application_visitors v
         ON v.id=p.visitor_id
       JOIN employees e ON e.id=a.employee_id
       JOIN departments d ON d.id=a.department_id
       JOIN companies c ON c.id=a.company_id
       WHERE p.details_token_hash=?`,
      [sha(req.params.token)]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Invalid visitor pass.'
      });
    }

    res.json({
      success: true,
      pass: rows[0]
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'Could not load visitor pass.'
    });
  }
});


// =====================================================
// QR SCAN - GET DETAILS
// =====================================================

app.get('/api/scan/:token', requireAuth, requireRoles('SECURITY'), async (req, res) => {
  try {
    const tokenHash = sha(req.params.token);

    const [rows] = await pool.query(
      `SELECT
        p.*,
        a.id AS app_id,
        a.application_no,
        a.visit_date,
        a.visit_time,
        a.visitor_name AS legacy_visitor_name,
        a.visitor_mobile AS legacy_visitor_mobile,
        a.status,
        v.visitor_name,
        v.visitor_email,
        v.visitor_mobile,
        v.visitor_photo_path
       FROM qr_passes p
       JOIN visitor_applications a
         ON a.id=p.application_id
       LEFT JOIN application_visitors v
         ON v.id=p.visitor_id
       WHERE p.details_token_hash=?
          OR p.in_token_hash=?
          OR p.out_token_hash=?
       LIMIT 1`,
      [tokenHash, tokenHash, tokenHash]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Invalid QR token.'
      });
    }

    const pass = rows[0];

    const unifiedQR =
      pass.details_token_hash === tokenHash;

    let action;

    if (unifiedQR) {

      if (!pass.entry_at) {
        action = 'IN';
      } else if (!pass.exit_at) {
        action = 'OUT';
      } else {
        action = 'DONE';
      }

    } else if (pass.in_token_hash === tokenHash) {

      action = 'IN';

    } else {

      action = 'OUT';
    }

    res.json({
      applicationId: pass.app_id,
      applicationNo: pass.application_no,
      visitDate: pass.visit_date,
      visitTime: pass.visit_time,

      visitorId: pass.visitor_id,

      visitorName:
        pass.visitor_name || pass.legacy_visitor_name,

      visitorEmail: pass.visitor_email,

      mobile:
        pass.visitor_mobile || pass.legacy_visitor_mobile,

      visitorPhoto: pass.visitor_photo_path,

      action,

      status: pass.status,

      entryTime: pass.entry_at,
      exitTime: pass.exit_at,

      validFrom: pass.valid_from,
      validTo: pass.valid_to,
      gateName: req.authUser.security_gate_name,
      guardName: req.authUser.guard_name,

      applicationStatus: pass.status
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'QR scan failed.'
    });
  }
});


// =====================================================
// QR SCAN - CONFIRM ENTRY OR EXIT
// =====================================================

app.post(
  '/api/scan/:token/confirm',
  requireAuth,
  requireRoles('SECURITY'),
  async (req, res) => {

  let connection;

  try {

    const tokenHash = sha(req.params.token);

    connection = await pool.getConnection();

    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT
        p.*,
        a.id AS app_id,
        a.application_no,
        a.status
       FROM qr_passes p
       JOIN visitor_applications a
         ON a.id=p.application_id
       WHERE p.details_token_hash=?
          OR p.in_token_hash=?
          OR p.out_token_hash=?
       LIMIT 1
       FOR UPDATE`,
      [tokenHash, tokenHash, tokenHash]
    );

    if (!rows.length) {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(404).json({
        error: 'Invalid QR token.'
      });
    }

    const pass = rows[0];

    if (pass.status !== 'APPROVED') {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(400).json({
        error: 'Application is not approved.'
      });
    }

    const unifiedQR =
      pass.details_token_hash === tokenHash;

    let action;

    if (unifiedQR) {

      if (!pass.entry_at) {
        action = 'IN';
      } else if (!pass.exit_at) {
        action = 'OUT';
      } else {
        action = 'DONE';
      }

    } else if (pass.in_token_hash === tokenHash) {

      action = 'IN';

    } else {

      action = 'OUT';
    }

    if (action === 'DONE') {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(409).json({
        error: 'Entry and exit have already been recorded.'
      });
    }

    const now = new Date();

    if (
      now < new Date(pass.valid_from) ||
      now > new Date(pass.valid_to)
    ) {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(400).json({
        error: 'Pass is outside its validity period.'
      });
    }

    if (action === 'IN' && pass.entry_at) {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(409).json({
        error: 'Entry has already been recorded.'
      });
    }

    if (action === 'OUT' && !pass.entry_at) {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(400).json({
        error: 'Entry must be recorded before exit.'
      });
    }

    if (action === 'OUT' && pass.exit_at) {

      await connection.rollback();
      connection.release();
      connection = null;

      return res.status(409).json({
        error: 'Exit has already been recorded.'
      });
    }

    // -----------------------------------------------
    // RECORD ENTRY
    // -----------------------------------------------

    if (action === 'IN') {

      await connection.query(
        `UPDATE qr_passes
         SET entry_at=NOW()
         WHERE id=?`,
        [pass.id]
      );
    }

    // -----------------------------------------------
    // RECORD EXIT
    // -----------------------------------------------

    if (action === 'OUT') {

      await connection.query(
        `UPDATE qr_passes
         SET exit_at=NOW()
         WHERE id=?`,
        [pass.id]
      );
    }

    // -----------------------------------------------
    // INSERT VISITOR LOG
    // -----------------------------------------------

    const [logResult] = await connection.query(
      `INSERT INTO visitor_logs
       (
         application_id,
         visitor_id,
         action,
         gate_name,
         guard_name,
         gate_id,
         security_user_id
       )
       VALUES (?,?,?,?,?,?,?)`,
      [
        pass.app_id,
        pass.visitor_id || null,
        action,
        req.authUser.security_gate_name,
        req.authUser.guard_name,
        req.authUser.security_gate_id,
        req.authUser.id
      ]
    );
    await writeAuditLog(
      req,
      `VISITOR_${action}_RECORDED`,
      'visitor_log',
      logResult.insertId,
      { gateId: req.authUser.security_gate_id },
      connection
    );

    // -----------------------------------------------
    // COMPLETE GROUP APPLICATION AFTER ALL EXITS
    // -----------------------------------------------

    if (action === 'OUT') {

      const [[remaining]] = await connection.query(
        `SELECT COUNT(*) AS remaining
         FROM qr_passes
         WHERE application_id=?
           AND exit_at IS NULL`,
        [pass.app_id]
      );

      if (Number(remaining.remaining) === 0) {

        await connection.query(
          `UPDATE visitor_applications
           SET status='COMPLETED'
           WHERE id=?`,
          [pass.app_id]
        );
      }
    }

    await connection.commit();

    connection.release();
    connection = null;

    return res.json({

      success: true,

      message:
        action === 'IN'
          ? 'Visitor entry recorded successfully.'
          : 'Visitor exit recorded successfully.',

      action,

      applicationNo: pass.application_no
    });

  } catch (error) {

    console.error('QR confirmation error:', error);

    if (connection) {
      await connection.rollback();
      connection.release();
    }

    return res.status(500).json({
      error: 'Could not confirm QR scan.'
    });
  }
  }
);


// =====================================================
// APPLICATION TRACKING
// =====================================================

app.get('/api/track', async (req, res) => {
  try {

    const {
      applicationNo,
      email
    } = req.query;

    if (!applicationNo || !validEmail(email)) {
      return res.status(400).json({
        error: 'Application number and valid email are required.'
      });
    }

    const [rows] = await pool.query(
      `SELECT
        a.id,
        a.application_no,
        a.status,
        a.visit_date,
        COALESCE(a.visit_from, a.visit_date) AS visit_from,
        COALESCE(a.visit_to, a.visit_date) AS visit_to,
        a.visit_time,
        a.duration_minutes,
        a.vehicle_type,
        a.vehicle_number,
        a.driver_name,
        a.driver_mobile,
        a.equipment_details,
        a.purpose,
        a.visitor_name,
        e.name AS officer_name,
        d.name AS department_name
       FROM visitor_applications a
       JOIN employees e ON e.id=a.employee_id
       JOIN departments d ON d.id=a.department_id
       WHERE a.application_no=?
       AND EXISTS (
         SELECT 1
         FROM application_visitors v
         WHERE v.application_id=a.id
           AND LOWER(v.visitor_email)=LOWER(?)
       )`,
      [applicationNo, email]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Application not found. Check the application number and email.'
      });
    }

    const application = rows[0];
    application.rejection_reason_label = rejectionReasons.find(
      reason => reason.code === application.rejection_reason_code
    )?.label || null;

    const [visitors] = await pool.query(
      `SELECT
        v.id,
        v.visitor_name,
        v.visitor_email,
        v.visitor_mobile,
        v.document_verification_status,
        p.entry_at,
        p.exit_at
       FROM application_visitors v
       LEFT JOIN qr_passes p
         ON p.visitor_id=v.id
       WHERE v.application_id=?
       ORDER BY v.id`,
      [application.id]
    );

    res.json({
      ...application,
      totalVisitors: visitors.length,
      visitors
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not track application.'
    });
  }
});


// =====================================================
// ADMIN MANAGEMENT ENDPOINTS
// =====================================================


// ADMIN OVERVIEW

app.get('/api/admin/overview', adminOnly, async (req, res) => {
  try {

    const [[counts]] = await pool.query(
      `SELECT
        COUNT(*) AS total,
        SUM(status='PENDING') AS pending,
        SUM(status='APPROVED') AS approved,
        SUM(status='REJECTED') AS rejected,
        SUM(status='COMPLETED') AS completed
       FROM visitor_applications`
    );

    const [guards] = await pool.query(
      `SELECT
        g.id,
        g.name,
        g.email,
        g.shift_start,
        g.shift_end,
        g.active,
        gt.name AS gate_name
       FROM security_guards g
       JOIN gates gt ON gt.id=g.gate_id
       ORDER BY g.name`
    );

    res.json({
      counts,
      guards
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not load admin overview.'
    });
  }
});


// ADD DEPARTMENT

app.post('/api/admin/departments', adminOnly, async (req, res) => {
  try {

    const {
      company_id,
      name
    } = req.body;

    if (!company_id || !name?.trim()) {
      return res.status(400).json({
        error: 'company_id and name required.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO departments(company_id,name)
       VALUES (?,?)`,
      [company_id, name.trim()]
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not add department.'
    });
  }
});


// ADD EMPLOYEE

app.post('/api/admin/employees', adminOnly, async (req, res) => {
  try {

    const {
      department_id,
      name,
      designation,
      email
    } = req.body;

    if (
      !department_id ||
      !name?.trim() ||
      !validEmail(email)
    ) {
      return res.status(400).json({
        error: 'Department, name and valid email are required.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO employees
       (department_id,name,designation,email)
       VALUES (?,?,?,?)`,
      [
        department_id,
        name.trim(),
        designation || null,
        email.trim()
      ]
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not add employee.'
    });
  }
});


// ADD GATE

app.post('/api/admin/gates', adminOnly, async (req, res) => {
  try {

    const {
      name
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        error: 'Gate name is required.'
      });
    }

    const [result] = await pool.query(
      'INSERT INTO gates(name) VALUES (?)',
      [name.trim()]
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not add gate.'
    });
  }
});


// ADD SECURITY GUARD

app.post('/api/admin/guards', adminOnly, async (req, res) => {
  try {

    const {
      name,
      email,
      gate_id,
      shift_start,
      shift_end
    } = req.body;

    if (
      !name?.trim() ||
      !validEmail(email) ||
      !gate_id ||
      !shift_start ||
      !shift_end
    ) {
      return res.status(400).json({
        error: 'All guard fields are required.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO security_guards
       (name,email,gate_id,shift_start,shift_end)
       VALUES (?,?,?,?,?)`,
      [
        name.trim(),
        email.trim(),
        gate_id,
        shift_start,
        shift_end
      ]
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: 'Could not add security guard.'
    });
  }
});


// =====================================================
// START SERVER
// =====================================================

const port = Number(process.env.PORT || 5000);

export const server = app.listen(port, () => {
  console.log(
    `C-DAC Visitor API running on http://localhost:${port}`
  );
});