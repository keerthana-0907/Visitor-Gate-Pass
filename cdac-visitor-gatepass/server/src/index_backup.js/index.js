import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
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

// Private folder for visitor ID proofs
const uploadDir = path.join(__dirname, '../private_uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const app = express();


  app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174'
  ]
}));


app.use(express.json({ limit: '1mb' }));

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, crypto.randomUUID() + ext);
  }
});

// Allowed file formats
const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024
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
      cb(new Error('Only JPG, JPEG, PNG and PDF files are allowed.'));
    }
  }
});

// Return upload errors as JSON
function handleIdProofUpload(req, res, next) {
  upload.single('idProof')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'ID proof file must not exceed 5 MB.'
        });
      }

      return res.status(400).json({
        error: err.message || 'ID proof upload failed.'
      });
    }

    next();
  });
}

// Delete uploaded file when submission fails before database insertion
function deleteUploadedFile(file) {
  if (file && file.path && fs.existsSync(file.path)) {
    fs.unlinkSync(file.path);
  }
}

const sha = value =>
  crypto.createHash('sha256').update(value).digest('hex');

const randomToken = () =>
  crypto.randomBytes(32).toString('hex');

const base = () =>
  process.env.APP_BASE_URL || 'http://localhost:5173';

const apiBase = () =>
  process.env.API_BASE_URL || 'http://localhost:5000';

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

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '');
}
function validMeetingTime(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) {
    return false;
  }

  return time >= '09:00' && time <= '18:00';
}

// Health check
app.get('/api/health', (_, res) =>
  res.json({
    ok: true,
    service: 'C-DAC Visitor API'
  })
);

// Companies
app.get('/api/companies', async (_, res) => {
  const [rows] = await pool.query(
    'SELECT id,name FROM companies WHERE active=1 ORDER BY name'
  );

  res.json(rows);
});

// Departments
app.get('/api/departments/:companyId', async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id,name FROM departments WHERE company_id=? AND active=1 ORDER BY name',
    [req.params.companyId]
  );

  res.json(rows);
});

// Employees
app.get('/api/employees/:departmentId', async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id,name,designation,email FROM employees WHERE department_id=? AND active=1 ORDER BY name',
    [req.params.departmentId]
  );

  res.json(rows);
});

// =====================================================
// VISITOR APPLICATION WITH REQUIRED ID PROOF UPLOAD
// =====================================================

