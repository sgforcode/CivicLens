import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, useNotice, useSession } from './service';

const statuses = { open: 'Open', in_progress: 'In progress', closed: 'Closed' };
const emptyIssue = { title: '', description: '', category: '' };
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function validId(id) {
  return /^[1-9]\d*$/.test(id || '') && Number(id) <= 2147483647;
}

function message(error) {
  if (error.name === 'TimeoutError') return 'The request timed out. Check the latest issue state before trying again.';
  return error.status ? error.message : 'Could not reach CivicLens. Check your connection and try again.';
}

function length(value) {
  return Array.from(value).length;
}

function normalizeIssueField(field, value) {
  const trimmed = value.trim();
  return field === 'category' ? trimmed.toLowerCase() || null : trimmed;
}

function normalizedLength(field, value) {
  return length(normalizeIssueField(field, value) ?? '');
}

function Feedback({ children, error = false }) {
  return <p className={`feedback ${error ? 'feedback-error' : ''}`} role={error ? 'alert' : 'status'}>{children}</p>;
}

function Status({ value }) {
  return <span className={`issue-status status-${value}`}>{statuses[value] || value}</span>;
}

function PageHeading({ title, intro, children }) {
  return (
    <header className="page-heading">
      <div>
        <h1 className="page-title">{title}</h1>
        {intro && <p className="page-intro">{intro}</p>}
      </div>
      {children}
    </header>
  );
}

function Field({ label, name, error, hint, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={name}>{label}</label>
      {hint && <span className="field-hint" id={`${name}-hint`}>{hint}</span>}
      {children}
      {error && <span className="field-error" id={`${name}-error`}>{error}</span>}
    </div>
  );
}

function Vote({ issue, onVote }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const inFlight = useRef(false);

  async function vote() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    setAnnouncement('');
    try {
      const result = await api(`/issues/${issue.id}/vote`, { method: 'POST' });
      onVote(result.issue);
      setAnnouncement(`Vote recorded. ${number.format(result.issue.votes)} total votes.`);
    } catch (failure) {
      setError(message(failure));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="vote-control">
      <span className="vote-count" aria-label={`${issue.votes} ${issue.votes === 1 ? 'vote' : 'votes'}`}>{number.format(issue.votes)}</span>
      <button type="button" className="button button-secondary vote-button" onClick={vote} disabled={pending} aria-label={pending ? `Recording vote for ${issue.title}` : `Vote for ${issue.title}`}>
        <span aria-hidden="true">↑</span> {pending ? 'Voting…' : 'Vote'}
      </button>
      <span className="sr-only" role="status">{announcement}</span>
      {error && <Feedback error>{error}</Feedback>}
    </div>
  );
}

const iconPaths = {
  all: 'M2.5 4.5h4l1.5 2h5.5v6h-11z',
  open: 'M8 4.5v7m-3.5-3.5h7',
  in_progress: 'M5 3h6M5 13h6M5 3c0 3 1 3 3 5-2 2-3 2-3 5m6-10c0 3-1 3-3 5 2 2 3 2 3 5',
  closed: 'm4 8 2.5 2.5L12 5',
  category: 'M2.5 3h5L14 9.5 9.5 14 3 7.5zM5.5 5.5h.01',
};

function IssueIcon({ name }) {
  return <svg className="issue-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]} /></svg>;
}

function Category({ value }) {
  return <span className="issue-category"><IssueIcon name="category" /><span>{value || 'Uncategorized'}</span></span>;
}

function StatusFolders({ selected, counts, onChange }) {
  return (
    <div className="status-folders" role="group" aria-label="Filter issues by status">
      {[['', 'All issues'], ...Object.entries(statuses)].map(([value, label]) => (
        <button
          key={value}
          type="button"
          className="status-folder"
          data-status={value || 'all'}
          aria-pressed={selected === value}
          onClick={() => onChange(value)}
        >
          <svg className="folder-shoulder" viewBox="0 0 32 52" aria-hidden="true">
            <path d="M0 0C17 0 18 17 23 30C26 40 27 48 32 48V52H0Z" />
          </svg>
          <span className="folder-label"><IssueIcon name={value || 'all'} />{label}</span>
          {counts && <span className="folder-count" aria-label={`${counts[value]} issues`}>{number.format(counts[value])}</span>}
        </button>
      ))}
    </div>
  );
}

