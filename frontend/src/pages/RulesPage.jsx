import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { Pencil, History } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Alert, Loader, Modal, Field } from '../components/ui.jsx';

const OPS = { lt: '<', lte: '≤', gt: '>', gte: '≥', eq: '=', is_true: 'is true' };

const describe = (r, metrics) => {
  const c = r.config || {};
  if (r.triggerType === 'manual') return 'Recorded by a facilitator from observation';
  if (r.triggerType === 'item') return `LQoR indicator${(c.items || [c.item]).length > 1 ? 's' : ''} ${(c.items || [c.item]).join(', ')} ${OPS[c.op]} ${c.value}`;
  if (r.triggerType === 'domain') return `Domain ${c.domain} % ${OPS[c.op]} ${c.value ?? 50}`;
  const m = metrics?.find(x => x.key === c.metric);
  return `${m?.label || c.metric} ${OPS[c.op]}${c.op === 'is_true' ? '' : ` ${c.value}`}`;
};

export default function RulesPage() {
  const instrument = useInstrument();
  const { hasRole } = useAuth();
  const staff = hasRole('super_admin') || hasRole('program_manager');
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [history, setHistory] = useState(null);
  const load = useCallback(() => api.get('/diagnosis-rules').then(r => setD(r.data.data)).catch(e => setError(errorMessage(e))), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!d || !instrument) return <Loader />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      <PageHeader title="Diagnosis rules" subtitle="IF/THEN rules that link LQoR findings to Canvas modules and recommendations. Editing a rule creates a new version; diagnoses keep the version that produced them." />
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-earth-50 text-left text-earth-600"><tr><th className="p-3">Rule</th><th>IF</th><th>THEN finding → Canvas module(s)</th><th>Recommendations</th><th>Version</th><th /></tr></thead>
          <tbody>
            {d.active.map(r => (
              <tr key={r.id} className="border-t border-earth-100 align-top">
                <td className="p-3"><p className="font-semibold">{r.name}</p><p className="text-xs font-mono text-earth-500">{r.code}</p>{!r.isActive && <p className="text-xs text-red-600">Disabled</p>}</td>
                <td className="py-3 pr-3 text-xs">{describe(r, d.metrics)}</td>
                <td className="py-3 pr-3 text-xs"><p>{r.finding}</p><p className="text-earth-500 mt-1">{r.canvasModules.map(n => `${n}. ${instrument.modules.find(m => m.no === n)?.title}`).join('; ')}</p></td>
                <td className="py-3 pr-3 text-xs"><ul className="list-disc pl-4">{r.recommendations.map(x => <li key={x}>{x}</li>)}</ul></td>
                <td className="py-3">v{r.version}</td>
                <td className="py-3 pr-3 whitespace-nowrap">
                  <button className="p-1.5 text-earth-600" title="Version history" onClick={() => setHistory(r.code)}><History size={14} /></button>
                  {staff && <button className="p-1.5 text-earth-600" title="Edit (creates new version)" onClick={() => setEditing(r)}><Pencil size={14} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <RuleModal rule={editing} instrument={instrument} metrics={d.metrics} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {history && (
        <Modal title={`Version history — ${history}`} onClose={() => setHistory(null)}>
          <ul className="space-y-3 text-sm">
            {d.history.filter(r => r.code === history).map(r => (
              <li key={r.id} className="rounded-lg border border-earth-200 p-3">
                <p className="font-semibold">v{r.version} {r.isActive && <span className="text-green-700 text-xs">active</span>} <span className="text-xs text-earth-500 font-normal">{format(new Date(r.createdAt), 'd MMM yyyy HH:mm')}</span></p>
                <p className="text-xs">{describe(r, d.metrics)} → {r.finding}</p>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

function RuleModal({ rule, instrument, metrics, onClose, onSaved }) {
  const [f, setF] = useState({ name: rule.name, finding: rule.finding, canvasModules: rule.canvasModules, recommendations: rule.recommendations.join('\n'), isActive: rule.isActive, config: { ...rule.config } });
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const setC = (k, v) => { setPreview(null); setF(x => ({ ...x, config: { ...x.config, [k]: v } })); };
  const runPreview = async () => {
    setPreviewing(true); setErr('');
    try { setPreview((await api.post(`/diagnosis-rules/${rule.code}/preview`, { config: f.config })).data.data); } catch (e) { setErr(errorMessage(e)); } finally { setPreviewing(false); }
  };
  const save = async () => {
    try {
      await api.put(`/diagnosis-rules/${rule.code}`, { ...f, recommendations: f.recommendations.split('\n').map(s => s.trim()).filter(Boolean) });
      onSaved();
    } catch (e) { setErr(errorMessage(e)); }
  };
  const c = f.config;
  return (
    <Modal wide title={`Edit rule ${rule.code} (new version v${rule.version + 1})`} onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <Field label="Name"><input className="input" value={f.name} onChange={e => set('name', e.target.value)} /></Field>
        {rule.triggerType !== 'manual' && (
          <div className="grid grid-cols-3 gap-3 items-end">
            <Field label="IF">
              <div className="input bg-earth-50 text-sm">{rule.triggerType === 'structural' ? metrics.find(m => m.key === c.metric)?.label || c.metric : rule.triggerType === 'domain' ? `Domain ${c.domain} %` : `Indicator(s) ${(c.items || [c.item]).join(', ')}`}</div>
            </Field>
            <Field label="Operator"><select className="input" value={c.op} onChange={e => setC('op', e.target.value)}>{Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            {c.op !== 'is_true' && <Field label="Threshold"><input type="number" className="input" value={c.value ?? ''} onChange={e => setC('value', Number(e.target.value))} /></Field>}
          </div>
        )}
        {rule.triggerType !== 'manual' && (
          <div className="rounded-lg border border-earth-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-earth-700">Check the effect on the latest approved assessment of each association before saving.</p>
              <button className="btn-secondary text-xs" disabled={previewing} onClick={runPreview}>{previewing ? 'Checking…' : 'Preview impact'}</button>
            </div>
            {preview && (
              <div className="mt-3 text-sm">
                <p className="mb-2">Fires for <b>{preview.currentCount}</b> of {preview.total} association(s) now → <b>{preview.proposedCount}</b> with this change.</p>
                {preview.assessments.some(x => x.current !== x.proposed) ? (
                  <ul className="text-xs space-y-0.5 max-h-40 overflow-y-auto">
                    {preview.assessments.filter(x => x.current !== x.proposed).map(x => <li key={x.assessmentId}><span className={x.proposed ? 'text-red-700' : 'text-green-700'}>{x.proposed ? '+ would fire' : '− would stop firing'}</span> · {x.association} ({x.round})</li>)}
                  </ul>
                ) : <p className="text-xs text-earth-600">No association changes. Existing diagnoses are never altered; a new version applies to assessments approved from now on.</p>}
              </div>
            )}
          </div>
        )}
        <Field label="THEN finding"><textarea className="input" rows={2} value={f.finding} onChange={e => set('finding', e.target.value)} /></Field>
        <Field label="Canvas module(s)">
          <div className="grid md:grid-cols-2 gap-1 text-sm">
            {instrument.modules.map(m => <label key={m.no} className="flex items-center gap-2"><input type="checkbox" checked={f.canvasModules.includes(m.no)} onChange={e => set('canvasModules', e.target.checked ? [...f.canvasModules, m.no].sort((a, b) => a - b) : f.canvasModules.filter(n => n !== m.no))} />{m.no}. {m.title}</label>)}
          </div>
        </Field>
        <Field label="Recommendations (one per line)"><textarea className="input" rows={5} value={f.recommendations} onChange={e => set('recommendations', e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={e => set('isActive', e.target.checked)} /> Active</label>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save as v{rule.version + 1}</button></div>
      </div>
    </Modal>
  );
}
