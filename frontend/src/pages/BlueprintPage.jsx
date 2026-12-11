import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import api from '../lib/api.js';
import { useInstrument, errorMessage, fmtPct } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader } from '../components/ui.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function BlueprintPage() {
  const { id, blueprintId } = useParams();
  const instrument = useInstrument();
  const [data, setData] = useState(null);
  const [assoc, setAssoc] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(`/associations/${id}/blueprints/${blueprintId}`).then(r => setData(r.data.data)).catch(e => setError(errorMessage(e)));
    api.get(`/associations/${id}`).then(r => setAssoc(r.data.data)).catch(() => {});
  }, [id, blueprintId]);
  if (error) return <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div>;
  if (!data || !instrument) return <Loader />;
  const { blueprint: bp, comparison } = data;
  const snap = bp.snapshot;
  const fp = snap.formationProfile || {};
  const m1 = snap.modules?.[1]?.designData || {};

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1100px] mx-auto print:p-0">
      <PageHeader
        back={{ to: `/associations/${id}/canvas`, label: 'Canvas' }}
        eyebrow={`Version ${bp.version} · approved ${format(new Date(bp.approvedAt), 'd MMM yyyy')} by ${bp.approvingAuthority}`}
        title={`Founding Inclusive Leadership Blueprint${assoc ? ` — ${assoc.name}` : ''}`}
        subtitle="The approved founding leadership design produced from the Canvas in Formation Mode. Later changes create a new version; this version is preserved."
        actions={<button className="btn-secondary print:hidden" onClick={() => window.print()}><Printer size={15} /> Print</button>}
      />
      <div className="space-y-5">
        <Section title="Formation profile">
          <div className="grid md:grid-cols-3 gap-3 text-sm">
            {instrument.formationProfileFields.filter(f => fp[f.key] != null && fp[f.key] !== '').map(f => (
              <div key={f.key}><p className="text-xs text-earth-600">{f.label}</p><p className="font-medium">{Array.isArray(fp[f.key]) ? fp[f.key].join(', ') : String(fp[f.key]).replace(/_/g, ' ')}</p></div>
            ))}
          </div>
        </Section>

        <Section title="Agreed design by Canvas module">
          <div className="space-y-3">
            {instrument.modules.map(m => {
              const s = snap.modules?.[m.no];
              return (
                <div key={m.no} className="rounded-xl border-l-8 border border-earth-200 p-4" style={{ borderLeftColor: m.color }}>
                  <p className="font-bold">Module {m.no}: {m.title} <span className="text-xs font-normal text-earth-500">(module v{s?.version})</span></p>
                  <p className="text-sm whitespace-pre-line mt-1">{s?.agreedDesign || '—'}</p>
                </div>
              );
            })}
          </div>
        </Section>

        {m1.positions?.length > 0 && (
          <Section title="Leadership structure and power distribution (Module 1)">
            <table className="w-full text-sm mb-4">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Position</th><th>Intended sex</th><th>Intended age group</th><th>PWD</th><th>Decision level</th></tr></thead>
              <tbody>{m1.positions.map((p, i) => <tr key={i} className="border-b border-earth-100"><td className="py-1.5">{p.title}</td><td className="capitalize">{p.intendedSex === 'any' ? 'Open' : p.intendedSex}</td><td className="capitalize">{p.intendedAgeGroup === 'any' ? 'Open' : p.intendedAgeGroup}</td><td>{p.intendedPwd ? 'Yes' : ''}</td><td>{instrument.keyDecisionRoles.find(k => k.level === p.level)?.label}</td></tr>)}</tbody>
            </table>
            <div className="grid md:grid-cols-3 gap-3 text-sm">
              <div><p className="text-xs text-earth-600">Representation targets</p><p>Women {m1.representationTargets?.women ?? '—'}% · Youth {m1.representationTargets?.youth ?? '—'}% · PWD {m1.representationTargets?.pwd ?? '—'}%</p></div>
              <div><p className="text-xs text-earth-600">Power configuration</p><p>{(m1.powerConfiguration || []).map(v => instrument.powerConfigurations.find(c => c.value === v)?.label).join(', ') || '—'}</p></div>
              <div><p className="text-xs text-earth-600">Gender balanced co chairmanship</p><p className="capitalize">{m1.coChair || '—'}</p></div>
            </div>
            <div className="grid md:grid-cols-2 gap-3 text-sm mt-3">
              {instrument.designElements.filter(el => m1.designElements?.[el.key]).map(el => <div key={el.key}><p className="text-xs text-earth-600">{el.label}</p><p>{m1.designElements[el.key]}</p></div>)}
            </div>
          </Section>
        )}

        <Section title="Founding Action Plan" actions={<Link className="btn-secondary text-xs print:hidden" to={`/action-plans?associationId=${id}&kind=founding`}>Manage</Link>}>
          <table className="w-full text-sm">
            <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Module</th><th>Gap</th><th>Action</th><th>Responsible</th><th>Timeline</th><th>Indicator</th><th>Baseline → Target</th><th>Status</th></tr></thead>
            <tbody>{bp.actionPlans.map(a => <tr key={a.id} className="border-b border-earth-100 align-top"><td className="py-2">{a.canvasModuleNo}</td><td>{a.gap}</td><td className="font-medium">{a.title}</td><td>{a.responsiblePerson}</td><td>{a.timeline}</td><td>{a.indicatorText}</td><td>{a.baseline} → {a.target}</td><td><StatusBadge status={a.status} /></td></tr>)}</tbody>
          </table>
        </Section>

        <Section title="Design intent → actual leadership structure" subtitle="Compared once the first LQoR assessment linked to this blueprint is approved.">
          {!comparison ? <p className="text-sm text-earth-600">No approved LQoR is linked to this blueprint yet.</p> : <DesignComparison c={comparison} />}
        </Section>
      </div>
    </div>
  );
}

export function DesignComparison({ c }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-earth-600">Compared with the approved LQoR from <b>{c.round}</b>. {c.implementationGaps} position{c.implementationGaps === 1 ? '' : 's'} with implementation gaps.</p>
      <table className="w-full text-sm">
        <thead className="text-left text-earth-600 border-b"><tr><th className="py-2">Position</th><th>Intended</th><th>Actual</th><th>Gap</th></tr></thead>
        <tbody>
          {c.positions.map(r => (
            <tr key={r.title} className="border-b border-earth-100">
              <td className="py-1.5 font-medium">{r.title}</td>
              <td className="capitalize">{[r.intended.intendedSex !== 'any' && r.intended.intendedSex, r.intended.intendedAgeGroup !== 'any' && r.intended.intendedAgeGroup, r.intended.intendedPwd && 'PWD'].filter(Boolean).join(', ') || 'Open'}</td>
              <td className="capitalize">{r.actual ? `${r.actual.sex}, ${r.actual.age}${r.actual.isPwd ? ', PWD' : ''}` : '—'}</td>
              <td className={r.gaps.length ? 'text-red-600' : 'text-green-700'}>{r.gaps.join('; ') || 'As designed'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid grid-cols-3 gap-3 text-sm">
        {c.representation.map(r => (
          <div key={r.group} className="rounded-xl bg-earth-50 p-3">
            <p className="text-xs text-earth-600 uppercase">{r.group === 'pwd' ? 'PWD' : r.group}</p>
            <p>Intended {r.intended == null ? '—' : `${r.intended}%`} · Actual {fmtPct(r.actual)}</p>
            {r.gap != null && <p className={r.gap < 0 ? 'text-red-600 font-semibold' : 'text-green-700 font-semibold'}>{r.gap > 0 ? '+' : ''}{r.gap} pts</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
