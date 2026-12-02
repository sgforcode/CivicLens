import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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

export default function App() {
  const [notice, setNotice] = useState('');
  const { session, checking, signOut } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const main = useRef(null);
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current !== pathname) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previousPath.current = pathname;
  }, [pathname]);

  function handleSignOut() {
    signOut();
    navigate('/issues');
    setNotice('You’re signed out.');
  }

  return (
    <NoticeContext.Provider value={setNotice}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="frame header-layout">
          <Link to="/issues" className="wordmark">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            CivicLens
          </Link>
          {session?.role === 'editor' && (
            <nav aria-label="Issue views" className="main-nav">
              <NavLink to="/issues" end>All issues</NavLink>
              <NavLink to="/issues/mine" end>My issues</NavLink>
            </nav>
          )}
          <div className="header-account">
            {checking ? <span className="account-pending" role="status">Checking sign-in…</span> : session
              ? <button className="account-link" onClick={handleSignOut}>Sign out</button>
              : <Link className="account-link" to="/sign-in">Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} className="frame main-content">
        <div className="site-notices" aria-live="polite">
          {notice && <div className="notice"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
        </div>
        <Routes>
          <Route path="/" element={<Navigate to="/issues" replace />} />
          <Route path="/issues" element={<Browse />} />
          <Route path="/issues/mine" element={<RequireEditor><Browse mine /></RequireEditor>} />
          <Route path="/issues/new" element={<RequireEditor><IssueForm /></RequireEditor>} />
          <Route path="/issues/:id" element={<Detail />} />
          <Route path="/issues/:id/edit" element={<RequireEditor><IssueForm mode="edit" /></RequireEditor>} />
          <Route path="/sign-in" element={<AuthForm key="login" />} />
          <Route path="/register" element={<AuthForm key="register" mode="register" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="frame footer-layout">
          <span>CivicLens</span><p>Copyright © CivicLens 2026.</p>
        </div>
      </footer>
    </NoticeContext.Provider>
  );
}
