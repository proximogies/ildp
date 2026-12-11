import { Fragment, useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { BellRing } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage, fullName } from '../lib/instrument.js';
import { PageHeader, Alert, Loader, Empty } from '../components/ui.jsx';

const label = s => s.replace(/[._]/g, ' ');

export default function AuditLogPage() {
  const [filters, setFilters] = useState({ entityType: '', actionType: '', from: '', to: '', page: 1 });
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    api.get('/admin/audit-logs', { params }).then(r => setD(r.data)).catch(e => setError(errorMessage(e)));
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  const set = (k, v) => setFilters(f => ({ ...f, [k]: v, page: k === 'page' ? v : 1 }));

  const runReminders = async () => {
    setRunning(true); setError('');
    try {
      const r = await api.post('/admin/reminders/run');
      const x = r.data.data;
      setNotice(`Reminders checked: ${x.created} new notification(s)${x.emailed ? `, ${x.emailed} email digest(s) sent` : ''}. Items already reminded in the last 3 days are skipped.`);
    } catch (e) { setError(errorMessage(e)); } finally { setRunning(false); }
  };

  if (!d) return error ? <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div> : <Loader />;
  const pages = Math.max(1, Math.ceil(d.meta.total / d.meta.limit));

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      <PageHeader
        title="Audit log"
        subtitle="Every create, submit, review, approval, rule change, import and action update, with who made it and when. Records cannot be edited."
        actions={<button className="btn-secondary" disabled={running} onClick={runReminders}><BellRing size={15} /> {running ? 'Checking…' : 'Send due reminders now'}</button>}
      />
      <Alert className="mb-4" onClose={() => setError('')}>{error}</Alert>
      <Alert kind="success" className="mb-4" onClose={() => setNotice('')}>{notice}</Alert>
      <div className="flex flex-wrap gap-3 mb-4">
        <select className="input w-56" value={filters.entityType} onChange={e => set('entityType', e.target.value)}><option value="">All records</option>{d.meta.entityTypes.map(t => <option key={t} value={t}>{label(t)}</option>)}</select>
        <select className="input w-48" value={filters.actionType} onChange={e => set('actionType', e.target.value)}><option value="">All actions</option>{d.meta.actionTypes.map(t => <option key={t} value={t}>{label(t)}</option>)}</select>
        <input type="date" className="input w-44" value={filters.from} onChange={e => set('from', e.target.value)} title="From" />
        <input type="date" className="input w-44" value={filters.to} onChange={e => set('to', e.target.value)} title="To" />
      </div>
      {d.data.length === 0 ? <div className="card"><Empty>No matching records.</Empty></div> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-earth-50 text-left text-earth-600"><tr><th className="p-3">When</th><th>Who</th><th>Action</th><th>Record</th><th /></tr></thead>
            <tbody>
              {d.data.map(x => (
                <Fragment key={x.id}>
                  <tr className="border-t border-earth-100">
                    <td className="p-3 font-mono text-xs whitespace-nowrap">{format(new Date(x.createdAt), 'd MMM yyyy HH:mm:ss')}</td>
                    <td>{x.user ? fullName(x.user) : 'System'}</td>
                    <td className="capitalize font-medium">{label(x.actionType)}</td>
                    <td className="capitalize">{label(x.entityType)} <span className="font-mono text-xs text-earth-500 normal-case">{x.entityId?.slice(0, 8)}</span></td>
                    <td className="pr-3 text-right">{(x.oldValuesJson || x.newValuesJson) && <button className="text-xs text-growth-700 font-semibold" onClick={() => setOpen(open === x.id ? null : x.id)}>{open === x.id ? 'Hide' : 'Details'}</button>}</td>
                  </tr>
                  {open === x.id && (
                    <tr className="bg-earth-50/60"><td colSpan={5} className="p-3">
                      <div className="grid md:grid-cols-2 gap-3 text-xs">
                        <div><p className="font-bold mb-1">Before</p><pre className="whitespace-pre-wrap break-all">{JSON.stringify(x.oldValuesJson, null, 2) || '—'}</pre></div>
                        <div><p className="font-bold mb-1">After</p><pre className="whitespace-pre-wrap break-all">{JSON.stringify(x.newValuesJson, null, 2) || '—'}</pre></div>
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between mt-4 text-sm">
        <span className="text-earth-600">{d.meta.total} record(s)</span>
        <div className="flex items-center gap-2">
          <button className="btn-secondary text-xs" disabled={filters.page <= 1} onClick={() => set('page', filters.page - 1)}>Previous</button>
          <span>Page {filters.page} of {pages}</span>
          <button className="btn-secondary text-xs" disabled={filters.page >= pages} onClick={() => set('page', filters.page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}