export function Browse({ mine = false }) {
  const { session } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || '';
  const status = searchParams.get('status') || '';
  const query = new URLSearchParams();
  if (category) query.set('category', category);
  if (status) query.set('status', status);
  const filter = query.toString();
  const filtered = Boolean(filter);
  const [request, setRequest] = useState({ filter: null });
  const [allIssues, setAllIssues] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!filtered || allIssues !== null) return undefined;
    const controller = new AbortController();
    api('/issues', { signal: controller.signal }).then(({ getAll }) => {
      if (!controller.signal.aborted) setAllIssues(getAll);
    }).catch(() => {});
    return () => controller.abort();
  }, [filtered, allIssues, retry]);

  useEffect(() => {
    const controller = new AbortController();
    api(filter ? `/issues?${filter}` : '/issues', { signal: controller.signal }).then(({ getAll }) => {
      if (controller.signal.aborted) return;
      if (!filter) setAllIssues(getAll);
      const issues = [...getAll].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
      setRequest({ filter, retry, issues });
    }).catch(error => {
      if (!controller.signal.aborted) setRequest({ filter, retry, error });
    });
    return () => controller.abort();
  }, [filter, retry]);

  function setFilter(field, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(field, value);
    else next.delete(field);
    setSearchParams(next);
  }

  function updateVote(updated) {
    setRequest(current => current.filter === filter && current.issues
      ? { ...current, issues: current.issues.map(issue => issue.id === updated.id ? { ...issue, votes: updated.votes } : issue) }
      : current);
  }

  const loading = request.filter !== filter || request.retry !== retry;
  const ownerId = mine ? session.id : null;
  const index = allIssues && issueIndex(allIssues, ownerId);
  const issues = mine ? request.issues?.filter(issue => issue.createdBy === ownerId) : request.issues;
  const browsePath = mine ? '/issues/mine' : '/issues';
  const knownCategories = index?.categories ?? [];
  const availableCategories = category && !knownCategories.includes(category) ? [...knownCategories, category] : knownCategories;

  return (
    <>
      <PageHeading title={mine ? 'My issues' : 'Community issues'} intro={mine ? 'Follow the reports you’ve submitted.' : 'Browse reports, follow their status, and vote on issues that matter to you.'}>
        <Link className="button action-link" to="/issues/new"><span aria-hidden="true">+</span>{session?.role === 'viewer' ? 'Sign in to report' : 'Report an issue'}</Link>
      </PageHeading>
      <div className="folder-register">
        <StatusFolders selected={status} counts={index?.counts} onChange={value => setFilter('status', value)} />
        <section className="folder-surface" aria-label="Issue results">
          <div className="filter-bar">
            <label className="sr-only" htmlFor="category-filter">Category</label>
            <span className="category-select">
              <select id="category-filter" value={category} onChange={event => setFilter('category', event.target.value)}>
                <option value="">All categories</option>
                {availableCategories.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </span>
            {filter && <button className="button button-secondary" type="button" onClick={() => setSearchParams({})}>Clear filters</button>}
          </div>
          {loading && <Feedback>Loading issues…</Feedback>}
          {!loading && request.error && (
            <div className="register-feedback">
              <Feedback error>{message(request.error)}</Feedback>
              <button className="button button-secondary" type="button" onClick={() => setRetry(value => value + 1)}>Retry</button>
            </div>
          )}
          {!loading && issues?.length === 0 && <Feedback>{filter ? 'No issues match these filters. Try clearing them.' : mine ? 'You haven’t reported any issues yet.' : 'No issues have been reported yet.'}</Feedback>}
          {!loading && issues?.length > 0 && (
            <>
              <p className="sr-only" role="status">{issues.length} {issues.length === 1 ? 'issue' : 'issues'} found.</p>
              <ul className="issue-register" role="list">
                {issues.map(issue => (
                  <li className="issue-row" key={issue.id}>
                    <div className="issue-summary">
                      <Link className="issue-title" to={`/issues/${issue.id}`} state={{ from: `${browsePath}${filter ? `?${filter}` : ''}` }}>{issue.title}</Link>
                      <Category value={issue.category} />
                    </div>
                    <div className="issue-card-footer">
                      <Status value={issue.status} />
                      <Vote issue={issue} onVote={updateVote} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function issueIndex(issues, ownerId) {
  const categories = new Set();
  const counts = { '': 0, open: 0, in_progress: 0, closed: 0 };
  for (const issue of issues) {
    if (ownerId !== null && issue.createdBy !== ownerId) continue;
    counts['']++;
    if (issue.category) categories.add(issue.category);
    if (Object.hasOwn(statuses, issue.status)) counts[issue.status]++;
  }
  return { counts, categories: [...categories].sort((a, b) => a.localeCompare(b)) };
}

function useIssue(id, savedIssue) {
  const [request, setRequest] = useState(() => savedIssue?.id === Number(id)
    ? { id, retry: 0, issue: savedIssue }
    : {});
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!validId(id)) return undefined;
    const controller = new AbortController();
    api(`/issues/${id}`, { signal: controller.signal }).then(({ issue }) => {
      if (!controller.signal.aborted) setRequest({ id, retry, issue });
    }).catch(error => {
      if (!controller.signal.aborted) setRequest({ id, retry, error });
    });
    return () => controller.abort();
  }, [id, retry]);
  if (!validId(id)) return { missing: true };
  return {
    ...(request.id === id && request.retry === retry ? request : { loading: true }),
    reload: () => setRetry(value => value + 1),
    update: issue => setRequest(current => current.id === id ? { ...current, issue } : current),
  };
}

function IssueUnavailable({ result }) {
  if (result.missing || result.error?.status === 404) return <NotFound issue />;
  if (result.loading) return <Feedback>Loading issue…</Feedback>;
  return (
    <>
      <Feedback error>{message(result.error)}</Feedback>
      <button className="button button-secondary" type="button" onClick={result.reload}>Retry</button>
    </>
  );
}

function useProtectedFailure() {
  const { session, signOut } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  return error => {
    if (error.status !== 401) return false;
    if (signOut(session?.token)) {
      navigate('/sign-in', { replace: true, state: { from: location.pathname, expired: true } });
    }
    return true;
  };
}

export function Detail() {
  const { id } = useParams();
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const setNotice = useNotice();
  const protectedFailure = useProtectedFailure();
  const result = useIssue(id, location.state?.savedIssue);
  const dialog = useRef(null);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { issue } = result;
  const editable = issue && session && session.id === issue.createdBy && ['editor', 'admin'].includes(session.role);
  const from = location.state?.from;
  const back = typeof from === 'string' && /^\/issues(?:\/mine)?(?:\?|$)/.test(from) ? from : '/issues';

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      await api(`/issues/${id}`, { method: 'DELETE', token: session.token });
      setNotice('Issue deleted.');
      navigate(back, { replace: true });
    } catch (failure) {
      if (!protectedFailure(failure)) setError(message(failure));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="content-narrow">
      <Link className="back-link" to={back}>← Back to issues</Link>
      {!issue ? <IssueUnavailable result={result} /> : (
        <>
          <PageHeading title={issue.title} />
          <div className="detail-meta"><Status value={issue.status} /><Category value={issue.category} /><span>Reported {date.format(new Date(issue.createdAt))}</span></div>
          <p className="detail-description">{issue.description}</p>
          <Vote issue={issue} onVote={result.update} />
          {editable && (
            <div className="detail-actions">
              <Link className="button button-secondary" to={`/issues/${id}/edit`} state={{ from: back }}>Edit issue</Link>
              <button className="button delete-action" type="button" onClick={() => { setError(''); dialog.current.showModal(); }}>Delete issue</button>
              <dialog ref={dialog} className="confirmation-dialog" aria-labelledby="delete-issue-title" onCancel={event => { if (pending) event.preventDefault(); }}>
                <h2 id="delete-issue-title">Delete this issue?</h2>
                <p>“{issue.title}” and its votes will be permanently removed.</p>
                {error && <Feedback error>{error}</Feedback>}
                <div className="form-actions">
                  <button className="button button-secondary" type="button" autoFocus disabled={pending} onClick={() => dialog.current.close()}>Cancel</button>
                  <button className="button destructive" type="button" disabled={pending} onClick={remove}>{pending ? 'Deleting…' : 'Delete issue'}</button>
                </div>
              </dialog>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function describe(name, hint, error) {
  return [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(' ') || undefined;
}

function formError(form, errors) {
  const first = Object.keys(errors)[0];
  if (first) form.elements.namedItem(first)?.focus();
}

export function AuthForm({ mode = 'sign-in' }) {
  const register = mode === 'register';
  return <AccountFields key={mode} register={register} />;
}

function AccountFields({ register }) {
  const { signIn } = useSession();
  const setNotice = useNotice();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || location.state?.returnTo;
  const returnTo = typeof from === 'string' && /^\/issues(?:\/|\?|$)/.test(from) && !from.includes('\\') ? from : '/issues';
  const [fullname, setFullname] = useState('');
  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors = {};
    if (register && (!fullname.trim() || length(fullname.trim()) > 100)) nextErrors.fullname = 'Enter a name of up to 100 characters.';
    if (email.length > 100 || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    else if (register && (password.length < 8 || new TextEncoder().encode(password).length > 72)) nextErrors.password = 'Use at least 8 characters and no more than 72 bytes.';
    setErrors(nextErrors);
    setFailure('');
    if (Object.keys(nextErrors).length) {
      formError(event.currentTarget, nextErrors);
      return;
    }
    inFlight.current = true;
    setPending(true);
    try {
      const body = register ? { fullname, email, password } : { email, password };
      const result = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body });
      if (register) {
        setNotice('Account created. Sign in to report issues.');
        navigate('/sign-in', { replace: true, state: { from: returnTo, email: email.trim() } });
      } else {
        signIn(result);
        navigate(returnTo, { replace: true });
      }
    } catch (error) {
      setFailure(message(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="content-narrow">
      <PageHeading title={register ? 'Create an account' : 'Sign in'} intro={register ? 'Create an account to report community issues.' : 'Sign in to report issues and manage your reports.'} />
      {location.state?.expired && <Feedback>Your session ended. Sign in to continue.</Feedback>}
      {failure && <Feedback error>{failure}</Feedback>}
      <form className="form-stack" noValidate onSubmit={submit}>
        {register && (
          <Field label="Full name" name="fullname" error={errors.fullname}>
            <input id="fullname" name="fullname" autoComplete="name" value={fullname} onChange={event => setFullname(event.target.value)} required aria-invalid={Boolean(errors.fullname)} aria-describedby={describe('fullname', false, errors.fullname)} />
          </Field>
        )}
        <Field label="Email address" name="email" error={errors.email}>
          <input id="email" name="email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required aria-invalid={Boolean(errors.email)} aria-describedby={describe('email', false, errors.email)} />
        </Field>
        <Field label="Password" name="password" hint={register ? 'Use at least 8 characters.' : undefined} error={errors.password}>
          <input id="password" name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} required aria-invalid={Boolean(errors.password)} aria-describedby={describe('password', register, errors.password)} />
        </Field>
        <div className="form-actions">
          <button className="button" type="submit" disabled={pending}>{pending ? (register ? 'Creating account…' : 'Signing in…') : (register ? 'Create account' : 'Sign in')}</button>
          <Link to={register ? '/sign-in' : '/register'} state={{ from: returnTo }}>{register ? 'Already have an account? Sign in' : 'Create an account'}</Link>
        </div>
      </form>
    </div>
  );
}

export function IssueForm({ mode }) {
  const { id } = useParams();
  const editing = mode === 'edit' || Boolean(id);
  const result = useIssue(editing ? id : undefined);
  const { session } = useSession();

  if (editing && !result.issue) return (
    <div className="content-narrow">
      <Link className="back-link" to="/issues">← Back to issues</Link>
      <IssueUnavailable result={result} />
    </div>
  );

  if (!session || !['editor', 'admin'].includes(session.role) || (editing && session.id !== result.issue.createdBy)) {
    return (
      <div className="content-narrow">
        <PageHeading title="This action is unavailable" />
        <Feedback error>{editing ? 'Only the person who reported this issue can edit it.' : 'Sign in as an editor to report an issue.'}</Feedback>
        <Link className="back-link" to={editing ? `/issues/${id}` : '/sign-in'}>{editing ? 'View issue' : 'Sign in'}</Link>
      </div>
    );
  }

  return <IssueFields key={id || 'new'} issue={result.issue} />;
}

function IssueFields({ issue }) {
  const { session } = useSession();
  const setNotice = useNotice();
  const navigate = useNavigate();
  const location = useLocation();
  const protectedFailure = useProtectedFailure();
  const [values, setValues] = useState(issue
    ? { title: issue.title, description: issue.description, category: issue.category ?? '' }
    : emptyIssue);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const fields = [
    { name: 'title', label: 'Title', limit: 50, required: true },
    { name: 'description', label: 'Description', limit: 100, required: true },
    { name: 'category', label: 'Category', limit: 255, required: false },
  ];

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors = {};
    for (const { name, label, required, limit } of fields) {
      const characters = normalizedLength(name, values[name]);
      if ((required && !characters) || characters > limit || values[name].includes('\0')) nextErrors[name] = `${label} must be ${required ? '1 to ' : 'at most '}${limit} characters.`;
    }
    setErrors(nextErrors);
    setFailure('');
    if (Object.keys(nextErrors).length) {
      formError(event.currentTarget, nextErrors);
      return;
    }
    inFlight.current = true;
    setPending(true);
    try {
      const body = Object.fromEntries(fields.map(({ name }) => [name, normalizeIssueField(name, values[name])]));
      const result = await api(issue ? `/issues/${issue.id}` : '/issues', {
        method: issue ? 'PUT' : 'POST',
        body,
        token: session.token,
      });
      const saved = issue ? result.foundIssue : result.newIssue;
      if (issue && (saved?.id !== issue.id || Object.entries(body).some(([field, value]) => saved[field] !== value))) {
        setFailure('The server did not return your saved changes. Your edits are still here.');
        return;
      }
      setNotice(issue ? 'Changes saved.' : 'Issue reported.');
      navigate(`/issues/${saved.id}`, {
        replace: true,
        state: { savedIssue: saved, from: location.state?.from },
      });
    } catch (error) {
      if (!protectedFailure(error)) setFailure(message(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const back = issue ? `/issues/${issue.id}` : '/issues';
  return (
    <div className="content-narrow">
      <Link className="back-link" to={back}>{issue ? '← Back to issue' : '← Back to issues'}</Link>
      <PageHeading title={issue ? 'Edit issue' : 'Report an issue'} intro={issue ? 'Update the title, description, or category.' : 'Describe what needs attention. Your report will be public.'} />
      {failure && <Feedback error>{failure}</Feedback>}
      <form className="form-stack" noValidate onSubmit={submit}>
        {fields.map(({ name, label, limit, required }) => {
          const Input = name === 'description' ? 'textarea' : 'input';
          const hint = `${number.format(normalizedLength(name, values[name]))} / ${number.format(limit)} characters`;
          return (
            <Field key={name} label={required ? label : `${label} (optional)`} name={name} hint={hint} error={errors[name]}>
              <Input id={name} name={name} required={required} readOnly={pending} rows={name === 'description' ? 4 : undefined} value={values[name]} onChange={event => setValues(current => ({ ...current, [name]: event.target.value }))} aria-invalid={Boolean(errors[name])} aria-describedby={describe(name, true, errors[name])} />
            </Field>
          );
        })}
        <div className="form-actions">
          <button className="button" type="submit" disabled={pending}>{pending ? 'Saving…' : (issue ? 'Save changes' : 'Report issue')}</button>
          <Link to={back}>Cancel</Link>
        </div>
      </form>
    </div>
  );
}

export function NotFound({ issue = false }) {
  return (
    <div className="content-narrow">
      <PageHeading title={issue ? 'Issue not found' : 'Page not found'} intro={issue ? 'This report may have been removed.' : 'Check the address or return to the issue list.'} />
      <Link className="button button-secondary" to="/issues">Browse issues</Link>
    </div>
  );
}
