# C-DAC Kolkata Visitor Gatepass (Starter Full-Stack App)

A runnable starter implementation with:
- React + Vite frontend
- Node.js + Express backend
- MySQL database
- Database-driven Company → Department → Employee dropdowns
- Visitor application submission
- Officer approval/rejection by secure email links
- Dynamic security-guard assignment by gate and visit time
- Three QR tokens (details, IN, OUT)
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
3. Run `database/schema.sql`.
4. The script creates database `cdac_visitor` and sample departments only.
5. Add real employees and guards using the Admin API (see below). Sample employee names/emails are intentionally not invented.

## 3. Backend setup
```bash
cd server
cp .env.example .env
npm install
```
Edit `server/.env`:
- Set MySQL credentials.
- Set a long random `ADMIN_API_KEY`.
- Configure SMTP values. For Gmail, use a Google App Password with 2-Step Verification; do not use your normal Gmail password.
- Set `APP_BASE_URL=http://localhost:5173`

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
4. Select C-DAC Kolkata → department → employee. The employee email is populated from MySQL and is read-only.
5. Submit a visitor request.
6. The selected officer receives an email with Approve and Reject links.
7. Approving creates the three QR codes and sends the visitor and assigned guard emails.
8. Open `/scan` on the frontend and scan the IN or OUT QR code. Confirm the action to record the event.

## 8. Important production notes
- This is a learning/MVP starter, not yet approved for real C-DAC deployment.
- Obtain written authorization before using C-DAC name/logo, real employee details, official email, or visitor identity documents.
- Do not collect Aadhaar or other government ID data unless the organization has an approved lawful process. This starter does not request Aadhaar.
- Serve over HTTPS in deployment. Restrict admin access, add proper admin/officer authentication, rate limiting, backups, audit review, malware scanning for uploads, and security testing.
- QR tokens are random and stored hashed in the database. The QR image points to a backend verification/scan URL. Entry and exit are validated server-side.
- The approval link is time-limited. In production, add officer login/SSO and stronger authorization rather than relying only on emailed links.
- The security guard selected is the active guard assigned to the gate whose shift contains the approved meeting time. If multiple guards match, all are notified.
