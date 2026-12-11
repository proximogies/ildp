import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Plus, Search, Building2, FileUp } from 'lucide-react';
import ImportAssociationsModal from '../components/ImportAssociationsModal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import AssociationModal from '../components/AssociationModal.jsx';
import { PageHeader, Empty, Alert } from '../components/ui.jsx';
import { BandBadge } from '../components/ilm.jsx';

export default function AssociationsPage() {
  const { hasPermission } = useAuth();
  const [associations, setAssociations] = useState([]);
  const [search, setSearch] = useState('');
  const [pathway, setPathway] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');

  const load = () => {
    setLoading(true);
    api.get('/associations', { params: { search, pathway: pathway || undefined, limit: 200 } })
      .then(r => setAssociations(r.data.data)).finally(() => setLoading(false));
  };
  useEffect(load, [search, pathway]);

  const stageOf = a => {
    if (a.entryPathway === 'formation' && !a.leadershipEstablishedAt) {
      if (!a.formationProfile) return 'Formation Profile pending';
      return a._count.blueprints ? 'Blueprint approved' : 'Canvas design in progress';
    }
    const last = a.lqorAssessments[0];
    if (!last) return 'Awaiting LQoR assessment';
    return null;
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        title="Associations"
        subtitle="Agricultural associations and cooperatives being assessed or formed. Registration must be completed before an assessment can be created."
        actions={hasPermission('create_association') && <>
          <button className="btn-secondary" onClick={() => setImporting(true)}><FileUp size={16} /> Import from spreadsheet</button>
          <button className="btn-primary" onClick={() => setShowModal(true)}><Plus size={16} /> Register association</button>
        </>}
      />
      <Alert kind="success" className="mb-4" onClose={() => setNotice('')}>{notice}</Alert>
      {importing && <ImportAssociationsModal onClose={() => setImporting(false)} onDone={n => { setImporting(false); setNotice(`${n} association(s) imported with their registration status.`); load(); }} />}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input pl-9" placeholder="Search associations…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="input w-64" value={pathway} onChange={e => setPathway(e.target.value)}>
          <option value="">All pathways</option>
          <option value="existing">Existing Association / Cooperative</option>
          <option value="formation">New Association / Cooperative Formation</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-earth-50 text-left text-earth-700">
            <tr><th className="p-3">Association</th><th className="p-3">Pathway</th><th className="p-3">Registration</th><th className="p-3">Latest LQoR</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {!loading && associations.length === 0 && <tr><td colSpan={5}><Empty icon={Building2}>No associations yet</Empty></td></tr>}
            {associations.map(a => {
              const last = a.lqorAssessments[0];
              const stage = stageOf(a);
              return (
                <tr key={a.id} className="border-t border-earth-100 hover:bg-earth-50/40">
                  <td className="p-3">
                    <Link to={`/associations/${a.id}`} className="font-semibold text-gray-900 hover:text-growth-700">{a.name}</Link>
                    <p className="text-xs text-earth-500">{[a.associationType, a.state, a.lga].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="p-3">
                    <StatusBadge status={a.entryPathway} />
                    {a.entryPathway === 'formation' && a.leadershipEstablishedAt && <p className="text-xs text-growth-700 mt-1">Leadership established</p>}
                  </td>
                  <td className="p-3 text-xs">
                    {a.registration ? (
                      <>CAC: <b>{a.registration.cacStatus.replace(/_/g, ' ')}</b>{a.registration.isSeedProducer && <> · NASC: <b>{a.registration.nascStatus?.replace(/_/g, ' ')}</b>{a.registration.nascYear ? ` (${a.registration.nascYear})` : ''}</>}</>
                    ) : <span className="text-red-600 font-semibold">Registration incomplete</span>}
                  </td>
                  <td className="p-3">
                    {last?.result ? <BandBadge band={last.result.band} stage={last.result.rbetStage} score={last.result.totalScore} />
                      : last ? <StatusBadge status={last.status} /> : <span className="text-xs text-earth-500">{stage}</span>}
                    {last && <p className="text-xs text-earth-500 mt-1">{last.round.title}</p>}
                  </td>
                  <td className="p-3 text-right"><Link to={`/associations/${a.id}`} className="text-growth-700 font-semibold text-xs hover:underline">Open workspace →</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showModal && <AssociationModal onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); load(); }} />}
    </div>
  );
}
