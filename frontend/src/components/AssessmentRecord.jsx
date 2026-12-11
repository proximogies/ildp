import { format } from 'date-fns';
import { previewStructure, isYouth } from '../lib/structural.js';
import { fmtPct } from '../lib/instrument.js';
import { EvidenceLinks, Pyramid } from './ilm.jsx';
import { Section, Alert } from './ui.jsx';

// Read-only view of the complete assessment: structural profile, position register, all 20
// LQoR indicators with observations and evidence, calculations and validation warnings.
export default function AssessmentRecord({ a, instrument }) {
  const t1 = instrument.table1;
  const s = previewStructure(a, a.positions);
  const byNo = Object.fromEntries(a.responses.map(r => [r.indicatorNo, r]));
  const totalMembers = s.t1Members;
  const roleLabel = l => instrument.keyDecisionRoles.find(k => k.level === l);
  return (
    <div className="space-y-6">
      {(a.validation.errors.length > 0 || a.validation.warnings.length > 0) && (
        <Section title="Validation warnings">
          {a.validation.errors.map(e => <Alert key={e} className="mb-2">{e}</Alert>)}
          {a.validation.warnings.map(w => <Alert key={w} kind="warning" className="mb-2">{w}</Alert>)}
        </Section>
      )}

      <Section title={t1.title}>
        <table className="w-full text-sm border border-earth-200">
          <thead className="bg-earth-100"><tr><th className="p-2 text-left">Leadership and Membership Composition</th><th className="p-2 text-left w-1/3">Response</th></tr></thead>
          <tbody>
            {[['Name of Association/Cooperative', a.associationName], ['Type of Association/Cooperative', a.associationType], ['Total Number of Members (1+2+3+4)', totalMembers]].map(([k, v]) => <Row key={k} k={k} v={v} bold={k.startsWith('Total')} />)}
            {t1.members.map(f => <Row key={f.key} k={f.label} v={a[f.key]} indent />)}
            {t1.pwd.map(f => <Row key={f.key} k={f.label} v={a[f.key]} />)}
            <Row k="Total Leadership Positions (i+ii+iii+iv)" v={s.t1LeaderTotal} bold />
            {t1.leaders.map(f => <Row key={f.key} k={f.label} v={a[f.key]} indent />)}
            <Row k="Leadership selection method" v={a.selectionMethod === 'others' ? `Others: ${a.selectionMethodOther || ''}` : a.selectionMethod} />
            <Row k="Definition of youth used by the association" v={a.youthAgeMin != null ? `Age range: ${a.youthAgeMin}–${a.youthAgeMax}` : null} />
          </tbody>
        </table>
      </Section>

      <Section title="Table 2: Leadership Position Register">
        <table className="w-full text-sm border border-earth-200">
          <thead className="bg-earth-100 text-left"><tr><th className="p-2">Leadership Position</th><th className="p-2">Sex</th><th className="p-2">Age</th><th className="p-2">PWD</th><th className="p-2">Key decision role</th><th className="p-2">Category</th></tr></thead>
          <tbody>
            {a.positions.map(p => (
              <tr key={p.id} className="border-t border-earth-200">
                <td className="p-2">{p.title}{p.holderName && <span className="text-xs text-earth-500"> · {p.holderName}</span>}</td>
                <td className="p-2 capitalize">{p.sex || '—'}</td><td className="p-2">{p.age ?? '—'}</td><td className="p-2">{p.isPwd ? 'Yes' : ''}</td>
                <td className="p-2">{p.keyDecisionRole} = {roleLabel(p.keyDecisionRole)?.label}</td>
                <td className="p-2 text-xs">{p.keyDecisionRole > 1 && p.age ? `${isYouth(p.age) ? 'Youth' : 'Adult'} ${p.sex}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid md:grid-cols-4 gap-3 mt-4 text-sm">
          <Calc label="Women’s leadership representation" r={s.women} />
          <Calc label="Youth leadership representation" r={s.youth} />
          <div className="rounded-xl bg-earth-50 p-3"><p className="text-xs text-earth-600">Women in key positions</p><p className="font-bold">{s.womenKey} of {s.keyTotal}</p></div>
          <div className="rounded-xl bg-earth-50 p-3"><p className="text-xs text-earth-600">Youth in key positions</p><p className="font-bold">{s.youthKey} of {s.keyTotal}</p></div>
        </div>
        <div className="mt-5"><Pyramid hierarchy={s.hierarchy} /></div>
      </Section>

      {instrument.domains.map(d => {
        const sum = d.items.reduce((t, i) => t + (byNo[i.no]?.score || 0), 0);
        return (
          <Section key={d.code} title={`${d.table} · ${d.code}. ${d.title}${d.subtitle ? ` (${d.subtitle})` : ''}`} subtitle={d.question}
            actions={<span className="font-mono font-bold">{sum}/{d.items.length * 5}</span>}>
            <table className="w-full text-sm">
              <thead className="text-left text-earth-600 border-b"><tr><th className="py-2 w-10">S/N</th><th>Indicator</th><th className="w-20">Score</th><th className="w-1/3">Observations / evidence</th></tr></thead>
              <tbody>
                {d.items.map(i => {
                  const r = byNo[i.no];
                  return (
                    <tr key={i.no} className="border-b border-earth-100 align-top">
                      <td className="py-2 font-mono">{i.no}</td>
                      <td className="py-2 pr-3"><p>{i.text}</p><p className="text-xs text-earth-500">{i.measure}</p></td>
                      <td className="py-2 font-bold">{r?.score ?? <span className="text-red-500">—</span>}{r?.score && <span className="block text-xs font-normal text-earth-500">{instrument.scoreScale[r.score - 1].label}</span>}</td>
                      <td className="py-2 text-xs">{r?.observation}<EvidenceLinks files={a.evidence?.[i.no]} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Section>
        );
      })}

      {(a.submissions?.length > 0 || a.reviews?.length > 0) && (
        <Section title="Version history">
          <ul className="text-sm space-y-1.5">
            {[...a.submissions.map(x => ({ at: x.submittedAt, text: `Version ${x.version} submitted · completeness ${x.completeness}% · ${a.people?.[x.submittedById] || ''}` })),
              ...a.reviews.map(x => ({ at: x.createdAt, text: `Version ${x.version} ${x.decision} by ${x.reviewer.firstName} ${x.reviewer.lastName}${x.comments ? ` — “${x.comments}”` : ''}` }))]
              .sort((x, y) => new Date(y.at) - new Date(x.at))
              .map((e, i) => <li key={i}><span className="text-earth-500 font-mono text-xs mr-2">{format(new Date(e.at), 'd MMM yyyy HH:mm')}</span>{e.text}</li>)}
          </ul>
        </Section>
      )}
    </div>
  );
}

function Row({ k, v, indent, bold }) {
  return <tr className="border-t border-earth-200"><td className={`p-2 ${indent ? 'pl-6' : ''} ${bold ? 'font-bold' : ''}`}>{k}</td><td className="p-2 font-medium">{v ?? <span className="text-red-500">—</span>}</td></tr>;
}
function Calc({ label, r }) {
  return <div className="rounded-xl bg-earth-50 p-3"><p className="text-xs text-earth-600">{label}</p><p className="font-bold">{fmtPct(r.percent)}</p><p className="text-xs font-mono text-earth-500">{r.count} ÷ {r.denominator} × 100</p></div>;
}
