import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage, fmtPct, fullName } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { BandBadge, DomainChart, Pyramid, StructuralView, Table8View, Table9View, ProfileView, Lights } from '../components/ilm.jsx';

export default function AssociationReportPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const instrument = useInstrument();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(`/reports/association/${id}`, { params: params.get('assessmentId') ? { assessmentId: params.get('assessmentId') } : {} }).then(r => setD(r.data.data)).catch(e => setError(errorMessage(e)));
  }, [id, params]);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!d || !instrument) return <Loader />;
  const { association: a, assessment: x } = d;
  const r = x?.result;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1100px] mx-auto print:p-0 print:max-w-none">
      <PageHeader
        back={{ to: `/associations/${id}`, label: a.name }}
        eyebrow={`Association report · generated ${format(new Date(d.generatedAt), 'd MMM yyyy HH:mm')}`}
        title={a.name}
        subtitle={`${a.entryPathway === 'formation' ? 'Formation pathway' : 'Existing association'} · ${a.state || ''}${a.registration ? ` · CAC: ${a.registration.cacStatus.replace(/_/g, ' ')}` : ''}${a.registration?.isSeedProducer ? ` · NASC: ${a.registration.nascStatus}${a.registration.nascYear ? ` (${a.registration.nascYear})` : ''}` : ''}`}
        actions={<button className="btn-secondary print:hidden" onClick={() => window.print()}><Printer size={15} /> Print / save PDF</button>}
      />
      <div className="space-y-5">
        {!x ? <Alert kind="info">No approved LQoR assessment yet.{a.blueprints.length ? ` Founding Blueprint v${a.blueprints[0].version} approved ${format(new Date(a.blueprints[0].approvedAt), 'd MMM yyyy')}.` : ''}</Alert> : (
          <>
            <Section title={`LQoR scorecard · ${x.round.title}`} actions={<BandBadge band={r.band} stage={r.rbetStage} score={r.totalScore} />}>
              <DomainChart domainScores={r.domainScores} height={220} />
            </Section>
            <Section title="Leadership structural profile">
              <div className="space-y-5"><Pyramid hierarchy={r.structural.hierarchy} /><StructuralView s={r.structural} /></div>
            </Section>
            <Section title="Table 8: Combined interpretation"><Table8View combined={r.combinedInterpretation} table8={instrument.table8} /></Section>
            <Section title="Table 9: Summary results"><Table9View result={r} /></Section>
            <Section title="Inclusive Leadership Profile"><ProfileView profile={r.inclusionProfile} /><div className="mt-4"><Lights scorecard={r.scorecard} /></div></Section>
          </>
        )}

        <Section title="Canvas priorities">
          {d.canvasPriorities.length === 0 ? <p className="text-sm text-earth-600">No diagnosis findings.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Module</th><th>Findings</th><th>Desired state</th><th>Selected intervention</th></tr></thead>
              <tbody>{d.canvasPriorities.map(p => <tr key={p.no} className="border-b border-earth-100"><td className="py-2 font-medium">{p.no}. {p.title}</td><td>{p.diagnoses}</td><td>{p.desiredState || '—'}</td><td>{p.selectedIntervention || '—'}</td></tr>)}</tbody>
            </table>
          )}
          {d.diagnoses.length > 0 && <ul className="mt-3 text-xs list-disc pl-5 space-y-0.5">{d.diagnoses.map(x => <li key={x.id}>{x.finding} <span className="text-earth-500">({x.sourceIndicator}; {x.status})</span></li>)}</ul>}
        </Section>

        <Section title="Action plan status">
          {d.actions.length === 0 ? <p className="text-sm text-earth-600">No actions.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Action</th><th>Module</th><th>Responsible</th><th>Due</th><th>Progress</th><th>Status</th></tr></thead>
              <tbody>{d.actions.map(p => <tr key={p.id} className="border-b border-earth-100"><td className="py-2">{p.title}<br /><span className="text-xs text-earth-500">{p.kind} · {p.sourceIndicator}</span></td><td>{p.canvasModuleNo}</td><td className="text-xs">{p.responsiblePerson}{p.assignedTo && ` (${fullName(p.assignedTo)})`}</td><td className="text-xs">{p.dueDate ? format(new Date(p.dueDate), 'd MMM yyyy') : '—'}</td><td>{p.progressPercent}%</td><td><StatusBadge status={p.status} /></td></tr>)}</tbody>
            </table>
          )}
        </Section>

        {d.comparison.length > 1 && (
          <Section title="Comparison across rounds">
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Round</th><th>Score</th><th>Stage</th><th>Women</th><th>Youth</th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th></tr></thead>
              <tbody>{d.comparison.map(c => <tr key={c.assessmentId} className="border-b border-earth-100"><td className="py-2">{c.round} <span className="text-xs text-earth-500">({c.roundType})</span></td><td>{c.totalScore}</td><td>{c.stage}</td><td>{fmtPct(c.womenPct)}</td><td>{fmtPct(c.youthPct)}</td>{['A', 'B', 'C', 'D', 'E'].map(k => <td key={k} className="font-mono">{c.domains[k]}</td>)}</tr>)}</tbody>
            </table>
          </Section>
        )}
      </div>
    </div>
  );
}
