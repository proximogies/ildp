import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';
import api from '../lib/api.js';
import { errorMessage, STAGE_COLORS } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Section, Alert, Loader, Stat, Empty } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge, Lights, LightsLegend } from '../components/ilm.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [roundId, setRoundId] = useState('');
  const [rounds, setRounds] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/assessment-rounds').then(r => setRounds(r.data.data)).catch(() => {}); }, []);
  useEffect(() => { api.get('/dashboard/summary', { params: roundId ? { roundId } : {} }).then(r => setD(r.data.data)).catch(e => setError(errorMessage(e))); }, [roundId]);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!d) return <Loader />;
  const fs = d.formationStages;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1300px] mx-auto">
      <PageHeader
        eyebrow="Monitoring"
        title={`Welcome, ${user?.firstName || ''}`}
        subtitle="Live from approved assessments, the Canvas and action plans. Every value traces to its assessment and round."
        actions={<select className="input w-60" value={roundId} onChange={e => setRoundId(e.target.value)}><option value="">All rounds (latest per association)</option>{rounds.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select>}
      />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <Stat label="Associations" value={d.totals.associations} sub={`${d.totals.existing} existing · ${d.totals.formation} formation`} to="/associations" />
        <Stat label="Active rounds" value={d.totals.activeRounds} to="/assessment-rounds" />
        <Stat label="Awaiting review" value={d.statusCounts.submitted} sub={`${d.statusCounts.flagged} returned · ${d.statusCounts.draft} draft`} to="/assessments?status=submitted" />
        <Stat label="Average LQoR score" value={d.averageScore ?? '—'} sub={`${d.statusCounts.approved} approved`} />
        <Stat label="Actions" value={d.actionCounts.total} sub={`${d.actionCounts.completed} completed · ${d.actionCounts.overdue} overdue`} tone={d.actionCounts.overdue ? 'red' : 'growth'} to="/action-plans" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mb-5">
        <Section title="RBET stage distribution">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={d.stageDistribution}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8dfd0" />
              <XAxis dataKey="stage" tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} /><Tooltip />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>{d.stageDistribution.map(s => <Cell key={s.stage} fill={STAGE_COLORS[s.stage]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </Section>
        <Section title="Average domain scores">
          <div className="space-y-2.5">
            {d.domainAverages.map(x => (
              <div key={x.code} className="flex items-center gap-3 text-sm">
                <span className="w-24 font-semibold">Domain {x.code}</span>
                <div className="flex-1 h-3 rounded-full bg-earth-100 overflow-hidden"><div className="h-full bg-growth-500 rounded-full" style={{ width: `${x.percent ?? 0}%` }} /></div>
                <span className="w-24 text-right font-mono text-xs">{x.average == null ? '—' : `${x.average}/${x.maximum}`}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {d.totals.formation > 0 && (
        <Section title="Formation pathway" className="mb-5" subtitle="Formation Profile → Canvas (Formation Mode) → Founding Blueprint → Leadership established → first LQoR">
          <div className="grid grid-cols-5 gap-3 text-center">
            {[['Formation profile', fs.profile], ['Designing on Canvas', fs.designing], ['Blueprint approved', fs.blueprint], ['Leadership established', fs.established], ['First LQoR approved', fs.baseline]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-purple-50 border border-purple-100 p-3"><p className="text-2xl font-bold text-purple-800">{v}</p><p className="text-xs text-purple-900">{l}</p></div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Association Inclusive Leadership Profiles" className="mb-5" actions={<LightsLegend />}>
        {d.profiles.length === 0 ? <Empty>No approved assessments yet.</Empty> : (
          <div className="space-y-4">
            {d.profiles.map(p => (
              <div key={p.assessmentId} className="rounded-xl border border-earth-200 p-4">
                <div className="flex flex-wrap justify-between gap-2 mb-3">
                  <div>
                    <Link to={`/associations/${p.association.id}`} className="font-bold text-growth-700 hover:underline">{p.association.name}</Link>
                    <p className="text-xs text-earth-500">{p.round.title} · <Link className="underline" to={`/assessments/${p.assessmentId}/scorecard`}>scorecard</Link></p>
                  </div>
                  <div className="flex items-center gap-2"><BandBadge band={p.band} stage={p.stage} score={p.totalScore} /><span className="text-xs text-earth-600">Actions {p.actions.completed}/{p.actions.total}</span></div>
                </div>
                <div className="grid lg:grid-cols-[1fr_300px] gap-4">
                  <Lights scorecard={p.scorecard} compact />
                  <div className="text-sm">
                    <p className="font-semibold mb-1">Canvas priorities</p>
                    {p.priorities.length === 0 ? <p className="text-earth-500 text-xs">No open findings.</p> : <ol className="list-decimal pl-5 text-xs space-y-0.5">{p.priorities.map(x => <li key={x.no}>{x.no}. {x.title} <span className="text-earth-500">({x.count})</span></li>)}</ol>}
                    {p.primaryPriority && <p className="text-xs mt-2">Primary intervention priority: <b>{p.primaryPriority}</b></p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="grid lg:grid-cols-3 gap-5">
        <Section title="Active rounds">
          {d.rounds.length === 0 ? <p className="text-sm text-earth-500">None.</p> : d.rounds.map(r => (
            <div key={r.id} className="text-sm py-1.5 border-b border-earth-100 last:border-0"><p className="font-semibold">{r.title}</p><p className="text-xs text-earth-500">Ends {format(new Date(r.endDate), 'd MMM yyyy')} · {r._count.lqorAssessments}/{r._count.participants} started</p></div>
          ))}
        </Section>
        <Section title="Recent assessments">
          {d.recent.map(a => (
            <Link key={a.id} to={`/assessments/${a.id}`} className="flex justify-between items-center text-sm py-1.5 border-b border-earth-100 last:border-0 hover:text-growth-700">
              <span>{a.association.name}<span className="block text-xs text-earth-500">{a.round.title}</span></span><StatusBadge status={a.status} />
            </Link>
          ))}
        </Section>
        <Section title="Notifications" actions={<Link className="text-xs text-growth-700" to="/notifications">All</Link>}>
          {d.notifications.length === 0 ? <p className="text-sm text-earth-500">No notifications.</p> : d.notifications.map(n => (
            <div key={n.id} className="text-sm py-1.5 border-b border-earth-100 last:border-0"><p className={n.isRead ? '' : 'font-semibold'}>{n.title}</p><p className="text-xs text-earth-600">{n.message}</p></div>
          ))}
        </Section>
      </div>
    </div>
  );
}
