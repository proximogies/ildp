import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Download, FileText } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage, fmtPct, fullName } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Section, Alert, Loader, Empty } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge } from '../components/ilm.jsx';

export default function ReportsPage() {
  const { hasRole } = useAuth();
  const staff = hasRole('super_admin') || hasRole('program_manager');
  const [rounds, setRounds] = useState([]);
  const [associations, setAssociations] = useState([]);
  const [roundId, setRoundId] = useState('');
  const [report, setReport] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/assessment-rounds').then(r => setRounds(r.data.data)).catch(() => {});
    api.get('/associations').then(r => setAssociations(r.data.data)).catch(() => {});
    if (staff || hasRole('reviewer')) api.get('/reports').then(r => setLog(r.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!roundId) { setReport(null); return; }
    setLoading(true); setError('');
    api.get(`/reports/round/${roundId}`).then(r => setReport(r.data.data)).catch(e => setError(errorMessage(e))).finally(() => setLoading(false));
  }, [roundId]);

  const csv = async () => {
    try {
      const r = await api.get(`/reports/round/${roundId}`, { params: { format: 'csv' }, responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a'); a.href = url; a.download = `round-${report.round.title.replace(/[^\w-]+/g, '_')}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      <PageHeader title="Reports" subtitle="Generated from the same approved records the dashboard uses. Round reports aggregate associations without changing their source records." />
      <Alert className="mb-4">{error}</Alert>
      {staff && (
        <Section title="Round report" className="mb-5" actions={report && <button className="btn-secondary" onClick={csv}><Download size={15} /> Export CSV</button>}>
          <select className="input w-80 mb-4" value={roundId} onChange={e => setRoundId(e.target.value)}><option value="">Select a round…</option>{rounds.map(r => <option key={r.id} value={r.id}>{r.title}{r.period ? ` (${r.period})` : ''}</option>)}</select>
          {loading && <Loader />}
          {report && !loading && (
            <>
              <div className="grid md:grid-cols-5 gap-3 mb-4 text-sm">
                <div className="stat-card"><p className="text-2xl font-bold">{report.summary.approved}/{report.summary.participants}</p><p className="text-earth-600">approved</p></div>
                <div className="stat-card"><p className="text-2xl font-bold">{report.summary.averageScore ?? '—'}</p><p className="text-earth-600">average LQoR</p></div>
                <div className="stat-card"><p className="text-2xl font-bold">{fmtPct(report.summary.averageWomenPct)}</p><p className="text-earth-600">avg women in leadership</p></div>
                <div className="stat-card"><p className="text-2xl font-bold">{fmtPct(report.summary.averageYouthPct)}</p><p className="text-earth-600">avg youth in leadership</p></div>
                <div className="stat-card text-xs">{Object.entries(report.summary.stageDistribution).map(([s, n]) => <p key={s}>{s}: <b>{n}</b></p>)}</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Association</th><th>Facilitator</th><th>Status</th><th>Result</th><th>Women</th><th>Youth</th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>Structural</th></tr></thead>
                  <tbody>
                    {report.rows.map(r => (
                      <tr key={r.associationId} className="border-b border-earth-100">
                        <td className="py-2"><Link className="text-growth-700 hover:underline" to={`/associations/${r.associationId}/report`}>{r.association}</Link></td>
                        <td className="text-xs">{r.facilitator || '—'}</td>
                        <td><StatusBadge status={r.status} /></td>
                        <td>{r.totalScore != null ? <BandBadge band={r.band} stage={r.stage} score={r.totalScore} /> : '—'}</td>
                        <td>{fmtPct(r.womenPct)}</td><td>{fmtPct(r.youthPct)}</td>
                        {['A', 'B', 'C', 'D', 'E'].map(c => <td key={c} className="font-mono">{r[`domain${c}`] ?? '—'}</td>)}
                        <td className="text-xs capitalize">{r.structuralCategory || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Section>
      )}
      <Section title="Association reports" className="mb-5" subtitle="Scorecard, structural profile, Canvas priorities, action plan status and comparison across rounds.">
        {associations.length === 0 ? <Empty>No associations.</Empty> : (
          <div className="grid md:grid-cols-3 gap-2">
            {associations.map(a => <Link key={a.id} to={`/associations/${a.id}/report`} className="flex items-center gap-2 rounded-lg border border-earth-200 px-3 py-2 text-sm hover:border-growth-400"><FileText size={14} className="text-earth-500" />{a.name}</Link>)}
          </div>
        )}
      </Section>
      {log.length > 0 && (
        <Section title="Generation log">
          <ul className="text-xs space-y-1">{log.map(r => <li key={r.id}><span className="font-mono text-earth-500 mr-2">{format(new Date(r.generatedAt), 'd MMM yyyy HH:mm')}</span>{r.reportType} report {r.association ? `· ${r.association.name}` : ''} · {fullName(r.generatedBy)}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}
