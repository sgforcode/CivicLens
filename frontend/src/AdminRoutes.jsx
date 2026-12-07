import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AdminIssueConfirmation, AdminIssueForm, AdminIssues, AdminUsers } from './Admin';
import { api, useNotice, useSession } from './service';
import { useFilteredList } from './useFilteredList';

const roles = ['viewer', 'editor', 'admin'];
const statuses = ['open', 'in_progress', 'closed'];
const sorts = ['newest', 'oldest', 'most_voted'];
const userSorts = ['name_asc', 'name_desc', 'newest', 'oldest'];
const validId = value => /^[1-9]\d*$/.test(value || '') && Number(value) <= 2147483647;

function failureMessage(error) {
  if (error.name === 'TimeoutError') return 'The request timed out. Check the latest information before trying again.';
  return error.status ? error.message : 'Could not reach CivicLens. Check your connection and try again.';
}

function useAdminSession() {
  const { session, signOut, retrySession } = useSession();
  const showNotice = useNotice();
  const location = useLocation();
  const navigate = useNavigate();

  function handleExpired(error) {
    if (error.status === 403) retrySession();
    if (error.status !== 401) return false;
    if (signOut(session.token)) {
      showNotice('Your session ended. Sign in to continue.', 'warning', { afterSignOut: true });
      navigate('/sign-in', {
        replace: true,
        state: { from: location.pathname + location.search, expired: true },
      });
    }
    return true;
  }

  return { session, handleExpired };
}

function useAdminRequest(path, session, handleExpired) {
  const [request, setRequest] = useState({});
  const [revision, setRevision] = useState(0);
  const expired = useRef(handleExpired);
  useEffect(() => { expired.current = handleExpired; }, [handleExpired]);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api(path, { token: session.token, signal: controller.signal }).then(data => {
        if (!controller.signal.aborted) setRequest({ path, revision, data });
      }).catch(error => {
        if (!controller.signal.aborted && !expired.current(error)) {
          setRequest(previous => ({ data: error.status === 403 ? undefined : previous.data, path, revision, error }));
        }
      });
    }, path.includes('?') ? 150 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [path, revision, session.token]);

  const loading = request.path !== path || request.revision !== revision;
  return {
    ...request,
    loading,
    error: !loading && request.error,
    refresh: () => setRevision(value => value + 1),
  };
}

function readListFilters(params, users) {
  const search = Array.from(params.get('search') || '').slice(0, 100).join('');
  const page = validId(params.get('page')) ? Number(params.get('page')) : 1;
  if (users) {
    const role = params.get('role');
    const sort = params.get('sort');
    return { page, search, role: roles.includes(role) ? role : '', sort: userSorts.includes(sort) ? sort : 'name_asc' };
  }
  const status = params.get('status');
  const sort = params.get('sort');
  const category = Array.from(params.get('category') || '').slice(0, 255).join('');
  return { page, search, status: statuses.includes(status) ? status : '', category, sort: sorts.includes(sort) ? sort : 'newest' };
}

function useAdminList(users = false) {
  const [params, setParams] = useSearchParams();
  const { session, handleExpired } = useAdminSession();
  const filters = readListFilters(params, users);
  const query = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) {
    if (field === 'page') continue;
    const normalized = (field === 'category' ? value : value.trim()).replaceAll('\0', '');
    if (normalized) query.set(field, normalized);
  }
  query.set('page', filters.page);
  query.set('limit', users ? 20 : 5);
  const scope = new URLSearchParams({ category: query.get('category') || '', search: query.get('search') || '', users }).toString();
  const request = useFilteredList(`/admin/${users ? 'users' : 'issues'}?${query}`, { scope, search: query.get('search'), token: session.token, onFailure: handleExpired });

  useEffect(() => {
    if (request.loading || request.error || !request.data) return;
    const maxPage = Math.max(1, Math.ceil(request.data.total / request.data.limit));
    if (filters.page <= maxPage) return;
    setParams(current => {
      const next = new URLSearchParams(current);
      if (maxPage === 1) next.delete('page');
      else next.set('page', maxPage);
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [filters.page, request.data, request.loading, request.error, setParams]);

  function setFilter(field, value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.delete('page');
      if (value && (field !== 'sort' || value !== (users ? 'name_asc' : 'newest'))) next.set(field, value);
      else next.delete(field);
      return next;
    }, { replace: field === 'search', preventScrollReset: true });
  }

  function setPage(page) {
    if (page === filters.page) return;
    setParams(current => {
      const next = new URLSearchParams(current);
      if (page === 1) next.delete('page');
      else next.set('page', page);
      return next;
    }, { preventScrollReset: true });
  }

  return { request, filters, setFilter, setPage, session, handleExpired };
}

export function AdminQueueRoute() {
  const { search } = useLocation();
  const { request, filters, setFilter, setPage } = useAdminList();
  return (
    <AdminIssues
      filters={filters}
      onFilter={setFilter}
      data={request.data}
      previous={request.previous}
      totals={request.totals}
      loading={request.loading}
      error={request.error ? failureMessage(request.error) : ''}
      onRetry={request.error?.status !== 403 ? request.refresh : undefined}
      onPage={setPage}
      search={search}
    />
  );
}

