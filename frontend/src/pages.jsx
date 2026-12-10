import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, useNotice, useSession } from './service';
import { useUnsavedChanges } from './useUnsavedChanges';
import { issueDisplayId } from './issueDisplay';
import { IssueCategorySelect } from './IssueCategorySelect';
import { countCharacters, issueTextLimits, IssueTextInput } from './IssueTextInput';
import { MetricCards } from './MetricCards';
import { useFilteredList } from './useFilteredList';
import { SaveButton } from './SaveButton';
import { watchIssueUpdates } from './watchIssueUpdates';

const statuses = { open: 'Open', in_progress: 'In progress', closed: 'Closed' };
const emptyIssue = { title: '', description: '', category: '' };
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
const closedVoteMessage = 'Voting is closed for resolved issues.';

function validId(id) {
  return /^[1-9]\d*$/.test(id || '') && Number(id) <= 2147483647;
}

function message(error) {
  if (error.name === 'TimeoutError') return 'The request timed out. Check the latest issue state before trying again.';
  return error.status ? error.message : 'Could not reach CivicLens. Check your connection and try again.';
}

function normalizeIssueField(field, value) {
  const trimmed = value.trim();
  return field === 'category' ? trimmed.toLowerCase() || null : trimmed;
}

function normalizedLength(field, value) {
  return countCharacters(normalizeIssueField(field, value) ?? '');
}

function Feedback({ children, error = false }) {
  return <p className={`feedback ${error ? 'feedback-error' : ''}`} role={error ? 'alert' : 'status'}>{children}</p>;
}

function Status({ value }) {
  return <span className={`issue-status status-${value}`}>{statuses[value] || value}</span>;
}

function PageHeading({ title, intro, eyebrow, children }) {
  return (
    <header className="page-heading">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      {children ? (
        <div className="page-title-row">
          <h1 className="page-title">{title}</h1>
          {children}
        </div>
      ) : <h1 className="page-title">{title}</h1>}
      {intro && <p className="page-intro">{intro}</p>}
    </header>
  );
}

function Field({ label, name, error, hint, hintBelow = false, children }) {
  const hintText = hint && <span className="field-hint" id={`${name}-hint`}>{hint}</span>;
  return (
    <div className="field">
      <label className="field-label" htmlFor={name}>{label}</label>
      {!hintBelow && hintText}
      {children}
      {hintBelow && hintText}
      {error && <span className="field-error" id={`${name}-error`}>{error}</span>}
    </div>
  );
}

