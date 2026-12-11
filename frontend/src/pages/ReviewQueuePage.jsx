import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ShieldCheck } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage, fullName } from '../lib/instrument.js';
import { PageHeader, Alert, Loader, Empty } from '../components/ui.jsx';

export default function ReviewQueuePage() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/assessments/review-queue').then(r => setList(r.data.data)).catch(e => setError(errorMessage(e))); }, []);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!list) return <Loader />;
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1100px] mx-auto">
      <PageHeader title="Review Queue" subtitle="Submitted LQoR assessments awaiting review. Approve to lock and score; flag to return to the assignee with comments." />
      {list.length === 0 ? <div className="card"><Empty icon={ShieldCheck}>Nothing awaiting review.</Empty></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-earth-50 text-left text-earth-600"><tr><th className="p-3">Association</th><th>Round</th><th>Submitted by</th><th>Version</th><th>Submitted</th><th /></tr></thead>
            <tbody>
              {list.map(a => (
                <tr key={a.id} className="border-t border-earth-100">
                  <td className="p-3 font-semibold">{a.association.name}</td>
                  <td>{a.round.title}</td>
                  <td>{fullName(a.assignedTo)}</td>
                  <td>{a.version}</td>
                  <td className="text-xs">{a.submittedAt ? format(new Date(a.submittedAt), 'd MMM yyyy HH:mm') : '—'}</td>
                  <td className="pr-3 text-right"><Link className="btn-primary text-xs" to={`/assessments/${a.id}/review`}>Review</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
