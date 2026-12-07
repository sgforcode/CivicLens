import { useDraftNavigation } from './useUnsavedChanges';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AdminAccountsRoute, AdminIssueRoute, AdminQueueRoute } from './AdminRoutes';
import { AuthForm, Browse, Detail, IssueForm, NotFound } from './pages';
import { NoticeContext, useSession } from './service';

function RequireEditor({ children }) {
  const location = useLocation();
  const { session, checking, restoreError, retrySession } = useSession();
  if (checking) return <p className="feedback" role="status">Checking your sign-in…</p>;
  if (restoreError && !session) return (
    <div className="feedback feedback-error">
      <p role="alert">We couldn’t verify your sign-in.</p>
      <button className="button button-secondary" onClick={retrySession}>Try again</button>
    </div>
  );
  if (!session) return <Navigate to="/sign-in" state={{ from: location.pathname + location.search }} replace />;
  if (!['editor', 'admin'].includes(session.role)) return (
    <div className="feedback">
      <h1>Sign in again to report an issue</h1>
      <p>Reporting is available once your account has signed in.</p>
      <Link to="/sign-in" state={{ from: location.pathname }}>Go to sign-in</Link>
    </div>
  );
  return children;
}

function RequireAdmin() {
  const location = useLocation();
  const { session, checking, restoreError, retrySession } = useSession();
  if (checking) return <p className="feedback" role="status">Checking your sign-in…</p>;
  if (restoreError && !session) return (
    <div className="feedback feedback-error">
      <p role="alert">We couldn’t verify your sign-in.</p>
      <button className="button button-secondary" onClick={retrySession}>Try again</button>
    </div>
  );
  if (!session) return <Navigate to="/sign-in" state={{ from: location.pathname + location.search }} replace />;
  if (session.role !== 'admin') return (
    <section className="feedback">
      <h1>Administrator access required</h1>
      <p>Sign in with an administrator account to open this workspace.</p>
      <Link to="/issues">Back to community</Link>
    </section>
  );
  return <Outlet />;
}

function AdminHeader({ fullname, onSignOut }) {
  return (
    <header className="site-header">
      <div className="frame header-layout admin-header-layout">
        <div className="admin-brand">
          <Link to="/admin/issues" className="wordmark">CivicLens</Link>
          <span className="admin-label">Admin</span>
        </div>
        <nav className="main-nav" aria-label="Administrator">
          <NavLink to="/admin/issues">Issues</NavLink>
          <NavLink to="/admin/users">Users</NavLink>
          <Link to="/issues">View community <span aria-hidden="true">↗</span></Link>
        </nav>
        <div className="header-account admin-header-account">
          <span>{fullname ? `${fullname} · Admin` : 'Admin'}</span>
          <button type="button" className="account-link" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </header>
  );
}

export default function App() {
  const [notice, setNotice] = useState(null);
  const { session, checking, signOut } = useSession();
  const noticeToken = session?.token ?? null;
  const currentNoticeToken = useRef(noticeToken);
  useLayoutEffect(() => {
    currentNoticeToken.current = noticeToken;
  }, [noticeToken]);

  function showNotice(message, tone = 'success', { afterSignOut = false } = {}) {
    if (currentNoticeToken.current !== noticeToken) return;
    setNotice(message ? { message, tone, token: afterSignOut ? null : noticeToken } : null);
  }
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const authPage = pathname === '/sign-in' || pathname === '/register';
  const adminPage = session?.role === 'admin' && /^\/admin(?:\/|$)/.test(pathname);
  const minePage = pathname === '/issues/mine' || /^\/issues\/\d+\/(edit|delete)$/.test(pathname) ||
    (typeof state?.from === 'string' && /^\/issues\/mine(?:\?|$)/.test(state.from));
  const main = useRef(null);
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current !== pathname) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previousPath.current = pathname;
  }, [pathname]);

  const { confirmAction } = useDraftNavigation();
  function handleSignOut() {
    confirmAction(() => {
      signOut();
      navigate('/issues');
      showNotice('You’re signed out.', 'success', { afterSignOut: true });
    });
  }

  return (
    <NoticeContext.Provider value={showNotice}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {adminPage ? <AdminHeader fullname={session.fullname} onSignOut={handleSignOut} /> : <header className="site-header">
        <div className="frame header-layout">
          <Link to="/issues" className="wordmark">CivicLens</Link>
          <nav aria-label="Primary" className="main-nav">
            <NavLink to="/issues" end>Community</NavLink>
            {session?.role === 'editor' && (
              <Link to="/issues/mine" aria-current={minePage ? 'page' : undefined}>My issues</Link>
            )}
            {session?.role === 'admin' && <Link to="/admin/issues">Admin workspace</Link>}
          </nav>
          <div className="header-account">
            {authPage ? <Link className="account-link" to="/issues">← Back to community</Link>
              : checking ? <span className="account-pending" role="status">Checking sign-in…</span>
              : session ? <>
                {session.fullname && <span className="header-account-name">{session.fullname}</span>}
                <button className="account-link" onClick={handleSignOut}>Sign out</button>
              </>
              : <>
                <Link className="account-link" to="/sign-in">Sign in</Link>
                <Link className="button header-register" to="/register">Create an account</Link>
              </>}
          </div>
        </div>
      </header>}
      <main id="main-content" ref={main} tabIndex={-1} className="frame main-content">
        <div className="site-notices" aria-live="polite">
          {notice && notice.token === noticeToken && (
            <div className={`notice notice-${notice.tone}`}>
              <span>{notice.message}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>Dismiss</button>
            </div>
          )}
        </div>
        <Routes>
          <Route path="/" element={<Navigate to="/issues" replace />} />
          <Route path="/issues" element={<Browse />} />
          <Route path="/issues/mine" element={<RequireEditor><Browse mine /></RequireEditor>} />
          <Route path="/issues/new" element={<RequireEditor><IssueForm /></RequireEditor>} />
          <Route path="/issues/:id" element={<Detail />} />
          <Route path="/issues/:id/edit" element={<RequireEditor><IssueForm mode="edit" /></RequireEditor>} />
          <Route path="/issues/:id/delete" element={<RequireEditor><Detail confirming /></RequireEditor>} />
          <Route path="/sign-in" element={<AuthForm key="login" />} />
          <Route path="/register" element={<AuthForm key="register" mode="register" />} />
          <Route path="/admin" element={<RequireAdmin />}>
            <Route index element={<Navigate to="issues" replace />} />
            <Route path="issues" element={<AdminQueueRoute />} />
            <Route path="issues/:id" element={<AdminIssueRoute />} />
            <Route path="issues/:id/delete" element={<AdminIssueRoute confirming />} />
            <Route path="users" element={<AdminAccountsRoute />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </NoticeContext.Provider>
  );
}
