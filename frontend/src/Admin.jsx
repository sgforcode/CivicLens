import { useUnsavedChanges } from './useUnsavedChanges';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { issueDisplayId } from './issueDisplay';
import { IssueCategorySelect } from './IssueCategorySelect';
import { countCharacters, issueTextLimits, IssueTextInput } from './IssueTextInput';
import { MetricCards } from './MetricCards';
import { SaveButton } from './SaveButton';
import './admin.css';

const statusLabels = { open: 'Open', in_progress: 'In progress', closed: 'Closed' };
const roleLabels = { viewer: 'Viewer', editor: 'Editor', admin: 'Admin' };
const sortLabels = { newest: 'Newest first', oldest: 'Oldest first', most_voted: 'Most voted' };
const userSortLabels = { name_asc: 'Name A–Z', name_desc: 'Name Z–A', newest: 'Newest first', oldest: 'Oldest first' };
const statusNotes = { open: 'Report received', in_progress: 'Work is underway', closed: 'Issue resolved' };
const count = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function formatDate(value) {
  return date.format(new Date(value));
}

function reporterName(issue) {
  return issue.reporterName ?? 'Unavailable';
}

function AdminHeading({ label, title, children }) {
  return (
    <header className="admin-heading">
      <p className="eyebrow">{label}</p>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

function AdminFilters({ filters, onFilter, users, categories = [] }) {
  const searchLabel = users ? 'Search name or email' : 'Search reports or reporters';
  const categoryOptions = filters.category && !categories.includes(filters.category)
    ? [...categories, filters.category]
    : categories;
  return (
    <div className="filter-bar admin-filters">
      <label className="sr-only" htmlFor="admin-search">{searchLabel}</label>
      <input id="admin-search" type="search" placeholder={searchLabel} maxLength={100} value={filters.search} onChange={event => onFilter('search', event.target.value)} />
      {users ? (
        <Filter label="Sort accounts" name="sort" value={filters.sort} onFilter={onFilter}>
          {Object.entries(userSortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Filter>
      ) : (
        <>
          <Filter label="Report category" name="category" value={filters.category} onFilter={onFilter}>
            <option value="">All categories</option>
            {categoryOptions.map(value => <option key={value} value={value}>{value === 'uncategorized' ? 'Uncategorized' : value}</option>)}
          </Filter>
          <Filter label="Sort reports" name="sort" value={filters.sort} onFilter={onFilter}>
            {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Filter>
        </>
      )}
    </div>
  );
}

function Filter({ label, name, value, onFilter, children }) {
  return (
    <select aria-label={label} value={value} onChange={event => onFilter(name, event.target.value)}>
      {children}
    </select>
  );
}

function ListState({ error, onRetry, empty }) {
  if (error) return (
    <div className="register-feedback">
      <p className="feedback feedback-error" role="alert">{error}</p>
      {onRetry && <button className="button button-secondary" type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
  return empty ? <p className="feedback" role="status">{empty}</p> : null;
}

function AdminPages({ page, limit, total, onPage, label, loading }) {
  const lastPage = Math.ceil(total / limit);
  if (lastPage < 2) return null;
  const firstVisible = Math.max(1, Math.min(page - 1, lastPage - 2));
  const visible = Array.from({ length: Math.min(3, lastPage) }, (_, index) => firstVisible + index);

  return (
    <nav aria-label={label} inert={loading || undefined}>
      {firstVisible > 1 && <button className="button button-secondary" onClick={() => onPage(page - 1)} type="button" aria-label="Previous page">←</button>}
      {visible.map(value => (
        <button key={value} className={value === page ? 'button' : 'button button-secondary'} type="button" aria-current={value === page ? 'page' : undefined} aria-label={`Page ${value}`} onClick={() => onPage(value)}>
          {value}
        </button>
      ))}
      {visible.at(-1) < lastPage && <button className="button button-secondary" onClick={() => onPage(page + 1)} type="button" aria-label="Next page">→</button>}
    </nav>
  );
}

const issueMetrics = [
  { key: 'all', label: 'All issues', description: 'Across the community' },
  { key: 'open', label: 'Open', description: 'Ready for review' },
  { key: 'in_progress', label: 'In progress', description: 'Work is underway' },
  { key: 'closed', label: 'Closed', description: 'Resolved reports' },
];

function StatusBadge({ value }) {
  return <span className={`issue-status status-${value}`}>{statusLabels[value]}</span>;
}

export function AdminIssues({ filters, onFilter, data, previous, totals, loading, error, onRetry, onPage, search }) {
  const shown = data ?? (loading ? previous : undefined);
  return (
    <div className="admin-page">
      <AdminHeading label="Admin workspace / Issues" title="Keep your community moving.">
        Review reports, keep details accurate, and share progress with everyone.
      </AdminHeading>
      <MetricCards className="admin-metrics" label="Filter reports by status" items={issueMetrics} totals={totals} selected={filters.status} onChange={value => onFilter('status', value)} />
      <section className="issue-feed admin-issue-feed" aria-labelledby="admin-issue-results">
        <AdminFilters filters={filters} onFilter={onFilter} categories={(data ?? previous)?.categories} />
        <div className="results-heading">
          <h2 id="admin-issue-results">Community reports</h2>
          <p role="status">{loading ? (shown ? 'Updating reports…' : 'Loading reports…') : data ? `Showing ${count.format(data.issues.length)} of ${count.format(data.total)}` : ''}</p>
        </div>
        <ListState error={error} onRetry={onRetry} empty={data?.issues.length === 0 && 'No reports match these filters.'} />
        {!error && Boolean(shown?.issues.length) && (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-labelledby="admin-issue-results" inert={loading || undefined} aria-busy={loading || undefined}>
            <table className="admin-table admin-issues-table" aria-labelledby="admin-issue-results">
              <thead><tr><th scope="col">Issue</th><th scope="col">Reported by</th><th scope="col">Status</th><th scope="col">Votes</th><th scope="col">Action</th></tr></thead>
              <tbody>
                {shown.issues.map(issue => (
                  <tr key={issue.id}>
                    <th scope="row"><strong>{issue.title}</strong><small>{issueDisplayId(issue.id)} · {issue.category || 'Uncategorized'} · {formatDate(issue.createdAt)}</small></th>
                    <td>{reporterName(issue)}</td>
                    <td><StatusBadge value={issue.status} /></td>
                    <td>{count.format(issue.votes)}</td>
                    <td>
                      <Link className="button button-secondary admin-row-action" to={`/admin/issues/${issue.id}${search}`} aria-label={`Manage ${issue.title}`}>Manage <span aria-hidden="true">→</span></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="results-footer">
          <p>All reports can be edited or deleted by an admin.</p>
          {shown && <AdminPages {...shown} onPage={onPage} label="Report pages" loading={loading} />}
        </div>
      </section>
      <p className="support-text">Clear updates build trust. Status changes appear on the public issue page.</p>
    </div>
  );
}

function AccountConfirmation({ account, onCancel, onDelete, pending, error }) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [account.id]);

  return (
    <section className="admin-account-confirmation" aria-labelledby="account-confirmation-title">
      <p className="eyebrow">Confirm account deletion</p>
      <h2 id="account-confirmation-title" ref={heading} tabIndex={-1}>Delete {account.fullname}?</h2>
      <p>This permanently deletes the user account. They will no longer be able to sign in. Their published reports will remain.</p>
      <div className="admin-account-summary">
        <strong>{account.fullname}</strong>
        <small>{account.email}</small>
        <small>{roleLabels[account.role]} · {count.format(account.reportCount)} {account.reportCount === 1 ? 'report' : 'reports'}</small>
      </div>
      <p className="admin-permanent">This action cannot be undone.</p>
      {error && <p className="feedback feedback-error" role="alert">{error}</p>}
      <div className="admin-confirm-actions">
        <button className="button destructive" type="button" onClick={onDelete} disabled={pending}>{pending ? 'Deleting…' : 'Yes, delete user'}</button>
        <button className="button button-secondary" type="button" onClick={onCancel} disabled={pending}>Cancel</button>
      </div>
    </section>
  );
}

export function AdminUsers({ filters, onFilter, data, previous, totals, loading, error, onRetry, onPage, currentId, selection, onSelect, onCancel, onDelete, pending, deleteError }) {
  const shown = data ?? (loading ? previous : undefined);
  const metrics = [
    { key: 'all', label: 'Total accounts' },
    { key: 'editor', label: 'Editor' },
    { key: 'viewer', label: 'Viewer' },
    { key: 'admin', label: 'Admin' },
  ];

  return (
    <div className="admin-page">
      <AdminHeading label="Admin workspace / Users" title="People behind the progress.">
        View community accounts and manage access responsibly.
      </AdminHeading>
      <MetricCards className="admin-metrics" label="Filter accounts by role" items={metrics} totals={totals} selected={filters.role} onChange={value => onFilter('role', value)} />
      <div className={selection ? 'admin-user-layout admin-user-layout-confirming' : 'admin-user-layout'}>
        <section className="issue-feed" aria-labelledby="admin-user-results">
          <AdminFilters filters={filters} onFilter={onFilter} users />
          <div className="results-heading">
            <h2 id="admin-user-results" tabIndex={-1}>Community accounts</h2>
            <p role="status">{loading ? (shown ? 'Updating accounts…' : 'Loading accounts…') : data ? `${count.format(data.total)} ${data.total === 1 ? 'user' : 'users'}` : ''}</p>
          </div>
          <ListState error={error} onRetry={onRetry} empty={data?.users.length === 0 && 'No users match these filters.'} />
          {!error && Boolean(shown?.users.length) && (
            <div className="admin-table-scroll" tabIndex={0} role="region" aria-labelledby="admin-user-results" inert={loading || undefined} aria-busy={loading || undefined}>
              <table className="admin-table admin-users-table" aria-labelledby="admin-user-results">
                <thead><tr><th scope="col">User</th><th scope="col">Role</th><th scope="col">Reports</th><th scope="col">Action</th></tr></thead>
                <tbody>
                  {shown.users.map(account => {
                    const selected = selection?.id === account.id;
                    return (
                      <tr key={account.id} data-selected={selected || undefined}>
                        <th scope="row"><strong>{account.fullname}</strong><small>{account.email}</small></th>
                        <td data-role={account.role}>{roleLabels[account.role]}</td>
                        <td>{count.format(account.reportCount)}</td>
                        <td>
                          {account.id === currentId ? <small>Your account</small>
                            : account.role === 'admin' ? <small>Administrator</small>
                            : <button id={`delete-account-${account.id}`} className={`button admin-row-action ${selected ? 'destructive' : 'delete-action'}`} type="button" onClick={() => onSelect(account)} disabled={pending} aria-label={selected ? `${account.fullname} selected for deletion` : `Delete user ${account.fullname}`}>
                              {selected ? 'Selected' : 'Delete user'}
                            </button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="results-footer">
            <p>Only admins can access user management or delete accounts.</p>
            {shown && <AdminPages {...shown} onPage={onPage} label="Account pages" loading={loading} />}
          </div>
        </section>
        {selection && <AccountConfirmation account={selection} onCancel={onCancel} onDelete={onDelete} pending={pending} error={deleteError} />}
      </div>
    </div>
  );
}

function fieldsFromIssue(issue) {
  return { title: issue.title, description: issue.description, category: issue.category ?? '', status: issue.status };
}

function normalizeEdit(field, value) {
  return field === 'title' || field === 'description' ? value.trim() : value;
}

export function AdminIssueForm({ issue, queueLink, deleteLink, onSave, onLoadLatest, pending, saving, conflict, error }) {
  const [original, setOriginal] = useState(() => fieldsFromIssue(issue));
  const [values, setValues] = useState(original);
  const [invalid, setInvalid] = useState({});
  const [overlaps, setOverlaps] = useState([]);
  const edited = Object.keys(original).filter(field => normalizeEdit(field, values[field]) !== normalizeEdit(field, original[field]));
  const allowNavigation = useUnsavedChanges(edited.length > 0);
  const lengths = Object.fromEntries(Object.entries(values).map(([field, value]) => [field, countCharacters(value.trim())]));

  function update(field, value) {
    setValues(current => ({ ...current, [field]: value }));
    setInvalid(current => ({ ...current, [field]: undefined }));
  }

  async function reconcile() {
    const latest = await onLoadLatest();
    if (!latest) return;
    const nextOriginal = fieldsFromIssue(latest);
    setOverlaps(edited.filter(field => normalizeEdit(field, original[field]) !== normalizeEdit(field, nextOriginal[field])
      && normalizeEdit(field, values[field]) !== normalizeEdit(field, nextOriginal[field])));
    setValues({ ...nextOriginal, ...Object.fromEntries(edited.map(field => [field, values[field]])) });
    setOriginal(nextOriginal);
  }

  function useSavedValues() {
    setValues(current => ({ ...current, ...Object.fromEntries(overlaps.map(field => [field, original[field]])) }));
    setOverlaps([]);
  }

  async function submit(event) {
    event.preventDefault();
    if (pending || conflict || overlaps.length || !edited.length) return;
    const errors = {};
    if (!lengths.title || lengths.title > issueTextLimits.title || values.title.includes('\0')) errors.title = 'Enter a title of 1 to 50 characters.';
    if (!lengths.description || lengths.description > issueTextLimits.description || values.description.includes('\0')) errors.description = 'Enter a description of 1 to 100 characters.';
    if (lengths.category > 255 || values.category.includes('\0')) errors.category = 'Enter a category of at most 255 characters.';
    setInvalid(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      event.currentTarget.elements.namedItem(first)?.focus();
      return;
    }
    const normalized = {
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category || null,
      status: values.status,
    };
    const changes = Object.fromEntries(edited.map(field => [field, normalized[field]]));
    const updated = await onSave({ ...changes, expectedUpdatedAt: issue.updatedAt });
    if (updated) {
      const saved = fieldsFromIssue(updated);
      allowNavigation();
      setValues(saved);
      setOriginal(saved);
    }
  }

  return (
    <div className="admin-page">
      <Link className="admin-back" to={queueLink}>← Back to all reports</Link>
      <AdminHeading label={`Admin workspace / Report ${issueDisplayId(issue.id)}`} title="Manage issue">
        Update report details and keep the community informed about its progress.
      </AdminHeading>
      <div className="detail-columns">
        <form className="form-stack admin-issue-form" noValidate onSubmit={submit}>
          {[
            { name: 'title', label: 'Title', limit: issueTextLimits.title },
            { name: 'description', label: 'Description', limit: issueTextLimits.description },
            { name: 'category', label: 'Category (optional)' },
          ].map(({ name, label, limit }) => {
            const hintId = limit && `admin-${name}-count`;
            const errorId = invalid[name] && `admin-${name}-error`;
            return (
              <div className="field admin-field" key={name}>
                <label className="field-label" htmlFor={`admin-${name}`}>{label}</label>
                {limit && <span className="field-hint" id={hintId}>{countCharacters(values[name])} / {limit}</span>}
                {name === 'category' ? (
                  <IssueCategorySelect id={`admin-${name}`} name={name} value={values[name]} original={original.category} disabled={pending}
                    onChange={event => update(name, event.target.value)} aria-invalid={Boolean(errorId)} aria-describedby={errorId || undefined} />
                ) : (
                  <IssueTextInput id={`admin-${name}`} name={name} rows={name === 'description' ? 4 : undefined} value={values[name]} onValueChange={value => update(name, value)} required={Boolean(limit)} readOnly={pending} aria-invalid={Boolean(errorId)} aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined} />
                )}
                {errorId && <span id={errorId} className="field-error">{invalid[name]}</span>}
              </div>
            );
          })}
          <fieldset className="admin-status-field" disabled={pending}>
            <legend className="field-label">Status</legend>
            <p className="admin-saved-status">Current: {statusLabels[issue.status]}</p>
            <div className="admin-status-options">
              {Object.entries(statusLabels).map(([value, label]) => (
                <label className="admin-status-option selection-tone" key={value} data-tone={value}>
                  <span><input type="radio" name="status" value={value} checked={values.status === value} onChange={() => update('status', value)} /> {label}</span>
                  <small>{statusNotes[value]}</small>
                </label>
              ))}
            </div>
            {values.status !== issue.status && <p className="support-text" role="status">{statusLabels[values.status]} is selected. Save changes to publish the new status.</p>}
          </fieldset>
          {error && <p className="feedback feedback-error" role="alert">{error}</p>}
          {conflict && <button className="button button-secondary admin-reload" type="button" onClick={reconcile} disabled={pending}>Load latest report</button>}
          {Boolean(overlaps.length) && (
            <section className="feedback feedback-warning" aria-label="Conflicting fields">
              <p role="alert">Some saved fields changed while you were editing. Choose which values to keep.</p>
              <ul>
                {overlaps.map(field => <li key={field}><strong>{field}</strong> · Saved: {original[field] || 'None'} · Draft: {values[field] || 'None'}</li>)}
              </ul>
              <div className="form-actions">
                <button className="button button-secondary" type="button" onClick={useSavedValues}>Use saved values</button>
                <button className="button button-secondary" type="button" onClick={() => setOverlaps([])}>Keep my changes</button>
              </div>
            </section>
          )}
          <div className="form-actions">
            <SaveButton saving={saving} blocked={pending || conflict || Boolean(overlaps.length)}>Save changes</SaveButton>
            <Link className="button button-secondary" to={queueLink}>Cancel</Link>
          </div>
        </form>
        <div className="detail-stack">
          <aside className="detail-panel admin-overview">
            <h2>Report overview</h2>
            <dl>
              <div><dt>Reported by</dt><dd>{reporterName(issue)}</dd></div>
              <div><dt>Reported on</dt><dd>{formatDate(issue.createdAt)}</dd></div>
              <div><dt>Community support</dt><dd>{count.format(issue.votes)} {issue.votes === 1 ? 'vote' : 'votes'}</dd></div>
              <div><dt>Current status</dt><dd>{statusLabels[issue.status]}</dd></div>
            </dl>
            <Link className="button button-light" to={`/issues/${issue.id}`}>View public issue <span aria-hidden="true">↗</span></Link>
          </aside>
          <aside className="detail-panel admin-remove">
            <h2>Remove this report</h2>
            <p>Admins can delete any issue. Review it carefully before continuing.</p>
            <Link className="button delete-action" to={deleteLink}>Delete issue</Link>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function AdminIssueConfirmation({ issue, editLink, onDelete, pending, error }) {
  return (
    <section className="issue-confirmation" aria-labelledby="admin-issue-confirmation-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Please confirm</p>
          <h1 className="page-title" id="admin-issue-confirmation-title">Delete this issue?</h1>
          <p className="page-intro">This report and its votes will be permanently removed from CivicLens. This action cannot be undone.</p>
        </div>
      </div>
      <div className="confirmation-summary">
        <h2>{issue.title}</h2>
        <p>{issue.description}</p>
        <small>{issueDisplayId(issue.id)} · {statusLabels[issue.status]} · {issue.category || 'Uncategorized'} · {count.format(issue.votes)} {issue.votes === 1 ? 'vote' : 'votes'}</small>
        <small>Reported by {reporterName(issue)} · {formatDate(issue.createdAt)}</small>
      </div>
      <div className="confirmation-tip">
        <h3>Need to correct a detail instead?</h3>
        <p>Keep the issue and return to editing to preserve it in the community feed.</p>
      </div>
      {error && <p className="feedback feedback-error" role="alert">{error}</p>}
      <div className="form-actions">
        <Link className="button button-secondary" to={editLink}>Keep issue</Link>
        <button className="button destructive" type="button" onClick={onDelete} disabled={pending}>{pending ? 'Deleting…' : 'Yes, delete issue'}</button>
      </div>
    </section>
  );
}