app.post(
  '/api/applications',
  handleIdProofUpload,
  async (req, res) => {

    let applicationInserted = false;

    try {
      const {
        companyId,
        departmentId,
        employeeId,
        visitorName,
        visitorEmail,
        visitorMobile,
        agencyName,
        purpose,
        visitDate,
        visitTime,
        durationMinutes
      } = req.body;

      // ID proof is compulsory
      if (!req.file) {
        return res.status(400).json({
          error: 'Please upload your visitor ID proof.'
        });
      }

      if (
        !companyId ||
        !departmentId ||
        !employeeId ||
        !visitorName?.trim() ||
        !validEmail(visitorEmail) ||
        !visitorMobile?.trim() ||
        !purpose?.trim() ||
        !visitDate ||
        !visitTime
      ) {
        deleteUploadedFile(req.file);

        return res.status(400).json({
          error: 'Please complete all required fields with valid information.'
        });
      }
      // Restrict meeting time to 9:00 AM – 6:00 PM
if (!validMeetingTime(visitTime)) {
  deleteUploadedFile(req.file);

  return res.status(400).json({
    error: 'Meeting time must be between 9:00 AM and 6:00 PM.'
  });
}

      // Verify selected company, department and employee
      const [match] = await pool.query(
        `SELECT
          e.email,
          e.name AS employee_name,
          c.name AS company_name,
          d.name AS department_name
         FROM employees e
         JOIN departments d ON d.id=e.department_id
         JOIN companies c ON c.id=d.company_id
         WHERE e.id=?
         AND d.id=?
         AND c.id=?
         AND e.active=1
         AND d.active=1
         AND c.active=1`,
        [employeeId, departmentId, companyId]
      );

      if (!match.length) {
        deleteUploadedFile(req.file);

        return res.status(400).json({
          error: 'Selected company, department and employee do not match.'
        });
      }

      const token = randomToken();

      const expires = new Date(
        Date.now() + 48 * 60 * 60 * 1000
      );

      // Store private file path in database
      const idProofPath = req.file.filename;

      const [result] = await pool.query(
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
          visit_time,
          duration_minutes,
          approval_token_hash,
          approval_token_expires,
          id_proof_path
        )
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          companyId,
          departmentId,
          employeeId,
          visitorName.trim(),
          visitorEmail,
          visitorMobile,
          agencyName || null,
          purpose,
          visitDate,
          visitTime,
          durationMinutes || 60,
          sha(token),
          expires,
          idProofPath
        ]
      );

      applicationInserted = true;

      const applicationNo =
        `CDACKOL/${new Date().getFullYear()}/${String(result.insertId).padStart(5, '0')}`;

      await pool.query(
        'UPDATE visitor_applications SET application_no=? WHERE id=?',
        [applicationNo, result.insertId]
      );

      const approveUrl =
        `${apiBase()}/api/officer/decision/${token}?action=approve`;

      const rejectUrl =
        `${apiBase()}/api/officer/decision/${token}?action=reject`;

      // Notify selected officer
      await sendMail({
        to: match[0].email,

        subject: `Visitor meeting request: ${applicationNo}`,

        html: `
          <h2>C-DAC Kolkata – Visitor Meeting Request</h2>

          <p>A visitor has requested a meeting with you.</p>

          <p>
            <b>Application:</b> ${applicationNo}<br>
            <b>Visitor:</b> ${visitorName}<br>
            <b>Email:</b> ${visitorEmail}<br>
            <b>Mobile:</b> ${visitorMobile}<br>
            <b>Purpose:</b> ${purpose}<br>
            <b>Date/time:</b> ${visitDate} ${visitTime}
          </p>

          <p>
            <a href="${approveUrl}">PROCEED / ACCEPT</a>
            &nbsp; | &nbsp;
            <a href="${rejectUrl}">REJECT</a>
          </p>

          <p>
            These links expire in 48 hours.
            If you were not expecting this request, ignore this email.
          </p>
        `
      });

      res.status(201).json({
        message: 'Application submitted. The selected officer has been notified.',
        applicationNo
      });

    } catch (e) {
      console.error(e);

      // Keep the file if the application was already inserted
      if (!applicationInserted) {
        deleteUploadedFile(req.file);
      }

      res.status(500).json({
        error: 'Could not submit application.'
      });
    }
  }
);

// =====================================================
// OFFICER APPROVAL / REJECTION
// =====================================================

// =====================================================
// OFFICER APPROVAL / REJECTION
// ONE QR CODE AND ONE PDF PER VISITOR
// =====================================================

