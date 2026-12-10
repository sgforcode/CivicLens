import { useEffect, useRef, useState } from 'react';
import { api } from './service';
import { watchIssueUpdates } from './watchIssueUpdates';

export function useFilteredList(path, { scope, search, token, onFailure, live = false }) {
  const [request, setRequest] = useState({});
  const [revision, setRevision] = useState(0);
  const [aggregate, setAggregate] = useState(null);
  const snapshot = useRef(null);
  const failure = useRef(onFailure);
  const currentPath = useRef(path);
  const previousSearch = useRef(search);

  useEffect(() => { failure.current = onFailure; }, [onFailure]);
  useEffect(() => { currentPath.current = path; }, [path]);

  useEffect(() => {
    const controller = new AbortController();
    const cached = snapshot.current;
    const canReuseTotals = cached?.scope === scope && cached.token === token && !cached.invalidated;
    const endpoint = canReuseTotals ? path + '&includeTotals=false' : path;
    const delay = previousSearch.current === search ? 0 : 150;
    previousSearch.current = search;
    let loadingRequest = true;
    async function load(background) {
      try {
        const data = await api(background ? path : endpoint, { token, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (data.totals) {
          const next = { scope, token, totals: data.totals };
          snapshot.current = next;
          setAggregate(next);
        }
        setRequest(previous => {
          const sameLiveList = live && previous.path === path && previous.token === token;
          if ((background || sameLiveList) && previous.data) {
            const votes = new Map(previous.data.getAll.map(issue => [issue.id, issue.votes]));
            const getAll = data.getAll.map(issue => ({
              ...issue, votes: Math.max(issue.votes, votes.get(issue.id) ?? 0),
            }));
            return { path, token, revision, data: { ...data, getAll } };
          }
          return { path, token, revision, data };
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        const denied = error.status === 401 || error.status === 403;
        if (background && !denied) return;
        if (denied) {
          snapshot.current = null;
          setAggregate(null);
        }
        if (failure.current?.(error)) return;
        setRequest(previous => ({
          path, token, revision, error,
          data: !denied && previous.token === token ? previous.data : undefined,
        }));
      } finally {
        loadingRequest = false;
      }
    }
    const timer = window.setTimeout(() => load(false), delay);
    const stopWatching = live && watchIssueUpdates(() => {
      if (!loadingRequest) {
        loadingRequest = true;
        load(true);
      }
    });
    return () => {
      window.clearTimeout(timer);
      if (stopWatching) stopWatching();
      controller.abort();
    };
  }, [path, scope, search, token, revision, live]);

  const sameResource = request.token === token && request.path?.split('?')[0] === path.split('?')[0];
  const previous = sameResource ? request.data : undefined;
  const loading = request.path !== path || request.token !== token || request.revision !== revision;
  function refresh({ totals = false } = {}) {
    if (totals && snapshot.current) snapshot.current = { ...snapshot.current, invalidated: true };
    setRevision(value => value + 1);
  }

  return {
    loading,
    refreshingCurrent: loading && request.path === path && request.token === token,
    data: loading ? undefined : request.data,
    previous,
    categories: sameResource ? request.data?.categories : undefined,
    totals: aggregate?.scope === scope && aggregate.token === token ? aggregate.totals : undefined,
    error: loading ? undefined : request.error,
    refresh,
    refreshCurrent(options) {
      if (currentPath.current === path) refresh(options);
    },
    updateCurrent(update) {
      setRequest(current => current.path === path && current.token === token && current.data
        ? { ...current, data: update(current.data) } : current);
    },
  };
}
