import { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { CheckCircle2, Circle, CircleDot, Users, ClipboardList, LayoutGrid, LineChart, Printer, Pencil, Flag } from 'lucide-react';
import clsx from 'clsx';
import api from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage, fullName } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader, Modal, Field } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge } from '../components/ilm.jsx';
import AssociationModal from '../components/AssociationModal.jsx';

function journey(a) {
  const assessments = a.lqorAssessments;
  const latest = assessments[0];
  const approved = assessments.filter(x => x.status === 'approved');
  const modules = a.canvasPlan?.modules || [];
  const improvement = a.actionPlans.filter(x => x.kind === 'improvement');
  const founding = a.actionPlans.filter(x => x.kind === 'founding');
  const lqorLink = latest ? `/assessments/${latest.id}` : null;
  const scoreLink = approved[0] ? `/assessments/${approved[0].id}/scorecard` : null;
  const canvas = `/associations/${a.id}/canvas`;
  const lqorSteps = [
    { label: 'Table 1', done: latest?._count.positions > 0 || approved.length > 0, to: lqorLink },
    { label: 'Table 2', done: latest?._count.positions > 0 || approved.length > 0, to: lqorLink },
    { label: 'Structural Assessment', done: latest?._count.positions > 0 || approved.length > 0, to: lqorLink },
    { label: 'LQoR Tables 4A to 4E', done: (latest?._count.responses >= 20 && latest.status !== 'draft') || approved.length > 0, to: lqorLink },
    { label: 'Review', done: approved.length > 0, current: latest?.status === 'submitted', to: latest ? `/assessments/${latest.id}/review` : null },
    { label: 'Score', done: approved.length > 0, to: scoreLink },
    { label: 'Diagnosis', done: a.diagnoses.length > 0, to: scoreLink },
  ];
  const tail = [
    { label: a.entryPathway === 'formation' ? 'Canvas Refinement' : 'ILM Canvas', done: approved.length > 0 && modules.some(m => m.selectedIntervention), to: approved.length ? canvas : null },
    { label: 'Action Plan', done: improvement.length > 0, to: `/action-plans?associationId=${a.id}` },
    { label: 'Dashboard', done: improvement.some(x => x.status !== 'not_started'), to: '/' },
    { label: 'Reassessment', done: approved.length >= 2, to: `/associations/${a.id}/progress` },
  ];
  if (a.entryPathway === 'existing') {
    return [
      { label: 'Association Setup', done: !!a.registration },
      { label: 'Assessment Round', done: a.roundParticipations.length > 0 || assessments.length > 0, to: '/assessment-rounds' },
      ...lqorSteps, ...tail,
    ];
  }
  const agreed = modules.filter(m => m.agreedDesign).length;
  return [
    { label: 'Association Setup', done: !!a.registration },
    { label: 'Formation Profile', done: !!a.formationProfile, to: `/associations/${a.id}/formation` },
    { label: `ILM Canvas Formation Mode (${agreed}/10 agreed)`, done: agreed === 10, to: a.formationProfile ? canvas : null },
    { label: 'Participatory Design', done: agreed === 10, to: a.formationProfile ? canvas : null },
    { label: 'Approval', done: a.blueprints.length > 0, to: a.formationProfile ? canvas : null },
    { label: 'Founding Inclusive Leadership Blueprint', done: a.blueprints.length > 0, to: a.blueprints[0] ? `/associations/${a.id}/blueprints/${a.blueprints[0].id}` : null },
    { label: 'Founding Action Plan', done: founding.length > 0, to: `/action-plans?associationId=${a.id}&kind=founding` },
    { label: 'Formation / Implementation', done: founding.length > 0 && founding.every(x => x.status === 'completed') || !!a.leadershipEstablishedAt },
    { label: 'Actual Leadership Structure', done: !!a.leadershipEstablishedAt },
    { label: 'Assessment Round', done: a.leadershipEstablishedAt && (a.roundParticipations.length > 0 || assessments.length > 0), to: '/assessment-rounds' },
    ...lqorSteps, ...tail,
  ];
}