app.get('/api/officer/decision/:token', async (req, res) => {

  try {

    const action = req.query.action;

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).send('Invalid action.');
    }

    // Find pending application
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

    const a = rows[0];

    // Get all visitors belonging to this application
    const [visitors] = await pool.query(
      `SELECT *
       FROM application_visitors
       WHERE application_id = ?
       ORDER BY id`,
      [a.id]
    );

    if (!visitors.length) {
      return res.status(400).send(
        'No visitor records found for this application.'
      );
    }

    // =================================================
    // REJECTION
    // =================================================

    if (action === 'reject') {

      await pool.query(
        `UPDATE visitor_applications
         SET status = 'REJECTED',
             approval_token_hash = NULL
         WHERE id = ?`,
        [a.id]
      );

      // Notify every visitor
      for (const visitor of visitors) {

        if (!visitor.visitor_email) continue;

        await sendMail({
          to: visitor.visitor_email,

          subject: `Visitor request ${a.application_no} rejected`,

          html: `
            <h2>C-DAC Kolkata – Visitor Request</h2>

            <p>Hello ${visitor.visitor_name},</p>

            <p>
              Your visitor request
              <b>${a.application_no}</b>
              was rejected by the concerned officer.
            </p>
          `
        });

      }

      return res.send(
        '<h2>Request rejected</h2><p>All visitors have been notified.</p>'
      );
    }

    // =================================================
    // FIND MATCHING SECURITY GUARDS
    // =================================================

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
        a.visit_time,
        a.visit_time,
        a.visit_time,
        a.visit_time
      ]
    );

    // =================================================
    // CALCULATE PASS VALIDITY
    // =================================================

    const start = `${a.visit_date} ${a.visit_time}`;

    const endDate = new Date(
      `${a.visit_date}T${a.visit_time}`
    );

    endDate.setMinutes(
      endDate.getMinutes() + Number(a.duration_minutes || 60)
    );

    const validTo =
      `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')} ${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}:00`;

    // =================================================
    // APPROVE APPLICATION
    // =================================================

    await pool.query(
      `UPDATE visitor_applications
       SET status = 'APPROVED',
           approved_at = NOW(),
           approval_token_hash = NULL
       WHERE id = ?`,
      [a.id]
    );

    // =================================================
    // GENERATE INDIVIDUAL QR CODE AND PDF
    // =================================================

    for (const visitor of visitors) {

      // Generate one unique token per visitor
      const visitorToken = randomToken();

      const visitorTokenHash = sha(visitorToken);

      // Same token hash in all three columns.
      // This preserves the existing database structure.
      // The scanner identifies this as one unified QR.
      await pool.query(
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
          a.id,
          visitor.id,
          visitorTokenHash,
          visitorTokenHash,
          visitorTokenHash,
          start,
          validTo
        ]
      );

      // Same QR is used for entry and exit
      const visitorQR = await QRCode.toDataURL(
        `${apiBase()}/api/scan/${visitorToken}`
      );

      // Email content for this visitor
      const passHtml = `
        <h2>C-DAC KOLKATA – VISITOR GATE PASS</h2>

        <p>
          <b>Application:</b> ${a.application_no}<br>
          <b>Visitor:</b> ${visitor.visitor_name}<br>
          <b>Mobile:</b> ${visitor.visitor_mobile}<br>
          <b>Company:</b> ${a.company_name}<br>
          <b>Department:</b> ${a.department_name}<br>
          <b>Officer:</b> ${a.officer_name}<br>
          <b>Purpose:</b> ${a.purpose}<br>
          <b>Visit Date:</b> ${a.visit_date}<br>
          <b>Visit Time:</b> ${a.visit_time}<br>
          <b>Valid:</b> ${start} to ${validTo}
        </p>

        <h3>Your Personal Visitor QR Code</h3>

        <img width="200" src="cid:visitorqr">

        <p>
          First scan: ENTRY (IN)<br>
          Second scan: EXIT (OUT)
        </p>

        <p>
          Present this QR code and your original ID proof
          at the security gate.
        </p>
      `;

      // Convert QR image into email attachment
      const mailImage = {
        filename: `Visitor_QR_${visitor.id}.png`,
        content: Buffer.from(
          visitorQR.split(',')[1],
          'base64'
        ),
        cid: 'visitorqr'
      };

      // Generate individual bilingual PDF
      const pdfBuffer = await generatePassPdf({

        applicationNo: a.application_no,

        visitorName: visitor.visitor_name,

        mobile: visitor.visitor_mobile,

        agencyName: a.agency_name || a.company_name,

        employeeName: a.officer_name,

        departmentName: a.department_name,

        purpose: a.purpose,

        visitDate: a.visit_date,

        visitTime: a.visit_time,

        validFrom: start,

        validTo: validTo,

        // One QR code for this visitor
        qr: visitorQR

      });

      // Send individual email and PDF
      if (visitor.visitor_email) {

        await sendMail({

          to: visitor.visitor_email,

          subject: `Approved visitor pass: ${a.application_no}`,

          html: passHtml,

          attachments: [
            mailImage,
            {
              filename: `CDAC_Visitor_Gate_Pass_${visitor.id}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf'
            }
          ]

        });

      }

    }

    // =================================================
    // NOTIFY SECURITY GUARDS
    // =================================================

    const visitorList = visitors.map(visitor => `
      <li>
        ${visitor.visitor_name}
        | Mobile: ${visitor.visitor_mobile}
        | Email: ${visitor.visitor_email}
      </li>
    `).join('');

    for (const g of guards) {

      await sendMail({

        to: g.email,

        subject: `Approved visitor group expected – ${a.application_no}`,

        html: `
          <h2>C-DAC Kolkata – Visitor Arrival Notice</h2>

          <p>
            <b>Application:</b> ${a.application_no}<br>
            <b>Officer:</b> ${a.officer_name}<br>
            <b>Department:</b> ${a.department_name}<br>
            <b>Purpose:</b> ${a.purpose}<br>
            <b>Arrival:</b> ${start}<br>
            <b>Expected duration:</b> ${a.duration_minutes} minutes<br>
            <b>Gate:</b> ${g.gate_name}
          </p>

          <h3>Approved Visitors (${visitors.length})</h3>

          <ul>
            ${visitorList}
          </ul>

          <p>
            Each visitor has an individual QR code.
            Scan the same QR code for entry and exit.
          </p>
        `

      });

    }

    // =================================================
    // FINAL RESPONSE
    // =================================================

    res.send(`
      <h2>Meeting approved successfully!</h2>

      <p>
        Application Number: <b>${a.application_no}</b>
      </p>

      <p>
        Individual QR passes generated:
        <b>${visitors.length}</b>
      </p>

      <p>
        Individual visitor emails have been sent.
      </p>

      <p>
        Matching security guards notified:
        <b>${guards.length}</b>
      </p>
    `);

  } catch (error) {

    console.error('Officer approval error:', error);

    res.status(500).send(
      'An error occurred while processing the officer decision.'
    );

  }

});
// =====================================================
// VISITOR PASS DETAILS
// =====================================================

// VISITOR PASS DETAILS
// Fetch details for the individual visitor linked to the QR code

app.get('/api/pass/:token', async (req, res) => {
  try {
    const tokenHash = sha(req.params.token);

    const [rows] = await pool.query(
      `SELECT
          p.id AS pass_id,
          p.application_id,
          p.visitor_id,
          p.valid_from,
          p.valid_to,
          p.entry_at,
          p.exit_at,
          a.application_no,
          a.status AS application_status,
          COALESCE(v.visitor_name, a.visitor_name) AS visitor_name,
          COALESCE(v.visitor_email, a.visitor_email) AS visitor_email,
          COALESCE(v.visitor_mobile, a.visitor_mobile) AS visitor_mobile,
          v.visitor_photo_path,
          a.agency_name,
          a.purpose,
          a.visit_date,
          a.visit_time,
          e.name AS employee_name,
          d.name AS department_name,
          c.name AS company_name
       FROM qr_passes p
       JOIN visitor_applications a
         ON a.id = p.application_id
       LEFT JOIN application_visitors v
         ON v.id = p.visitor_id
       LEFT JOIN employees e
         ON e.id = a.employee_id
       LEFT JOIN departments d
         ON d.id = a.department_id
       LEFT JOIN companies c
         ON c.id = a.company_id
       WHERE p.details_token_hash = ?
       LIMIT 1`,
      [tokenHash]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Visitor pass not found.'
      });
    }

    const pass = rows[0];

    res.json({
      success: true,
      pass
    });

  } catch (error) {
    console.error('Visitor pass details error:', error);

    res.status(500).json({
      success: false,
      message: 'Unable to retrieve visitor pass details.'
    });
  }
});
// =====================================================
// QR SCAN
// =====================================================

// =====================================================
// QR SCAN – ONE QR CODE PER VISITOR (ENTRY + EXIT)
// =====================================================

// Get visitor details and determine the next action
app.get('/api/scan/:token', async (req, res) => {
  try {
    const tokenHash = sha(req.params.token);

    const [rows] = await pool.query(
      `SELECT
          p.*,
          a.id AS app_id,
          a.application_no,
          a.status AS application_status,
          COALESCE(v.visitor_name, a.visitor_name) AS visitor_name,
          COALESCE(v.visitor_email, a.visitor_email) AS visitor_email,
          COALESCE(v.visitor_mobile, a.visitor_mobile) AS visitor_mobile,
          v.id AS actual_visitor_id
       FROM qr_passes p
       JOIN visitor_applications a
          ON a.id = p.application_id
       LEFT JOIN application_visitors v
          ON v.id = p.visitor_id
       WHERE p.details_token_hash = ?
          OR p.in_token_hash = ?
          OR p.out_token_hash = ?
       LIMIT 1`,
      [tokenHash, tokenHash, tokenHash]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Invalid QR code.'
      });
    }

    const p = rows[0];

    const isUnifiedQR =
      p.details_token_hash === tokenHash;

    let action;

    if (isUnifiedQR) {
      if (!p.entry_at) {
        action = 'IN';
      } else if (!p.exit_at) {
        action = 'OUT';
      } else {
        action = 'DONE';
      }
    } else {
      // Support previously generated separate IN/OUT QR codes
      action =
        p.in_token_hash === tokenHash
          ? 'IN'
          : 'OUT';
    }

    let status = 'NOT_ARRIVED';

    if (p.entry_at && !p.exit_at) {
      status = 'CHECKED_IN';
    }

    if (p.entry_at && p.exit_at) {
      status = 'CHECKED_OUT';
    }

    res.json({
      applicationNo: p.application_no,
      visitorId: p.actual_visitor_id,
      visitorName: p.visitor_name,
      visitorEmail: p.visitor_email,
      mobile: p.visitor_mobile,
      action,
      status,
      entryTime: p.entry_at,
      exitTime: p.exit_at,
      validFrom: p.valid_from,
      validTo: p.valid_to,
      applicationStatus: p.application_status
    });

  } catch (error) {
    console.error('QR scan error:', error);

    res.status(500).json({
      error: 'Could not read visitor QR code.'
    });
  }
});


// =====================================================
// CONFIRM VISITOR ENTRY / EXIT
// =====================================================

app.post('/api/scan/:token/confirm', async (req, res) => {

  const {
    gateName = 'Main Gate',
    guardName = 'Authorized Security'
  } = req.body;

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const tokenHash = sha(req.params.token);

    // Lock the QR record to prevent simultaneous duplicate scans
    const [rows] = await connection.query(
      `SELECT
          p.*,
          a.id AS app_id,
          a.application_no,
          a.status AS application_status,
          COALESCE(v.visitor_name, a.visitor_name) AS visitor_name,
          v.id AS actual_visitor_id
       FROM qr_passes p
       JOIN visitor_applications a
          ON a.id = p.application_id
       LEFT JOIN application_visitors v
          ON v.id = p.visitor_id
       WHERE p.details_token_hash = ?
          OR p.in_token_hash = ?
          OR p.out_token_hash = ?
       LIMIT 1
       FOR UPDATE`,
      [tokenHash, tokenHash, tokenHash]
    );

    if (!rows.length) {
      await connection.rollback();

      return res.status(404).json({
        error: 'Invalid QR code.'
      });
    }

    const p = rows[0];

    const isUnifiedQR =
      p.details_token_hash === tokenHash;

    let action;

    if (isUnifiedQR) {
      if (!p.entry_at) {
        action = 'IN';
      } else if (!p.exit_at) {
        action = 'OUT';
      } else {
        action = 'DONE';
      }
    } else {
      action =
        p.in_token_hash === tokenHash
          ? 'IN'
          : 'OUT';
    }

    if (p.application_status !== 'APPROVED') {
      await connection.rollback();

      return res.status(400).json({
        error: 'Application is not approved.'
      });
    }

    if (action === 'DONE') {
      await connection.rollback();

      return res.status(409).json({
        error: 'Visitor has already checked out.',
        status: 'CHECKED_OUT'
      });
    }

    const now = new Date();

    if (
      now < new Date(p.valid_from) ||
      now > new Date(p.valid_to)
    ) {
      await connection.rollback();

      return res.status(400).json({
        error: 'Pass is outside its validity period.'
      });
    }

    if (action === 'IN' && p.entry_at) {
      await connection.rollback();

      return res.status(409).json({
        error: 'Entry has already been recorded.'
      });
    }

    if (action === 'OUT' && !p.entry_at) {
      await connection.rollback();

      return res.status(400).json({
        error: 'Entry must be recorded before exit.'
      });
    }

    if (action === 'OUT' && p.exit_at) {
      await connection.rollback();

      return res.status(409).json({
        error: 'Exit has already been recorded.'
      });
    }

    // Record entry
    if (action === 'IN') {
      await connection.query(
        'UPDATE qr_passes SET entry_at = NOW() WHERE id = ?',
        [p.id]
      );
    }

    // Record exit
    if (action === 'OUT') {
      await connection.query(
        'UPDATE qr_passes SET exit_at = NOW() WHERE id = ?',
        [p.id]
      );
    }

    // Record individual visitor activity
    await connection.query(
      `INSERT INTO visitor_logs
       (application_id, visitor_id, action, gate_name, guard_name)
       VALUES (?, ?, ?, ?, ?)`,
      [
        p.app_id,
        p.actual_visitor_id,
        action,
        gateName,
        guardName
      ]
    );

    // Mark the entire application COMPLETED only
    // after every visitor has checked out.
    if (action === 'OUT') {

      const [[remaining]] = await connection.query(
        `SELECT COUNT(*) AS pending_exits
         FROM qr_passes
         WHERE application_id = ?
         AND exit_at IS NULL`,
        [p.app_id]
      );

      if (Number(remaining.pending_exits) === 0) {
        await connection.query(
          `UPDATE visitor_applications
           SET status = 'COMPLETED'
           WHERE id = ?`,
          [p.app_id]
        );
      }
    }

    await connection.commit();

    res.json({
      message:
        action === 'IN'
          ? 'Visitor entry recorded successfully.'
          : 'Visitor exit recorded successfully.',

      visitorName: p.visitor_name,
      applicationNo: p.application_no,
      action,
      status:
        action === 'IN'
          ? 'CHECKED_IN'
          : 'CHECKED_OUT'
    });

  } catch (error) {

    await connection.rollback();

    console.error('QR confirmation error:', error);

    res.status(500).json({
      error: 'Could not record visitor entry or exit.'
    });

  } finally {
    connection.release();
  }
});

// =====================================================
// APPLICATION TRACKING
// =====================================================

app.get('/api/track', async (req, res) => {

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
      a.application_no,
      a.status,
      a.visit_date,
      a.visit_time,
      a.visitor_name,
      e.name AS officer_name,
      d.name AS department_name
     FROM visitor_applications a
     JOIN employees e ON e.id=a.employee_id
     JOIN departments d ON d.id=a.department_id
     WHERE a.application_no=? AND a.visitor_email=?`,
    [
      applicationNo,
      email
    ]
  );

  if (!rows.length) {
    return res.status(404).json({
      error: 'Application not found. Check the application number and email.'
    });
  }

  res.json(rows[0]);
});

// =====================================================
// ADMIN MANAGEMENT ENDPOINTS
// =====================================================

app.get('/api/admin/overview', adminOnly, async (_, res) => {

  const [[counts]] = await pool.query(
    `SELECT
      COUNT(*) total,
      SUM(status='PENDING') pending,
      SUM(status='APPROVED') approved,
      SUM(status='REJECTED') rejected,
      SUM(status='COMPLETED') completed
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
      gt.name gate_name
     FROM security_guards g
     JOIN gates gt ON gt.id=g.gate_id
     ORDER BY g.name`
  );

  res.json({
    counts,
    guards
  });
});

// Add department
app.post('/api/admin/departments', adminOnly, async (req, res) => {

  const {
    company_id,
    name
  } = req.body;

  if (!company_id || !name) {
    return res.status(400).json({
      error: 'company_id and name required'
    });
  }

  const [r] = await pool.query(
    'INSERT INTO departments(company_id,name) VALUES (?,?)',
    [company_id, name]
  );

  res.status(201).json({
    id: r.insertId
  });
});

// Add employee
app.post('/api/admin/employees', adminOnly, async (req, res) => {

  const {
    department_id,
    name,
    designation,
    email
  } = req.body;

  if (
    !department_id ||
    !name ||
    !validEmail(email)
  ) {
    return res.status(400).json({
      error: 'department_id, name and valid email required'
    });
  }

  const [r] = await pool.query(
    'INSERT INTO employees(department_id,name,designation,email) VALUES (?,?,?,?)',
    [
      department_id,
      name,
      designation || null,
      email
    ]
  );

  res.status(201).json({
    id: r.insertId
  });
});

// Add gate
app.post('/api/admin/gates', adminOnly, async (req, res) => {

  const {
    name
  } = req.body;

  if (!name) {
    return res.status(400).json({
      error: 'name required'
    });
  }

  const [r] = await pool.query(
    'INSERT INTO gates(name) VALUES (?)',
    [name]
  );

  res.status(201).json({
    id: r.insertId
  });
});

// Add security guard
app.post('/api/admin/guards', adminOnly, async (req, res) => {

  const {
    name,
    email,
    gate_id,
    shift_start,
    shift_end
  } = req.body;

  if (
    !name ||
    !validEmail(email) ||
    !gate_id ||
    !shift_start ||
    !shift_end
  ) {
    return res.status(400).json({
      error: 'All guard fields are required'
    });
  }

  const [r] = await pool.query(
    'INSERT INTO security_guards(name,email,gate_id,shift_start,shift_end) VALUES (?,?,?,?,?)',
    [
      name,
      email,
      gate_id,
      shift_start,
      shift_end
    ]
  );

  res.status(201).json({
    id: r.insertId
  });
});

// =====================================================
// START SERVER
// =====================================================

const port = Number(process.env.PORT || 5000);

app.listen(port, () => {
  console.log(`C-DAC Visitor API running on http://localhost:${port}`);
});