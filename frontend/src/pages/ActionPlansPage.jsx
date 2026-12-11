import { Fragment, useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Target, CheckCircle2, Pencil, Upload } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage, fullName } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Alert, Loader, Modal, Field, Empty } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const d = v => (v ? format(new Date(v), 'd MMM yyyy') : '—');

export default function ActionPlansPage() {
  const instrument = useInstrument();
  const { hasRole } = useAuth();
  const staff = hasRole('super_admin') || hasRole('program_manager');
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(null);
  const [editing, setEditing] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const filters = Object.fromEntries(['associationId', 'kind', 'status', 'module'].map(k => [k, params.get(k) || '']));

  const load = useCallback(() => {
    api.get('/action-plans', { params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) }).then(r => setList(r.data.data)).catch(e => setError(errorMessage(e)));
  }, [params]);
  useEffect(() => { load(); }, [load]);
  const setFilter = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p); };

  const approve = async p => {
    try { await api.post(`/action-plans/${p.id}/approve`); load(); } catch (e) { setError(errorMessage(e)); }
  };

  if (!list || !instrument) return <Loader />;
  const assocName = filters.associationId && list[0]?.association.name;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      <PageHeader
        back={filters.associationId ? { to: `/associations/${filters.associationId}`, label: assocName || 'Association' } : undefined}
        eyebrow="Improve"
        title="Inclusive Leadership Action Plans"
        subtitle="Every action stays linked to its originating LQoR indicator or diagnosis, Canvas module and round — or, for a new association, the Founding Blueprint. Changes are timestamped; completion requires evidence."
      />
      <Alert className="mb-4" onClose={() => setError('')}>{error}</Alert>
      <div className="flex flex-wrap gap-3 mb-4">
        <select className="input w-48" value={filters.kind} onChange={e => setFilter('kind', e.target.value)}><option value="">All plans</option><option value="improvement">Improvement (LQoR)</option><option value="founding">Founding (formation)</option></select>
        <select className="input w-44" value={filters.status} onChange={e => setFilter('status', e.target.value)}><option value="">All statuses</option>{['not_started', 'in_progress', 'blocked', 'completed'].map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select>
        <select className="input w-72" value={filters.module} onChange={e => setFilter('module', e.target.value)}><option value="">All Canvas modules</option>{instrument.modules.map(m => <option key={m.no} value={m.no}>{m.no}. {m.title}</option>)}</select>
        {filters.associationId && <button className="btn-secondary text-xs" onClick={() => setFilter('associationId', '')}>All associations</button>}
      </div>
      {list.length === 0 ? (
        <div className="card"><Empty icon={Target}>No actions yet. Actions are generated from the Canvas — from a selected intervention linked to a diagnosis, or from an approved Founding Blueprint.</Empty></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-earth-50 text-left text-earth-600"><tr><th className="p-3">Action</th><th>Association</th><th>Source → Module</th><th>Responsible</th><th>Due</th><th>Progress</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map(p => (
                <Fragment key={p.id}>
                  <tr className="border-t border-earth-100 align-top">
                    <td className="p-3"><button className="font-semibold text-left hover:text-growth-700" onClick={() => setExpanded(expanded === p.id ? null : p.id)}>{p.title}</button><p className="text-xs text-earth-500">Gap: {p.gap}</p></td>
                    <td className="py-3"><Link className="hover:underline" to={`/associations/${p.association.id}`}>{p.association.name}</Link><br /><StatusBadge status={p.kind} /></td>
                    <td className="py-3 text-xs pr-2">{p.diagnosis?.finding || p.sourceIndicator}<br /><span className="text-earth-500">Module {p.canvasModuleNo}: {instrument.modules.find(m => m.no === p.canvasModuleNo)?.title}{p.lqorAssessment && ` · ${p.lqorAssessment.round.title}`}</span></td>
                    <td className="py-3 text-xs">{p.responsiblePerson}{p.assignedTo && <><br /><span className="text-earth-500">{fullName(p.assignedTo)}</span></>}</td>
                    <td className={`py-3 text-xs ${p.overdue ? 'text-red-600 font-semibold' : ''}`}>{d(p.dueDate)}{p.overdue && <><br />Overdue</>}</td>
                    <td className="py-3 w-28"><div className="h-2 bg-earth-100 rounded-full overflow-hidden"><div className="h-full bg-growth-500" style={{ width: `${p.progressPercent}%` }} /></div><span className="text-xs">{p.progressPercent}%</span></td>
                    <td className="py-3"><StatusBadge status={p.overdue ? 'overdue' : p.status} />{p.approvedAt && <p className="text-xs text-green-700 mt-1">Approved</p>}</td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">
                      <button className="btn-secondary text-xs mr-1" onClick={() => setUpdating(p)}>Update</button>
                      <button className="p-1.5 text-earth-600" title="Edit" onClick={() => setEditing(p)}><Pencil size={14} /></button>
                      {staff && p.status === 'completed' && !p.approvedAt && <button className="btn-primary text-xs ml-1" onClick={() => approve(p)}><CheckCircle2 size={13} /> Approve</button>}
                    </td>
                  </tr>
                  {expanded === p.id && (
                    <tr className="bg-earth-50/60">
                      <td colSpan={8} className="p-4">
                        <div className="grid md:grid-cols-4 gap-3 text-xs mb-3">
                          <div><b>Indicator:</b> {p.indicatorText}</div><div><b>Baseline:</b> {p.baseline}</div><div><b>Target:</b> {p.target}</div><div><b>Timeline:</b> {p.timeline || '—'} ({d(p.startDate)} – {d(p.dueDate)})</div>
                        </div>
                        <p className="text-xs font-bold mb-1">Monitoring history</p>
                        <ul className="text-xs space-y-1">
                          {p.updates.map(u => (
                            <li key={u.id}><span className="font-mono text-earth-500 mr-2">{format(new Date(u.updatedAt), 'd MMM yyyy HH:mm')}</span>{fullName(u.updatedBy)}: {u.updateNote}
                              {u.changes && Object.keys(u.changes).length > 0 && !u.changes.created && <span className="text-earth-500"> ({Object.entries(u.changes).filter(([k]) => k !== 'approved').map(([k, v]) => `${k}: ${fmt(v.from)} → ${fmt(v.to)}`).join('; ')})</span>}
                              {u.evidence && <span className="text-growth-700"> · Evidence: {u.evidence}</span>}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {updating && <UpdateModal plan={updating} onClose={() => setUpdating(null)} onSaved={() => { setUpdating(null); load(); }} />}
      {editing && <EditModal plan={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

const fmt = v => (v == null ? '—' : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? format(new Date(v), 'd MMM yyyy') : String(v));

function UpdateModal({ plan, onClose, onSaved }) {
  const [f, setF] = useState({ status: plan.status, progressPercent: plan.progressPercent, updateNote: '', evidence: '' });
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setErr('');
    try {
      let evidenceFileId;
      if (file) {
        const fd = new FormData(); fd.append('file', file); fd.append('entityType', 'action_plan'); fd.append('entityId', plan.id);
        evidenceFileId = (await api.post('/evidence', fd)).data.data.fileId;
      }
      await api.post(`/action-plans/${plan.id}/updates`, { ...f, progressPercent: f.progressPercent === '' ? undefined : Number(f.progressPercent), evidenceFileId });
      onSaved();
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Progress update — ${plan.title}`} onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status"><select className="input" value={f.status} onChange={e => { set('status', e.target.value); if (e.target.value === 'completed') set('progressPercent', 100); }}>{['not_started', 'in_progress', 'blocked', 'completed'].map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></Field>
          <Field label="Progress %"><input type="number" min="0" max="100" className="input" value={f.progressPercent} onChange={e => set('progressPercent', e.target.value)} /></Field>
        </div>
        <Field label="Progress update *"><textarea className="input" rows={3} value={f.updateNote} onChange={e => set('updateNote', e.target.value)} /></Field>
        <Field label={`Evidence of implementation${f.status === 'completed' ? ' * (text or file)' : ''}`}>
          <textarea className="input" rows={2} value={f.evidence} onChange={e => set('evidence', e.target.value)} placeholder="e.g. Minutes of meeting adopting the revised schedule" />
          <label className="inline-flex items-center gap-1 text-xs text-growth-700 font-semibold cursor-pointer mt-2"><Upload size={13} /> {file ? file.name : 'Attach file'}<input type="file" className="hidden" onChange={e => setFile(e.target.files[0] || null)} /></label>
        </Field>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Record update'}</button></div>
      </div>
    </Modal>
  );
}

function EditModal({ plan, onClose, onSaved }) {
  const iso = v => (v ? new Date(v).toISOString().slice(0, 10) : '');
  const [f, setF] = useState({ title: plan.title, gap: plan.gap || '', responsiblePerson: plan.responsiblePerson || '', indicatorText: plan.indicatorText || '', baseline: plan.baseline || '', target: plan.target || '', timeline: plan.timeline || '', startDate: iso(plan.startDate), dueDate: iso(plan.dueDate), note: '' });
  const [err, setErr] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => { try { await api.put(`/action-plans/${plan.id}`, f); onSaved(); } catch (e) { setErr(errorMessage(e)); } };
  return (
    <Modal title="Edit action" onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <p className="text-xs text-earth-600">Changes are recorded in the monitoring history with the previous values.</p>
        <Field label="Action"><input className="input" value={f.title} onChange={e => set('title', e.target.value)} /></Field>
        <Field label="Gap"><input className="input" value={f.gap} onChange={e => set('gap', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          {[['responsiblePerson', 'Responsible person'], ['timeline', 'Timeline'], ['indicatorText', 'Indicator'], ['baseline', 'Baseline'], ['target', 'Target']].map(([k, l]) => <Field key={k} label={l}><input className="input" value={f[k]} onChange={e => set(k, e.target.value)} /></Field>)}
          <Field label="Start date"><input type="date" className="input" value={f.startDate} onChange={e => set('startDate', e.target.value)} /></Field>
          <Field label="Due date"><input type="date" className="input" value={f.dueDate} onChange={e => set('dueDate', e.target.value)} /></Field>
        </div>
        <Field label="Reason for change"><input className="input" value={f.note} onChange={e => set('note', e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save changes</button></div>
      </div>
    </Modal>
  );
}