export default function AssociationProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole, hasPermission } = useAuth();
  const staff = hasRole('super_admin') || hasRole('program_manager');
  const field = hasRole('facilitator') || hasRole('association_leader');
  const [a, setA] = useState(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);

  const load = useCallback(() => api.get(`/associations/${id}`).then(r => setA(r.data.data)).catch(e => setError(errorMessage(e))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error && !a) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!a) return <Loader />;

  const steps = journey(a);
  const firstOpen = steps.findIndex(s => !s.done);
  const canLqor = a.entryPathway === 'existing' || a.leadershipEstablishedAt;
  const reg = a.registration;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-6">
      <PageHeader
        back={{ to: '/associations', label: 'Associations' }}
        eyebrow={a.entryPathway === 'formation' ? 'New Association / Cooperative Formation' : 'Existing Association / Cooperative'}
        title={a.formationProfile?.proposedName && a.entryPathway === 'formation' ? `${a.name}` : a.name}
        subtitle={[a.associationType, a.valueChain, a.state, a.lga, a.community].filter(Boolean).join(' · ')}
        actions={<>
          {hasPermission('edit_association') && <button className="btn-secondary" onClick={() => setModal('edit')}><Pencil size={15} /> Edit setup</button>}
          <Link className="btn-secondary" to={`/associations/${id}/report`}><Printer size={15} /> Report</Link>
          {canLqor && (staff || field) && <button className="btn-primary" onClick={() => setModal('start')}><ClipboardList size={15} /> Start LQoR assessment</button>}
        </>}
      />
      <Alert onClose={() => setError('')}>{error}</Alert>

      {/* Workflow journey */}
      <Section title="Workflow" subtitle={a.entryPathway === 'formation' ? 'New associations begin with the Canvas for design and later enter the LQoR pathway once actual leadership exists.' : 'Existing associations begin with diagnosis and then use the Canvas for redesign.'}>
        <ol className="flex flex-wrap gap-2">
          {steps.map((s, i) => {
            const Icon = s.done ? CheckCircle2 : i === firstOpen || s.current ? CircleDot : Circle;
            const body = (
              <span className={clsx('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border',
                s.done ? 'bg-growth-50 border-growth-200 text-growth-800' : i === firstOpen ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-white border-earth-200 text-earth-500')}>
                <Icon size={13} /> {s.label}
              </span>
            );
            return <li key={s.label + i} className="flex items-center gap-2">{s.to ? <Link to={s.to}>{body}</Link> : body}{i < steps.length - 1 && <span className="text-earth-300">→</span>}</li>;
          })}
        </ol>
      </Section>

      <div className="grid lg:grid-cols-3 gap-6">
        <Section title="Registration Status">
          {reg ? (
            <dl className="text-sm space-y-1.5">
              <div className="flex justify-between"><dt className="text-earth-600">CAC Registration Status</dt><dd className="font-semibold capitalize">{reg.cacStatus.replace(/_/g, ' ')}</dd></div>
              <div className="flex justify-between"><dt className="text-earth-600">Seed producer</dt><dd className="font-semibold">{reg.isSeedProducer ? 'Yes' : 'No'}</dd></div>
              {reg.isSeedProducer && <div className="flex justify-between"><dt className="text-earth-600">NASC Registration Status</dt><dd className="font-semibold capitalize">{reg.nascStatus?.replace(/_/g, ' ')}{reg.nascYear ? ` (${reg.nascYear})` : ''}</dd></div>}
            </dl>
          ) : <Alert kind="warning">Registration is incomplete. An assessment cannot be created until it is completed.</Alert>}
        </Section>

        <Section title="Assigned participants" actions={staff && <button className="text-xs text-growth-700 font-semibold" onClick={() => setModal('members')}><Users size={13} className="inline" /> Assign</button>}>
          {a.members.length ? (
            <ul className="text-sm space-y-1.5">
              {a.members.map(m => <li key={m.id} className="flex justify-between"><span>{fullName(m.user)}</span><span className="text-xs text-earth-500">{m.user.userRoles.map(r => r.role.name).join(', ')}</span></li>)}
            </ul>
          ) : <p className="text-sm text-earth-500">No facilitators or association leaders assigned.</p>}
        </Section>

        <Section title="ILM Canvas">
          <p className="text-sm text-earth-600 mb-3">
            {a.canvasPlan ? `${a.canvasPlan.mode === 'formation' ? 'Formation mode' : 'Diagnosis & redesign mode'} · ${a.canvasPlan.modules.filter(m => m.agreedDesign || m.selectedIntervention).length}/10 modules with decisions`
              : a.entryPathway === 'formation' ? (a.formationProfile ? 'Ready to start participatory design.' : 'Complete the Formation Profile to open the Canvas.')
                : 'Opens after the LQoR assessment is approved and diagnosed.'}
          </p>
          <Link to={`/associations/${id}/canvas`} className="btn-secondary text-sm"><LayoutGrid size={15} /> Open Canvas</Link>
        </Section>
      </div>

      {a.entryPathway === 'formation' && (
        <Section title="Formation" subtitle="Formation Mode produces a design record, not an LQoR score.">
          <div className="grid md:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="font-semibold mb-1">Formation Profile</p>
              {a.formationProfile ? (
                <>
                  <p>{a.formationProfile.proposedName} · <StatusBadge status={a.formationProfile.formationStatus} /></p>
                  <p className="text-earth-600 mt-1">Intended membership: {a.formationProfile.intendedTotalMembers}</p>
                </>
              ) : <p className="text-earth-500">Not yet completed.</p>}
              <Link to={`/associations/${id}/formation`} className="text-growth-700 font-semibold text-xs mt-2 inline-block">{a.formationProfile ? 'Edit' : 'Complete'} Formation Profile →</Link>
            </div>
            <div>
              <p className="font-semibold mb-1">Founding Inclusive Leadership Blueprint</p>
              {a.blueprints.length ? a.blueprints.map(b => (
                <Link key={b.id} to={`/associations/${id}/blueprints/${b.id}`} className="block text-growth-700 hover:underline">Version {b.version} · {format(new Date(b.approvedAt), 'd MMM yyyy')} · {b.approvingAuthority}</Link>
              )) : <p className="text-earth-500">Generated when the Canvas design is approved.</p>}
            </div>
            <div>
              <p className="font-semibold mb-1">Transition to LQoR</p>
              {a.leadershipEstablishedAt ? (
                <p className="text-growth-700">Leadership established on {format(new Date(a.leadershipEstablishedAt), 'd MMM yyyy')}. “{a.leadershipEstablishedNote}”</p>
              ) : (
                <>
                  <p className="text-earth-600 mb-2">Once leadership positions are occupied, record the transition to activate the existing association assessment pathway.</p>
                  {(staff || field) && <button className="btn-secondary text-xs" onClick={() => setModal('establish')}><Flag size={13} /> Leadership established</button>}
                </>
              )}
            </div>
          </div>
        </Section>
      )}

      <Section title="LQoR assessments" subtitle="Every assessment and reassessment retains its round so longitudinal comparisons remain traceable."
        actions={a.lqorAssessments.filter(x => x.status === 'approved').length > 0 && <Link to={`/associations/${id}/progress`} className="btn-secondary text-xs"><LineChart size={14} /> Baseline → Follow up</Link>}>
        {a.lqorAssessments.length ? (
          <table className="w-full text-sm">
            <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Round</th><th>Status</th><th>Assignee</th><th>Result</th><th></th></tr></thead>
            <tbody>
              {a.lqorAssessments.map(x => (
                <tr key={x.id} className="border-b border-earth-100">
                  <td className="py-2">{x.round.title} <StatusBadge status={x.round.roundType} />{x.attempt > 1 && <span className="text-xs text-earth-500"> · attempt {x.attempt}</span>}</td>
                  <td><StatusBadge status={x.status} /></td>
                  <td>{fullName(x.assignedTo)}</td>
                  <td>{x.result ? <BandBadge band={x.result.band} stage={x.result.rbetStage} score={x.result.totalScore} /> : '—'}</td>
                  <td className="text-right space-x-3 text-xs font-semibold">
                    <Link className="text-growth-700" to={`/assessments/${x.id}`}>{['draft', 'flagged'].includes(x.status) ? 'Continue' : 'View'}</Link>
                    {x.status === 'approved' && <Link className="text-growth-700" to={`/assessments/${x.id}/scorecard`}>Scorecard</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-earth-500">{canLqor ? 'No assessment yet.' : 'LQoR is not applicable before an actual leadership structure exists.'}</p>}
      </Section>

      {modal === 'edit' && <AssociationModal initial={{ ...a, lockedPathway: a.lqorAssessments.length > 0 || !!a.canvasPlan }} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {modal === 'members' && <MembersModal association={a} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {modal === 'establish' && <EstablishModal association={a} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {modal === 'start' && <StartAssessmentModal association={a} staff={staff} onClose={() => setModal(null)} onCreated={x => navigate(`/assessments/${x.id}`)} />}
    </div>
  );
}

function MembersModal({ association, onClose, onSaved }) {
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(association.members.map(m => m.userId));
  const [error, setError] = useState('');
  useEffect(() => { api.get('/users/assignable').then(r => setUsers(r.data.data.filter(u => u.roles.some(x => ['facilitator', 'association_leader'].includes(x))))); }, []);
  const save = async () => {
    try { await api.put(`/associations/${association.id}/members`, { userIds: selected }); onSaved(); } catch (e) { setError(errorMessage(e)); }
  };
  return (
    <Modal title="Assign facilitators and association leaders" onClose={onClose}>
      <Alert>{error}</Alert>
      <div className="space-y-2 max-h-80 overflow-y-auto my-3">
        {users.map(u => (
          <label key={u.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selected.includes(u.id)} onChange={e => setSelected(s => e.target.checked ? [...s, u.id] : s.filter(x => x !== u.id))} />
            {fullName(u)} <span className="text-xs text-earth-500">({u.roles.map(r => r.replace(/_/g, ' ')).join(', ')})</span>
          </label>
        ))}
        {!users.length && <p className="text-sm text-earth-500">No active facilitators or association leaders. Invite them from Users.</p>}
      </div>
      <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></div>
    </Modal>
  );
}

function EstablishModal({ association, onClose, onSaved }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const save = async () => {
    try { await api.post(`/associations/${association.id}/establish-leadership`, { note }); onSaved(); } catch (e) { setError(errorMessage(e)); }
  };
  return (
    <Modal title="Transition from Formation Mode to LQoR Assessment" onClose={onClose}>
      <p className="text-sm text-earth-700 mb-3">Once the new association has established its actual leadership structure and leadership positions are occupied, the platform transitions it to Existing Association Assessment Mode. The first LQoR assessment then establishes the empirical baseline and is linked to the Founding Blueprint.</p>
      <Alert>{error}</Alert>
      <Field label="Confirmation (how and when leadership was established) *" className="mt-3">
        <textarea className="input" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Inaugural election held on 12 March; all executive positions filled." />
      </Field>
      <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Record leadership established</button></div>
    </Modal>
  );
}

export function StartAssessmentModal({ association, staff, onClose, onCreated }) {
  const [rounds, setRounds] = useState([]);
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({ roundId: '', assignedToId: '', exceptionReason: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api.get('/assessment-rounds', { params: { status: 'active' } }).then(r => setRounds(r.data.data));
    if (staff) api.get('/users/assignable').then(r => setUsers(r.data.data.filter(u => u.roles.some(x => ['facilitator', 'association_leader', 'program_manager', 'super_admin'].includes(x)))));
  }, [staff]);
  const existing = association.lqorAssessments?.find(x => x.round.id === f.roundId);
  const participant = rounds.find(r => r.id === f.roundId)?.participants.find(p => p.associationId === association.id);
  const save = async () => {
    setSaving(true); setError('');
    try {
      const r = await api.post('/assessments', { associationId: association.id, ...f, assignedToId: f.assignedToId || undefined, exceptionReason: f.exceptionReason || undefined });
      onCreated(r.data.data);
    } catch (e) { setError(errorMessage(e)); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Start LQoR assessment — ${association.name}`} onClose={onClose}>
      <div className="space-y-4">
        <Alert>{error}</Alert>
        <Field label="Assessment round (active) *">
          <select className="input" value={f.roundId} onChange={e => setF({ ...f, roundId: e.target.value })}>
            <option value="">Select…</option>
            {rounds.map(r => <option key={r.id} value={r.id}>{r.title}{r.period ? ` (${r.period})` : ''} · {r.roundType}</option>)}
          </select>
        </Field>
        {f.roundId && !participant && <Alert kind="info">This association is not yet a participant in this round.{staff ? ' It will be added automatically.' : ' Ask the Program Manager to add it.'}</Alert>}
        {participant?.deadline && <p className="text-xs text-earth-600">Assessment deadline: {format(new Date(participant.deadline), 'd MMM yyyy')}</p>}
        {staff && (
          <Field label="Assign to (facilitator / association leader)">
            <select className="input" value={f.assignedToId} onChange={e => setF({ ...f, assignedToId: e.target.value })}>
              <option value="">Myself</option>
              {users.map(u => <option key={u.id} value={u.id}>{fullName(u)} ({u.roles.map(r => r.replace(/_/g, ' ')).join(', ')})</option>)}
            </select>
          </Field>
        )}
        {existing && (
          staff ? (
            <Field label="Exception reason (required for a second assessment in the same round) *">
              <textarea className="input" rows={2} value={f.exceptionReason} onChange={e => setF({ ...f, exceptionReason: e.target.value })} />
            </Field>
          ) : <Alert kind="warning">An assessment already exists for this association in this round. Only a Program Manager can permit a second one.</Alert>
        )}
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!f.roundId || saving} onClick={save}>{saving ? 'Creating…' : 'Create assessment'}</button></div>
      </div>
    </Modal>
  );
}
