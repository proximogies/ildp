import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { format } from 'date-fns';
import { LayoutGrid, Printer, FileText } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage } from '../lib/instrument.js';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHeader, Section, Alert, Loader } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge, DomainChart, Pyramid, StructuralView, Table8View, Table9View, ProfileView, Lights, LightsLegend } from '../components/ilm.jsx';
import { DesignComparison } from './BlueprintPage.jsx';

export default function ScorecardPage() {
  const { id } = useParams();
  const instrument = useInstrument();
  const { user } = useAuth();
  const [a, setA] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api.get(`/assessments/${id}`).then(r => {
    const x = r.data.data;
    setA(x);
    if (x.blueprint) api.get(`/associations/${x.associationId}/blueprints/${x.blueprint.id}`).then(b => setComparison(b.data.data.comparison)).catch(() => {});
  }).catch(e => setError(errorMessage(e))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!a || !instrument) return <Loader />;
  if (!a.result) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <PageHeader back={{ to: `/assessments/${id}`, label: 'Assessment' }} title={`Scorecard — ${a.association.name}`} />
        <Alert kind="info">Scores are generated when the reviewer approves the assessment. Current status: {a.status}.</Alert>
      </div>
    );
  }
  const r = a.result;
  const t7 = instrument.table7[r.rbetStage];
  const band = instrument.bands.find(b => b.band === r.band);
  const saveAgreed = async text => { await api.put(`/assessments/${id}/agreed-actions`, { agreedActions: text }); load(); };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto print:p-0">
      <PageHeader
        back={{ to: `/associations/${a.associationId}`, label: a.association.name }}
        eyebrow={`LQoR Scorecard · ${a.round.title} · approved ${a.approvedAt ? format(new Date(a.approvedAt), 'd MMM yyyy') : ''} · version ${r.version}`}
        title={a.association.name}
        actions={<>
          <BandBadge band={r.band} stage={r.rbetStage} score={r.totalScore} />
          <Link className="btn-primary print:hidden" to={`/associations/${a.associationId}/canvas`}><LayoutGrid size={15} /> Open Canvas</Link>
          <Link className="btn-secondary print:hidden" to={`/assessments/${id}`}><FileText size={15} /> Full record</Link>
          <button className="btn-secondary print:hidden" onClick={() => window.print()}><Printer size={15} /></button>
        </>}
      />
      <div className="space-y-5">
        <div className="grid md:grid-cols-4 gap-4">
          <div className="stat-card"><p className="text-4xl font-display font-bold">{r.totalScore}<span className="text-lg text-earth-500">/100</span></p><p className="text-sm text-earth-600 font-semibold">Total quality of representation</p></div>
          <div className="stat-card"><p className="text-2xl font-display font-bold">{r.band}</p><p className="text-sm text-earth-600">{band?.qor}</p></div>
          <div className="stat-card"><p className="text-2xl font-display font-bold">{r.rbetStage}</p><p className="text-sm text-earth-600">RBET stage</p></div>
          <div className="stat-card"><p className="text-lg font-display font-bold">{r.primaryPriority || '—'}</p><p className="text-sm text-earth-600">Primary intervention priority</p></div>
        </div>

        <Section title="Domain scores (Table 5)">
          <DomainChart domainScores={r.domainScores} />
        </Section>

        <Section title="Leadership hierarchy (top echelon → lowest level)"><Pyramid hierarchy={r.structural.hierarchy} /></Section>
        <Section title="Structural assessment"><StructuralView s={r.structural} /></Section>

        <Section title={`Interpretation (Tables 6 & 7): ${r.band} · ${r.rbetStage}`}>
          <p className="text-sm mb-3">{band?.description}</p>
          {t7 && (
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div><p className="font-semibold mb-1">Description</p><ul className="list-disc pl-5 space-y-0.5">{t7.description.map(x => <li key={x}>{x}</li>)}</ul></div>
              <div><p className="font-semibold mb-1">Signs</p><ul className="list-disc pl-5 space-y-0.5">{t7.signs.map(x => <li key={x}>{x}</li>)}</ul></div>
              <p className="md:col-span-2 font-medium">{t7.interpretation}</p>
            </div>
          )}
        </Section>

        <Section title="Table 8: Structural assessment and LQoR combined interpretation">
          <Table8View combined={r.combinedInterpretation} table8={instrument.table8} />
        </Section>

        <Section title="Table 9: Summary results">
          <Table9View result={r} editable={a.permissions.staff || a.assignedToId === user?.id} onSaveAgreed={saveAgreed} />
        </Section>

        <Section title="Inclusive Leadership Profile">
          <ProfileView profile={r.inclusionProfile} />
        </Section>

        <Section title="Inclusion scorecard">
          <Lights scorecard={r.scorecard} />
          <div className="mt-3"><LightsLegend /></div>
        </Section>

        <Section title={`Automatic diagnosis → Canvas (${a.diagnoses.length})`} actions={<Link className="btn-secondary text-xs print:hidden" to={`/associations/${a.associationId}/canvas`}>Work on these in the Canvas</Link>}>
          {a.diagnoses.length === 0 ? <p className="text-sm text-earth-600">No rule was triggered.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Finding</th><th>Source</th><th>Canvas module(s)</th><th>Status</th></tr></thead>
              <tbody>
                {a.diagnoses.map(d => (
                  <tr key={d.id} className="border-b border-earth-100 align-top">
                    <td className="py-2 pr-3"><p className="font-medium">{d.finding}</p><ul className="text-xs text-earth-600 list-disc pl-4 mt-1">{d.recommendations.map(x => <li key={x.id}>{x.decision === 'amended' ? x.amendedText : x.text} <span className="capitalize">({x.decision})</span></li>)}</ul></td>
                    <td className="text-xs pr-3">{d.sourceIndicator}<br /><span className="text-earth-500">rule {d.ruleCode} v{d.ruleVersion}</span></td>
                    <td className="text-xs">{d.canvasModules.map(n => `${n}. ${instrument.modules.find(m => m.no === n)?.title}`).join(', ')}</td>
                    <td><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        {a.blueprint && (
          <Section title={`Design intent → actual (Founding Blueprint v${a.blueprint.version})`}>
            {comparison ? <DesignComparison c={comparison} /> : <p className="text-sm text-earth-600">Loading comparison…</p>}
          </Section>
        )}
      </div>
    </div>
  );
}
