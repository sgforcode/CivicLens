export function watchIssueUpdates(refresh) {
  function refreshVisible() {
    if (document.visibilityState === 'visible') refresh();
  }

  const timer = window.setInterval(refreshVisible, 5000);
  document.addEventListener('visibilitychange', refreshVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', refreshVisible);
  };
}
