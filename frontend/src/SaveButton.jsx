export function SaveButton({ children, saving, blocked = false }) {
  return (
    <button className="button" type="submit" disabled={saving || blocked} aria-busy={saving || undefined}>
      {saving && <span className="save-spinner" aria-hidden="true" />}
      {saving ? 'Saving…' : children}
    </button>
  );
}
