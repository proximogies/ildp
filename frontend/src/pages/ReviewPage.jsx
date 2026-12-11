import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, Flag, GitCompare } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader, Field } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import AssessmentRecord from '../components/AssessmentRecord.jsx';

export default function ReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const instrument = useInstrument();
  const [a, setA] = useState(null);
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => api.get(`/assessments/${id}`).then(r => setA(r.data.data)).catch(e => setError(errorMessage(e))), [id]);
  useEffect(() => { load(); }, [load]);

  const decide = async kind => {
    if (kind === 'flag' && !comments.trim()) { setError('Enter comments explaining what the assignee must correct.'); return; }
    if (kind === 'approve' && !window.confirm('Approve this assessment? It will be locked, scored and diagnosed.')) return;
    setBusy(kind); setError('');
    try {
      await api.post(`/assessments/${id}/${kind}`, { comments });
      navigate(kind === 'approve' ? `/assessments/${id}/scorecard` : '/review');
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(''); }
  };

  if (error && !a) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!a || !instrument) return <Loader />;
  const canReview = a.permissions.review;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
      <PageHeader
        back={{ to: '/review', label: 'Review queue' }}
        eyebrow={`Review · ${a.round.title} · version ${a.version}`}
        title={a.association.name}
        subtitle={`Assigned to ${a.assignedTo ? `${a.assignedTo.firstName} ${a.assignedTo.lastName}` : '—'}${a.exceptionReason ? ` · Exception: ${a.exceptionReason}` : ''}`}
        actions={<><StatusBadge status={a.status} />{a.status === 'approved' && <Link className="btn-primary" to={`/assessments/${id}/scorecard`}>Scorecard</Link>}</>}
      />
      {canReview && (
        <Section title="Reviewer decision" className="mb-6" subtitle="Approve locks this version and generates scores, the scorecard and the Canvas diagnosis. Flag returns it to the assignee with your comments; the next submission becomes a new version.">
          <Alert className="mb-3">{error}</Alert>
          {a.validation.errors.length > 0 && <Alert kind="warning" className="mb-3">This submission has validation errors — flag it for correction.</Alert>}
          <Field label="Comments (required when flagging)"><textarea className="input" rows={3} value={comments} onChange={e => setComments(e.target.value)} /></Field>
          <div className="flex gap-2 mt-3">
            <button className="btn-primary" disabled={!!busy || a.validation.errors.length > 0} onClick={() => decide('approve')}><CheckCircle2 size={15} /> {busy === 'approve' ? 'Approving…' : 'Approve'}</button>
            <button className="btn-secondary text-orange-700" disabled={!!busy} onClick={() => decide('flag')}><Flag size={15} /> {busy === 'flag' ? 'Returning…' : 'Flag and return'}</button>
          </div>
        </Section>
      )}
      {!canReview && <Alert kind="info" className="mb-5">{a.status === 'submitted' ? 'Only reviewers and program managers can decide on this assessment.' : `This assessment is ${a.status}; there is nothing to review.`}</Alert>}
      {a.submissions.length >= 2 && <VersionChanges id={id} versions={a.submissions.map(x => x.version)} instrument={instrument} />}
      <AssessmentRecord a={a} instrument={instrument} />
    </div>
  );
}

const T1_LABELS = instrument => Object.fromEntries([
  ['associationName', 'Name of association'], ['associationType', 'Type of association'],
  ...[...instrument.table1.members, ...instrument.table1.pwd, ...instrument.table1.leaders].map(f => [f.key, f.label]),
  ['selectionMethod', 'Leadership selection method'], ['selectionMethodOther', 'Selection method (other)'], ['youthAgeMin', 'Youth age from'], ['youthAgeMax', 'Youth age to'],
]);
const show = v => (v === null || v === undefined || v === '' ? '—' : String(v));
const posText = p => `${p.sex || '—'}, ${p.age ?? '—'}${p.isPwd ? ', PWD' : ''}, role ${p.keyDecisionRole}`;

