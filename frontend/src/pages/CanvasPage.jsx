import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus, Trash2, Upload, History, MessageSquare, CheckCircle2, Stamp, Target } from 'lucide-react';
import clsx from 'clsx';
import api from '../lib/api.js';
import { useInstrument, errorMessage, fmtPct, ratioText, fullName } from '../lib/instrument.js';
import { PageHeader, Alert, Loader, Modal, Field } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge, EvidenceFile } from '../components/ilm.jsx';

const textOn = hex => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#1f2937' : '#ffffff';
};

const PLANNING = [
  ['currentSituation', 'Current situation'], ['evidence', 'Evidence'], ['desiredState', 'Desired state'], ['gap', 'Gap'],
  ['interventionOptions', 'Intervention options'], ['selectedIntervention', 'Selected intervention'], ['responsiblePerson', 'Responsible person'],
  ['timeline', 'Timeline'], ['indicator', 'Indicator'], ['baseline', 'Baseline'], ['target', 'Target'], ['status', 'Status'],
  ['progressUpdate', 'Progress update'], ['implementationEvidence', 'Implementation evidence'],
];
const FORMATION = ['designStage', 'proposedDesign', 'agreedDesign', 'implementationStatus', 'implementationNotes'];

export default function CanvasPage() {
  const { id } = useParams();
  const instrument = useInstrument();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [approving, setApproving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => api.get(`/canvas/${id}`).then(r => setData(r.data.data)).catch(e => setError(errorMessage(e))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error && !data) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!data || !instrument) return <Loader />;

  const back = { to: `/associations/${id}`, label: data.association.name };
  if (!data.available) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <PageHeader back={back} eyebrow="Component Two" title="Inclusive Leadership Model Canvas" />
        <Alert kind="info">{data.reason}</Alert>
      </div>
    );
  }

  const formation = data.mode === 'formation';
  const entries = Object.fromEntries(data.canvas.modules.map(m => [m.moduleNo, m]));
  const diagFor = no => data.diagnoses.filter(d => d.canvasModules.includes(no));
  const actionsFor = no => data.actions.filter(a => a.canvasModuleNo === no);
  const agreedCount = data.canvas.modules.filter(m => m.agreedDesign).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        back={back}
        eyebrow={`Component Two · ${formation ? 'Formation Mode — design before the leadership system exists' : 'Diagnose and redesign from LQoR findings'}`}
        title="Inclusive Leadership Model Canvas"
        subtitle={formation
          ? 'Use each module to explore, discuss, decide, approve and implement the founding leadership design. Proposed, agreed and implemented states are kept separately.'
          : 'Each module shows the LQoR evidence and diagnosis that feed it. Plan interventions and generate actions linked to the originating indicator.'}
        actions={<>
          <StatusBadge status={data.mode} label={formation ? 'Formation Mode' : 'Existing association'} />
          {data.lqor && <BandBadge band={data.lqor.band} stage={data.lqor.stage} score={data.lqor.totalScore} />}
          {data.blueprints.map(b => <Link key={b.id} className="btn-secondary text-xs" to={`/associations/${id}/blueprints/${b.id}`}>Blueprint v{b.version}</Link>)}
          {formation && data.permissions.edit && <button className="btn-primary" onClick={() => setApproving(true)}><Stamp size={15} /> Approve design ({agreedCount}/10 agreed)</button>}
          <Link className="btn-secondary" to={`/action-plans?associationId=${id}`}><Target size={15} /> Action plan</Link>
        </>}
      />
      <Alert kind="success" className="mb-4" onClose={() => setNotice('')}>{notice}</Alert>
      {formation && data.association.leadershipEstablishedAt && <Alert kind="info" className="mb-4">Leadership was established on {format(new Date(data.association.leadershipEstablishedAt), 'd MMM yyyy')}. The first LQoR assessment will compare the design with actual leadership.</Alert>}

      <div className="rounded-3xl border-2 border-earth-200 bg-white p-4 shadow-sm">
        <p className="text-center font-display font-bold text-lg mb-3">Inclusive Leadership Model (ILM) Canvas</p>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.5fr_1fr] gap-3">
          {instrument.canvasBlocks.filter(b => b.key !== 'bottom').map(block => (
            <div key={block.key} className="flex flex-col gap-3">
              <p className="text-xs font-bold uppercase tracking-wide text-earth-600 text-center">{block.title}</p>
              <div className={clsx('grid gap-3 flex-1', block.key === 'center' ? 'grid-cols-2' : 'grid-cols-1')}>
                {block.modules.map(no => <Tile key={no} m={instrument.modules.find(x => x.no === no)} e={entries[no]} formation={formation} diag={diagFor(no)} actions={actionsFor(no)} onOpen={() => setOpen(no)} />)}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3">
          {[10].map(no => <Tile key={no} m={instrument.modules.find(x => x.no === no)} e={entries[no]} formation={formation} diag={diagFor(no)} actions={actionsFor(no)} onOpen={() => setOpen(no)} />)}
        </div>
      </div>

      {open && (
        <ModuleEditor
          key={open} no={open} associationId={id} data={data} instrument={instrument} entry={entries[open]}
          onClose={() => setOpen(null)} onSaved={msg => { load(); if (msg) setNotice(msg); }}
        />
      )}
      {approving && <ApproveModal associationId={id} data={data} onClose={() => setApproving(false)} onDone={bp => { setApproving(false); setNotice(`Founding Inclusive Leadership Blueprint v${bp.version} approved and the Founding Action Plan generated.`); load(); }} />}
    </div>
  );
}

function Tile({ m, e, formation, diag, actions, onOpen }) {
  const open = diag.filter(d => d.status === 'open').length;
  return (
    <button onClick={onOpen} className="text-left rounded-2xl p-4 min-h-[140px] flex flex-col shadow-sm hover:shadow-md hover:-translate-y-0.5 transition" style={{ background: m.color, color: textOn(m.color) }}>
      <span className="text-xs font-bold opacity-80">Module {m.no}</span>
      <span className="font-display font-bold leading-tight">{m.title}</span>
      <span className="text-xs mt-1 opacity-90 line-clamp-2">{formation ? m.formationQuestion : m.question}</span>
      <span className="mt-auto pt-2 flex flex-wrap gap-1 text-[11px] font-semibold">
        {formation ? <>
          <span className="bg-white/80 text-gray-800 rounded px-1.5 capitalize">{e.designStage}</span>
          {e.agreedDesign && <span className="bg-white/80 text-green-700 rounded px-1.5">Agreed</span>}
          <span className="bg-white/80 text-gray-800 rounded px-1.5">{e.implementationStatus.replace('_', ' ')}</span>
        </> : <>
          {diag.length > 0 && <span className="bg-white/85 text-red-700 rounded px-1.5">{open} open finding{open === 1 ? '' : 's'}</span>}
          {e.selectedIntervention && <span className="bg-white/80 text-gray-800 rounded px-1.5">Intervention set</span>}
        </>}
        {actions.length > 0 && <span className="bg-white/80 text-gray-800 rounded px-1.5">{actions.length} action{actions.length === 1 ? '' : 's'}</span>}
        {e.contributions.length > 0 && <span className="bg-white/80 text-gray-800 rounded px-1.5">{e.contributions.length} inputs</span>}
      </span>
    </button>
  );
}

function LqorContext({ no, lqor }) {
  const c = lqor?.modules?.[no];
  if (!c) return null;
  const rows = [];
  const dom = d => d && `${d.score}/${d.maximum} (${fmtPct(d.percent)})`;
  if (c.positions) rows.push(['Current leadership positions', c.positions.map(p => `${p.title} (${p.sex === 'female' ? 'F' : 'M'}, ${p.age}${p.isPwd ? ', PWD' : ''}, level ${p.level})`).join(' · ') || '—']);
  if ('selectionMethod' in c) rows.push(['Leadership selection method', c.selectionMethod || '—']);
  if (c.structuralCategory) rows.push(['Structural category (Table 8)', c.structuralCategory]);
  if (c.women) rows.push(['Women in leadership', ratioText(c.women)]);
  if (c.youth) rows.push(['Youth in leadership', ratioText(c.youth)]);
  if (c.pwd) rows.push(['PWD in leadership', ratioText(c.pwd)]);
  if (c.youthKey) rows.push(['Youth in key positions', `${c.youthKey.count} of ${c.youthKey.denominator}`]);
  for (const [k, v] of Object.entries(c)) {
    if (/^item\d+$/.test(k)) rows.push([`LQoR indicator ${k.slice(4)} score`, v == null ? '—' : `${v}/5`]);
    if (/^domain[A-E]$/.test(k)) rows.push([`Domain ${k.slice(6)}`, dom(v)]);
  }
  if (c.totalScore != null) rows.push(['Total LQoR score', `${c.totalScore}/100 · ${c.stage}`]);
  return (
    <div className="rounded-xl border border-earth-200 bg-earth-50 p-4">
      <p className="text-sm font-bold mb-2">From the approved LQoR ({lqor.round.title}) — not re-entered</p>
      <table className="w-full text-sm"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-t border-earth-200/70"><td className="py-1.5 pr-3 text-earth-700 w-1/3">{k}</td><td className="py-1.5 font-medium">{v}</td></tr>)}</tbody></table>
    </div>
  );
}

function ModuleEditor({ no, associationId, data, instrument, entry, onClose, onSaved }) {
  const m = instrument.modules.find(x => x.no === no);
  const formation = data.mode === 'formation';
  const canEdit = data.permissions.edit;
  const [form, setForm] = useState(() => Object.fromEntries([...FORMATION, ...PLANNING.map(p => p[0])].map(k => [k, entry[k] ?? ''])));
  const [design, setDesign] = useState(() => entry.designData || {});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(formation ? 'design' : 'diagnosis');
  const [evidence, setEvidence] = useState([]);
  const [contribution, setContribution] = useState({ kind: 'suggestion', text: '' });
  const [contributions, setContributions] = useState(entry.contributions);
  const [revisions, setRevisions] = useState(null);
  const [actionFor, setActionFor] = useState(null);

  useEffect(() => { api.get('/evidence', { params: { entityType: 'canvas_module', entityId: entry.id } }).then(r => setEvidence(r.data.data)).catch(() => {}); }, [entry.id]);
  const set = (k, v) => { setForm(f => ({ ...f, [k]: v })); setDirty(true); };
  const setD = (k, v) => { setDesign(d => ({ ...d, [k]: v })); setDirty(true); };

  const save = async () => {
    setBusy(true); setError('');
    try {
      await api.put(`/canvas/${associationId}/modules/${no}`, { ...form, designData: design });
      setDirty(false); onSaved(`Module ${no} saved.`);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const addContribution = async () => {
    try {
      const r = await api.post(`/canvas/${associationId}/modules/${no}/contributions`, contribution);
      setContributions(c => [...c, r.data.data]); setContribution(c => ({ ...c, text: '' })); onSaved();
    } catch (e) { setError(errorMessage(e)); }
  };
  const upload = async file => {
    if (!file) return;
    const fd = new FormData(); fd.append('file', file); fd.append('entityType', 'canvas_module'); fd.append('entityId', entry.id);
    try { const r = await api.post('/evidence', fd); setEvidence(ev => [...ev, r.data.data]); } catch (e) { setError(errorMessage(e)); }
  };
  const showRevisions = async () => {
    setTab('history');
    if (!revisions) api.get(`/canvas/${associationId}/modules/${no}/revisions`).then(r => setRevisions(r.data.data)).catch(e => setError(errorMessage(e)));
  };

  const diag = data.diagnoses.filter(d => d.canvasModules.includes(no));
  const actions = data.actions.filter(a => a.canvasModuleNo === no);
  const tabs = [
    ...(formation ? [['design', 'Design']] : [['diagnosis', `Diagnosis (${diag.length})`]]),
    ['planning', formation ? 'Planning details' : 'Planning'],
    ...(formation ? [['discussion', `Member inputs (${contributions.length})`]] : []),
    ['history', `History (v${entry.version})`],
  ];
  const ta = (k, rows = 2, ph) => <textarea className="input" rows={rows} disabled={!canEdit} placeholder={ph} value={form[k]} onChange={e => set(k, e.target.value)} />;

  return (
    <Modal wide title={`Module ${m.no}: ${m.title}`} onClose={() => { if (!dirty || window.confirm('Discard unsaved changes?')) onClose(); }}>
      <div className="rounded-xl p-4 mb-4" style={{ background: m.color, color: textOn(m.color) }}>
        <p className="text-xs font-bold uppercase opacity-80">Key question</p>
        <p className="font-semibold">{formation ? m.formationQuestion : m.question}</p>
        {formation && <p className="text-sm mt-2 opacity-90"><b>Formation output:</b> {m.formationOutput}</p>}
      </div>
      <details className="mb-4 text-sm"><summary className="cursor-pointer font-semibold text-earth-700">Module indicators</summary><ul className="list-disc pl-5 mt-2 space-y-0.5 text-earth-700">{m.indicators.map(i => <li key={i}>{i}</li>)}</ul></details>

      <div className="flex gap-1 border-b border-earth-200 mb-4">
        {tabs.map(([k, l]) => <button key={k} onClick={() => (k === 'history' ? showRevisions() : setTab(k))} className={clsx('px-3 py-2 text-sm font-semibold border-b-2 -mb-px', tab === k ? 'border-growth-600 text-growth-700' : 'border-transparent text-earth-600')}>{l}</button>)}
      </div>
      <Alert className="mb-3" onClose={() => setError('')}>{error}</Alert>

      {tab === 'design' && (
        <div className="space-y-5">
          <div>
            <p className="label">Participatory design stage</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {instrument.designStages.map((s, i) => {
                const cur = instrument.designStages.findIndex(x => x.value === form.designStage);
                return (
                  <button key={s.value} disabled={!canEdit} onClick={() => set('designStage', s.value)} title={`${s.behaviour} Output: ${s.output}`}
                    className={clsx('rounded-lg border p-2 text-left text-xs', form.designStage === s.value ? 'border-growth-600 bg-growth-50' : i < cur ? 'border-growth-200 bg-growth-50/40' : 'border-earth-200')}>
                    <b className="block text-sm">{i + 1}. {s.label}</b>{s.output}
                  </button>
                );
              })}
            </div>
          </div>
          {no === 1 && <Module1Design design={design} setD={setD} instrument={instrument} canEdit={canEdit} />}
          {no === 4 && <Module4Design design={design} setD={setD} instrument={instrument} canEdit={canEdit} />}
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Proposed design" hint="Options under discussion. Preserved separately from the agreed design.">{ta('proposedDesign', 5)}</Field>
            <Field label="Agreed design" hint="The arrangement the association selected (Decide). Required for approval.">{ta('agreedDesign', 5)}</Field>
          </div>
          <div className="grid md:grid-cols-[220px_1fr] gap-4">
            <Field label="Implementation status">
              <select className="input" disabled={!canEdit} value={form.implementationStatus} onChange={e => set('implementationStatus', e.target.value)}>
                <option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="implemented">Implemented</option>
              </select>
            </Field>
            <Field label="Implementation notes">{ta('implementationNotes', 2)}</Field>
          </div>
        </div>
      )}

      {tab === 'diagnosis' && (
        <div className="space-y-4">
          <LqorContext no={no} lqor={data.lqor} />
          {diag.length === 0 && <p className="text-sm text-earth-600">No diagnosis findings feed this module.</p>}
          {diag.map(d => <DiagnosisCard key={d.id} d={d} canEdit={canEdit} onChanged={() => onSaved()} onAct={rec => setActionFor({ diagnosis: d, rec })} actions={actions.filter(a => a.diagnosisId === d.id)} />)}
        </div>
      )}

      {tab === 'planning' && (
        <div className="space-y-4">
          {formation && <LqorContext no={no} lqor={data.lqor} />}
          <div className="grid md:grid-cols-2 gap-4">
            {PLANNING.map(([k, l]) => <Field key={k} label={l}>{['responsiblePerson', 'timeline', 'baseline', 'target', 'status'].includes(k) ? <input className="input" disabled={!canEdit} value={form[k]} onChange={e => set(k, e.target.value)} /> : ta(k, 2)}</Field>)}
          </div>
          <div>
            <p className="label">Supporting evidence</p>
            <div className="flex flex-wrap items-center gap-2">
              {evidence.map(f => <EvidenceFile key={f.id} file={f} />)}
              {canEdit && <label className="inline-flex items-center gap-1 text-xs text-growth-700 font-semibold cursor-pointer"><Upload size={13} /> Upload<input type="file" className="hidden" onChange={e => { upload(e.target.files[0]); e.target.value = ''; }} /></label>}
            </div>
          </div>
          {actions.length > 0 && (
            <div><p className="label">Actions from this module</p>
              <ul className="text-sm space-y-1">{actions.map(a => <li key={a.id} className="flex items-center gap-2"><StatusBadge status={a.status} /><StatusBadge status={a.kind} /> {a.title} <span className="text-earth-500 text-xs">{a.progressPercent}%</span></li>)}</ul>
            </div>
          )}
          {!formation && canEdit && diag.length > 0 && <button className="btn-secondary" onClick={() => setActionFor({ diagnosis: diag[0], rec: null })}><Target size={15} /> Generate action from selected intervention</button>}
        </div>
      )}

      {tab === 'discussion' && (
        <div className="space-y-4">
          <p className="text-sm text-earth-600">Individual member inputs are recorded with their author and time before the group decision.</p>
          <ul className="space-y-2">
            {contributions.map(c => (
              <li key={c.id} className="rounded-lg border border-earth-200 p-3 text-sm">
                <div className="flex justify-between text-xs text-earth-500 mb-1"><span className="capitalize font-semibold text-earth-700">{c.kind} · {fullName(c.author)}</span><span>{format(new Date(c.createdAt), 'd MMM yyyy HH:mm')}</span></div>
                {c.text}
              </li>
            ))}
          </ul>
          <div className="flex gap-2 items-start">
            <select className="input w-40" value={contribution.kind} onChange={e => setContribution(c => ({ ...c, kind: e.target.value }))}>
              {['suggestion', 'observation', 'concern', 'alternative'].map(k => <option key={k} value={k} className="capitalize">{k}</option>)}
            </select>
            <textarea className="input flex-1" rows={2} value={contribution.text} onChange={e => setContribution(c => ({ ...c, text: e.target.value }))} placeholder="Your input on this module" />
            <button className="btn-secondary" disabled={!contribution.text.trim()} onClick={addContribution}><MessageSquare size={14} /> Add</button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2 text-sm">
          <p className="text-earth-600"><History size={14} className="inline mr-1" />Each change to the design, agreed arrangement or intervention keeps the previous version.</p>
          {!revisions ? <p>Loading…</p> : revisions.length === 0 ? <p className="text-earth-500">No earlier versions.</p> : revisions.map(r => (
            <details key={r.id} className="rounded-lg border border-earth-200 p-3">
              <summary className="cursor-pointer">Version {r.version} · {format(new Date(r.changedAt), "d MMM yyyy HH:mm")}</summary>
              <div className="grid md:grid-cols-2 gap-3 mt-2 text-xs">
                <div><b>Proposed:</b> {r.snapshot.proposedDesign || '—'}</div>
                <div><b>Agreed:</b> {r.snapshot.agreedDesign || '—'}</div>
                <div><b>Implementation:</b> {r.snapshot.implementationStatus}</div>
                <div><b>Selected intervention:</b> {r.snapshot.selectedIntervention || '—'}</div>
              </div>
            </details>
          ))}
        </div>
      )}

      {canEdit && tab !== 'history' && tab !== 'discussion' && (
        <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-earth-200">
          <button className="btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : dirty ? 'Save module' : 'Saved'}</button>
        </div>
      )}
      {actionFor && <ActionModal associationId={associationId} no={no} entry={{ ...entry, ...form }} diagnoses={diag} initial={actionFor} onClose={() => setActionFor(null)} onDone={() => { setActionFor(null); onSaved('Action generated and linked to the diagnosis, indicator and Canvas module.'); }} />}
    </Modal>
  );
}

function Module1Design({ design, setD, instrument, canEdit }) {
  const positions = design.positions || [];
  const targets = design.representationTargets || {};
  const configs = design.powerConfiguration || [];
  const elements = design.designElements || {};
  const setPos = (i, k, v) => setD('positions', positions.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const coChair = design.coChair || '';
  return (
    <div className="space-y-5 rounded-xl border border-earth-200 p-4">
      <div>
        <div className="flex justify-between items-center mb-2">
          <p className="font-bold">Proposed leadership positions</p>
          {canEdit && positions.length === 0 && <button className="btn-secondary text-xs" onClick={() => setD('positions', instrument.defaultPositions.map(t => ({ title: t, intendedSex: 'any', intendedAgeGroup: 'any', intendedPwd: false, level: 4 })))}>Start with common positions</button>}
        </div>
        <p className="text-xs text-earth-600 mb-2">Proposed positions are a design — no LQoR score is calculated from them.</p>
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[640px]">
          <thead className="text-left text-earth-600"><tr><th className="pb-1">Position</th><th>Intended sex</th><th>Intended age group</th><th>PWD reserved</th><th>Decision level</th><th /></tr></thead>
          <tbody>
            {positions.map((p, i) => (
              <tr key={i}>
                <td className="pr-2 py-1"><input className="input py-1.5" disabled={!canEdit} value={p.title} onChange={e => setPos(i, 'title', e.target.value)} /></td>
                <td className="pr-2"><select className="input py-1.5" disabled={!canEdit} value={p.intendedSex} onChange={e => setPos(i, 'intendedSex', e.target.value)}><option value="any">Open</option><option value="female">Female</option><option value="male">Male</option></select></td>
                <td className="pr-2"><select className="input py-1.5" disabled={!canEdit} value={p.intendedAgeGroup} onChange={e => setPos(i, 'intendedAgeGroup', e.target.value)}><option value="any">Open</option><option value="youth">Youth (18–35)</option><option value="adult">Adult (36+)</option></select></td>
                <td className="text-center"><input type="checkbox" disabled={!canEdit} checked={!!p.intendedPwd} onChange={e => setPos(i, 'intendedPwd', e.target.checked)} /></td>
                <td className="pr-2"><select className="input py-1.5" disabled={!canEdit} value={p.level} onChange={e => setPos(i, 'level', Number(e.target.value))}>{instrument.keyDecisionRoles.filter(k => k.level > 1).map(k => <option key={k.level} value={k.level}>{k.level} = {k.label}</option>)}</select></td>
                <td>{canEdit && <button className="text-red-500 p-1" onClick={() => setD('positions', positions.filter((_, j) => j !== i))}><Trash2 size={14} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {canEdit && <button className="btn-secondary text-xs mt-2" onClick={() => setD('positions', [...positions, { title: '', intendedSex: 'any', intendedAgeGroup: 'any', intendedPwd: false, level: 3 }])}><Plus size={13} /> Add position</button>}
      </div>
      <div>
        <p className="font-bold mb-2">Representation targets (% of leadership positions)</p>
        <div className="grid grid-cols-3 gap-3">
          {[['women', 'Women'], ['youth', 'Youth'], ['pwd', 'PWDs']].map(([k, l]) => (
            <Field key={k} label={l}><input type="number" min="0" max="100" className="input" disabled={!canEdit} value={targets[k] ?? ''} onChange={e => setD('representationTargets', { ...targets, [k]: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          ))}
        </div>
      </div>
      <div>
        <p className="font-bold mb-2">Power configuration</p>
        <div className="flex flex-wrap gap-2">
          {instrument.powerConfigurations.map(c => (
            <label key={c.value} className={clsx('px-3 py-1.5 rounded-full border text-sm cursor-pointer', configs.includes(c.value) ? 'bg-growth-50 border-growth-500 text-growth-800' : 'border-earth-200')}>
              <input type="checkbox" className="hidden" disabled={!canEdit} checked={configs.includes(c.value)} onChange={e => setD('powerConfiguration', e.target.checked ? [...configs, c.value] : configs.filter(x => x !== c.value))} />{c.label}
            </label>
          ))}
        </div>
      </div>
      <div className="rounded-lg bg-earth-50 p-3">
        <p className="font-semibold text-sm">{instrument.coChairQuestion}</p>
        <p className="text-xs text-earth-600 mb-2">{instrument.coChairNote}</p>
        <div className="flex gap-4 text-sm">
          {[['yes', 'Yes'], ['no', 'No'], ['undecided', 'Still under discussion']].map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="radio" disabled={!canEdit} checked={coChair === v} onChange={() => setD('coChair', v)} />{l}</label>)}
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {instrument.designElements.filter(el => !el.coChairOnly || coChair === 'yes' || configs.includes('co_chairs')).map(el => (
          <Field key={el.key} label={el.label} hint={el.help}>
            <textarea className="input" rows={2} disabled={!canEdit} value={elements[el.key] || ''} onChange={e => setD('designElements', { ...elements, [el.key]: e.target.value })} />
          </Field>
        ))}
      </div>
    </div>
  );
}

function Module4Design({ design, setD, instrument, canEdit }) {
  const det = design.meetingDeterminants || [];
  const least = design.leastParticipation || [];
  const toggle = (arr, k, v, on) => setD(k, on ? [...arr, v] : arr.filter(x => x !== v));
  return (
    <div className="space-y-4 rounded-xl border border-earth-200 p-4">
      <div>
        <p className="font-bold mb-2">Meeting timing determinants</p>
        <div className="grid md:grid-cols-2 gap-1.5 text-sm">
          {instrument.meetingDeterminants.map(d => <label key={d} className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={det.includes(d)} onChange={e => toggle(det, 'meetingDeterminants', d, e.target.checked)} />{d}</label>)}
        </div>
      </div>
      <div>
        <p className="font-bold mb-2">{instrument.leastParticipationQuestion}</p>
        <div className="flex flex-wrap gap-3 text-sm">
          {instrument.participantGroups.map(g => <label key={g} className="flex items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={least.includes(g)} onChange={e => toggle(least, 'leastParticipation', g, e.target.checked)} />{g}</label>)}
        </div>
      </div>
      <Field label="Proposed meeting schedule and accessibility arrangements"><textarea className="input" rows={2} disabled={!canEdit} value={design.meetingSchedule || ''} onChange={e => setD('meetingSchedule', e.target.value)} /></Field>
    </div>
  );
}

function DiagnosisCard({ d, canEdit, onChanged, onAct, actions }) {
  const [err, setErr] = useState('');
  const [amending, setAmending] = useState(null);
  const [recs, setRecs] = useState(d.recommendations);
  const decide = async (rec, decision, amendedText) => {
    try {
      const r = await api.put(`/diagnoses/recommendations/${rec.id}`, { decision, amendedText });
      setRecs(rs => rs.map(x => (x.id === rec.id ? r.data.data : x))); setAmending(null); onChanged();
    } catch (e) { setErr(errorMessage(e)); }
  };
  return (
    <div className="rounded-xl border border-earth-200 p-4">
      <div className="flex justify-between gap-3">
        <div>
          <p className="font-semibold">{d.finding}</p>
          <p className="text-xs text-earth-500 mt-0.5">Source: {d.sourceIndicator} · rule {d.ruleCode} v{d.ruleVersion} · {d.assessment?.round?.title}</p>
        </div>
        <StatusBadge status={d.status} />
      </div>
      <Alert className="mt-2">{err}</Alert>
      <ul className="mt-3 space-y-2">
        {recs.map(r => (
          <li key={r.id} className="text-sm rounded-lg bg-earth-50 p-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className={clsx(r.decision === 'rejected' && 'line-through text-earth-500')}>{r.decision === 'amended' ? r.amendedText : r.text}</span>
              <span className="flex items-center gap-1.5">
                <StatusBadge status={r.decision} />
                {canEdit && <>
                  <button className="text-xs text-growth-700 font-semibold" onClick={() => decide(r, 'accepted')}>Accept</button>
                  <button className="text-xs text-blue-700 font-semibold" onClick={() => setAmending({ id: r.id, text: r.amendedText || r.text })}>Amend</button>
                  <button className="text-xs text-red-600 font-semibold" onClick={() => decide(r, 'rejected')}>Reject</button>
                  {['accepted', 'amended'].includes(r.decision) && <button className="text-xs font-semibold text-earth-800 underline" onClick={() => onAct(r)}>Create action</button>}
                </>}
              </span>
            </div>
            {amending?.id === r.id && (
              <div className="flex gap-2 mt-2">
                <input className="input flex-1" value={amending.text} onChange={e => setAmending(a => ({ ...a, text: e.target.value }))} />
                <button className="btn-secondary text-xs" onClick={() => decide(r, 'amended', amending.text)}>Save amendment</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {actions.length > 0 && <p className="text-xs text-earth-600 mt-2"><CheckCircle2 size={12} className="inline text-growth-600" /> Actions: {actions.map(a => a.title).join('; ')}</p>}
    </div>
  );
}

function ActionModal({ associationId, no, entry, diagnoses, initial, onClose, onDone }) {
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({
    diagnosisId: initial.diagnosis.id, diagnosisRecommendationId: initial.rec?.id || '',
    title: initial.rec ? (initial.rec.amendedText || initial.rec.text) : entry.selectedIntervention || '',
    gap: entry.gap || '', responsiblePerson: entry.responsiblePerson || '', indicatorText: entry.indicator || '',
    baseline: entry.baseline || '', target: entry.target || '', timeline: entry.timeline || '', startDate: '', dueDate: '', assignedToId: '', priority: 'medium',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/users/assignable').then(r => setUsers(r.data.data)).catch(() => {}); }, []);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const diag = diagnoses.find(d => d.id === f.diagnosisId);
  const submit = async () => {
    setBusy(true); setErr('');
    try { await api.post('/action-plans', { ...f, associationId, kind: 'improvement', canvasModuleNo: no, diagnosisRecommendationId: f.diagnosisRecommendationId || null }); onDone(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`New action · Canvas module ${no}`} onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <Field label="Diagnosis this action addresses">
          <select className="input" value={f.diagnosisId} onChange={e => { set('diagnosisId', e.target.value); set('diagnosisRecommendationId', ''); }}>
            {diagnoses.map(d => <option key={d.id} value={d.id}>{d.finding}</option>)}
          </select>
        </Field>
        <Field label="From recommendation (optional)">
          <select className="input" value={f.diagnosisRecommendationId} onChange={e => { const r = diag.recommendations.find(x => x.id === e.target.value); set('diagnosisRecommendationId', e.target.value); if (r) set('title', r.amendedText || r.text); }}>
            <option value="">— Selected Canvas intervention —</option>
            {diag?.recommendations.filter(r => ['accepted', 'amended'].includes(r.decision)).map(r => <option key={r.id} value={r.id}>{r.amendedText || r.text}</option>)}
          </select>
        </Field>
        <Field label="Action"><input className="input" value={f.title} onChange={e => set('title', e.target.value)} /></Field>
        <Field label="Gap"><input className="input" value={f.gap} onChange={e => set('gap', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Responsible person"><input className="input" value={f.responsiblePerson} onChange={e => set('responsiblePerson', e.target.value)} /></Field>
          <Field label="Assign to user (optional)"><select className="input" value={f.assignedToId} onChange={e => set('assignedToId', e.target.value)}><option value="">—</option>{users.map(u => <option key={u.id} value={u.id}>{fullName(u)}</option>)}</select></Field>
          <Field label="Start date"><input type="date" className="input" value={f.startDate} onChange={e => set('startDate', e.target.value)} /></Field>
          <Field label="Due date"><input type="date" className="input" value={f.dueDate} onChange={e => set('dueDate', e.target.value)} /></Field>
          <Field label="Indicator"><input className="input" value={f.indicatorText} onChange={e => set('indicatorText', e.target.value)} /></Field>
          <Field label="Timeline"><input className="input" value={f.timeline} onChange={e => set('timeline', e.target.value)} /></Field>
          <Field label="Baseline"><input className="input" value={f.baseline} onChange={e => set('baseline', e.target.value)} /></Field>
          <Field label="Target"><input className="input" value={f.target} onChange={e => set('target', e.target.value)} /></Field>
        </div>
        <div className="flex justify-end gap-2 pt-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Creating…' : 'Create action'}</button></div>
      </div>
    </Modal>
  );
}

function ApproveModal({ associationId, data, onClose, onDone }) {
  const [authority, setAuthority] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const missing = data.canvas.modules.filter(m => !m.agreedDesign).map(m => m.moduleNo);
  const submit = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post(`/canvas/${associationId}/approve`, { approvingAuthority: authority }); onDone(r.data.data); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Approve founding leadership design" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-earth-700">Approval produces a versioned <b>Founding Inclusive Leadership Blueprint</b> and generates the Founding Action Plan from the agreed design.</p>
        {missing.length > 0 && <Alert kind="warning">Record the agreed design for modules: {missing.join(', ')}.</Alert>}
        <Alert>{err}</Alert>
        <Field label="Founding authority or group that approved the design"><input className="input" value={authority} onChange={e => setAuthority(e.target.value)} placeholder="e.g. Founding committee general meeting, 12 Dec 2026" /></Field>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || missing.length > 0 || !authority.trim()} onClick={submit}>{busy ? 'Approving…' : 'Approve and create blueprint'}</button></div>
      </div>
    </Modal>
  );
}