function VoteCount({ value }) {
  const count = useRef(null);
  const previous = useRef(value);

  useLayoutEffect(() => {
    const increased = value > previous.current;
    previous.current = value;
    if (!increased || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animation = count.current.animate(
      [{ transform: 'translateY(0.25em)', opacity: 0.45 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 240, easing: 'ease-out' },
    );
    return () => animation.cancel();
  }, [value]);

  return <span className="vote-number" ref={count}>{number.format(value)}</span>;
}

function Vote({ issue, onVote, compact = false }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const inFlight = useRef(false);
  const tooltipId = useId();
  const closed = issue.status === 'closed';
  const label = compact ? 'Vote' : 'Vote for this issue';

  async function vote() {
    if (closed || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    setAnnouncement('');
    try {
      const result = await api(`/issues/${issue.id}/vote`, { method: 'POST' });
      onVote(result.issue);
      setAnnouncement(`Vote recorded. ${number.format(result.issue.votes)} total votes.`);
    } catch (failure) {
      if (failure.status === 409) {
        onVote({ id: issue.id, status: 'closed', votes: issue.votes });
        setAnnouncement(closedVoteMessage);
      } else {
        setError(message(failure));
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className={compact ? "vote-control vote-compact" : "vote-control"}>
      <span className="vote-button-wrap" tabIndex={closed ? 0 : undefined} aria-describedby={closed ? tooltipId : undefined}>
        <button type="button" className="button button-secondary vote-button" onClick={vote} disabled={closed} aria-disabled={pending || undefined} aria-busy={pending || undefined} data-closed={closed || undefined} aria-label={`${label}: ${issue.title}, ${number.format(issue.votes)} votes`}>
          {compact && <strong aria-hidden="true">↑ <VoteCount value={issue.votes} /></strong>}
          {!compact && <span aria-hidden="true">↑</span>} {label}
        </button>
        {closed && <span className="vote-tooltip" id={tooltipId} role="tooltip">{closedVoteMessage}</span>}
      </span>
      <span className="sr-only" role="status">{announcement}</span>
      {error && <Feedback error>{error}</Feedback>}
    </div>
  );
}

function Category({ value }) {
  return <span>{!value || value === 'uncategorized' ? 'Uncategorized' : value}</span>;
}

function IssueMetrics({ mine, selected, counts, onChange }) {
  const items = [['all', mine ? 'Issues reported' : 'All issues'], ...Object.entries(statuses)];
  return <MetricCards className="issue-metrics" label="Filter by issue status"
    items={items.map(([key, label]) => ({ key, label }))} totals={counts} selected={selected} onChange={onChange} />;
}

function CommunityGuide() {
  return (
    <aside className="community-guide" aria-label="Community guidance">
      <section className="guide-panel community-guide-panel">
        <h2>A little action.<br />A lasting difference.</h2>
        <ol>
          <li><h3>Spot an issue</h3><p>Something broken, unsafe, or in need of care? Start here.</p></li>
          <li><h3>Make it visible</h3><p>Create an account to report it. Anyone can browse and vote.</p></li>
          <li><h3>Follow the progress</h3><p>Track updates as admins move reports toward resolution.</p></li>
        </ol>
      </section>
      <section className="emergency-guidance"><h3>An immediate danger?</h3><p>CivicLens is not an emergency service. For urgent danger, contact local emergency services.</p></section>
    </aside>
  );
}

const sorts = { newest: 'Newest first', oldest: 'Oldest first', most_voted: 'Most votes' };
const pageSize = 5;

export function Browse({ mine = false }) {
  const { session } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || '';
  const requestedStatus = searchParams.get('status');
  const status = Object.hasOwn(statuses, requestedStatus) ? requestedStatus : '';
  const search = searchParams.get('search') || '';
  const requestedSort = searchParams.get('sort');
  const sort = Object.hasOwn(sorts, requestedSort) ? requestedSort : 'newest';
  const requestedPage = searchParams.get('page');
  const page = validId(requestedPage) ? Number(requestedPage) : 1;
  const term = Array.from(search.trim().replaceAll('\0', '')).slice(0, 100).join('');
  const query = new URLSearchParams({ page, limit: pageSize, sort });
  if (mine) query.set('scope', 'mine');
  if (category.trim()) query.set('category', Array.from(category.replaceAll('\0', '')).slice(0, 255).join(''));
  if (status) query.set('status', status);
  if (term) query.set('search', term);
  const path = `/issues?${query}`;
  const token = mine ? session?.token : undefined;
  const protectedFailure = useProtectedFailure();
  const scope = new URLSearchParams({ category: query.get('category') || '', search: term, mine }).toString();
  const request = useFilteredList(path, { scope, search: term, token, onFailure: token ? protectedFailure : undefined, live: true });
  const { loading, data, error } = request;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  useEffect(() => {
    if (!data || page <= pageCount) return;
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (pageCount === 1) next.delete('page');
      else next.set('page', pageCount);
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [data, page, pageCount, setSearchParams]);

  function setFilter(field, value, replace = false) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(field, value);
    else next.delete(field);
    if (field !== 'page') next.delete('page');
    setSearchParams(next, { replace, preventScrollReset: true });
  }

  function updateVote(updated) {
    request.updateCurrent(current => ({
      ...current,
      getAll: current.getAll.map(issue => issue.id === updated.id
        ? { ...issue, status: updated.status === 'closed' ? 'closed' : issue.status, votes: Math.max(issue.votes, updated.votes) }
        : issue),
    }));
    if (sort === 'most_voted') request.refreshCurrent({ totals: false });
  }

  const counts = request.totals;
  const shown = data ?? (loading ? request.previous : undefined);
  const visible = shown?.getAll ?? [];
  const shownPage = shown?.page ?? page;
  const shownPageCount = Math.ceil((shown?.total ?? 0) / pageSize);
  const browsePath = (mine ? '/issues/mine' : '/issues') + (searchParams.size ? '?' + searchParams.toString() : '');
  const filtered = Boolean(category || status || term || sort !== 'newest');
  const categories = shown?.categories ?? request.categories ?? [];

  return (
    <>
      <PageHeading
        eyebrow={mine ? 'Your contribution' : 'Your neighborhood, in focus'}
        title={mine ? 'My issues' : 'Small reports. Better places.'}
      >
        <Link className="button action-link" to="/issues/new"><span aria-hidden="true">+</span>{session?.role === 'viewer' ? 'Sign in to report' : 'Report an issue'}</Link>
      </PageHeading>
      <IssueMetrics mine={mine} selected={status} counts={counts} onChange={value => setFilter('status', value)} />
      <div className={mine ? 'community-layout owner-layout' : 'community-layout'}>
        <section className="issue-feed" aria-labelledby="community-results">
          <div className="filter-bar">
            <label className="sr-only" htmlFor="issue-search">Search issues</label>
            <input id="issue-search" type="search" maxLength={100} value={search} placeholder="Search by title or description" onChange={event => setFilter('search', event.target.value, true)} />
            <select aria-label="Category" value={category} onChange={event => setFilter('category', event.target.value)}>
              <option value="">All categories</option>
              {category && !categories.includes(category) && <option value={category}>{category}</option>}
              {categories.map(value => <option key={value} value={value}>{value === 'uncategorized' ? 'Uncategorized' : value}</option>)}
            </select>
            <select aria-label="Sort issues" value={Object.hasOwn(sorts, sort) ? sort : 'newest'} onChange={event => setFilter('sort', event.target.value === 'newest' ? '' : event.target.value)}>
              {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="results-heading"><h2 id="community-results">{mine ? 'Your reports' : 'Community issues'}</h2><p role="status">{loading ? (shown ? 'Updating issues…' : 'Loading issues…') : data ? `Showing ${visible.length} of ${data.total}` : ''}</p></div>
          {error && (
            <div className="register-feedback">
              <Feedback error>{message(error)}</Feedback>
              <button className="button button-secondary" type="button" onClick={() => request.refresh()}>Retry</button>
            </div>
          )}
          {data?.total === 0 && <Feedback>{filtered ? 'No issues match these filters.' : mine ? 'You haven’t reported any issues yet.' : 'No issues have been reported yet.'}</Feedback>}
          {Boolean(visible.length) && (
            <ul className="issue-register" role="list" inert={(loading && !request.refreshingCurrent) || undefined} aria-busy={loading || undefined}>
              {visible.map(issue => (
                <li className="issue-row" key={issue.id}>
                  <div className="issue-summary">
                    <Link className="issue-title" to={`/issues/${issue.id}`} state={{ from: browsePath }}>{issue.title}</Link>
                    <p>{issue.description}</p>
                    <p className="issue-metadata">{issueDisplayId(issue.id)} · <Category value={issue.category} /> · {date.format(new Date(issue.createdAt))}{mine && ` · ${number.format(issue.votes)} votes`}</p>
                  </div>
                  <div className="issue-card-footer">
                    <Status value={issue.status} />
                    {mine ? <>
                      <Link className="button button-light" to={`/issues/${issue.id}`} state={{ from: browsePath }} aria-label={`View ${issue.title}`}>View</Link>
                      <Link className="button button-secondary issue-row-edit" to={`/issues/${issue.id}/edit`} state={{ from: browsePath }} aria-label={`Edit ${issue.title}`}>Edit</Link>
                      <Link className="button delete-action" to={`/issues/${issue.id}/delete`} state={{ from: browsePath }} aria-label={`Delete ${issue.title}`}>Delete</Link>
                    </> : <Vote issue={issue} onVote={updateVote} compact />}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {shown && (
            <div className="results-footer">
              <p>{mine ? 'Only you and admins can edit or delete these reports. Status updates are managed by admins.' : `${number.format(shown.total)} ${shown.total === 1 ? 'report' : 'reports'} from your community`}</p>
              {filtered && <button className="button button-secondary" type="button" onClick={() => setSearchParams({}, { preventScrollReset: true })}>Clear filters</button>}
              {shownPageCount > 1 && <nav aria-label="Issue pages" inert={loading || undefined}>
                {[...new Set([1, shownPage - 1, shownPage, shownPage + 1, shownPageCount].filter(value => value >= 1 && value <= shownPageCount))].map(value => (
                  <button className={value === shownPage ? 'button' : 'button button-secondary'} type="button" key={value} aria-label={`Page ${value}`} aria-current={value === shownPage ? 'page' : undefined} onClick={() => setFilter('page', value === 1 ? '' : String(value))}>{value}</button>
                ))}
              </nav>}
            </div>
          )}
        </section>
        {!mine && <CommunityGuide />}
      </div>
    </>
  );
}

function useIssue(id, live = false) {
  const { session, signOut } = useSession();
  const token = session?.token;
  const [request, setRequest] = useState({});
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!validId(id)) return undefined;
    const controller = new AbortController();
    let loading = false;
    async function load(background = false) {
      if (loading) return;
      loading = true;
      try {
        const { issue, activity } = await api(`/issues/${id}`, { signal: controller.signal, token });
        if (controller.signal.aborted) return;
        setRequest(current => ({
          id, retry, token, activity,
          issue: background && current.issue
            ? { ...issue, votes: Math.max(current.issue.votes, issue.votes) } : issue,
        }));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.status === 401 && token) {
          signOut(token);
          return;
        }
        if (!background || error.status === 404) setRequest({ id, retry, token, error });
      } finally {
        loading = false;
      }
    }
    load();
    const stopWatching = live && watchIssueUpdates(() => load(true));
    return () => {
      if (stopWatching) stopWatching();
      controller.abort();
    };
  }, [id, retry, token, signOut, live]);
  if (!validId(id)) return { missing: true };
  return {
    ...(request.id === id && request.retry === retry && request.token === token ? request : { loading: true }),
    reload: () => setRetry(value => value + 1),
    update: issue => setRequest(current => current.id === id && current.token === token && current.issue
      ? { ...current, issue: { ...current.issue, status: issue.status === 'closed' ? 'closed' : current.issue.status, votes: Math.max(current.issue.votes, issue.votes) } }
      : current),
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
  const showNotice = useNotice();
  const navigate = useNavigate();
  const location = useLocation();
  return error => {
    if (error.status !== 401) return false;
    if (signOut(session?.token)) {
      showNotice('Your session ended. Sign in to continue.', 'warning', { afterSignOut: true });
      navigate('/sign-in', { replace: true, state: { from: location.pathname + location.search, expired: true } });
    }
    return true;
  };
}

function IssueActivity({ entries, id }) {
  return (
    <section className="detail-panel" aria-labelledby="issue-activity-title">
      <h2 id="issue-activity-title">Latest activity</h2>
      <ol className="issue-activity">
        {entries.map(entry => {
          const label = { created: 'Report created', details_updated: 'Details updated', status_changed: 'Status changed' }[entry.type];
          const summary = entry.type === 'created' ? `${issueDisplayId(id)} was reported`
            : entry.type === 'status_changed' ? `${statuses[entry.fromStatus]} → ${statuses[entry.toStatus]}`
            : 'Report details were updated';
          return (
            <li key={entry.id ?? 'creation'}>
              <strong>{label}</strong>
              <p className="support-text">{summary} · <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time></p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Detail({ confirming = false }) {
  const { id } = useParams();
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const setNotice = useNotice();
  const protectedFailure = useProtectedFailure();
  const result = useIssue(id, !confirming);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { issue } = result;
  const editable = issue?.isOwner && session && ['editor', 'admin'].includes(session.role);
  const from = location.state?.from;
  const back = typeof from === 'string' && /^\/issues(?:\/mine)?(?:\?|$)/.test(from) ? from : '/issues';
  const reportedOn = issue && date.format(new Date(issue.createdAt));

  async function remove() {
    if (inFlight.current || !editable) return;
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

  if (!issue) return <IssueUnavailable result={result} />;
  if (confirming) {
    if (!editable) return <><Feedback error>Only the person who reported this issue can delete it here.</Feedback><Link className="back-link" to={`/issues/${id}`}>View issue</Link></>;
    return (
      <section className="issue-confirmation">
        <PageHeading eyebrow="Please confirm" title="Delete this issue?" intro="Your report will be permanently removed from CivicLens. This action cannot be undone." />
        <div className="confirmation-summary">
          <h2>{issue.title}</h2><p>{issue.description}</p>
          <p className="confirmation-meta">{issueDisplayId(issue.id)} · {statuses[issue.status]} · <Category value={issue.category} /> · {number.format(issue.votes)} votes</p>
          <p className="confirmation-meta">Reported by you · {reportedOn}</p>
        </div>
        <div className="confirmation-tip"><h3>Need to correct a detail instead?</h3><p><Link to={`/issues/${id}/edit`} state={{ from: back }}>Edit your report</Link> to keep it in the community feed.</p></div>
        {error && <Feedback error>{error}</Feedback>}
        <div className="form-actions">
          <button className="button button-secondary" type="button" disabled={pending} onClick={() => navigate(`/issues/${id}`, { replace: true, state: { from: back } })}>Keep issue</button>
          <button className="button destructive" type="button" disabled={pending} onClick={remove}>{pending ? 'Deleting…' : 'Yes, delete issue'}</button>
        </div>
      </section>
    );
  }

  return (
    <>
      <PageHeading eyebrow={`Report ${issueDisplayId(issue.id)}`} title={issue.title} />
      <div className="detail-meta"><Status value={issue.status} /><span>Reported by {editable ? 'you' : 'a resident'} · Last updated {date.format(new Date(issue.updatedAt))}</span></div>
      <div className="detail-columns">
        <div className="detail-stack">
          <section className="detail-panel">
            <h2>What needs attention</h2>
            <p className="detail-description">{issue.description}</p>
            <dl className="issue-facts"><div><dt>Category</dt><dd><Category value={issue.category} /></dd></div><div><dt>Date reported</dt><dd>{reportedOn}</dd></div></dl>
          </section>
          <section className="detail-panel">
            <h2>From report to resolution</h2>
            <ol className="status-journey">
              {Object.entries(statuses).map(([status, label], index) => <li key={status} aria-current={issue.status === status ? 'step' : undefined}><strong>{String(index + 1).padStart(2, '0')} {label}</strong><span>{['Report received', 'Work is underway', 'Issue resolved'][index]}</span></li>)}
            </ol>
            <p className="support-text">Only admins can update the status of a report.</p>
          </section>
          <IssueActivity id={issue.id} entries={result.activity?.length ? result.activity : [{ type: 'created', createdAt: issue.createdAt }]} />
        </div>
        <aside className="detail-stack" aria-label="Issue actions">
          <section className="detail-panel vote-panel">
            <h2 className="eyebrow">Community support</h2>
            <strong className="support-total"><VoteCount value={issue.votes} /> {issue.votes === 1 ? 'vote' : 'votes'}</strong>
            {issue.status !== 'closed' && <p>Does this affect you too? Add your vote to help make it visible.</p>}
            <Vote issue={issue} onVote={result.update} />
          </section>
          {editable && <section className="detail-panel owner-actions">
            <h2>Your report</h2><p>You can update the details or delete this issue. Its status is managed by an admin.</p>
            <Link className="button" to={`/issues/${id}/edit`} state={{ from: back }}>Edit issue</Link>
            <Link className="button delete-action" to={`/issues/${id}/delete`} state={{ from: back }}>Delete issue</Link>
          </section>}
        </aside>
      </div>
    </>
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

const registerPasswordHint = 'Use only letters A–Z and numbers 0–9.';

function registerPasswordError(password) {
  if (password.length < 8 || password.length > 72) return 'Use 8 to 72 characters.';
  if (/[^A-Za-z0-9]/.test(password)) return 'Your password contains unsupported characters.';
  return '';
}

function AccountFields({ register }) {
  const { signIn } = useSession();
  const setNotice = useNotice();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [fullname, setFullname] = useState('');
  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [registerSubmitted, setRegisterSubmitted] = useState(false);
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const passwordError = register
    ? registerSubmitted && registerPasswordError(password)
    : errors.password;

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors = {};
    if (register && (!fullname.trim() || countCharacters(fullname.trim()) > 100)) nextErrors.fullname = 'Enter a name of up to 100 characters.';
    if (email.length > 100 || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (register) {
      setRegisterSubmitted(true);
      const error = registerPasswordError(password);
      if (error) nextErrors.password = error;
    } else if (!password) {
      nextErrors.password = 'Enter your password.';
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
      const body = register ? { fullname, email, password } : { email, password };
      const result = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body });
      if (register) {
        setNotice('Account created. Sign in to report issues.');
        navigate('/sign-in', { replace: true, state: { email: email.trim() } });
      } else {
        setNotice(null);
        signIn(result);
        navigate(result.role === 'admin' ? '/admin/issues' : '/issues', { replace: true });
      }
    } catch (error) {
      setFailure(message(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className={register ? 'auth-layout auth-register' : 'auth-layout'}>
      <aside className="auth-invitation">
        <p className="eyebrow">Local voices. Shared progress.</p>
        <h2>Good neighborhoods start with people who care.</h2>
        <p>That includes you. Bring local issues into focus and help your community move forward.</p>
        <CommunityExample />
        <p>Report it. Support it. See it through.</p>
      </aside>
      <section className="auth-panel">
        <PageHeading eyebrow={register ? 'Join your community' : 'Welcome back'} title={register ? 'Create an account' : 'Sign in to CivicLens'} intro={register ? 'Make your first report and help create a better place to live.' : 'Sign in to report issues and manage your contributions.'} />
        {failure && <Feedback error>{failure}</Feedback>}
        <form className="form-stack" noValidate onSubmit={submit}>
          {register && (
            <Field label="Full name" name="fullname" error={errors.fullname}>
              <input id="fullname" name="fullname" placeholder="Your full name" autoComplete="name" value={fullname} onChange={event => setFullname(event.target.value)} required aria-invalid={Boolean(errors.fullname)} aria-describedby={describe('fullname', false, errors.fullname)} />
            </Field>
          )}
          <Field label="Email address" name="email" error={errors.email}>
            <input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required aria-invalid={Boolean(errors.email)} aria-describedby={describe('email', false, errors.email)} />
          </Field>
          <Field label="Password" name="password" hint={register ? registerPasswordHint : undefined} hintBelow={register} error={passwordError}>
            <div className="password-field">
              <input id="password" name="password" type={showPassword ? 'text' : 'password'} placeholder={register ? 'Create a password' : 'Enter your password'} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} required aria-invalid={Boolean(passwordError)} aria-describedby={describe('password', register, passwordError)} />
              <button type="button" aria-controls="password" aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</button>
            </div>
          </Field>
          <div className="form-actions">
            <button className="button" type="submit" disabled={pending}>{pending ? (register ? 'Creating account…' : 'Signing in…') : (register ? 'Create account' : 'Sign in')}</button>
            <Link to={register ? '/sign-in' : '/register'}>{register ? 'Already have an account? Sign in →' : 'New to CivicLens? Create an account →'}</Link>
          </div>
        </form>
        <section className="auth-guest"><h2>Just looking around?</h2><p>You can <Link to="/issues">browse community issues</Link> and vote without an account.</p></section>
      </section>
    </div>
  );
}

function CommunityExample() {
  const [example, setExample] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api('/issues', { signal: controller.signal }).then(({ getAll }) => {
      if (!controller.signal.aborted) setExample(getAll[0] || null);
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!example) return null;
  return (
    <section className="auth-example">
      <p className="eyebrow">In your community</p>
      <h3><Link to={`/issues/${example.id}`}>{example.title}</Link></h3>
      <p>{example.description}</p>
      <p>{statuses[example.status]} · <Category value={example.category} /> · {number.format(example.votes)} votes</p>
    </section>
  );
}

export function IssueForm({ mode }) {
  const { id } = useParams();
  const editing = mode === 'edit' || Boolean(id);
  const result = useIssue(editing ? id : undefined);
  const { session } = useSession();

  if (editing && !result.issue) return (
    <div className="content-narrow">
      <IssueUnavailable result={result} />
    </div>
  );

  if (!session || !['editor', 'admin'].includes(session.role) || (editing && !result.issue.isOwner)) {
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
  const [savedIssue, setSavedIssue] = useState(issue);
  const [values, setValues] = useState(issue
    ? { title: issue.title, description: issue.description, category: issue.category ?? '' }
    : emptyIssue);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const fields = [
    { name: 'title', label: 'Title', limit: issueTextLimits.title, required: true },
    { name: 'description', label: 'Description', limit: issueTextLimits.description, required: true },
    { name: 'category', label: 'Category', limit: 255, required: false },
  ];

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current || (issue && !dirty)) return;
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
      const body = Object.fromEntries(fields.filter(({ name }) => !issue || changed(name))
        .map(({ name }) => [name, name === 'category' ? values[name] || null : normalizeIssueField(name, values[name])]));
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
      if (issue) {
        setSavedIssue(saved);
        setValues({ title: saved.title, description: saved.description, category: saved.category ?? '' });
        setNotice('Changes saved.');
        window.scrollTo(0, 0);
      } else {
        setNotice('Issue reported.');
        allowNavigation();
        navigate(`/issues/${saved.id}`, {
          replace: true,
          state: { from: location.state?.from },
        });
      }
    } catch (error) {
      if (!protectedFailure(error)) setFailure(message(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const back = issue ? `/issues/${issue.id}` : '/issues';
  const changed = name => name === 'category'
    ? values[name] !== (savedIssue?.[name] ?? '')
    : normalizeIssueField(name, values[name]) !== normalizeIssueField(name, savedIssue?.[name] ?? '');
  const dirty = fields.some(({ name }) => changed(name));
  const allowNavigation = useUnsavedChanges(dirty);
  return (
    <>
      <PageHeading eyebrow={issue ? 'Make an update' : 'Make your neighborhood better'} title={issue ? 'Edit your issue' : 'Report an issue'} intro={issue ? 'Keep the details accurate so your community knows what needs attention.' : 'Tell your community what needs attention. Your report will be public.'} />
      <div className="report-layout">
        <form className="form-stack report-form" noValidate onSubmit={submit}>
          {failure && <Feedback error>{failure}</Feedback>}
          {fields.map(({ name, label, limit, required }) => {
            const hint = required ? `${number.format(countCharacters(values[name]))} / ${number.format(limit)}` : undefined;
            return (
              <Field key={name} label={required ? label : `${label} (optional)`} name={name} hint={hint} error={errors[name]}>
                {name === 'category' ? (
                  <IssueCategorySelect id={name} name={name} value={values[name]} original={issue?.category} disabled={pending}
                    onChange={event => setValues(current => ({ ...current, category: event.target.value }))}
                    aria-invalid={Boolean(errors[name])} aria-describedby={describe(name, false, errors[name])} />
                ) : (
                  <IssueTextInput id={name} name={name} placeholder={name === 'title' ? 'Give the issue a short, clear title' : 'Describe the issue and where to find it'} required={required} readOnly={pending} rows={name === 'description' ? 4 : undefined} value={values[name]} onValueChange={value => setValues(current => ({ ...current, [name]: value }))} aria-invalid={Boolean(errors[name])} aria-describedby={[describe(name, Boolean(hint), errors[name]), name === 'title' && 'title-guidance'].filter(Boolean).join(' ')} />
                )}
                {name === 'title' && <span className="field-hint title-guidance" id="title-guidance">Be specific: name the place and what is wrong.</span>}
              </Field>
            );
          })}
          <div className="form-actions">
            <SaveButton saving={pending} blocked={Boolean(issue) && !dirty}>{issue ? 'Save changes' : 'Report issue'}</SaveButton>
            <Link className="button button-secondary" to={back}>Cancel</Link>
            {issue && (
              <Link className="button button-secondary view-issue-action" to={back} state={{ from: location.state?.from }}>
                View issue <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
          <p className="form-privacy">No personal information, please. Report details are visible to everyone.</p>
        </form>
        <aside className="community-guide" aria-label="Reporting guidance">
          <section className="guide-panel">
            <h2>{issue ? 'A useful update makes a difference.' : 'A good report starts with the details.'}</h2>
            <ul>
              <li><h3>Be clear</h3><p>Describe what is broken or unsafe, and mention a nearby landmark.</p></li>
              <li><h3>Choose the closest category</h3><p>A category helps everyone find and follow relevant issues.</p></li>
              <li><h3>{issue ? 'Keep the same issue' : 'What happens next?'}</h3><p>{issue ? 'Update the existing details to keep the report useful.' : 'Your report starts as Open. An admin can update it to In progress or Closed.'}</p></li>
            </ul>
          </section>
          <section className="emergency-guidance">
            <h3>{issue ? <>Current status <Status value={issue.status} /></> : 'Not for emergencies'}</h3>
            <p>{issue ? 'Only admins can change status. Saving your edits keeps the current status.' : 'For immediate danger, contact local emergency services.'}</p>
          </section>
        </aside>
      </div>
    </>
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
