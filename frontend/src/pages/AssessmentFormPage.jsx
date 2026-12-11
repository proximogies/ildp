import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Save, Send, Plus, Trash2, Upload, ChevronLeft, ChevronRight, CheckCircle2, WifiOff, Printer } from 'lucide-react';
import { format } from 'date-fns';
import clsx from 'clsx';
import api from '../lib/api.js';
import { useInstrument, errorMessage, fmtPct } from '../lib/instrument.js';
import { previewStructure, isYouth } from '../lib/structural.js';
import { PageHeader, Section, Alert, ErrorList, Loader, Field } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Pyramid, EvidenceFile } from '../components/ilm.jsx';
import AssessmentRecord from '../components/AssessmentRecord.jsx';

// Offline drafts: every unsaved change is also kept in this browser, so work survives a lost
// connection, a closed tab or a flat battery. The copy is cleared once the server has it.
const draftKey = id => `ilmdp:lqor-draft:${id}`;
const readDraft = id => { try { return JSON.parse(localStorage.getItem(draftKey(id))); } catch { return null; } };
const isNetworkError = e => !e.response;
// Compares the editable content only (positions by their visible fields, scores and observations).
const contentOf = st => JSON.stringify({
  t1: Object.fromEntries(Object.entries(st.t1).map(([k, v]) => [k, v === null ? '' : v])),
  positions: st.positions.map(p => [p.title || '', p.holderName || '', p.sex || '', p.age === null ? '' : String(p.age), !!p.isPwd, Number(p.keyDecisionRole) || '']),
  responses: Object.entries(st.responses).filter(([, r]) => r.score || r.observation).map(([no, r]) => [Number(no), r.score ?? null, r.observation || '']).sort((a, b) => a[0] - b[0]),
});
const sameContent = (a, b) => contentOf(a) === contentOf(b);

const T1_KEYS = ['associationName', 'associationType', 'adultFemaleMembers', 'adultMaleMembers', 'youthFemaleMembers', 'youthMaleMembers', 'femalePwdMembers', 'malePwdMembers',
  'adultFemaleLeaders', 'adultMaleLeaders', 'youthFemaleLeaders', 'youthMaleLeaders', 'selectionMethod', 'selectionMethodOther', 'youthAgeMin', 'youthAgeMax'];

