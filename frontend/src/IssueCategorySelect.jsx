import { useEffect, useState } from 'react';
import { api } from './service';

export function IssueCategorySelect({ id, value, original, disabled, onChange, ...inputProps }) {
  const [request, setRequest] = useState({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api('/issue-categories', { signal: controller.signal }).then(({ categories }) => {
      if (!controller.signal.aborted) setRequest({ attempt, categories });
    }).catch(() => {
      if (!controller.signal.aborted) setRequest({ attempt, failed: true });
    });
    return () => controller.abort();
  }, [attempt]);

  const loading = request.attempt !== attempt;
  const categories = request.categories ?? [];
  const legacy = original && !categories.includes(original);

  return (
    <>
      <select {...inputProps} id={id} value={value} disabled={disabled || loading || request.failed} onChange={onChange}>
        <option value="">{loading ? 'Loading categories…' : 'Choose a category'}</option>
        {categories.map(category => <option key={category} value={category}>{category === 'uncategorized' ? 'Uncategorized' : category}</option>)}
        {legacy && <option value={original}>{original} (current category)</option>}
      </select>
      {!loading && request.failed && (
        <div className="category-help">
          <span role="status">Categories could not be loaded.</span>
          <button className="button button-secondary" type="button" disabled={disabled} onClick={() => setAttempt(value => value + 1)}>Retry categories</button>
        </div>
      )}
    </>
  );
}