export function AdminAccountsRoute() {
  const { request, filters, setFilter, setPage, session, handleExpired } = useAdminList(true);
  const setNotice = useNotice();
  const [selection, setSelection] = useState(null);
  const [pending, setPending] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const inFlight = useRef(false);
  const forbidden = request.error?.status === 403;

  useEffect(() => {
    if (forbidden) setSelection(null);
  }, [forbidden]);

  function chooseAccount(account) {
    setSelection(account);
    setDeleteError('');
  }

  function cancel() {
    if (!selection || pending) return;
    const trigger = document.getElementById(`delete-account-${selection.id}`);
    setSelection(null);
    setDeleteError('');
    (trigger ?? document.getElementById('admin-user-results'))?.focus();
  }

  async function removeAccount() {
    if (inFlight.current || !selection) return;
    inFlight.current = true;
    setPending(true);
    setDeleteError('');
    try {
      await api(`/users/${selection.id}`, { method: 'DELETE', token: session.token });
      setNotice(`${selection.fullname}’s account was deleted. Their reports remain.`);
      setSelection(null);
      request.refresh({ totals: true });
      document.getElementById('admin-user-results')?.focus();
    } catch (error) {
      if (!handleExpired(error)) {
        setDeleteError(failureMessage(error));
        if (error.status === 403) {
          setSelection(null);
          setNotice('This account can no longer be deleted. The directory has been refreshed.', 'warning');
          request.refresh({ totals: true });
        }
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <AdminUsers
      filters={filters}
      onFilter={setFilter}
      data={request.data}
      previous={request.previous}
      totals={request.totals}
      loading={request.loading}
      error={request.error ? failureMessage(request.error) : ''}
      onRetry={request.error?.status !== 403 ? request.refresh : undefined}
      onPage={setPage}
      currentId={session.id}
      selection={forbidden ? null : selection}
      onSelect={chooseAccount}
      onCancel={cancel}
      onDelete={removeAccount}
      pending={pending}
      deleteError={deleteError}
    />
  );
}

export function AdminIssueRoute({ confirming = false }) {
  const { id } = useParams();
  return <AdminIssueRequest key={`${id}-${confirming}`} id={id} confirming={confirming} />;
}

function AdminIssueRequest({ id, confirming }) {
  const location = useLocation();
  const navigate = useNavigate();
  const setNotice = useNotice();
  const { session, handleExpired } = useAdminSession();
  const path = validId(id) ? `/admin/issues/${id}` : null;
  const request = useAdminRequest(path, session, handleExpired);
  const [saved, setSaved] = useState(null);
  const [action, setAction] = useState(null);
  const pending = action !== null;
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const queueLink = `/admin/issues${location.search}`;
  const editLink = `/admin/issues/${id}${location.search}`;
  const deleteLink = `/admin/issues/${id}/delete${location.search}`;
  const issue = saved ?? request.data?.issue;

  async function save(changes) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setAction('save');
    setError('');
    try {
      const { issue: updated } = await api(path, { method: 'PUT', token: session.token, body: changes });
      setSaved(updated);
      setNotice('Report changes saved.');
      return updated;
    } catch (failure) {
      if (!handleExpired(failure)) {
        setConflict(failure.status === 409);
        setError(failure.status === 409
          ? 'Another change was saved after you opened this report. Load the latest report to review it. Your draft will stay here.'
          : failureMessage(failure));
      }
      return null;
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  async function loadLatest() {
    if (inFlight.current) return;
    inFlight.current = true;
    setAction('refresh');
    try {
      const { issue: latest } = await api(path, { token: session.token });
      setSaved(latest);
      setConflict(false);
      setError('');
      return latest;
    } catch (failure) {
      if (!handleExpired(failure)) setError(failureMessage(failure));
      return null;
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  async function removeIssue() {
    if (inFlight.current) return;
    inFlight.current = true;
    setAction('delete');
    setError('');
    try {
      await api(`/issues/${id}`, { method: 'DELETE', token: session.token });
      setNotice('Issue deleted.');
      navigate(queueLink, { replace: true });
    } catch (failure) {
      if (!handleExpired(failure)) setError(failureMessage(failure));
    } finally {
      inFlight.current = false;
      setAction(null);
    }
  }

  if (!path || request.error || request.loading) {
    return (
      <div className="admin-page">
        <Link className="admin-back" to={queueLink}>← Back to all reports</Link>
        {!path || request.error?.status === 404 ? <h1>Issue not found</h1>
          : request.loading ? <p className="feedback" role="status">Loading report…</p>
          : <div className="register-feedback">
            <p className="feedback feedback-error" role="alert">{failureMessage(request.error)}</p>
            {request.error.status !== 403 && <button className="button button-secondary" type="button" onClick={request.refresh}>Try again</button>}
          </div>}
      </div>
    );
  }
  return confirming
    ? <AdminIssueConfirmation issue={issue} editLink={editLink} onDelete={removeIssue} pending={pending} error={error} />
    : <AdminIssueForm issue={issue} queueLink={queueLink} deleteLink={deleteLink} onSave={save} onLoadLatest={loadLatest} pending={pending} saving={action === 'save'} conflict={conflict} error={error} />;
}