export default function AssessmentFormPage() {
  const { id } = useParams();
  const instrument = useInstrument();
  const [a, setA] = useState(null);
  const [t1, setT1] = useState({});
  const [positions, setPositions] = useState([]);
  const [responses, setResponses] = useState({});
  const [evidence, setEvidence] = useState({});
  const [step, setStep] = useState(0);
  const [validation, setValidation] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitErrors, setSubmitErrors] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [deviceCopy, setDeviceCopy] = useState(null); // conflicting copy awaiting a decision
  const baseStamp = useRef(null); // server updatedAt the current edits are based on

  const load = useCallback(() => api.get(`/assessments/${id}`).then(r => {
    const x = r.data.data;
    setA(x);
    const serverState = {
      t1: Object.fromEntries(T1_KEYS.map(k => [k, x[k] ?? ''])),
      positions: x.positions.map(p => ({ ...p, age: p.age ?? '' })),
      responses: Object.fromEntries(x.responses.map(r => [r.indicatorNo, { score: r.score, observation: r.observation || '' }])),
    };
    setT1(serverState.t1);
    setPositions(serverState.positions);
    setResponses(serverState.responses);
    setEvidence(x.evidence || {});
    setValidation(x.validation);
    setDirty(false);
    baseStamp.current = x.updatedAt;
    const draft = readDraft(id);
    if (draft && sameContent(draft, serverState)) localStorage.removeItem(draftKey(id)); // server already has it
    else if (draft && ['draft', 'flagged'].includes(x.status)) {
      if (draft.version === x.version && draft.baseStamp === x.updatedAt) {
        applyDraft(draft);
        setNotice(`Restored unsaved changes kept on this device (${format(new Date(draft.savedAt), 'd MMM HH:mm')}). Save to send them to the server.`);
      } else setDeviceCopy(draft);
    } else if (draft) localStorage.removeItem(draftKey(id));
  }).catch(e => setError(errorMessage(e))), [id]);

  function applyDraft(draft) {
    setT1(draft.t1); setPositions(draft.positions); setResponses(draft.responses); setDirty(true);
  }

  // Keep the device copy current while there are unsaved changes.
  useEffect(() => {
    if (!dirty || !a) return;
    localStorage.setItem(draftKey(id), JSON.stringify({ t1, positions, responses, version: a.version, baseStamp: baseStamp.current, savedAt: Date.now() }));
  }, [dirty, t1, positions, responses, a, id]);
  useEffect(() => { load(); }, [load]);

  const steps = useMemo(() => instrument ? [
    { key: 't1', label: 'Table 1 · Leadership Profile' },
    { key: 't2', label: 'Table 2 · Position Register' },
    { key: 'structural', label: 'Structural Assessment' },
    ...instrument.domains.map(d => ({ key: d.code, label: `${d.table} · ${d.title}`, domain: d })),
    { key: 'submit', label: 'Review & Submit' },
  ] : [], [instrument]);

  const save = useCallback(async (quiet) => {
    if (!a?.permissions.edit) return true;
    setBusy('save'); setError('');
    try {
      const payload = {
        ...Object.fromEntries(T1_KEYS.map(k => [k, t1[k] === '' ? null : t1[k]])),
        positions: positions.map(p => ({ ...p, age: p.age === '' ? null : Number(p.age) })),
        responses: Object.entries(responses).map(([no, r]) => ({ indicatorNo: Number(no), score: r.score ?? null, observation: r.observation })),
      };
      const r = await api.put(`/assessments/${id}`, payload);
      setValidation(r.data.data.validation);
      baseStamp.current = r.data.data.updatedAt;
      localStorage.removeItem(draftKey(id));
      setDirty(false);
      if (!quiet) setNotice('Draft saved.');
      return true;
    } catch (e) {
      if (isNetworkError(e)) { setOnline(false); if (!quiet) setNotice('No connection — your changes are kept on this device and will be saved when you are back online.'); }
      else setError(errorMessage(e));
      return false;
    } finally { setBusy(''); }
  }, [a, t1, positions, responses, id]);

  // Save automatically when the connection returns.
  const saveRef = useRef(save);
  saveRef.current = save;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const up = () => { setOnline(true); if (dirtyRef.current) saveRef.current(true).then(ok => ok && setNotice('Back online — changes kept on this device have been saved.')); };
    const down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  const go = async i => { if (dirty && online) await save(true); setStep(i); window.scrollTo(0, 0); };

  const submit = async () => {
    if (!online) { setSubmitErrors(['You are offline. Submission needs a connection; your changes are kept on this device.']); return; }
    if (!(await save(true))) return;
    setBusy('submit'); setSubmitErrors([]);
    try {
      await api.post(`/assessments/${id}/submit`);
      await load();
      setNotice('Assessment submitted. It is now with the reviewer and locked for editing.');
    } catch (e) {
      setSubmitErrors(e.response?.data?.errors || [errorMessage(e)]);
    } finally { setBusy(''); }
  };

  const upload = async (no, file) => {
    if (!file) return;
    if (dirty) await save(true);
    const fd = new FormData();
    fd.append('file', file); fd.append('entityType', 'lqor_response'); fd.append('entityId', `${id}:${no}`);
    try {
      const r = await api.post('/evidence', fd);
      setEvidence(ev => ({ ...ev, [no]: [...(ev[no] || []), r.data.data] }));
    } catch (e) { setError(errorMessage(e)); }
  };
  const removeEvidence = async (no, link) => {
    try { await api.delete(`/evidence/${link.id}`); setEvidence(ev => ({ ...ev, [no]: ev[no].filter(x => x.id !== link.id) })); } catch (e) { setError(errorMessage(e)); }
  };

  if (error && !a) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!a || !instrument) return <Loader />;

  const header = (
    <PageHeader
      back={{ to: `/associations/${a.associationId}`, label: a.association.name }}
      eyebrow={`Component One · LQoR Assessment Tool · ${a.round.title}`}
      title={a.association.name}
      subtitle="Measures the quality of representation women and youths get in organizational leadership."
      actions={<>
        <StatusBadge status={a.status} />
        <span className="text-xs text-earth-600">Version {a.version}</span>
        <Link className="btn-secondary text-xs" to="/print/lqor-form" target="_blank"><Printer size={14} /> Blank paper form</Link>
        {a.status === 'submitted' && a.permissions.review && <Link className="btn-primary" to={`/assessments/${id}/review`}>Review</Link>}
        {a.status === 'approved' && <Link className="btn-primary" to={`/assessments/${id}/scorecard`}>Scorecard</Link>}
      </>}
    />
  );

  if (!a.permissions.edit) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
        {header}
        <Alert kind="info" className="mb-5">{a.status === 'submitted' ? 'Submitted assessments are locked. Editing requires the reviewer to return the assessment to the assignee.' : a.status === 'approved' ? 'This assessment is approved and locked.' : 'Only the assignee can edit this assessment.'}</Alert>
        <Alert kind="success" className="mb-5">{notice}</Alert>
        <AssessmentRecord a={a} instrument={instrument} />
      </div>
    );
  }

  const cur = steps[step];
  const s = previewStructure(t1, positions);
  const scored = instrument.domains.flatMap(d => d.items).filter(i => responses[i.no]?.score).length;
  const lastFlag = a.reviews.find(r => r.decision === 'flagged');
  const setT = (k, v) => { setT1(prev => ({ ...prev, [k]: v })); setDirty(true); };
  const setP = (i, k, v) => { setPositions(ps => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p))); setDirty(true); };
  const setR = (no, k, v) => { setResponses(rs => ({ ...rs, [no]: { ...rs[no], [k]: v } })); setDirty(true); };
  const numInput = k => <input type="number" min="0" className="input" value={t1[k]} onChange={e => setT(k, e.target.value === '' ? '' : Number(e.target.value))} />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      {header}
      {!online && <Alert kind="warning" className="mb-4"><WifiOff size={14} className="inline mr-1" />You are offline. Keep working — changes are stored on this device and saved automatically when the connection returns. Evidence upload and submission need a connection.</Alert>}
      {deviceCopy && (
        <Alert kind="warning" className="mb-4">
          This device has unsaved changes from {format(new Date(deviceCopy.savedAt), 'd MMM yyyy HH:mm')}, but the assessment has changed on the server since then.
          <div className="flex gap-2 mt-2">
            <button className="btn-secondary text-xs" onClick={() => { applyDraft(deviceCopy); setDeviceCopy(null); setNotice('Device copy restored. Review it, then save to replace the server version.'); }}>Use this device’s copy</button>
            <button className="btn-secondary text-xs" onClick={() => { localStorage.removeItem(draftKey(id)); setDeviceCopy(null); }}>Discard it and keep the server version</button>
          </div>
        </Alert>
      )}
      {a.status === 'flagged' && lastFlag && <Alert kind="warning" className="mb-4"><b>Returned by reviewer (version {lastFlag.version}):</b> {lastFlag.comments}</Alert>}
      <div className="grid lg:grid-cols-[260px_1fr] gap-6">
        <nav className="card p-3 h-fit lg:sticky lg:top-4 space-y-1">
          {steps.map((st, i) => {
            const done = st.domain ? st.domain.items.every(it => responses[it.no]?.score) : st.key === 't1' ? s.t1LeaderTotal > 0 && t1.associationName : st.key === 't2' ? positions.length > 0 : false;
            return (
              <button key={st.key} onClick={() => go(i)} className={clsx('w-full text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2', i === step ? 'bg-growth-50 text-growth-800 font-semibold' : 'hover:bg-earth-50 text-gray-700')}>
                {done ? <CheckCircle2 size={14} className="text-growth-600 shrink-0" /> : <span className="w-3.5 h-3.5 rounded-full border border-earth-300 shrink-0" />}
                {st.label}
              </button>
            );
          })}
          <div className="px-3 pt-3 text-xs text-earth-600">
            <div className="h-2 bg-earth-100 rounded-full overflow-hidden mb-1"><div className="h-full bg-growth-500" style={{ width: `${validation?.completeness ?? 0}%` }} /></div>
            Completeness {validation?.completeness ?? 0}% · {scored}/20 indicators scored
          </div>
        </nav>

        <div className="space-y-5">
          <Alert onClose={() => setError('')}>{error}</Alert>
          <Alert kind="success" onClose={() => setNotice('')}>{notice}</Alert>

          {cur.key === 't1' && (
            <Section title={instrument.table1.title} subtitle={instrument.table1.intro}>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Name of Association/Cooperative"><input className="input" value={t1.associationName} onChange={e => setT('associationName', e.target.value)} /></Field>
                <Field label="Type of Association/Cooperative"><input className="input" value={t1.associationType} onChange={e => setT('associationType', e.target.value)} /></Field>
              </div>
              <h3 className="font-semibold mt-6 mb-2">Total Number of Members (1+2+3+4): <span className="font-mono">{s.t1Members}</span></h3>
              <div className="grid md:grid-cols-2 gap-4">
                {instrument.table1.members.map(f => <Field key={f.key} label={f.label}>{numInput(f.key)}</Field>)}
                {instrument.table1.pwd.map(f => <Field key={f.key} label={f.label}>{numInput(f.key)}</Field>)}
              </div>
              <h3 className="font-semibold mt-6 mb-2">Total Leadership Positions (i+ii+iii+iv): <span className="font-mono">{s.t1LeaderTotal}</span></h3>
              <div className="grid md:grid-cols-2 gap-4">
                {instrument.table1.leaders.map(f => <Field key={f.key} label={f.label}>{numInput(f.key)}</Field>)}
                <Field label="Leadership selection method">
                  <select className="input" value={t1.selectionMethod} onChange={e => setT('selectionMethod', e.target.value)}>
                    <option value="">Election/Appointment/Others…</option>
                    {instrument.table1.selectionMethods.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                  {t1.selectionMethod === 'others' && <input className="input mt-2" placeholder="Describe" value={t1.selectionMethodOther} onChange={e => setT('selectionMethodOther', e.target.value)} />}
                </Field>
                <Field label="Definition of youth used by the association (Age range)">
                  <div className="flex items-center gap-2">{numInput('youthAgeMin')} to {numInput('youthAgeMax')}</div>
                </Field>
              </div>
            </Section>
          )}

          {cur.key === 't2' && (
            <Section title="Table 2: Leadership Position Register" subtitle="Record every leadership position and its holder. The register must match the Table 1 leadership counts."
              actions={positions.length === 0 && <button className="btn-secondary text-xs" onClick={() => { setPositions(instrument.defaultPositions.map(t => ({ title: t, sex: '', age: '', isPwd: false, keyDecisionRole: '' }))); setDirty(true); }}>Start with common positions</button>}>
              <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
                <b>Key decision role:</b> {instrument.keyDecisionRoles.map(k => `${k.level} = ${k.label}: ${k.description}`).join(' · ')}
              </div>
              <div className="overflow-x-auto"><table className="w-full text-sm min-w-[860px]">
                <thead className="text-left text-earth-600"><tr><th className="pb-2">Leadership Position</th><th>Holder (optional)</th><th className="w-28">Sex</th><th className="w-20">Age</th><th className="w-14">PWD</th><th className="w-52">Key decision role</th><th className="w-24">Category</th><th /></tr></thead>
                <tbody>
                  {positions.map((p, i) => (
                    <tr key={i} className="border-t border-earth-100">
                      <td className="py-1.5 pr-2"><input className="input py-1.5" value={p.title} onChange={e => setP(i, 'title', e.target.value)} /></td>
                      <td className="pr-2"><input className="input py-1.5" value={p.holderName || ''} onChange={e => setP(i, 'holderName', e.target.value)} /></td>
                      <td className="pr-2"><select className="input py-1.5" value={p.sex || ''} onChange={e => setP(i, 'sex', e.target.value)}><option value="">—</option><option value="female">Female</option><option value="male">Male</option></select></td>
                      <td className="pr-2"><input type="number" className="input py-1.5" value={p.age} onChange={e => setP(i, 'age', e.target.value)} /></td>
                      <td className="text-center"><input type="checkbox" checked={!!p.isPwd} onChange={e => setP(i, 'isPwd', e.target.checked)} /></td>
                      <td className="pr-2"><select className="input py-1.5" value={p.keyDecisionRole || ''} onChange={e => setP(i, 'keyDecisionRole', Number(e.target.value))}><option value="">Select…</option>{instrument.keyDecisionRoles.map(k => <option key={k.level} value={k.level}>{k.level} = {k.label}</option>)}</select></td>
                      <td className="text-xs text-earth-600">{p.keyDecisionRole > 1 && p.sex && p.age !== '' ? `${isYouth(Number(p.age)) ? 'Youth' : 'Adult'} ${p.sex}` : '—'}</td>
                      <td><button className="text-red-500 p-1" onClick={() => { setPositions(ps => ps.filter((_, j) => j !== i)); setDirty(true); }}><Trash2 size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <button className="btn-secondary text-xs mt-3" onClick={() => { setPositions(ps => [...ps, { title: '', sex: '', age: '', isPwd: false, keyDecisionRole: '' }]); setDirty(true); }}><Plus size={14} /> Add position</button>
              {s.mismatches.length > 0 && (
                <Alert kind="warning" className="mt-4">
                  Inconsistent totals — register vs Table 1: {s.mismatches.map(c => `${c.replace(/([A-Z])/g, ' $1').toLowerCase()} ${s.counts[c]} vs ${t1[`${c}Leaders`]}`).join('; ')}. Correct before submission.
                </Alert>
              )}
            </Section>
          )}

          {cur.key === 'structural' && (
            <Section title="Association Leadership Structural Profile / Assessment" subtitle="Calculated automatically from the Leadership Position Register. Underlying counts are preserved so percentages can be recalculated and audited.">
              <ul className="text-xs text-earth-600 list-disc pl-5 mb-4 space-y-0.5">{instrument.structuralGuide.map(g => <li key={g}>{g}</li>)}</ul>
              <div className="grid md:grid-cols-4 gap-3 text-sm mb-6">
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Women’s leadership representation</p><p className="text-2xl font-bold">{fmtPct(s.women.percent)}</p><p className="font-mono text-xs">{s.women.count} ÷ {s.women.denominator} × 100</p></div>
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Youth leadership representation</p><p className="text-2xl font-bold">{fmtPct(s.youth.percent)}</p><p className="font-mono text-xs">{s.youth.count} ÷ {s.youth.denominator} × 100</p></div>
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Women in key leadership positions</p><p className="text-2xl font-bold">{s.womenKey}</p><p className="text-xs">of {s.keyTotal} top-echelon positions</p></div>
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Youth in key leadership positions</p><p className="text-2xl font-bold">{s.youthKey}</p><p className="text-xs">of {s.keyTotal} top-echelon positions</p></div>
              </div>
              {s.total === 0 && <Alert kind="warning" className="mb-4">No occupied positions yet — percentages cannot be calculated (division by zero prevented).</Alert>}
              <Pyramid hierarchy={s.hierarchy} />
            </Section>
          )}

          {cur.domain && (
            <Section title={`${cur.domain.table} · ${cur.domain.code}. ${cur.domain.title}${cur.domain.subtitle ? ` (${cur.domain.subtitle})` : ''}`} subtitle={cur.domain.question}>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs mb-5">
                {instrument.scoreScale.map(sc => <div key={sc.score} className="rounded-lg bg-earth-50 p-2"><b>{sc.score} · {sc.label}</b><p className="text-earth-600">{sc.meaning}</p></div>)}
              </div>
              <div className="space-y-5">
                {cur.domain.items.map(item => {
                  const r = responses[item.no] || {};
                  return (
                    <div key={item.no} className="border border-earth-200 rounded-xl p-4">
                      <div className="flex gap-3">
                        <span className="font-mono font-bold text-growth-700">{item.no}</span>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900">{item.text}</p>
                          <p className="text-sm text-earth-600 mt-0.5"><i>What to measure:</i> {item.measure}</p>
                          <div className="flex gap-2 mt-3">
                            {[1, 2, 3, 4, 5].map(n => (
                              <button key={n} type="button" title={instrument.scoreScale[n - 1].meaning} onClick={() => setR(item.no, 'score', n)}
                                className={clsx('w-11 h-11 rounded-xl border-2 font-bold', r.score === n ? 'bg-growth-600 border-growth-600 text-white' : 'border-earth-200 hover:border-growth-400')}>{n}</button>
                            ))}
                            {r.score && <span className="self-center text-sm text-earth-700 ml-2">{instrument.scoreScale[r.score - 1].label}</span>}
                          </div>
                          <textarea className="input mt-3" rows={2} placeholder="Additional observations (for reviewer)" value={r.observation || ''} onChange={e => setR(item.no, 'observation', e.target.value)} />
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            {(evidence[item.no] || []).map(f => <EvidenceFile key={f.id} file={f} onRemove={() => removeEvidence(item.no, f)} />)}
                            <label className="inline-flex items-center gap-1 text-xs text-growth-700 font-semibold cursor-pointer">
                              <Upload size={13} /> Upload supporting evidence
                              <input type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={e => { upload(item.no, e.target.files[0]); e.target.value = ''; }} />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {cur.key === 'submit' && (
            <Section title="Review & Submit" subtitle="On submission the platform validates required fields, calculates completeness, timestamps the submission and moves the assessment to the reviewer. Submitted responses remain auditable.">
              <div className="grid md:grid-cols-3 gap-3 mb-5">
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Completeness</p><p className="text-2xl font-bold">{validation?.completeness ?? 0}%</p></div>
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Indicators scored</p><p className="text-2xl font-bold">{scored}/20</p></div>
                <div className="rounded-xl bg-earth-50 p-4"><p className="text-xs text-earth-600">Version</p><p className="text-2xl font-bold">{a.version}</p></div>
              </div>
              {dirty && <Alert kind="info" className="mb-3">You have unsaved changes; they will be saved before submission.</Alert>}
              <ErrorList errors={submitErrors.length ? submitErrors : validation?.errors} title={submitErrors.length ? 'Submission blocked:' : 'Outstanding before submission:'} />
              {validation?.warnings?.map(w => <Alert key={w} kind="warning" className="mt-2">{w}</Alert>)}
              {!validation?.errors?.length && !submitErrors.length && <Alert kind="success" className="mt-2">All required fields are complete and totals are consistent.</Alert>}
              <button className="btn-primary mt-5" disabled={busy === 'submit'} onClick={submit}><Send size={15} /> {busy === 'submit' ? 'Submitting…' : `Submit version ${a.version} for review`}</button>
            </Section>
          )}

          <div className="flex justify-between">
            <button className="btn-secondary" disabled={step === 0} onClick={() => go(step - 1)}><ChevronLeft size={15} /> Previous</button>
            <button className="btn-secondary" disabled={busy === 'save'} onClick={() => save()}><Save size={15} /> {busy === 'save' ? 'Saving…' : dirty ? (online ? 'Save draft' : 'Kept on this device') : 'Saved'}</button>
            <button className="btn-primary" disabled={step === steps.length - 1} onClick={() => go(step + 1)}>Next <ChevronRight size={15} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
