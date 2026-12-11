import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { Plus, Play, Lock, Users, Pencil } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage, fullName } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Alert, Loader, Modal, Field, Empty } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const d = v => (v ? format(new Date(v), 'd MMM yyyy') : '—');

export default function AssessmentRoundsPage() {
  const { hasRole } = useAuth();
  const manage = hasRole('super_admin') || hasRole('program_manager');
  const [rounds, setRounds] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [participants, setParticipants] = useState(null);

  const load = useCallback(() => api.get('/assessment-rounds').then(r => setRounds(r.data.data)).catch(e => setError(errorMessage(e))), []);
  useEffect(() => { load(); }, [load]);

  const act = async (r, action) => {
    setError('');
    try { await api.post(`/assessment-rounds/${r.id}/${action}`); load(); } catch (e) { setError(errorMessage(e)); }
  };

  if (!rounds) return <Loader />;
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
      <PageHeader
        title="Assessment Rounds"
        subtitle="The Program Manager creates each round with its period, participating associations, assigned facilitators and deadlines. Rounds are immutable once an assessment in them is approved."
        actions={manage && <button className="btn-primary" onClick={() => setEditing({})}><Plus size={15} /> New round</button>}
      />
      <Alert className="mb-4" onClose={() => setError('')}>{error}</Alert>
      {rounds.length === 0 ? <div className="card"><Empty>No assessment rounds yet.</Empty></div> : (
        <div className="space-y-4">
          {rounds.map(r => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2"><h3 className="font-display font-bold text-lg">{r.title}</h3><StatusBadge status={r.status} /><StatusBadge status={r.roundType} /></div>
                  <p className="text-sm text-earth-600">{r.period && <>{r.period} · </>}{d(r.startDate)} – {d(r.endDate)} · {r._count.lqorAssessments} assessment(s)</p>
                  {r.description && <p className="text-sm mt-1">{r.description}</p>}
                </div>
                {manage && (
                  <div className="flex flex-wrap gap-2 items-start">
                    <button className="btn-secondary text-xs" onClick={() => setParticipants(r)} disabled={['closed', 'archived'].includes(r.status)}><Users size={14} /> Participants</button>
                    <button className="btn-secondary text-xs" onClick={() => setEditing(r)}><Pencil size={14} /> Edit</button>
                    {r.status === 'draft' && <button className="btn-primary text-xs" onClick={() => act(r, 'activate')}><Play size={14} /> Activate</button>}
                    {r.status === 'active' && <button className="btn-secondary text-xs" onClick={() => window.confirm('Close this round? No new assessments can be started.') && act(r, 'close')}><Lock size={14} /> Close</button>}
                  </div>
                )}
              </div>
              {r.participants.length > 0 && (
                <table className="w-full text-sm mt-4">
                  <thead className="text-left text-earth-600 border-b"><tr><th className="py-1.5">Participating association</th><th>Pathway</th><th>Facilitator</th><th>Deadline</th></tr></thead>
                  <tbody>{r.participants.map(p => (
                    <tr key={p.id} className="border-b border-earth-100">
                      <td className="py-1.5">{p.association.name}</td>
                      <td><StatusBadge status={p.association.entryPathway} /></td>
                      <td>{p.facilitator ? fullName(p.facilitator) : <span className="text-earth-400">Unassigned</span>}</td>
                      <td className={p.deadline && new Date(p.deadline) < new Date() ? 'text-red-600' : ''}>{d(p.deadline)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
      {editing && <RoundModal round={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {participants && <ParticipantsModal round={participants} onClose={() => setParticipants(null)} onSaved={() => { setParticipants(null); load(); }} />}
    </div>
  );
}

function RoundModal({ round, onClose, onSaved }) {
  const iso = v => (v ? new Date(v).toISOString().slice(0, 10) : '');
  const [f, setF] = useState({ title: round.title || '', period: round.period || '', roundType: round.roundType || 'baseline', description: round.description || '', startDate: iso(round.startDate), endDate: iso(round.endDate) });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setErr('');
    try { round.id ? await api.put(`/assessment-rounds/${round.id}`, f) : await api.post('/assessment-rounds', f); onSaved(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={round.id ? 'Edit round' : 'New assessment round'} onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <Field label="Round name *"><input className="input" value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. 2027 Baseline LQoR" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Period"><input className="input" value={f.period} onChange={e => set('period', e.target.value)} placeholder="e.g. Q1 2027" /></Field>
          <Field label="Round type"><select className="input" value={f.roundType} onChange={e => set('roundType', e.target.value)}><option value="baseline">Baseline</option><option value="reassessment">Reassessment (follow up)</option></select></Field>
          <Field label="Start date *"><input type="date" className="input" value={f.startDate} onChange={e => set('startDate', e.target.value)} /></Field>
          <Field label="End date *"><input type="date" className="input" value={f.endDate} onChange={e => set('endDate', e.target.value)} /></Field>
        </div>
        <Field label="Description"><textarea className="input" rows={2} value={f.description} onChange={e => set('description', e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !f.title || !f.startDate || !f.endDate} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></div>
      </div>
    </Modal>
  );
}

function ParticipantsModal({ round, onClose, onSaved }) {
  const [associations, setAssociations] = useState([]);
  const [users, setUsers] = useState([]);
  const [list, setList] = useState(round.participants.map(p => ({ associationId: p.associationId, facilitatorId: p.facilitatorId || '', deadline: p.deadline ? p.deadline.slice(0, 10) : '' })));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get('/associations').then(r => setAssociations(r.data.data));
    api.get('/users/assignable').then(r => setUsers(r.data.data.filter(u => u.roles.some(x => ['facilitator', 'association_leader'].includes(x)))));
  }, []);
  const toggle = (a, on) => setList(l => (on ? [...l, { associationId: a.id, facilitatorId: '', deadline: round.endDate?.slice(0, 10) || '' }] : l.filter(x => x.associationId !== a.id)));
  const set = (id, k, v) => setList(l => l.map(x => (x.associationId === id ? { ...x, [k]: v } : x)));
  const save = async () => {
    setBusy(true); setErr('');
    try { await api.put(`/assessment-rounds/${round.id}/participants`, { participants: list }); onSaved(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal wide title={`Participants — ${round.title}`} onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <p className="text-sm text-earth-600">Associations must have completed registration. Formation-pathway associations can take part once their leadership has been established.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-earth-600 border-b"><tr><th className="py-2 w-8" /><th>Association</th><th>Facilitator</th><th>Deadline</th></tr></thead>
          <tbody>
            {associations.map(a => {
              const p = list.find(x => x.associationId === a.id);
              const blocked = a.entryPathway === 'formation' && !a.leadershipEstablishedAt;
              return (
                <tr key={a.id} className="border-b border-earth-100">
                  <td className="py-1.5"><input type="checkbox" checked={!!p} disabled={blocked && !p} onChange={e => toggle(a, e.target.checked)} /></td>
                  <td>{a.name} <span className="text-xs text-earth-500">{a.entryPathway === 'formation' ? (blocked ? '· formation, leadership not yet established' : '· formation') : ''}</span></td>
                  <td>{p && <select className="input py-1" value={p.facilitatorId} onChange={e => set(a.id, 'facilitatorId', e.target.value)}><option value="">Unassigned</option>{users.map(u => <option key={u.id} value={u.id}>{fullName(u)}</option>)}</select>}</td>
                  <td>{p && <input type="date" className="input py-1" value={p.deadline} onChange={e => set(a.id, 'deadline', e.target.value)} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : `Save ${list.length} participant(s)`}</button></div>
      </div>
    </Modal>
  );
}
