# C-DAC Kolkata Visitor Gatepass (Starter Full-Stack App)

A runnable starter implementation with:
- React + Vite frontend
- Node.js + Express backend
- MySQL database
- Database-driven Company → Department → Employee dropdowns
- Visitor application submission
- Single visit-date scheduling
- Officer approval/rejection by secure email links
- Rejection reason selection with an optional remark
- Dynamic security-guard assignment by gate and visit time
- Bilingual individual QR passes with the visitor's live photo
- QR scanner page and entry/exit logging
- Admin API protected by an admin key

## 1. Requirements
Install:
- Node.js 20 or later
- MySQL 8 or later
- VS Code (recommended)

## 2. Database setup
1. Start MySQL.
2. Open MySQL Workbench or a MySQL terminal.
3. For a fresh install, run `database/schema.sql`, then apply `database/migrations/001_pravesh_upgrade.sql`, `database/migrations/002_security_declaration.sql`, and `database/migrations/003_cdac_centers.sql`, in order. The schema seeds the 12 C-DAC centre options but does not invent employee, department, or guard details.
4. For an existing installation, do not rerun `schema.sql`; apply only the migrations that are not already recorded in `schema_migrations`.
5. Add authorized departments and employees for each centre, plus gates and guards, using the Admin API (see below). Centre names follow C-DAC's [official contact list](https://www.cdac.in/index.aspx?id=contact); no employee or department records are fabricated.

## 3. Backend setup
```bash
cd server
cp .env.example .env
npm install
```
Edit `server/.env`:
- Set MySQL credentials.
- Set a long random `ADMIN_API_KEY`.
- Generate a 32-byte encryption key locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and set it as `AADHAAR_ENCRYPTION_KEY`. Keep it outside source control and make a secure backup; without it, Aadhaar submissions are rejected, and losing it makes stored numbers unrecoverable.
- Configure SMTP values. For Gmail, use a Google App Password with 2-Step Verification; do not use your normal Gmail password.
- Set `APP_BASE_URL=http://localhost:5173`

Create the first administrator once, using a long temporary password and the
same key configured in `ADMIN_API_KEY`:
```bash
curl -X POST http://localhost:5000/api/auth/bootstrap-admin \
  -H "Content-Type: application/json" \
  -H "x-admin-key: CHANGE_THIS_ADMIN_KEY" \
  -d '{"email":"authorized-admin@example.com","password":"CHANGE_TO_A_LONG_PASSWORD"}'
```
The bootstrap endpoint is disabled after the first account is created. Sign in
from the website to create employee/security accounts. The initial administrator
and all temporary-password accounts must change their password at first sign-in.
Password reset requires working SMTP.
For local development accounts using a `.local` email address, the reset
endpoint displays a 30-minute reset link in the website instead of attempting
email delivery. This fallback is disabled in production.

Start:
```bash
npm run dev
```
Backend runs at `http://localhost:5000`.

## 4. Frontend setup
Open a second terminal:
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

## 5. Add departments, employees, gates and guards
Admin endpoints require header `x-admin-key` equal to `ADMIN_API_KEY`.

Example using curl (replace the key and values):
```bash
curl -X POST http://localhost:5000/api/admin/departments \
  -H "Content-Type: application/json" -H "x-admin-key: CHANGE_THIS_ADMIN_KEY" \
  -d '{"company_id":1,"name":"Instrumentation and Automation"}'

curl -X POST http://localhost:5000/api/admin/employees \
  -H "Content-Type: application/json" -H "x-admin-key: CHANGE_THIS_ADMIN_KEY" \
  -d '{"department_id":1,"name":"Employee Name","designation":"Scientist","email":"employee@cdac.in"}'

curl -X POST http://localhost:5000/api/admin/gates \
  -H "Content-Type: application/json" -H "x-admin-key: CHANGE_THIS_ADMIN_KEY" \
  -d '{"name":"Main Gate"}'

curl -X POST http://localhost:5000/api/admin/guards \
  -H "Content-Type: application/json" -H "x-admin-key: CHANGE_THIS_ADMIN_KEY" \
  -d '{"name":"Guard Name","email":"guard@example.com","gate_id":1,"shift_start":"08:00:00","shift_end":"16:00:00","active":true}'
```
The employee and guard values above are examples only. Replace them with information authorized by C-DAC Kolkata. To see IDs:
- `GET /api/companies`
- `GET /api/departments/:companyId`
- `GET /api/employees/:departmentId`