// Differences between two submitted versions (reviewer sees what the assignee changed after a flag).
export function diffSubmissions(prev, cur, instrument) {
  const labels = T1_LABELS(instrument);
  const t1 = Object.keys(labels).filter(k => show(prev[k]) !== show(cur[k])).map(k => ({ field: labels[k], from: show(prev[k]), to: show(cur[k]) }));
  const key = p => (p.title || '').trim().toLowerCase();
  const before = new Map(prev.positions.map(p => [key(p), p]));
  const after = new Map(cur.positions.map(p => [key(p), p]));
  const positions = [];
  for (const [k, p] of after) {
    const o = before.get(k);
    if (!o) positions.push({ title: p.title, from: 'not in register', to: posText(p) });
    else if (posText(o) !== posText(p) || (o.holderName || '') !== (p.holderName || '')) positions.push({ title: p.title, from: `${o.holderName ? `${o.holderName}: ` : ''}${posText(o)}`, to: `${p.holderName ? `${p.holderName}: ` : ''}${posText(p)}` });
  }
  for (const [k, o] of before) if (!after.has(k)) positions.push({ title: o.title, from: posText(o), to: 'removed' });
  const rb = Object.fromEntries(prev.responses.map(r => [r.indicatorNo, r]));
  const ra = Object.fromEntries(cur.responses.map(r => [r.indicatorNo, r]));
  const items = instrument.domains.flatMap(d => d.items).flatMap(i => {
    const o = rb[i.no] || {}; const n = ra[i.no] || {};
    const out = [];
    if (show(o.score) !== show(n.score)) out.push({ no: i.no, what: 'Score', from: show(o.score), to: show(n.score) });
    if ((o.observation || '') !== (n.observation || '')) out.push({ no: i.no, what: 'Observation', from: show(o.observation), to: show(n.observation) });
    const fo = (prev.evidence?.[i.no] || []).length; const fn = (cur.evidence?.[i.no] || []).length;
    if (fo !== fn) out.push({ no: i.no, what: 'Evidence files', from: String(fo), to: String(fn) });
    return out;
  });
  return { t1, positions, items, count: t1.length + positions.length + items.length };
}

function VersionChanges({ id, versions, instrument }) {
  const [latest, previous] = [versions[0], versions[1]];
  const [diff, setDiff] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([api.get(`/assessments/${id}/submissions/${previous}`), api.get(`/assessments/${id}/submissions/${latest}`)])
      .then(([p, c]) => setDiff(diffSubmissions(p.data.data.snapshot, c.data.data.snapshot, instrument)))
      .catch(e => setError(errorMessage(e)));
  }, [id, latest, previous, instrument]);
  const Table = ({ head, rows }) => (
    <table className="w-full text-sm mb-4">
      <thead className="text-left text-earth-600 border-b"><tr>{head.map(h => <th key={h} className="py-1.5 pr-3">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-earth-100 align-top">{r.map((c, j) => <td key={j} className={`py-1.5 pr-3 ${j === r.length - 2 ? 'text-red-700 line-through decoration-red-300' : ''} ${j === r.length - 1 ? 'text-green-800 font-medium' : ''}`}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
  return (
    <Section title={<span className="inline-flex items-center gap-2"><GitCompare size={18} /> Changes in version {latest} since version {previous}</span>} className="mb-6">
      <Alert>{error}</Alert>
      {!diff ? <p className="text-sm text-earth-600">Comparing…</p> : diff.count === 0 ? <p className="text-sm text-earth-600">No changes to Table 1, the register or the indicators.</p> : (
        <>
          {diff.t1.length > 0 && <><p className="font-semibold text-sm mb-1">Table 1</p><Table head={['Field', 'Before', 'After']} rows={diff.t1.map(x => [x.field, x.from, x.to])} /></>}
          {diff.positions.length > 0 && <><p className="font-semibold text-sm mb-1">Table 2 register</p><Table head={['Position', 'Before', 'After']} rows={diff.positions.map(x => [x.title, x.from, x.to])} /></>}
          {diff.items.length > 0 && <><p className="font-semibold text-sm mb-1">Tables 4A–4E</p><Table head={['Indicator', 'Change', 'Before', 'After']} rows={diff.items.map(x => [x.no, x.what, x.from, x.to])} /></>}
        </>
      )}
    </Section>
  );
}
