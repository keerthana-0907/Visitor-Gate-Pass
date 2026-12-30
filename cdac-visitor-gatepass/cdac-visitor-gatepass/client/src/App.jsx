import React, { useEffect, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';

const API = 'https://visitor-gate-pass-production-377853c1.up.railway.app/api';

function Header() {
  return (
    <header className="site-header">

      <div className="cdac-header-text">
        <h2>CENTRE FOR DEVELOPMENT OF ADVANCED COMPUTING</h2>
        <p>KOLKATA CENTRE</p>
        <span>Ministry of Electronics and Information Technology</span>
      </div>

      <img
        src="/cdac_logo.png"
        alt="C-DAC Logo"
        className="cdac-logo"
      />

    </header>
  );
}

function App() {
  const [page, setPage] = useState('home');

  return (
    <>
      <Header />

      <nav className="main-nav">
        <button onClick={() => setPage('home')}>Home</button>
        <button onClick={() => setPage('apply')}>New Visitor Application</button>
        <button onClick={() => setPage('track')}>Track Application</button>
        <button onClick={() => setPage('scan')}>Security QR Scan</button>
        <button className="signin-button" onClick={() => alert('Sign In feature will be added later.')}>
          Sign In
        </button>
      </nav>

      <div className={page === 'home' ? 'home-layout' : 'app-layout'}>
        <main className="page-main">
          {page === 'home' ? (
            <Home setPage={setPage} />
          ) : page === 'apply' ? (
            <Apply />
          ) : page === 'track' ? (
            <Track />
          ) : (
            <Scan />
          )}
        </main>
      </div>

      <footer className="site-footer">
        © C-DAC Kolkata | PRAVESH Visitor Management System
      </footer>
    </>
  );
}

function Home({ setPage }) {
  return (
    <div className="home-content">

      <section className="hero home-hero">
        <div className="hero-content">

          <span className="eyebrow">
            WELCOME TO C-DAC KOLKATA
          </span>

          <h1 className="hero-pravesh-title">
            PRAVESH
          </h1>

          <h2 className="hero-full-form">
            Permission Registration and Authorization for
            Visitor Entry/Exit Security Hub
          </h2>

          <div className="hero-divider"></div>

          <p>
            A secure and streamlined digital platform to submit visitor
            applications, track approval status and manage authorized
            entry and exit.
          </p>

        </div>
      </section>

      <section className="services-section">

        <h2 className="center">Visitor Services</h2>

        <div className="service-list">

          <article className="service-card">
            <div className="service-icon">＋</div>

            <div className="service-content">
              <h3>New Visitor Application</h3>
              <p>
                Submit your visit details and request an appointment
                with a C-DAC Kolkata employee.
              </p>
            </div>

            <button onClick={() => setPage('apply')}>
              Apply Now
            </button>
          </article>

          <article className="service-card">
            <div className="service-icon">⌕</div>

            <div className="service-content">
              <h3>Track Application</h3>
              <p>
                Check the status of your submitted visitor application
                using your application number and registered email.
              </p>
            </div>

            <button
              className="green"
              onClick={() => setPage('track')}
            >
              Track Status
            </button>
          </article>


        </div>
      </section>

      <section className="how-section">

        <h2>How PRAVESH Works</h2>

        <div className="workflow">

          <div className="workflow-step">
            <span>01</span>
            <h3>Apply</h3>
            <p>Submit visitor details</p>
          </div>

          <div className="workflow-arrow">→</div>

          <div className="workflow-step">
            <span>02</span>
            <h3>Approval</h3>
            <p>Officer reviews request</p>
          </div>

          <div className="workflow-arrow">→</div>

          <div className="workflow-step">
            <span>03</span>
            <h3>QR Pass</h3>
            <p>Receive digital pass</p>
          </div>

          <div className="workflow-arrow">→</div>

          <div className="workflow-step">
            <span>04</span>
            <h3>Entry / Exit</h3>
            <p>Security verification</p>
          </div>

        </div>
      </section>

    </div>
  );
}


// NEW VISITOR APPLICATION

function Apply() {
  const [companies, setCompanies] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [form, setForm] = useState({
    companyId: '',
    departmentId: '',
    employeeId: '',
    visitorName: '',
    visitorEmail: '',
    visitorMobile: '',
    agencyName: '',
    purpose: '',
    visitDate: '',
    visitTime: '',
    durationMinutes: 60
  });

  const [idProof, setIdProof] = useState(null);
  const [fileKey, setFileKey] = useState(0);

  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`${API}/companies`)
      .then(response => response.json())
      .then(setCompanies)
      .catch(() => {
        setMessage('Cannot connect to backend. Start the server first.');
      });
  }, []);

  const update = (key, value) => {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  };

  async function chooseCompany(id) {
    setForm(previous => ({
      ...previous,
      companyId: id,
      departmentId: '',
      employeeId: ''
    }));

    setEmployees([]);
    setDepartments([]);

    if (id) {
      try {
        const response = await fetch(`${API}/departments/${id}`);
        const data = await response.json();
        setDepartments(data);
      } catch (error) {
        setMessage('Unable to load departments.');
      }
    }
  }

  async function chooseDepartment(id) {
    setForm(previous => ({
      ...previous,
      departmentId: id,
      employeeId: ''
    }));

    setEmployees([]);

    if (id) {
      try {
        const response = await fetch(`${API}/employees/${id}`);
        const data = await response.json();
        setEmployees(data);
      } catch (error) {
        setMessage('Unable to load employees.');
      }
    }
  }

  function handleFileChange(e) {
    const file = e.target.files[0];

    setMessage('');

    if (!file) {
      setIdProof(null);
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'application/pdf'
    ];

    if (!allowedTypes.includes(file.type)) {
      setMessage('Invalid file format. Upload JPG, JPEG, PNG or PDF only.');
      setIdProof(null);
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage('File size must not exceed 5 MB.');
      setIdProof(null);
      e.target.value = '';
      return;
    }

    setIdProof(file);
  }

  async function submit(e) {
    e.preventDefault();
    // Restrict meeting time to 9:00 AM – 6:00 PM
      // Restrict meeting time to 9:00 AM – 6:00 PM
if (
  !form.visitTime ||
  form.visitTime < '09:00' ||
  form.visitTime > '18:00'
) {
  setMessage('Meeting time must be between 9:00 AM and 6:00 PM.');
  return;
}

    if (!idProof) {
      setMessage('Please upload your Visitor ID Proof.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      const formData = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        formData.append(key, value);
      });

      formData.append('idProof', idProof);

      const response = await fetch(`${API}/applications`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Submission failed');
      }

      setMessage(
        `Success! Your application number is ${data.applicationNo}. The selected officer has been notified.`
      );

      setForm({
        companyId: '',
        departmentId: '',
        employeeId: '',
        visitorName: '',
        visitorEmail: '',
        visitorMobile: '',
        agencyName: '',
        purpose: '',
        visitDate: '',
        visitTime: '',
        durationMinutes: 60
      });

      setDepartments([]);
      setEmployees([]);
      setIdProof(null);
      setFileKey(previous => previous + 1);

    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">

      <h2>New Visitor Application</h2>

      <p className="muted">
        Fields marked * are required. Select each item in order;
        the next list is loaded from MySQL.
      </p>

      <form onSubmit={submit}>

        <h3 className="section-title">A. Visit Information</h3>

        <div className="grid">

          <label>
            Company *
            <select
              required
              value={form.companyId}
              onChange={e => chooseCompany(e.target.value)}
            >
              <option value="">Select company</option>

              {companies.map(company => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Department *
            <select
              required
              disabled={!form.companyId}
              value={form.departmentId}
              onChange={e => chooseDepartment(e.target.value)}
            >
              <option value="">Select department</option>

              {departments.map(department => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Employee / Officer *
            <select
              required
              disabled={!form.departmentId}
              value={form.employeeId}
              onChange={e => update('employeeId', e.target.value)}
            >
              <option value="">Select employee</option>

              {employees.map(employee => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}
                  {employee.designation
                    ? ` – ${employee.designation}`
                    : ''}
                </option>
              ))}
            </select>
          </label>

          <label>
            Official email (auto-filled)
            <input
              readOnly
              value={
                employees.find(
                  employee =>
                    String(employee.id) === String(form.employeeId)
                )?.email || ''
              }
              placeholder="Select an employee first"
            />
          </label>

          <label>
            Agency / Organization
            <input
              value={form.agencyName}
              onChange={e => update('agencyName', e.target.value)}
            />
          </label>

          <label>
            Visit date *
            <input
              required
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={form.visitDate}
              onChange={e => update('visitDate', e.target.value)}
            />
          </label>

         <label>
            Meeting time *

            <input
             required
             type="time"
             min="09:00"
             max="18:00"
             value={form.visitTime}
             onChange={e => update('visitTime', e.target.value)}
          />

          <small className="muted">
            Meeting hours: 9:00 AM to 6:00 PM only.
          </small>
         </label>

          <label>
            
  Expected duration (hours)

  <input
    type="number"
    min="0.25"
    max="8"
    step="0.25"
    value={form.durationMinutes / 60}
    onChange={e =>
      update('durationMinutes', Number(e.target.value) * 60)
    }
  />

  <small className="muted">
    Enter duration in hours (maximum 8 hours).
  </small>
</label>
        </div>

        <h3 className="section-title">B. Visitor Details</h3>

        <div className="grid">

          <label>
            Full name *
            <input
              required
              value={form.visitorName}
              onChange={e => update('visitorName', e.target.value)}
            />
          </label>

          <label>
            Email address *
            <input
              required
              type="email"
              value={form.visitorEmail}
              onChange={e => update('visitorEmail', e.target.value)}
            />
          </label>

          <label>
            Mobile number *
            <input
              required
              type="tel"
              value={form.visitorMobile}
              onChange={e => update('visitorMobile', e.target.value)}
            />
          </label>

        </div>

        <h3 className="section-title">C. Visitor ID Proof</h3>

        <label>
          Upload Visitor ID Proof *

          <input
            key={fileKey}
            type="file"
            required
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={handleFileChange}
          />

          <small className="muted">
            Accepted formats: JPG, JPEG, PNG and PDF.
            Maximum file size: 5 MB.
          </small>
        </label>

        {idProof && (
          <p className="muted">
            Selected file: {idProof.name}
          </p>
        )}

        <h3 className="section-title">D. Purpose of Visit</h3>

        <label>
          Describe the purpose *
          <textarea
            required
            rows="4"
            value={form.purpose}
            onChange={e => update('purpose', e.target.value)}
          />
        </label>

        <label className="check">
          <input required type="checkbox" />
          I confirm that the information provided is accurate and
          I agree to follow C-DAC Kolkata security instructions.
        </label>

        <button disabled={busy}>
          {busy ? 'Submitting...' : 'Submit Visitor Application'}
        </button>

      </form>

      {message && (
        <div className="notice">
          {message}
        </div>
      )}

    </section>
  );
}


// TRACK APPLICATION

function Track() {
  const [no, setNo] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function go(e) {
    e.preventDefault();

    setError('');
    setResult(null);

    try {
      const response = await fetch(
        `${API}/track?applicationNo=${encodeURIComponent(no)}&email=${encodeURIComponent(email)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Unable to track application');
      }

      setResult(data);

    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel narrow">

      <h2>Track Application</h2>

      <form onSubmit={go}>

        <label>
          Application number
          <input
            required
            value={no}
            onChange={e => setNo(e.target.value)}
            placeholder="CDACKOL/2026/00001"
          />
        </label>

        <label>
          Registered email
          <input
            required
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </label>

        <button>Check Status</button>

      </form>

      {error && <p className="error">{error}</p>}

      {result && (
        <div className="notice">

          <h3>{result.status}</h3>

          <p>
            {result.application_no} · {result.visitor_name}
          </p>

          <p>
            {result.department_name} · {result.officer_name}
          </p>

          <p>
            Meeting: {result.visit_date} at {result.visit_time}
          </p>

        </div>
      )}

    </section>
  );
}


// SECURITY QR SCANNER

function Scan() {
  const [scan, setScan] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      'reader',
      {
        fps: 10,
        qrbox: {
          width: 230,
          height: 230
        }
      },
      false
    );

    scanner.render(
      async decoded => {
        try {
          await scanner.clear();

          const response = await fetch(decoded);
          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error || 'QR verification failed');
          }

          setScan({
            ...data,
            url: decoded
          });

        } catch (error) {
          setMessage(error.message);
        }
      },
      () => {}
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, []);

  async function confirm() {
    try {
      const token = scan.url.split('/').pop();

      const response = await fetch(
        `${API}/scan/${token}/confirm`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            gateName: 'Main Gate',
            guardName: 'Authorized Security'
          })
        }
      );

      const data = await response.json();

      setMessage(
        response.ok ? data.message : data.error
      );

      setScan(null);

    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <section className="panel narrow">

      <h2>Security QR Scanner</h2>

      <p className="muted">
        Use a device with camera permission. This demo uses a
        placeholder guard identity; production must require guard login.
      </p>

      <div id="reader"></div>

      {scan && (
        <div className="notice">

          <h3>Visitor verification</h3>

          <p>
            <b>{scan.visitorName}</b>
          </p>

          <p>
            Application: {scan.applicationNo}
          </p>

          <p>
            Action: {scan.action}
          </p>

          <p>
            Status: {scan.status}
          </p>

          <button onClick={confirm}>
            Confirm {scan.action === 'IN' ? 'Entry' : 'Exit'}
          </button>

        </div>
      )}

      {message && (
        <p className="notice">{message}</p>
      )}

    </section>
  );
}

export default App;