import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import './draft-navigation.css';

const DraftNavigationContext = createContext(null);

export function DraftNavigationProvider({ children }) {
  const dirty = useRef(false);
  const dialog = useRef(null);
  const [action, setAction] = useState(null);
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) => {
    const expired = historyAction === 'REPLACE' && nextLocation.pathname === '/sign-in' && nextLocation.state?.expired;
    return dirty.current && !expired && (currentLocation.pathname !== nextLocation.pathname
      || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash);
  });
  const blocked = blocker.state === 'blocked';
  const open = blocked || Boolean(action);

  useEffect(() => {
    const element = dialog.current;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  function stay() {
    if (blocked) blocker.reset();
    setAction(null);
  }

  function discard() {
    dirty.current = false;
    setAction(null);
    if (blocked) blocker.proceed();
    else action?.();
  }

  function confirmAction(callback) {
    if (dirty.current) setAction(() => callback);
    else callback();
  }

  return (
    <DraftNavigationContext.Provider value={{ dirty, confirmAction }}>
      {children}
      <dialog className="draft-dialog" ref={dialog} aria-labelledby="draft-title" aria-describedby="draft-description"
        onCancel={event => { event.preventDefault(); stay(); }}>
        <p className="eyebrow">Please confirm</p>
        <h2 id="draft-title">Discard unsaved changes?</h2>
        <p id="draft-description">Leave this page and lose your changes, or stay and continue editing.</p>
        <div className="form-actions">
          <button className="button button-secondary" type="button" onClick={stay} autoFocus>Stay and edit</button>
          <button className="button destructive" type="button" onClick={discard}>Discard changes</button>
        </div>
      </dialog>
    </DraftNavigationContext.Provider>
  );
}

export function useDraftNavigation() {
  return useContext(DraftNavigationContext);
}

export function useUnsavedChanges(hasChanges) {
  const { dirty } = useDraftNavigation();
  useLayoutEffect(() => {
    dirty.current = hasChanges;
    if (!hasChanges) return undefined;
    function warn(event) {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      dirty.current = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, hasChanges]);
  return () => { dirty.current = false; };
}
