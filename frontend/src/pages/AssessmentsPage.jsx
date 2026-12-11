import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus, ClipboardList, Printer } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage, fullName } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Alert, Loader, Modal, Field, Empty } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge } from '../components/ilm.jsx';
import { StartAssessmentModal } from './AssociationProfilePage.jsx';

export default function AssessmentsPage() {
  const { hasRole } = useAuth();
  const staff = hasRole('super_admin') || hasRole('program_manager');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [list, setList] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [filters, setFilters] = useState({ status: params.get('status') || '', roundId: params.get('roundId') || '' });
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const [starting, setStarting] = useState(null);

  useEffect(() => { api.get('/assessment-rounds').then(r => setRounds(r.data.data)).catch(() => {}); }, []);
  useEffect(() => {
    api.get('/assessments', { params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) }).then(r => setList(r.data.data)).catch(e => setError(errorMessage(e)));
  }, [filters]);

  const open = a => (a.status === 'approved' ? `/assessments/${a.id}/scorecard` : a.status === 'submitted' && (staff || hasRole('reviewer')) ? `/assessments/${a.id}/review` : `/assessments/${a.id}`);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
      <PageHeader
        title="LQoR Assessments"
        subtitle="One assessment per association per round. Each records Table 1, the Leadership Position Register and Tables 4A–4E, then moves through submission and review."
        actions={<>
          <Link className="btn-secondary" to="/print/lqor-form" target="_blank"><Printer size={15} /> Blank paper form</Link>
          {(staff || hasRole('facilitator') || hasRole('association_leader')) && <button className="btn-primary" onClick={() => setPicking(true)}><Plus size={15} /> Start assessment</button>}
        </>}
      />
      <Alert className="mb-4">{error}</Alert>
      <div className="flex gap-3 mb-4">
        <select className="input w-56" value={filters.roundId} onChange={e => setFilters(f => ({ ...f, roundId: e.target.value }))}><option value="">All rounds</option>{rounds.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select>
        <select className="input w-48" value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}><option value="">All statuses</option>{['draft', 'submitted', 'flagged', 'approved'].map(s => <option key={s} value={s} className="capitalize">{s}</option>)}</select>
      </div>
      {!list ? <Loader /> : list.length === 0 ? <div className="card"><Empty icon={ClipboardList}>No assessments match.</Empty></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-earth-50 text-left text-earth-600"><tr><th className="p-3">Association</th><th>Round</th><th>Assigned to</th><th>Status</th><th>Version</th><th>Result</th><th>Updated</th></tr></thead>
            <tbody>
              {list.map(a => (
                <tr key={a.id} className="border-t border-earth-100 hover:bg-earth-50/50">
                  <td className="p-3"><Link className="font-semibold text-growth-700 hover:underline" to={open(a)}>{a.association.name}</Link>{a.attempt > 1 && <span className="text-xs text-amber-700 ml-1">(attempt {a.attempt})</span>}</td>
                  <td>{a.round.title} <span className="text-xs text-earth-500 capitalize">· {a.round.roundType}</span></td>
                  <td>{fullName(a.assignedTo)}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>{a.version}</td>
                  <td>{a.result ? <BandBadge band={a.result.band} stage={a.result.rbetStage} score={a.result.totalScore} /> : '—'}</td>
                  <td className="text-xs text-earth-500">{format(new Date(a.updatedAt), 'd MMM yyyy')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {picking && <PickAssociation onClose={() => setPicking(false)} onPick={a => { setPicking(false); setStarting(a); }} />}
      {starting && <StartAssessmentModal association={starting} staff={staff} onClose={() => setStarting(null)} onCreated={a => navigate(`/assessments/${a.id}`)} />}
    </div>
  );
}

function PickAssociation({ onClose, onPick }) {
  const [list, setList] = useState(null);
  const [id, setId] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/associations').then(r => setList(r.data.data)).catch(e => setErr(errorMessage(e))); }, []);
  const pick = async () => {
    try { const r = await api.get(`/associations/${id}`); onPick(r.data.data); } catch (e) { setErr(errorMessage(e)); }
  };
  const chosen = list?.find(a => a.id === id);
  const blocked = chosen && chosen.entryPathway === 'formation' && !chosen.leadershipEstablishedAt;
  return (
    <Modal title="Start LQoR assessment" onClose={onClose}>
      <div className="space-y-3">
        <Alert>{err}</Alert>
        <Field label="Association">
          <select className="input" value={id} onChange={e => setId(e.target.value)}>
            <option value="">Select…</option>
            {list?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        {blocked && <Alert kind="info">This association is on the formation pathway. LQoR becomes available after the Founding Blueprint is approved and leadership is established.</Alert>}
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!id || blocked} onClick={pick}>Continue</button></div>
      </div>
    </Modal>
  );
}
