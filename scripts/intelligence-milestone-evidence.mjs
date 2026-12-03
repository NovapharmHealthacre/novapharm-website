// Offline evidence reconciliation. Never grants release or production authority.
const sha = /^[a-f0-9]{40}$/;
const protectedReleases = new Set([1467, 495]);
const validNumber = n => Number.isSafeInteger(n) && n > 0;
const validCount = n => Number.isSafeInteger(n) && n >= 0;
function inspect(row) {
  if (!row || row.state !== 'observed' || row.partial !== false ||
      !sha.test(row.head ?? '') || !sha.test(row.base ?? '') ||
      typeof row.draft !== 'boolean' || typeof row.baseRef !== 'string' || !row.baseRef ||
      ![row.total,row.passed,row.failed,row.running,row.other].every(validCount) ||
      row.total === 0 || row.total !== row.passed+row.failed+row.running+row.other) return 'unknown';
  if (row.failed > 0) return 'failed';
  if (row.running > 0 || row.other > 0) return 'incomplete';
  return row.passed === row.total ? 'registered-passed' : 'unknown';
}
export function reconcileMilestoneEvidence(milestones, snapshot) {
  if (!Array.isArray(milestones) || !Array.isArray(snapshot?.rows)) throw new TypeError('Invalid evidence input');
  const byNumber = new Map();
  for (const row of snapshot.rows) {
    if (!validNumber(row?.number) || byNumber.has(row.number)) throw new TypeError('Invalid or duplicate release evidence');
    byNumber.set(row.number, row);
  }
  const seen = new Set();
  return milestones.map(m => {
    if (typeof m?.id !== 'string' || !/^(?:CORE-\d{2}|AI-\d{2}|NPI-\d{3})$/.test(m.id) || seen.has(m.id) ||
        typeof m.title !== 'string' || !m.title.trim() || typeof m.state !== 'string' ||
        (m.relatedPrs !== undefined && (!Array.isArray(m.relatedPrs) || m.relatedPrs.some(n => !validNumber(n))))) throw new TypeError('Invalid or duplicate milestone');
    seen.add(m.id);
    const related = [...new Set(m.relatedPrs ?? [])];
    const releases = related.map(number => ({number, state: inspect(byNumber.get(number))}));
    const counts = Object.fromEntries(['unknown','failed','incomplete','registered-passed'].map(s => [s,releases.filter(r => r.state === s).length]));
    const protectedHold = related.some(n => protectedReleases.has(n));
    const evidenceState = protectedHold ? 'protected-review-required' : !related.length ? 'unmapped' : counts.failed ? 'failed-related-release' : counts.unknown ? 'unknown-related-evidence' : counts.incomplete ? 'incomplete-related-ci' : 'related-registered-ci-passed';
    return {id:m.id,title:m.title,sourceState:m.state,evidenceState,releases,counts,protectedHold,requiredChecksVerified:false,milestoneAccepted:false,productionAccepted:false};
  });
}
