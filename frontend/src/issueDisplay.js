export function issueDisplayId(id) {
  return `CL-${String(id).padStart(4, '0')}`;
}