## 6. Email setup
The backend sends officer approval/rejection links using SMTP. Configure:
`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
For Gmail, use an App Password. For an institutional deployment, use the SMTP account approved by C-DAC IT.

## 7. Test the workflow
1. Add a real department and employee using Admin API.
2. Add a gate and active guard assigned to that gate and a shift.
3. Open the visitor form.
4. Select a C-DAC centre → department → employee. The employee email is populated from MySQL and is read-only.
   The centre list includes 12 C-DAC locations. Departments and employees must be provisioned for each centre before that centre can be used.
5. Upload a passport-size photo and capture a live photo. Keep the head centered and upright, look toward the camera with eyes open, and use even lighting.
6. Enter a 12-digit Aadhaar number manually when Aadhaar is selected. There is no government fetch or Aadhaar verification integration; numbers are encrypted at rest using `AADHAAR_ENCRYPTION_KEY`. Voter ID remains a document upload only.
7. The browser estimates facial similarity between the passport photo, live photo, and an image ID portrait locally. PDF IDs and inconclusive comparisons require manual review.
8. Complete vehicle/equipment details and the security declaration, then review and submit. New visitor records are marked `MANUAL_REVIEW`; automated similarity is advisory and must not be used by itself to approve or reject identity.
9. The selected officer receives an email with Approve and Reject links and a reminder to review identity documents. The Reject link opens a reason form; choosing “Other” requires a remark.
10. Approving creates a bilingual PDF pass with the visitor's live photo and sends it to the visitor, along with a notification to the assigned guard.
11. Sign in with an active security account to review upcoming/recent passes, view visitor photos through the authenticated private-file route, and review that account's entry/exit history. Allow camera access on the Security QR Scan page to scan a pass; it displays the application status, visitor, application ID, visit time, and scan time before confirming entry or exit. Camera access requires HTTPS in deployment (localhost is allowed for development).

Visitor and driver mobile numbers must be exactly 10 digits. Visitor age accepts 1–120 and is limited to three digits. Vehicle numbers are checked against standard Indian state-registration and Bharat-series formats; this is format validation only, not a live VAHAN/RTO ownership check.

## 8. Deployment outline

This project is not a frontend-only Vercel app. Vercel can host the React client, but the Express API, MySQL database, and persistent private upload storage must be hosted separately.

### Vercel frontend
1. Push the project to a private GitHub repository. Do not commit `.env` files, database exports, or `server/private_uploads`.
2. Import the repository in Vercel and set **Root Directory** to `client`.
3. Use `npm run build` as the build command and `dist` as the output directory.
4. Set `VITE_API_BASE_URL` to the deployed API URL ending in `/api`, for example `https://api.example.com/api`.

### Backend and database
1. Deploy `server` to a Node.js host with HTTPS and a persistent private disk, or replace local upload storage with an approved private object-storage service.
2. Set `APP_BASE_URL` to the Vercel site origin and `API_BASE_URL` to the API origin. Set `PRIVATE_UPLOAD_DIR` to the persistent private disk path.
3. Configure the database, SMTP, `ADMIN_API_KEY`, and `AADHAAR_ENCRYPTION_KEY` as host-side secrets; never put them in GitHub or Vercel frontend variables.
4. Create the MySQL schema and apply each unapplied migration. Restrict database access to the backend host and enable backups.
5. Test sign-in, approval/rejection links, email, photo upload, and PDF generation using dummy records before sharing the site.

Vercel's temporary function filesystem is not suitable for this app's uploaded identity documents. Do not deploy the full workflow with real identity data until the organization has approved the hosting, retention, access-control, and backup arrangements.

## 9. Important production notes
- This is a learning/MVP starter, not yet approved for real C-DAC deployment.
- Obtain written authorization before using C-DAC name/logo, real employee details, official email, or visitor identity documents.
- This starter accepts Aadhaar or Voter ID uploads. Do not collect government ID data unless the organization has an approved lawful process.
- Serve over HTTPS in deployment. Restrict admin access, add proper admin/officer authentication, rate limiting, backups, audit review, malware scanning for uploads, and security testing.
- Each visitor gets one random QR token, stored hashed in the database and used for both entry and exit. The QR image points to a backend verification/scan URL; entry and exit are validated server-side.
- The approval link is time-limited. In production, add officer login/SSO and stronger authorization rather than relying only on emailed links.
- Account passwords are scrypt-hashed. Login sessions use an HttpOnly, SameSite=Lax cookie with an eight-hour expiry; the first administrator is provisioned with the one-time `ADMIN_API_KEY` bootstrap route. Legacy setup/admin endpoints still require that key.
- Only an active, assigned security account can use the QR scan/confirmation API. Reset links expire after 30 minutes and can be used once.
- Security dashboard history is restricted to the signed-in security account and its assigned gate. Visitor photos are served through an authenticated endpoint rather than a public static upload URL.
- Face comparison runs in the browser. Temporary comparison descriptors are not uploaded or saved, but original identity documents and photos are submitted to the server with the application. This estimate is not calibrated for production identity decisions; verify the original ID and photos manually. PDF ID documents are not automatically compared.
- The security guard selected is the active guard assigned to the gate whose shift contains the approved meeting time. If multiple guards match, all are notified.
