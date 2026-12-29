import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { verifyFace } from './utils/faceVerification';
import { compareVisitorFaces } from './utils/faceMatching';

const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const INDIAN_VEHICLE_NUMBER_PATTERN =
  /^(?:(?:AN|AP|AR|AS|BR|CH|CG|DD|DL|DN|GA|GJ|HR|HP|JK|JH|KA|KL|LD|LA|MP|MH|MN|ML|MZ|NL|OD|PY|PB|RJ|SK|TN|TR|TS|UP|UK|UA|WB)\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/;

function normalizeVehicleNumber(value) {
  return String(value || '').toUpperCase().replace(/[\s-]/g, '');
}

function isValidVehicleNumber(value) {
  return INDIAN_VEHICLE_NUMBER_PATTERN.test(normalizeVehicleNumber(value));
}


// =====================================================
// HEADER
// =====================================================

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


// =====================================================
// MAIN APPLICATION
// =====================================================

function App() {
  const [page, setPage] = useState(() =>
    new URLSearchParams(window.location.search).has('resetToken')
      ? 'reset-password'
      : 'home'
  );
  const [authUser, setAuthUser] = useState(null);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const resetToken = new URLSearchParams(window.location.search).get('resetToken') || '';

  useEffect(() => {
    let active = true;
    fetch(`${API}/auth/me`, { credentials: 'include' })
      .then(async response => {
        if (response.status === 401) return null;
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Could not load your account.');
        }
        return data.user;
      })
      .then(user => {
        if (active) {
          setAuthUser(user);
          if (user?.mustChangePassword) setPage('change-password');
        }
      })
      .catch(error => {
        if (active) setAuthError(error.message);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    try {
      const response = await fetch(`${API}/auth/logout`, {
        method: 'POST',
        credentials: 'include'
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not sign out.');
      setAuthUser(null);
      setPage('home');
      setAuthError('');
    } catch (error) {
      setAuthError(error.message);
    }
  }

  return (
    <>
      <Header />

      <nav className="main-nav">
        <button onClick={() => setPage('home')}>Home</button>

        <button onClick={() => setPage('apply')}>
          New Visitor Application
        </button>

        <button onClick={() => setPage('track')}>
          Track Application
        </button>

        <button
          onClick={() =>
            authUser?.role === 'SECURITY'
              ? setPage('scan')
              : setPage('login')
          }
        >
          Security QR Scan
        </button>

        {authUser && (
          <button onClick={() => setPage('dashboard')}>
            Dashboard
          </button>
        )}

        <button
          className="signin-button"
          onClick={() => authUser ? signOut() : setPage('login')}
        >
          {authUser ? 'Sign Out' : 'Sign In'}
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
          ) : page === 'login' ? (
            <Login
              onLogin={user => {
                setAuthUser(user);
                setPage(
                  user.mustChangePassword
                    ? 'change-password'
                    : 'dashboard'
                );
              }}
              onForgot={() => setPage('forgot-password')}
            />
          ) : page === 'forgot-password' ? (
            <ForgotPassword onBack={() => setPage('login')} />
          ) : page === 'reset-password' ? (
            <ResetPassword
              token={resetToken}
              onReset={() => {
                window.history.replaceState({}, '', '/');
                setPage('login');
              }}
            />
          ) : page === 'change-password' ? (
            <ChangePassword
              onChanged={() => {
                setAuthUser(current => ({ ...current, mustChangePassword: false }));
                setPage('dashboard');
              }}
            />
          ) : page === 'dashboard' && authUser?.role === 'ADMIN' ? (
            authLoading
              ? <section className="panel">Loading account...</section>
              : <AdminUsers />
          ) : page === 'dashboard' && authUser ? (
            <RoleDashboard
              user={authUser}
              onGoToScan={() => setPage('scan')}
            />
          ) : page === 'scan' && authUser?.role === 'SECURITY' ? (
            <Scan />
          ) : page === 'scan' ? (
            <Login
              onLogin={user => {
                setAuthUser(user);
                setPage(
                  user.mustChangePassword
                    ? 'change-password'
                    : 'dashboard'
                );
              }}
              onForgot={() => setPage('forgot-password')}
            />
          ) : (
            <Home setPage={setPage} />
          )}
          {authError && <p className="error">{authError}</p>}
        </main>
      </div>

      <footer className="site-footer">
        © C-DAC Kolkata | PRAVESH Visitor Management System
      </footer>
    </>
  );
}


function Login({ onLogin, onForgot }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get('email') || '').trim().toLowerCase();
    const submittedPassword = String(formData.get('password') || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError('Enter your full account email address, for example name@example.com.');
      return;
    }

    if (!submittedPassword) {
      setError('Enter your password.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${API}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: submittedEmail, password: submittedPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not sign in.');
      onLogin(data.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel narrow">
      <h2>Sign In</h2>
      <p className="muted">Administrator, employee and security accounts only.</p>
      <form onSubmit={submit} noValidate>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            onInput={event => setEmail(event.currentTarget.value)}
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            onInput={event => setPassword(event.currentTarget.value)}
          />
        </label>
        <button disabled={busy}>{busy ? 'Signing in...' : 'Sign In'}</button>
      </form>
      <button type="button" className="text-button" onClick={onForgot}>
        Forgot Password
      </button>
      {error && <p className="error">{error}</p>}
    </section>
  );
}


function ForgotPassword({ onBack }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetUrl, setResetUrl] = useState('');

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    setResetUrl('');
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get('email') || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError('Enter the full email address registered to your account.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${API}/auth/request-password-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: submittedEmail })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not request a reset.');
      setMessage(data.message);
      setResetUrl(data.resetUrl || '');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel narrow">
      <h2>Forgot Password</h2>
      <p className="muted">
        Reset links are sent only for provisioned sign-in accounts. An employee
        directory email must first be given an account by an administrator.
      </p>
      <form onSubmit={submit} noValidate>
        <label>
          Account email
          <input
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            onInput={event => setEmail(event.currentTarget.value)}
          />
        </label>
        <button disabled={busy}>{busy ? 'Requesting...' : 'Send Reset Link'}</button>
      </form>
      <button type="button" className="text-button" onClick={onBack}>
        Back to Sign In
      </button>
      {message && <p className="notice">{message}</p>}
      {resetUrl && (
        <p>
          <a href={resetUrl}>Open password reset link</a>
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}


function ResetPassword({ token, onReset }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not reset password.');
      onReset();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel narrow">
      <h2>Reset Password</h2>
      {!token && <p className="error">The reset link is missing its token.</p>}
      <form onSubmit={submit}>
        <label>
          New password
          <input
            required
            minLength="12"
            maxLength="256"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={event => setPassword(event.target.value)}
          />
        </label>
        <label>
          Confirm new password
          <input
            required
            minLength="12"
            maxLength="256"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
          />
        </label>
        <button disabled={busy || !token}>
          {busy ? 'Saving...' : 'Reset Password'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}


function ChangePassword({ onChanged }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/auth/change-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not change password.');
      onChanged();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel narrow">
      <h2>Change Temporary Password</h2>
      <p className="muted">Choose a new password with at least 12 characters.</p>
      <form onSubmit={submit}>
        <label>
          Current password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={event => setCurrentPassword(event.target.value)}
          />
        </label>
        <label>
          New password
          <input
            required
            minLength="12"
            maxLength="256"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={event => setNewPassword(event.target.value)}
          />
        </label>
        <label>
          Confirm new password
          <input
            required
            minLength="12"
            maxLength="256"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
          />
        </label>
        <button disabled={busy}>{busy ? 'Saving...' : 'Change Password'}</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}


function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [directory, setDirectory] = useState(null);
  const [role, setRole] = useState('ADMIN');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [guardId, setGuardId] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAccounts() {
    const [usersResponse, directoryResponse] = await Promise.all([
      fetch(`${API}/admin/users`, { credentials: 'include' }),
      fetch(`${API}/admin/directory`, { credentials: 'include' })
    ]);
    const [usersData, directoryData] = await Promise.all([
      usersResponse.json(),
      directoryResponse.json()
    ]);
    if (!usersResponse.ok) throw new Error(usersData.error || 'Could not load users.');
    if (!directoryResponse.ok) throw new Error(directoryData.error || 'Could not load assignments.');
    setUsers(usersData);
    setDirectory(directoryData);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API}/admin/users`, { credentials: 'include' }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load users.');
        return data;
      }),
      fetch(`${API}/admin/directory`, { credentials: 'include' }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load assignments.');
        return data;
      })
    ]).then(([accountRows, directoryData]) => {
      if (active) {
        setUsers(accountRows);
        setDirectory(directoryData);
      }
    }).catch(loadError => {
      if (active) setError(loadError.message);
    });

    return () => {
      active = false;
    };
  }, []);

  async function createAccount(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API}/admin/users`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          role,
          employee_id: role === 'EMPLOYEE' ? employeeId : null,
          security_guard_id: role === 'SECURITY' ? guardId : null,
          temporary_password: temporaryPassword
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create account.');
      setEmail('');
      setEmployeeId('');
      setGuardId('');
      setTemporaryPassword('');
      setMessage(`Created ${data.role} account for ${data.email}. The user must change the temporary password at first sign-in.`);
      await loadAccounts();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function setUserActive(user) {
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API}/admin/users/${user.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !Boolean(user.active) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update account.');
      await loadAccounts();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="panel">
      <h2>Administrator — User Accounts</h2>
      <p className="muted">
        Temporary passwords are shown only to the administrator who creates an
        account. Share them using an approved secure channel.
      </p>

      <form onSubmit={createAccount}>
        <div className="grid">
          <label>
            Account email *
            <input
              required
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
            />
          </label>
          <label>
            Role *
            <select
              value={role}
              onChange={event => {
                setRole(event.target.value);
                setEmployeeId('');
                setGuardId('');
              }}
            >
              <option value="ADMIN">Administrator</option>
              <option value="EMPLOYEE">Employee / Approving Officer</option>
              <option value="SECURITY">Security Guard</option>
            </select>
          </label>

          {role === 'EMPLOYEE' && (
            <label>
              Assign employee *
              <select
                required
                value={employeeId}
                onChange={event => {
                  const selected = directory?.employees.find(
                    employee => String(employee.id) === event.target.value
                  );
                  setEmployeeId(event.target.value);
                  if (selected) setEmail(selected.email);
                }}
              >
                <option value="">Select employee</option>
                {(directory?.employees || []).map(employee => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} — {employee.email}
                  </option>
                ))}
              </select>
            </label>
          )}

          {role === 'SECURITY' && (
            <label>
              Assign security guard *
              <select
                required
                value={guardId}
                onChange={event => {
                  const selected = directory?.guards.find(
                    guard => String(guard.id) === event.target.value
                  );
                  setGuardId(event.target.value);
                  if (selected) setEmail(selected.email);
                }}
              >
                <option value="">Select guard</option>
                {(directory?.guards || []).map(guard => (
                  <option key={guard.id} value={guard.id}>
                    {guard.name} — {guard.email}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label>
            Temporary password *
            <input
              required
              type="password"
              minLength="12"
              maxLength="256"
              autoComplete="new-password"
              value={temporaryPassword}
              onChange={event => setTemporaryPassword(event.target.value)}
            />
          </label>
        </div>
        <button disabled={busy || !directory}>
          {busy ? 'Saving...' : 'Create Account'}
        </button>
      </form>

      {message && <p className="notice">{message}</p>}
      {error && <p className="error">{error}</p>}

      <h3 className="section-title">Existing Accounts</h3>
      {users.map(user => (
        <article className="account-row" key={user.id}>
          <div>
            <strong>{user.email}</strong>
            <p className="muted">
              {user.role}
              {user.employee_name ? ` — ${user.employee_name}` : ''}
              {user.guard_name ? ` — ${user.guard_name}` : ''}
              {' · '}
              {user.active ? 'Active' : 'Inactive'}
              {user.must_change_password ? ' · Password change required' : ''}
            </p>
          </div>
          <button type="button" onClick={() => setUserActive(user)}>
            {user.active ? 'Deactivate' : 'Activate'}
          </button>
        </article>
      ))}
    </section>
  );
}


function RoleDashboard({ user, onGoToScan }) {
  if (user.role === 'SECURITY') {
    return <SecurityDashboard onGoToScan={onGoToScan} />;
  }

  return (
    <section className="panel">
      <h2>{user.role === 'EMPLOYEE' ? 'Employee Dashboard' : 'Security Dashboard'}</h2>
      <p>Signed in as {user.employeeName || user.guardName || user.email}.</p>
      {user.role === 'EMPLOYEE' && (
        <p className="muted">
          The authenticated employee request queue and decision controls are
          being connected in the next workflow stage.
        </p>
      )}
    </section>
  );
}


function SecurityDashboard({ onGoToScan }) {
  const [visitors, setVisitors] = useState([]);
  const [history, setHistory] = useState([]);
  const [gateName, setGateName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadDashboard() {
    setError('');
    setLoading(true);
    try {
      const [dashboardResponse, historyResponse] = await Promise.all([
        fetch(`${API}/security/dashboard`, { credentials: 'include' }),
        fetch(`${API}/security/history`, { credentials: 'include' })
      ]);
      const [dashboardData, historyData] = await Promise.all([
        dashboardResponse.json(),
        historyResponse.json()
      ]);
      if (!dashboardResponse.ok) {
        throw new Error(dashboardData.error || 'Could not load upcoming visitors.');
      }
      if (!historyResponse.ok) {
        throw new Error(historyData.error || 'Could not load scan history.');
      }
      setGateName(dashboardData.gateName);
      setVisitors(dashboardData.visitors || []);
      setHistory(historyData || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  return (
    <section className="panel">
      <div className="dashboard-heading">
        <div>
          <h2>Security Dashboard</h2>
          <p className="muted">Assigned gate: {gateName || 'Loading...'}</p>
        </div>
        <button type="button" onClick={onGoToScan}>Open QR Scanner</button>
      </div>

      {error && <p className="error">{error}</p>}

      <h3 className="section-title">Upcoming / Recent Visitors</h3>
      {loading ? (
        <p className="muted">Loading visitor passes...</p>
      ) : visitors.length ? (
        visitors.map(visitor => (
          <article className="security-visitor-row" key={visitor.visitor_id}>
            {visitor.visitorPhotoUrl && (
              <img
                src={`${API.replace(/\/api$/, '')}${visitor.visitorPhotoUrl}`}
                crossOrigin="use-credentials"
                alt={`Photo for ${visitor.visitor_name}`}
              />
            )}
            <div className="security-visitor-details">
              <strong>{visitor.visitor_name}</strong>
              <span>{visitor.application_no} · {visitor.visitor_mobile}</span>
              <span>Valid: {visitor.valid_from} to {visitor.valid_to}</span>
              <span>Application: {visitor.application_status}</span>
              <span className={`status-pill ${visitor.pass_status === 'EXPIRED' ? 'expired' : ''}`}>
                {visitor.pass_status}
              </span>
              <span>Entry: {visitor.entry_at || 'Not recorded'} · Exit: {visitor.exit_at || 'Not recorded'}</span>
            </div>
          </article>
        ))
      ) : (
        <p className="muted">No approved passes are expected in the next 7 days or recent 24 hours.</p>
      )}

      <div className="dashboard-heading">
        <h3 className="section-title">My Entry / Exit History</h3>
        <button type="button" onClick={loadDashboard} disabled={loading}>
          Refresh
        </button>
      </div>
      {history.length ? (
        history.map(entry => (
          <article className="account-row" key={entry.id}>
            <div>
              <strong>{entry.action} · {entry.visitor_name}</strong>
              <p className="muted">
                {entry.application_no} · {entry.gate_name} · {entry.occurred_at}
              </p>
            </div>
          </article>
        ))
      ) : (
        <p className="muted">No entry or exit events have been recorded for this account.</p>
      )}
    </section>
  );
}


// =====================================================
// HOMEPAGE
// =====================================================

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
                Submit visit details for one or multiple visitors
                and request an appointment with a C-DAC Kolkata employee.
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
            <p>Receive individual QR passes</p>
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


// =====================================================
// CAMERA CAPTURE WITH FACE DETECTION
// =====================================================

function CameraCapture({
  captured,
  passportPhoto,
  passportPhotoChecking,
  passportPhotoVerified,
  passportPhotoError,
  idProof,
  onCapture
}) {

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [checkingFace, setCheckingFace] = useState(false);


  useEffect(() => {

    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }

  }, [cameraOpen]);


  async function openCamera() {

    try {

      setCameraError('');

      if (!passportPhoto) {
        throw new Error(
          'Upload and verify the passport-size photo before taking a live photo.'
        );
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Camera access is not supported by this browser.'
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({

        video: {
          facingMode: 'user'
        },

        audio: false

      });

      streamRef.current = stream;

      setCameraOpen(true);

    } catch (error) {

      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        setCameraError(
          'Camera access is blocked. Allow camera permission for this site in your browser settings, then try again.'
        );
      } else if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
        setCameraError('No compatible camera was found. Connect a camera and try again.');
      } else if (error.name === 'NotReadableError') {
        setCameraError('The camera is already in use by another app. Close it there and try again.');
      } else {
        setCameraError(error.message || 'Unable to access camera.');
      }

    }

  }


  function closeCamera() {

    if (streamRef.current) {

      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });

      streamRef.current = null;

    }

    setCameraOpen(false);

  }


  // CAPTURE AND VERIFY FACE

  async function capturePhoto() {

    if (checkingFace) return;

    const video = videoRef.current;

    if (!video || !video.videoWidth || !video.videoHeight) {

      setCameraError(
        'Camera is not ready. Please wait and try again.'
      );

      return;

    }

    setCheckingFace(true);
    setCameraError('');

    try {

      const canvas = document.createElement('canvas');

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const context = canvas.getContext('2d');

      context.drawImage(video, 0, 0);

      const blob = await new Promise(resolve => {

        canvas.toBlob(resolve, 'image/jpeg', 0.9);

      });


      if (!blob) {

        throw new Error('Unable to capture photograph.');

      }


      const file = new File(
        [blob],
        `live-photo-${Date.now()}.jpg`,
        {
          type: 'image/jpeg'
        }
      );


      // FACE DETECTION

      const result = await verifyFace(file);


      if (!result.success) {

        throw new Error(result.message);

      }

      const report = await compareVisitorFaces({
        passportPhoto,
        livePhoto: file,
        idProof
      });

      const passportComparison = report.comparisons.find(
        comparison => comparison.label === 'Passport photo and live photo'
      );

      if (passportComparison?.outcome === 'outside-threshold') {
        throw new Error(
          'The live photo appears different from the passport photo. Retake it with the same person. If you believe this is an error, ask staff to review the photos.'
        );
      }

      onCapture(file, report);

      closeCamera();

    } catch (error) {

      setCameraError(
        error.message || 'Face detection failed. Please try again.'
      );

    } finally {

      setCheckingFace(false);

    }

  }


  useEffect(() => {

    return () => {

      if (streamRef.current) {

        streamRef.current.getTracks().forEach(track => {
          track.stop();
        });

      }

    };

  }, []);


  return (

    <div className="camera-capture">

      <button
        type="button"
        onClick={openCamera}
        disabled={checkingFace || !passportPhoto}
      >
        {captured ? 'Retake Live Photo' : 'Open Camera'}
      </button>

      {passportPhotoChecking ? (
        <p className="muted">
          Checking for exactly one face in the passport photo...
        </p>
      ) : passportPhotoVerified ? (
        <p className="notice">
          Passport photo verified. The camera is ready to open.
        </p>
      ) : passportPhotoError ? (
        <p className="error">
          {passportPhotoError} You can still open the camera, but replace this
          photo with one that passes face verification before submitting.
        </p>
      ) : (
        <p className="muted">
          Upload and verify the passport-size photo before opening the camera.
        </p>
      )}

      {captured && (
        <p style={{ color: 'green', fontWeight: 'bold' }}>
          ✓ Live photo captured; cross-check status is shown below.
        </p>
      )}


      {cameraError && (
        <p className="error">
          {cameraError}
        </p>
      )}


      {cameraOpen && (

        <div className="camera-box">

          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              maxWidth: '400px',
              borderRadius: '10px'
            }}
          />


          <p className="muted">
            Keep your head upright and centered with your shoulders visible.
            Look straight at the camera with both eyes open, in even lighting.
            Avoid hats, sunglasses, shadows, and backlighting. Only one face
            is allowed.
          </p>


          <div style={{ marginTop: '10px' }}>

            <button
              type="button"
              onClick={capturePhoto}
              disabled={checkingFace}
            >
              {checkingFace
                ? 'Checking Face...'
                : 'Capture and Verify Face'}
            </button>


            <button
              type="button"
              onClick={closeCamera}
              disabled={checkingFace}
            >
              Cancel
            </button>

          </div>

        </div>

      )}

    </div>

  );

}


// =====================================================
// VISITOR FORM HELPERS
// =====================================================

function createEmptyVisitor() {

  return {

    visitorName: '',
    visitorEmail: '',
    visitorMobile: '',

    gender: '',
    age: '',

    idProofType: 'AADHAAR',
    aadhaarNumber: '',

    idProof: null,

    passportPhoto: null,
    passportPhotoVerified: false,
    passportPhotoChecking: false,
    passportPhotoError: '',

    liveImage: null,
    liveImageVerified: false,
    faceMatchChecking: false,
    faceMatchReport: null,

    consentGiven: false

  };

}


function validateFile(file, allowPdf = false) {

  if (!file) return false;

  const allowedTypes = allowPdf

    ? [
        'image/jpeg',
        'image/png',
        'application/pdf'
      ]

    : [
        'image/jpeg',
        'image/png'
      ];

  if (!allowedTypes.includes(file.type)) {
    return false;
  }

  if (file.size > MAX_FILE_SIZE) {
    return false;
  }

  return true;

}


// =====================================================
// MULTIPLE VISITOR APPLICATION
// =====================================================

function Apply() {

  const [companies, setCompanies] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [form, setForm] = useState({

    companyId: '',
    departmentId: '',
    employeeId: '',

    agencyName: '',
    purpose: '',

    visitDate: '',
    visitTime: '',

    durationMinutes: 60,

    vehicleType: '',
    vehicleNumber: '',
    driverName: '',
    driverMobile: '',
    equipmentDetails: '',
    securityDeclaration: false

  });


  const [visitors, setVisitors] = useState([
    createEmptyVisitor()
  ]);

  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);


  // LOAD COMPANIES

  useEffect(() => {

    fetch(`${API}/companies`)

      .then(response => {

        if (!response.ok) {
          throw new Error('Unable to load companies.');
        }

        return response.json();

      })

      .then(data => {
        setCompanies(data);
      })

      .catch(() => {
        setMessage(
          'Cannot connect to backend. Start the server first.'
        );
      });

  }, []);


  // COMMON FORM UPDATE

  function update(key, value) {

    setForm(previous => ({
      ...previous,
      [key]: value
    }));

  }


  // UPDATE INDIVIDUAL VISITOR

  function updateVisitor(index, key, value) {

    setVisitors(previous =>

      previous.map((visitor, i) =>

        i === index

          ? {
              ...visitor,
              [key]: value
            }

          : visitor

      )

    );

  }


  async function reviewVisitorFaces(index, visitor) {
    if (!visitor.passportPhoto || !visitor.liveImage) {
      return;
    }

    updateVisitor(index, 'faceMatchChecking', true);

    try {
      const report = await compareVisitorFaces({
        passportPhoto: visitor.passportPhoto,
        livePhoto: visitor.liveImage,
        idProof: visitor.idProof
      });

      updateVisitor(index, 'faceMatchReport', report);

      const passportComparison = report.comparisons.find(
        comparison => comparison.label === 'Passport photo and live photo'
      );

      if (passportComparison?.outcome === 'outside-threshold') {
        updateVisitor(index, 'liveImage', null);
        updateVisitor(index, 'liveImageVerified', false);
        setMessage(
          `Visitor ${index + 1}: The live photo appears different from the passport photo. Capture a live photo of the same person.`
        );
      }
    } catch (error) {
      console.error('Visitor face comparison error:', error);
      updateVisitor(index, 'faceMatchReport', {
        reviewRequired: true,
        comparisons: [{
          label: 'Automated face comparison',
          outcome: 'inconclusive',
          message: 'Comparison could not be completed. Staff review is required.'
        }]
      });
    } finally {
      updateVisitor(index, 'faceMatchChecking', false);
    }
  }


  // ADD VISITOR

  function addVisitor() {

    if (visitors.length >= 10) {

      setMessage(
        'Maximum 10 visitors are allowed in one application.'
      );

      return;

    }

    setVisitors(previous => [
      ...previous,
      createEmptyVisitor()
    ]);

    setMessage('');

  }


  // REMOVE VISITOR

  function removeVisitor(index) {

    if (visitors.length === 1) {

      setMessage('At least one visitor is required.');

      return;

    }

    setVisitors(previous =>

      previous.filter((visitor, i) => i !== index)

    );

    setMessage('');

  }


  // COMPANY SELECTION

  async function chooseCompany(id) {

    setForm(previous => ({

      ...previous,

      companyId: id,

      departmentId: '',

      employeeId: ''

    }));

    setDepartments([]);
    setEmployees([]);

    if (!id) return;

    try {

      const response = await fetch(
        `${API}/departments/${id}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || 'Unable to load departments.'
        );
      }

      setDepartments(data);

    } catch (error) {

      setMessage(error.message);

    }

  }


  // DEPARTMENT SELECTION

  async function chooseDepartment(id) {

    setForm(previous => ({

      ...previous,

      departmentId: id,

      employeeId: ''

    }));

    setEmployees([]);

    if (!id) return;

    try {

      const response = await fetch(
        `${API}/employees/${id}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || 'Unable to load employees.'
        );
      }

      setEmployees(data);

    } catch (error) {

      setMessage(error.message);

    }

  }


  // FILE VALIDATION AND FACE DETECTION

  async function handleVisitorFile(
    index,
    key,
    file,
    allowPdf = false,
    inputElement = null
  ) {

    setMessage('');

    if (!file) {

      updateVisitor(index, key, null);
      updateVisitor(index, 'faceMatchReport', null);
      updateVisitor(index, 'faceMatchChecking', false);

      if (key === 'passportPhoto') {
        updateVisitor(index, 'passportPhotoVerified', false);
        updateVisitor(index, 'passportPhotoError', '');
      }

      if (key === 'liveImage') {
        updateVisitor(index, 'liveImageVerified', false);
      }

      return;

    }


    // CHECK FILE TYPE AND SIZE FIRST

    if (!validateFile(file, allowPdf)) {

      const errorMessage = allowPdf
        ? 'Upload JPG, PNG or PDF files up to 5 MB.'
        : 'Upload JPG or PNG files up to 5 MB.';
      setMessage(errorMessage);

      if (key === 'passportPhoto') {
        updateVisitor(index, 'passportPhoto', null);
        updateVisitor(index, 'passportPhotoVerified', false);
        updateVisitor(index, 'passportPhotoError', errorMessage);
      }

      if (inputElement) {
        inputElement.value = '';
      }

      return;

    }


    // ID PROOF DOES NOT NEED FACE DETECTION

    if (key === 'idProof') {

      updateVisitor(index, key, file);
      updateVisitor(index, 'faceMatchReport', null);
      void reviewVisitorFaces(index, {
        ...visitors[index],
        idProof: file
      });

      return;

    }


    // Keep a valid selected photo available for camera capture while detection runs.

    updateVisitor(index, key, file);

    updateVisitor(
      index,
      'passportPhotoVerified',
      false
    );

    updateVisitor(index, 'faceMatchReport', null);

    updateVisitor(
      index,
      'passportPhotoChecking',
      true
    );
    updateVisitor(index, 'passportPhotoError', '');


    // RUN FACE DETECTION ON PASSPORT PHOTO

    try {

      const result = await verifyFace(file);


      if (!result.success) {

        throw new Error(result.message);

      }


      updateVisitor(
        index,
        'passportPhotoVerified',
        true
      );
      updateVisitor(index, 'passportPhotoError', '');

      void reviewVisitorFaces(index, {
        ...visitors[index],
        passportPhoto: file
      });

      setMessage(
        `Visitor ${index + 1}: Passport photo face detection successful.`
      );

    } catch (error) {

      updateVisitor(
        index,
        'passportPhotoVerified',
        false
      );
      updateVisitor(index, 'passportPhotoError', error.message);

      setMessage(
        `Visitor ${index + 1}: ${error.message}`
      );

      if (inputElement) {
        inputElement.value = '';
      }

    } finally {

      updateVisitor(
        index,
        'passportPhotoChecking',
        false
      );

    }

  }


  // VALIDATE ALL VISITORS

  function validateVisitors() {

    for (let i = 0; i < visitors.length; i++) {

      const visitor = visitors[i];


      if (
        !visitor.visitorName.trim() ||
        !visitor.visitorEmail.trim() ||
        !visitor.visitorMobile.trim()
      ) {

        setMessage(
          `Please enter name, email and mobile number for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!visitor.gender) {

        setMessage(
          `Select gender for Visitor ${i + 1}.`
        );

        return false;

      }


      if (
        !/^\d{1,3}$/.test(String(visitor.age || '')) ||
        Number(visitor.age) < 1 ||
        Number(visitor.age) > 120
      ) {

        setMessage(
          `Enter a valid age for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!['AADHAAR', 'VOTER_ID'].includes(visitor.idProofType)) {

        setMessage(
          `Select an ID proof type for Visitor ${i + 1}.`
        );

        return false;

      }

      if (
        visitor.idProofType === 'AADHAAR' &&
        !/^\d{12}$/.test(visitor.aadhaarNumber || '')
      ) {
        setMessage(
          `Enter a valid 12-digit Aadhaar number for Visitor ${i + 1}. No government verification is performed.`
        );

        return false;
      }


      if (!validateFile(visitor.idProof, true)) {

        setMessage(
          `Upload ID proof for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!validateFile(visitor.passportPhoto)) {

        setMessage(
          `Upload a valid passport-size photo for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!visitor.passportPhotoVerified) {

        setMessage(
          `Passport photo face detection has not passed for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!validateFile(visitor.liveImage)) {

        setMessage(
          `Capture a live camera photo for Visitor ${i + 1}.`
        );

        return false;

      }


      if (!visitor.liveImageVerified) {

        setMessage(
          `Live photo face detection has not passed for Visitor ${i + 1}.`
        );

        return false;

      }

      const passportLiveComparison =
        visitor.faceMatchReport?.comparisons?.find(
          comparison =>
            comparison.label === 'Passport photo and live photo'
        );

      if (!passportLiveComparison) {
        setMessage(
          `The passport and live photo comparison is incomplete for Visitor ${i + 1}. Capture the live photo again.`
        );

        return false;
      }

      if (passportLiveComparison.outcome === 'outside-threshold') {
        setMessage(
          `The live photo appears different from the passport photo for Visitor ${i + 1}. Capture a live photo of the same person.`
        );

        return false;
      }


      if (visitor.passportPhotoChecking) {

        setMessage(
          `Please wait for passport photo verification for Visitor ${i + 1}.`
        );

        return false;

      }

      if (visitor.faceMatchChecking) {
        setMessage(
          `Please wait for the identity photo comparison for Visitor ${i + 1}.`
        );

        return false;
      }


      if (!visitor.consentGiven) {

        setMessage(
          `Consent is required for Visitor ${i + 1}.`
        );

        return false;

      }

    }

    return true;

  }


  function validateVisitInformation() {
    if (
      !form.companyId ||
      !form.departmentId ||
      !form.employeeId ||
      !form.purpose.trim() ||
      !form.visitDate ||
      !form.visitTime
    ) {
      setMessage('Complete all required visit information.');
      return false;
    }

    if (form.visitTime < '09:00' || form.visitTime > '18:00') {
      setMessage('Meeting time must be between 9:00 AM and 6:00 PM.');
      return false;
    }

    const duration = Number(form.durationMinutes);
    if (!Number.isInteger(duration) || duration < 15 || duration > 480) {
      setMessage('Duration must be between 15 minutes and 8 hours.');
      return false;
    }

    return true;
  }


  function validateVehicleAndEquipment() {
    if (
      form.vehicleType &&
      (
        !form.vehicleNumber.trim() ||
        !form.driverName.trim() ||
        !form.driverMobile.trim()
      )
    ) {
      setMessage('Complete vehicle and driver details, or choose No vehicle.');
      return false;
    }

    if (!form.securityDeclaration) {
      setMessage('Confirm the security and equipment declaration to continue.');
      return false;
    }

    return true;
  }


  // SUBMIT APPLICATION

  async function submit(e) {

    e.preventDefault();

    setMessage('');

    if (step === 1) {
      if (validateVisitInformation()) {
        setStep(2);
      }
      return;
    }

    if (step === 2) {
      if (validateVisitors()) {
        setStep(3);
      }
      return;
    }

    if (step === 3) {
      if (validateVehicleAndEquipment()) {
        setStep(4);
      }
      return;
    }

    if (
      !validateVisitInformation() ||
      !validateVisitors() ||
      !validateVehicleAndEquipment()
    ) {
      return;
    }


    setBusy(true);


    try {

      const formData = new FormData();


      // COMMON VISIT INFORMATION

      Object.entries(form).forEach(([key, value]) => {

        formData.append(key, value);

      });


      // VISITOR INFORMATION

      const visitorDetails = visitors.map(visitor => ({

        visitorName: visitor.visitorName.trim(),

        visitorEmail: visitor.visitorEmail.trim(),

        visitorMobile: visitor.visitorMobile.trim(),

        gender: visitor.gender,

        age: Number(visitor.age),

        idProofType: visitor.idProofType,
        aadhaarNumber: visitor.idProofType === 'AADHAAR'
          ? visitor.aadhaarNumber
          : null,

        consentGiven: visitor.consentGiven

      }));


      formData.append(
        'visitors',
        JSON.stringify(visitorDetails)
      );


      // INDIVIDUAL FILES FOR EACH VISITOR

      visitors.forEach((visitor, index) => {

        formData.append(
          `idProof_${index}`,
          visitor.idProof
        );

        formData.append(
          `passportPhoto_${index}`,
          visitor.passportPhoto
        );

        formData.append(
          `liveImage_${index}`,
          visitor.liveImage
        );

      });


      // SEND TO BACKEND

      const response = await fetch(
        `${API}/applications`,
        {
          method: 'POST',
          body: formData
        }
      );


      const data = await response.json();


      if (!response.ok) {

        throw new Error(
          data.error || 'Application submission failed.'
        );

      }


      setMessage(

        `Application submitted successfully! Application Number: ${data.applicationNo}. Total Visitors: ${data.totalVisitors}.`

      );


      // RESET FORM

      setForm({

        companyId: '',
        departmentId: '',
        employeeId: '',

        agencyName: '',
        purpose: '',

        visitDate: '',
        visitTime: '',

        durationMinutes: 60,
        vehicleType: '',
        vehicleNumber: '',
        driverName: '',
        driverMobile: '',
        equipmentDetails: '',
        securityDeclaration: false

      });

      setStep(1);

      setVisitors([
        createEmptyVisitor()
      ]);

      setDepartments([]);
      setEmployees([]);

    } catch (error) {

      setMessage(error.message);

    } finally {

      setBusy(false);

    }

  }


  // APPLICATION FORM UI

  return (

    <section className="panel">

      <h2>New Visitor Application</h2>

      <p className="muted">
        Submit one application for multiple visitors.
        Each visitor will receive an individual QR pass
        after approval.
      </p>

      <div className="wizard-progress" aria-label="Application progress">
        {['Visit', 'Visitors', 'Vehicle & equipment', 'Review'].map(
          (label, index) => (
            <div
              key={label}
              className={step === index + 1 ? 'wizard-step active' : 'wizard-step'}
              aria-current={step === index + 1 ? 'step' : undefined}
            >
              <span>{index + 1}</span>
              <small>{label}</small>
            </div>
          )
        )}
      </div>

      <form onSubmit={submit}>

        {step === 1 && (
          <>
        {/* A. VISIT INFORMATION */}

        <h3 className="section-title">
          A. Visit Information
        </h3>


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

                <option
                  key={company.id}
                  value={company.id}
                >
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

                <option
                  key={department.id}
                  value={department.id}
                >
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

                <option
                  key={employee.id}
                  value={employee.id}
                >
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
                employees.find(employee =>
                  String(employee.id) === String(form.employeeId)
                )?.email || ''
              }
              placeholder="Select employee first"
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
            Visit Date *

            <input
              required
              type="date"
              min={new Date().toLocaleDateString('en-CA')}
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
              Meeting hours: 9:00 AM to 6:00 PM.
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
                update(
                  'durationMinutes',
                  Number(e.target.value) * 60
                )
              }
            />

            <small className="muted">
              Maximum duration: 8 hours.
            </small>
          </label>

        </div>

        <label>
          Describe the purpose *

          <textarea
            required
            rows="4"
            value={form.purpose}
            onChange={e => update('purpose', e.target.value)}
          />
        </label>
          </>
        )}

        {step === 2 && (
          <>
        {/* B. VISITOR DETAILS */}

        <h3 className="section-title">
          B. Visitor Details
        </h3>

        <p className="muted">
          Add each visitor separately. A maximum of 10 visitors
          can be included in one application.
        </p>


        {visitors.map((visitor, index) => (

          <div
            key={index}
            className="visitor-card"
            style={{
              border: '1px solid #d5dce5',
              borderRadius: '12px',
              padding: '20px',
              marginBottom: '22px',
              background: '#fff'
            }}
          >

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap'
              }}
            >

              <h3>Visitor {index + 1}</h3>

              {visitors.length > 1 && (

                <button
                  type="button"
                  onClick={() => removeVisitor(index)}
                >
                  Remove Visitor
                </button>

              )}

            </div>


            <div className="grid">

              <label>
                Full name *

                <input
                  required
                  type="text"
                  value={visitor.visitorName}
                  onChange={e =>
                    updateVisitor(
                      index,
                      'visitorName',
                      e.target.value
                    )
                  }
                />
              </label>


              <label>
                Email address *

                <input
                  required
                  type="email"
                  value={visitor.visitorEmail}
                  onChange={e =>
                    updateVisitor(
                      index,
                      'visitorEmail',
                      e.target.value
                    )
                  }
                />
              </label>


              <label>
                Mobile number *

                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  value={visitor.visitorMobile}
                  onChange={e =>
                    updateVisitor(
                      index,
                      'visitorMobile',
                      e.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                  }
                />
              </label>


              <label>
                Gender *

                <select
                  required
                  value={visitor.gender}
                  onChange={e =>
                    updateVisitor(
                      index,
                      'gender',
                      e.target.value
                    )
                  }
                >

                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">
                    Prefer not to say
                  </option>

                </select>
              </label>


              <label>
                Age *

                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,3}"
                  value={visitor.age}
                  onChange={e =>
                    updateVisitor(
                      index,
                      'age',
                      e.target.value.replace(/\D/g, '').slice(0, 3)
                    )
                  }
                />
              </label>


              <label>
                ID Proof Type *

                <select
                  required
                  value={visitor.idProofType}
                  onChange={e => {
                    const idProofType = e.target.value;
                    updateVisitor(index, 'idProofType', idProofType);
                    if (idProofType !== 'AADHAAR') {
                      updateVisitor(index, 'aadhaarNumber', '');
                    }
                  }}
                >

                  <option value="AADHAAR">Aadhaar Card</option>
                  <option value="VOTER_ID">Voter ID</option>

                </select>
              </label>

              {visitor.idProofType === 'AADHAAR' && (
                <label>
                  Aadhaar Number *
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength="12"
                    pattern="[0-9]{12}"
                    value={visitor.aadhaarNumber}
                    onChange={e =>
                      updateVisitor(
                        index,
                        'aadhaarNumber',
                        e.target.value.replace(/\D/g, '').slice(0, 12)
                      )
                    }
                  />
                  <small className="muted">
                    Manual entry only; there is no government fetch or
                    verification API. The number is encrypted before database
                    storage and is not included in email or QR data.
                  </small>
                </label>
              )}


              {/* ID PROOF */}

              <label>
                Upload Aadhaar / Voter ID *

                <input
                  required
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={e =>
                    handleVisitorFile(
                      index,
                      'idProof',
                      e.target.files[0],
                      true,
                      e.target
                    )
                  }
                />

                <small className="muted">
                  JPG, JPEG, PNG or PDF. Maximum 5 MB.
                  An image ID can be compared with the visitor photos;
                  PDF documents require staff review.
                </small>

                {visitor.idProof && (
                  <small className="muted">
                    ✓ Selected: {visitor.idProof.name}
                  </small>
                )}

              </label>


              {/* PASSPORT PHOTO WITH FACE DETECTION */}

              <label>
                Upload Passport-size Photo *

                <input
                  required
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={e =>
                    handleVisitorFile(
                      index,
                      'passportPhoto',
                      e.target.files[0],
                      false,
                      e.target
                    )
                  }
                />

                <small className="muted">
                  JPG or PNG. Maximum 5 MB.
                  Exactly one detectable face is required.
                  Keep the head centered and upright with shoulders visible;
                  face the camera, keep both eyes open, and use even lighting
                  with a plain background. Avoid hats, sunglasses, shadows,
                  blur, and glare.
                </small>


                {visitor.passportPhotoChecking && (

                  <p style={{ color: '#b7791f' }}>
                    Checking face in passport photo...
                  </p>

                )}


                {visitor.passportPhotoVerified && (

                  <p style={{ color: 'green', fontWeight: 'bold' }}>
                    ✓ One face detected. Passport photo accepted.
                  </p>

                )}


                {visitor.passportPhoto && (

                  <img
                    src={URL.createObjectURL(visitor.passportPhoto)}
                    alt="Passport photo preview"
                    style={{
                      width: '110px',
                      height: '130px',
                      objectFit: 'cover',
                      display: 'block',
                      marginTop: '10px',
                      borderRadius: '6px'
                    }}
                  />

                )}

              </label>


              {/* LIVE CAMERA PHOTO */}

              <label>
                Live Camera Photograph *

                <CameraCapture
                  captured={Boolean(visitor.liveImage)}
                  passportPhoto={visitor.passportPhoto}
                  passportPhotoChecking={visitor.passportPhotoChecking}
                  passportPhotoVerified={visitor.passportPhotoVerified}
                  passportPhotoError={visitor.passportPhotoError}
                  idProof={visitor.idProof}
                  onCapture={(file, report) => {

                    updateVisitor(
                      index,
                      'liveImage',
                      file
                    );

                    updateVisitor(
                      index,
                      'liveImageVerified',
                      Boolean(file)
                    );

                    updateVisitor(index, 'faceMatchReport', report);

                  }}
                />

              </label>

              {(visitor.faceMatchChecking || visitor.faceMatchReport) && (
                <div className="face-review-notice">
                  <strong>
                    {visitor.faceMatchChecking
                      ? 'Comparing faces on this device...'
                      : 'Automated check is advisory — staff review is required.'}
                  </strong>

                  {visitor.faceMatchReport?.comparisons.map(comparison => {
                    const outcomeLabels = {
                      'within-threshold': 'Looks similar (advisory)',
                      'outside-threshold':
                        comparison.label === 'Passport photo and live photo'
                          ? 'Mismatch estimate — capture rejected'
                          : 'Difference flagged for staff review',
                      inconclusive: 'Inconclusive — review manually',
                      'manual-review': 'Staff review required'
                    };

                    return (
                      <p key={comparison.label}>
                        <strong>{comparison.label}:</strong>{' '}
                        {outcomeLabels[comparison.outcome] || 'Review required'}
                        {comparison.message ? ` — ${comparison.message}` : ''}
                      </p>
                    );
                  })}

                  <small>
                    Facial similarity is not proof of identity and does not
                    authenticate the ID document. Faces are analyzed in this
                    browser; temporary comparison descriptors are not uploaded
                    or saved. Original files are submitted for staff review.
                  </small>
                </div>
              )}


            </div>


            {/* INDIVIDUAL CONSENT */}

            <label className="check">

              <input
                type="checkbox"
                checked={visitor.consentGiven}
                onChange={e =>
                  updateVisitor(
                    index,
                    'consentGiven',
                    e.target.checked
                  )
                }
              />

              I consent to the collection and processing of
              my identity document and photographs for visitor
              verification and security purposes, including an
              on-device facial similarity estimate. I understand the
              estimate is advisory and requires staff review.

            </label>

          </div>

        ))}


        <button
          type="button"
          onClick={addVisitor}
          disabled={visitors.length >= 10}
        >
          + Add Another Visitor
        </button>


        <p className="muted">
          Total visitors added: {visitors.length} / 10
        </p>

          </>
        )}

        {step === 3 && (
          <section>
            <h3 className="section-title">C. Vehicle / Driver Details</h3>
            <p className="muted">
              Vehicle details are optional. If a vehicle is used, enter its
              number and the driver’s details.
            </p>

            <div className="grid">
              <label>
                Vehicle Type
                <select
                  value={form.vehicleType}
                  onChange={e => {
                    const vehicleType = e.target.value;
                    update('vehicleType', vehicleType);
                    if (!vehicleType) {
                      update('vehicleNumber', '');
                      update('driverName', '');
                      update('driverMobile', '');
                    }
                  }}
                >
                  <option value="">No vehicle</option>
                  <option value="CAR">Car</option>
                  <option value="BUS">Bus</option>
                  <option value="BIKE">Bike</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>

              {form.vehicleType && (
                <>
                  <label>
                    Vehicle Number *
                    <input
                      required
                      pattern="[A-Za-z0-9 -]{1,14}"
                      title="Use a valid Indian registration, e.g. WB02AB1234 or 22BH1234AA."
                      value={form.vehicleNumber}
                      onChange={e =>
                        update(
                          'vehicleNumber',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 14)
                        )
                      }
                    />
                    <small className="muted">Indian plate format, e.g. WB02AB1234 or 22BH1234AA</small>
                    {form.vehicleNumber && !isValidVehicleNumber(form.vehicleNumber) && (
                      <small className="error">This does not match a valid Indian registration format.</small>
                    )}
                  </label>
                  <label>
                    Driver Name *
                    <input
                      required
                      value={form.driverName}
                      onChange={e => update('driverName', e.target.value)}
                    />
                  </label>
                  <label>
                    Driver Mobile Number *
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      value={form.driverMobile}
                      onChange={e =>
                        update('driverMobile', e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <h3 className="section-title">D. Tools / Equipment</h3>
            <label>
              Equipment and materials being brought into the centre
              <textarea
                rows="4"
                maxLength="10000"
                placeholder="List laptops, tools, electronic equipment, serial numbers, or other materials."
                value={form.equipmentDetails}
                onChange={e => update('equipmentDetails', e.target.value)}
              />
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={form.securityDeclaration}
                onChange={e => update('securityDeclaration', e.target.checked)}
              />
              I declare that the vehicle and equipment details are accurate and
              agree to follow all C-DAC Kolkata security instructions.
            </label>
          </section>
        )}

        {step === 4 && (
          <section>
            <h3 className="section-title">E. Review and Submit</h3>
            <h4>Visit</h4>
            <p>Organization: {companies.find(company => String(company.id) === String(form.companyId))?.name}</p>
            <p>Department: {departments.find(department => String(department.id) === String(form.departmentId))?.name}</p>
            <p>Officer: {employees.find(employee => String(employee.id) === String(form.employeeId))?.name}</p>
            <p>Visit Date: {form.visitDate} at {form.visitTime}</p>
            <p>Duration: {Number(form.durationMinutes) / 60} hours</p>
            <p>Purpose: {form.purpose}</p>
            <p>Agency / Company: {form.agencyName || 'Not specified'}</p>
            <p>Vehicle: {form.vehicleType ? `${form.vehicleType} — ${form.vehicleNumber}; ${form.driverName}; ${form.driverMobile}` : 'None'}</p>
            <p>Equipment: {form.equipmentDetails || 'None'}</p>

            <h4>Visitors</h4>
            {visitors.map((visitor, index) => (
              <div key={index}>
                <strong>{index + 1}. {visitor.visitorName}</strong>
                <p>{visitor.visitorEmail} · {visitor.visitorMobile}</p>
                <p>ID type: {visitor.idProofType}; Aadhaar number is encrypted at rest.</p>
              </div>
            ))}
            <p className="muted">
              Aadhaar numbers are not shown here, included in emails, or placed
              in QR data. No government Aadhaar verification is performed.
            </p>
          </section>
        )}

        <div className="wizard-actions">
          {step > 1 && (
            <button type="button" onClick={() => setStep(step - 1)} disabled={busy}>
              Previous
            </button>
          )}
          <button type="submit" disabled={busy}>
            {busy
              ? 'Submitting Application...'
              : step === 4
                ? 'Submit Visitor Application'
                : 'Continue'}
          </button>
        </div>

      </form>


      {message && (
        <div className="notice">
          {message}
        </div>
      )}

    </section>

  );

}


// =====================================================
// TRACK APPLICATION
// =====================================================

function Track() {

  const [no, setNo] = useState('');
  const [email, setEmail] = useState('');

  const [result, setResult] = useState(null);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);


  async function go(e) {

    e.preventDefault();

    setError('');
    setResult(null);

    setBusy(true);

    try {

      const response = await fetch(

        `${API}/track?applicationNo=${encodeURIComponent(no)}&email=${encodeURIComponent(email)}`

      );

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          data.error || 'Unable to track application.'
        );

      }

      setResult(data);

    } catch (err) {

      setError(err.message);

    } finally {

      setBusy(false);

    }

  }


  return (

    <section className="panel">

      <h2>Track Application</h2>

      <p className="muted">
        Enter your application number and the registered email
        address of any visitor in the application.
      </p>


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
          Registered visitor email

          <input
            required
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </label>


        <button disabled={busy}>
          {busy ? 'Checking...' : 'Check Status'}
        </button>

      </form>


      {error && (
        <p className="error">{error}</p>
      )}


      {result && (

        <div className="notice">

          <h2>Application Details</h2>

          <h3>Status: {result.status}</h3>

          {result.status === 'REJECTED' && (
            <p>
              <b>Rejection reason:</b>{' '}
              {result.rejection_reason_label ||
                result.rejection_reason_code ||
                'Not specified'}
              {result.rejection_reason_text && (
                <>
                  <br />
                  <b>Remark:</b> {result.rejection_reason_text}
                </>
              )}
            </p>
          )}

          <p>
            <b>Application Number:</b> {result.application_no}
          </p>

          <p>
            <b>Total Visitors:</b> {result.totalVisitors}
          </p>

          <p>
            <b>Department:</b> {result.department_name}
          </p>

          <p>
            <b>Officer:</b> {result.officer_name}
          </p>

          <p>
            <b>Visit Date:</b>{' '}
            {result.visit_from && result.visit_to &&
            result.visit_from !== result.visit_to
              ? `${result.visit_from} to ${result.visit_to} (existing application)`
              : result.visit_date}
          </p>

          <p>
            <b>Meeting Time:</b> {result.visit_time}
          </p>

          <p>
            <b>Duration:</b> {Number(result.duration_minutes || 60) / 60} hours
          </p>

          <p>
            <b>Vehicle / Driver:</b>{' '}
            {result.vehicle_type
              ? `${result.vehicle_type} — ${result.vehicle_number}; ${result.driver_name}; ${result.driver_mobile}`
              : 'None'}
          </p>

          <p>
            <b>Equipment:</b> {result.equipment_details || 'None'}
          </p>

          <p>
            <b>Purpose:</b> {result.purpose}
          </p>


          <h3 className="section-title">
            Visitor List
          </h3>


          {(result.visitors || []).map((visitor, index) => (

            <div
              key={visitor.id || index}
              style={{
                border: '1px solid #d5dce5',
                padding: '15px',
                marginBottom: '12px',
                borderRadius: '8px'
              }}
            >

              <h3>
                Visitor {index + 1}: {visitor.visitor_name}
              </h3>

              <p>
                <b>Email:</b> {visitor.visitor_email}
              </p>

              <p>
                <b>Mobile:</b> {visitor.visitor_mobile}
              </p>

              <p>
                <b>Document verification:</b>{' '}
                {visitor.document_verification_status || 'PENDING'}
              </p>

              <p>
                <b>Entry time:</b>{' '}
                {visitor.entry_at || 'Not entered'}
              </p>

              <p>
                <b>Exit time:</b>{' '}
                {visitor.exit_at || 'Not exited'}
              </p>

              <p>
                <b>Visitor status:</b>{' '}

                {visitor.exit_at
                  ? 'Completed'
                  : visitor.entry_at
                    ? 'Inside C-DAC'
                    : result.status === 'APPROVED'
                      ? 'Approved - Not entered'
                      : result.status}

              </p>

            </div>

          ))}

        </div>

      )}

    </section>

  );

}


// =====================================================
// SECURITY QR SCANNER
// =====================================================

function Scan() {

  const [scan, setScan] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [scannerKey, setScannerKey] = useState(0);
  const processingRef = useRef(false);

  useEffect(() => {
    let active = true;
    const readerId = `security-qr-reader-${scannerKey}`;
    const scanner = new Html5QrcodeScanner(
      readerId,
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
        if (processingRef.current) return;
        processingRef.current = true;
        try {
          await scanner.clear();
          if (!active) return;

          const decodedUrl = new URL(decoded);
          const apiUrl = new URL(API, window.location.origin);
          const scanPathPrefix = `${apiUrl.pathname.replace(/\/$/, '')}/scan/`;
          const encodedToken = decodedUrl.pathname.startsWith(scanPathPrefix)
            ? decodedUrl.pathname.slice(scanPathPrefix.length)
            : '';

          if (
            decodedUrl.origin !== apiUrl.origin ||
            decodedUrl.search ||
            decodedUrl.hash ||
            !/^[a-f0-9]{64}$/i.test(encodedToken)
          ) {
            throw new Error('This QR code is not a valid C-DAC visitor pass.');
          }

          const token = decodeURIComponent(encodedToken);
          const response = await fetch(`${API}/scan/${encodeURIComponent(token)}`, {
            credentials: 'include'
          });
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'QR verification failed.');
          }

          if (!active) return;
          setScan({ ...data, token, scannedAt: new Date().toISOString() });
          setMessage('');
        } catch (error) {
          if (active) {
            setScan(null);
            setMessage(error.message);
            setScannerKey(key => key + 1);
          }
        } finally {
          processingRef.current = false;
        }
      },
      () => {}
    );

    return () => {
      active = false;
      scanner.clear().catch(() => {});
    };
  }, [scannerKey]);

  // CONFIRM ENTRY / EXIT
  async function confirm() {
    if (!scan || busy) return;
    setBusy(true);
    try {
      const response = await fetch(
        `${API}/scan/${encodeURIComponent(scan.token)}/confirm`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({})
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to confirm scan.');
      }
      setMessage(
        data.message || 'Scan completed successfully.'
      );
      setScan(null);
      setScannerKey(key => key + 1);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel narrow">
      <h2>Security QR Scanner</h2>
      <p className="muted">
        Allow camera access, then scan an individual visitor pass. The pass
        status, application ID, applicant, and scan time will appear below.
      </p>

      <div id={`security-qr-reader-${scannerKey}`}></div>

      {scan && (
        <div className="notice">
          <h3>Visitor Verification</h3>
          <p>
            <b>Applicant / Visitor:</b> {scan.visitorName || 'Not available'}
          </p>
          <p>
            <b>Application ID:</b> {scan.applicationNo}
          </p>
          <p>
            <b>Application record ID:</b> {scan.applicationId}
          </p>
          <p>
            <b>Scanned at:</b>{' '}
            {new Date(scan.scannedAt).toLocaleString()}
          </p>
          <p>
            <b>Application status:</b>{' '}
            <span className={`status-pill${scan.applicationStatus === 'REJECTED' ? ' expired' : ''}`}>
              {scan.applicationStatus}
            </span>
          </p>
          <p>
            <b>Visit date and time:</b> {scan.visitDate} at {scan.visitTime}
          </p>
          <p>
            <b>Mobile:</b> {scan.mobile || 'Not available'}
          </p>
          <p><b>Action:</b> {scan.action}</p>
          <p><b>Gate:</b> {scan.gateName}</p>
          <p><b>Authorized guard:</b> {scan.guardName}</p>
          <p><b>Pass validity:</b> {scan.validFrom} to {scan.validTo}</p>
          <p><b>Previous entry:</b> {scan.entryTime || 'Not recorded'}</p>
          <p><b>Previous exit:</b> {scan.exitTime || 'Not recorded'}</p>

          {scan.action === 'DONE' ? (
            <p>This visitor has already completed entry and exit.</p>
          ) : scan.applicationStatus !== 'APPROVED' ? (
            <p>This pass cannot be used because the application is not approved.</p>
          ) : (
            <button
              onClick={confirm}
              disabled={busy}
            >
              {busy ? 'Processing...' : `Confirm ${scan.action === 'IN' ? 'Entry' : 'Exit'}`}
            </button>
          )}
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setScan(null);
              setMessage('');
              setScannerKey(key => key + 1);
            }}
          >
            Scan another pass
          </button>
        </div>
      )}
      {message && <p className="notice" role="status">{message}</p>}
    </section>
  );
}


export default App;