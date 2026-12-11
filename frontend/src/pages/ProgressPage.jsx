import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { format } from 'date-fns';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import api from '../lib/api.js';
import { errorMessage, fmtPct } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader, Empty } from '../components/ui.jsx';
import { BandBadge } from '../components/ilm.jsx';

export default function ProgressPage() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/associations/${id}/progress`).then(r => setD(r.data.data)).catch(e => setError(errorMessage(e))); }, [id]);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!d) return <Loader />;
  const chart = d.points.map(p => ({ name: `${p.label}: ${p.round.title}`, total: p.totalScore, women: p.womenPct, youth: p.youthPct }));
  const arrow = ([a, b], suffix = '') => (a == null || b == null ? '—' : `${a}${suffix} → ${b}${suffix} (${b - a >= 0 ? '+' : ''}${Math.round((b - a) * 10) / 10})`);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
      <PageHeader back={{ to: `/associations/${id}`, label: d.association.name }} eyebrow="Reassessment" title="Baseline → Intervention → Follow up"
        subtitle="Each round is preserved. Comparison shows changes in LQoR score, women and youth representation and influence, alongside the actions implemented between assessments." />
      {d.points.length === 0 ? <div className="card"><Empty>No approved assessments yet.</Empty></div> : (
        <div className="space-y-5">
          {d.change && (
            <div className="grid md:grid-cols-4 gap-4">
              <div className="stat-card"><p className="text-xs text-earth-600">LQoR score</p><p className="font-bold text-lg">{arrow(d.change.totalScore)}</p></div>
              <div className="stat-card"><p className="text-xs text-earth-600">Women representation</p><p className="font-bold text-lg">{arrow(d.change.womenPct, '%')}</p></div>
              <div className="stat-card"><p className="text-xs text-earth-600">Youth representation</p><p className="font-bold text-lg">{arrow(d.change.youthPct, '%')}</p></div>
              <div className="stat-card"><p className="text-xs text-earth-600">Influence (Domain B)</p><p className="font-bold text-lg">{d.change.influence[0]} → {d.change.influence[1]}</p></div>
            </div>
          )}
          <Section title="Trend">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8dfd0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
                <Line dataKey="total" name="LQoR score" stroke="#16a34a" strokeWidth={2} />
                <Line dataKey="women" name="Women %" stroke="#7c3aed" strokeWidth={2} />
                <Line dataKey="youth" name="Youth %" stroke="#ea580c" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </Section>
          <Section title="Rounds" subtitle={`Intervention: ${d.intervention.completed} of ${d.intervention.total} actions completed, ${d.intervention.inProgress} in progress.`}>
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Stage</th><th>Round</th><th>Result</th><th>Women</th><th>Youth</th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th><th>Influence</th><th>Actions completed</th></tr></thead>
              <tbody>
                {d.points.map(p => (
                  <tr key={p.assessmentId} className="border-b border-earth-100">
                    <td className="py-2 font-semibold">{p.label}</td>
                    <td><Link className="text-growth-700 hover:underline" to={`/assessments/${p.assessmentId}/scorecard`}>{p.round.title}</Link><br /><span className="text-xs text-earth-500">{p.approvedAt && format(new Date(p.approvedAt), 'd MMM yyyy')}</span></td>
                    <td><BandBadge band={p.band} stage={p.stage} score={p.totalScore} /></td>
                    <td>{fmtPct(p.womenPct)}</td><td>{fmtPct(p.youthPct)}</td>
                    {['A', 'B', 'C', 'D', 'E'].map(c => <td key={c} className="font-mono">{p.domains[c]}</td>)}
                    <td>{p.influence}</td><td>{p.actionsCompletedBefore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
      )}
    </div>
  );
}
