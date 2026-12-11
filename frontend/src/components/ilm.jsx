import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { fmtPct, ratioText, STAGE_COLORS, BAND_STYLES } from '../lib/instrument.js';
import { Pill } from './ui.jsx';
import api from '../lib/api.js';

export function BandBadge({ band, stage, score }) {
  return (
    <Pill className={BAND_STYLES[band] || 'bg-gray-50 text-gray-600 border-gray-200'}>
      {score != null && <span className="mr-1">{score}/100 ·</span>}{band} · {stage}
    </Pill>
  );
}

// Leadership hierarchy pyramid derived from the Leadership Position Register.
export function Pyramid({ hierarchy }) {
  const tiers = [
    { level: 4, name: 'Top Echelon', color: '#16a34a', light: '#dcfce7' },
    { level: 3, name: 'Mid-Level', color: '#7c3aed', light: '#ede9fe' },
    { level: 2, name: 'Lowest Level', color: '#ea580c', light: '#ffedd5' },
  ];
  const W = 300; const H = 240;
  const shape = i => {
    const t = i / 3; const b = (i + 1) / 3;
    const xl = y => (W / 2) * (1 - y); const xr = y => W / 2 + (W / 2) * y;
    const yTop = t * H; const yBot = b * H;
    return `${xl(t)},${yTop} ${xr(t)},${yTop} ${xr(b)},${yBot} ${xl(b)},${yBot}`;
  };
  return (
    <div className="flex flex-col md:flex-row gap-6 items-center">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-64 shrink-0" role="img" aria-label="Leadership hierarchy pyramid">
        {tiers.map((t, i) => {
          const row = hierarchy.find(h => h.level === t.level) || {};
          const women = (row.adultFemale || 0) + (row.youthFemale || 0);
          const youth = (row.youthFemale || 0) + (row.youthMale || 0);
          return (
            <g key={t.level}>
              <polygon points={shape(i)} fill={t.color} stroke="white" strokeWidth="3" />
              <text x={W / 2} y={(i + (i === 0 ? 0.78 : 0.62)) * (H / 3)} textAnchor="middle" fill="white" fontSize={14} fontWeight="700">
                {i === 0 ? row.total || 0 : `${row.total || 0} · ♀${women} · Y${youth}`}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex-1 space-y-3 w-full">
        {tiers.map(t => {
          const row = hierarchy.find(h => h.level === t.level) || {};
          const women = (row.adultFemale || 0) + (row.youthFemale || 0);
          const youth = (row.youthFemale || 0) + (row.youthMale || 0);
          const dominant = row.total ? (women === 0 && youth === 0 ? 'Adult men only' : women >= youth ? 'Women present' : 'Youth present') : 'No positions';
          return (
            <div key={t.level} className="rounded-xl border p-3" style={{ borderColor: t.color, background: t.light }}>
              <div className="flex justify-between text-sm font-bold" style={{ color: t.color }}>
                <span>{t.name}</span><span>{dominant}</span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs mt-2 text-gray-700">
                <span>Adult F: <b>{row.adultFemale || 0}</b></span><span>Adult M: <b>{row.adultMale || 0}</b></span>
                <span>Youth F: <b>{row.youthFemale || 0}</b></span><span>Youth M: <b>{row.youthMale || 0}</b></span>
              </div>
              {row.positions?.length > 0 && (
                <p className="text-xs text-gray-600 mt-1.5">{row.positions.map(p => `${p.title} (${p.sex === 'female' ? 'F' : 'M'}${p.youth ? ', youth' : ''}${p.pwd ? ', PWD' : ''})`).join(' · ')}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DomainChart({ domainScores, height = 260 }) {
  const data = domainScores.map(d => ({ name: `${d.code}. ${d.title}`, short: d.code, percent: d.percent, label: `${d.score}/${d.maximum}` }));
  const color = p => (p <= 25 ? '#dc2626' : p <= 50 ? '#f59e0b' : p <= 75 ? '#2563eb' : '#16a34a');
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 10, right: 30 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8dfd0" />
        <XAxis type="number" domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11 }} />
        <YAxis type="category" dataKey="name" width={230} tick={{ fontSize: 11, fill: '#3a2f22' }} />
        <Tooltip formatter={(v, n, p) => [`${p.payload.label} (${v}%)`, 'Score']} />
        <Bar dataKey="percent" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, formatter: v => `${v}%` }}>
          {data.map(d => <Cell key={d.short} fill={color(d.percent)} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Structural computation guide with numerator, denominator and percentage.
export function StructuralView({ s }) {
  const rows = [
    ['Women’s leadership representation (%)', '(Adult female + Youth female) leaders ÷ total leadership positions × 100', ratioText(s.women.representation)],
    ['Youth leadership representation (%)', '(Youth female + Youth male) leaders ÷ total leadership positions × 100', ratioText(s.youth.representation)],
    ['Women in key leadership positions', 'Female (adult and youth) holders of top-echelon positions', `${s.women.key.count} of ${s.women.key.denominator} top-echelon positions`],
    ['Youth in key leadership positions', 'Youth (female and male) holders of top-echelon positions', `${s.youth.key.count} of ${s.youth.key.denominator} top-echelon positions`],
    ['PWD in leadership', 'Leaders recorded as PWD ÷ total leadership positions', ratioText(s.pwd.representation)],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-earth-600 border-b"><th className="py-2 pr-4">Measure</th><th className="py-2 pr-4">Formula</th><th className="py-2">Result</th></tr></thead>
        <tbody>
          {rows.map(([m, f, r]) => (
            <tr key={m} className="border-b border-earth-100"><td className="py-2 pr-4 font-semibold">{m}</td><td className="py-2 pr-4 text-earth-600 text-xs">{f}</td><td className="py-2 font-mono">{r}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Table8View({ combined, table8 }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border border-earth-200 rounded-xl overflow-hidden">
        <thead className="bg-earth-100 text-left">
          <tr><th className="p-2.5">Leadership Structural Assessment Result</th><th className="p-2.5">LQoR Assessment Score</th><th className="p-2.5">Interpretation/Indication</th></tr>
        </thead>
        <tbody>
          {table8.map(row => {
            const active = row.category === combined.category;
            return (
              <tr key={row.category} className={clsx('border-t border-earth-200', active ? 'bg-growth-50 font-medium' : 'text-gray-400')}>
                <td className="p-2.5">{active && <span className="text-growth-700 mr-1">▶</span>}{row.structural}</td>
                <td className="p-2.5">{row.lqor}{active && <span className="block text-xs text-growth-700">This assessment: {combined.lqorBand}</span>}</td>
                <td className="p-2.5">{row.interpretation}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {combined.note && <p className="text-xs text-amber-700 mt-2">{combined.note}</p>}
    </div>
  );
}

export function Table9View({ result, editable, onSaveAgreed }) {
  const t = result.table9;
  const [agreed, setAgreed] = useState(result.agreedActions || '');
  const [saving, setSaving] = useState(false);
  const rows = [
    ['Total quality of representation score.', `${t.totalScore.value} (${fmtPct(t.totalScore.percent)})`],
    ['RBET Stage.', t.rbetStage],
    ['Adult women’s (age 36 and above) share of leadership positions.', ratioText(t.adultWomenShare)],
    ['Youth’s (female and male leaders age 18 to 35) share of leadership positions. (Youth Inclusion)', ratioText(t.youthShare)],
    ['Adult women’s (age 36 and above) in key leadership positions.', ratioText(t.adultWomenKey)],
    ['Youth’s (female and male leaders age 18 to 35) in key leadership positions.', ratioText(t.youthKey)],
    ['Women/youth hold positions but lack meaningful influence?', <span key="i"><b>{t.lacksMeaningfulInfluence ? 'Yes' : 'No'}</b> <span className="text-xs text-earth-500">({t.lacksInfluenceBasis})</span></span>],
    ['Main area requiring improvement', t.mainImprovementArea],
  ];
  return (
    <table className="w-full text-sm border border-earth-200">
      <thead className="bg-earth-100 text-left"><tr><th className="p-2.5 w-1/2">Assessment Item</th><th className="p-2.5">Result</th></tr></thead>
      <tbody>
        {rows.map(([k, v]) => <tr key={k} className="border-t border-earth-200"><td className="p-2.5">{k}</td><td className="p-2.5 font-medium">{v}</td></tr>)}
        <tr className="border-t border-earth-200">
          <td className="p-2.5 align-top">Suggested/Agreed action(s)</td>
          <td className="p-2.5">
            {editable ? (
              <div className="space-y-2">
                <textarea className="input" rows={3} value={agreed} onChange={e => setAgreed(e.target.value)} placeholder="Record the actions agreed with the association" />
                <button className="btn-secondary text-xs" disabled={saving} onClick={async () => { setSaving(true); try { await onSaveAgreed(agreed); } finally { setSaving(false); } }}>
                  {saving ? 'Saving…' : 'Save agreed actions'}
                </button>
              </div>
            ) : (result.agreedActions || <span className="text-gray-400">Not yet recorded</span>)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function ProfileView({ profile }) {
  const stages = ['Reach', 'Benefit', 'Empower', 'Transform'];
  const Group = ({ title, values }) => (
    <div>
      <p className="font-bold text-gray-900 mb-2">{title}</p>
      <div className="space-y-2">
        {stages.map(st => (
          <div key={st} className="flex items-center gap-3 text-sm">
            <span className="w-20 text-earth-700 font-medium">{st}</span>
            <div className="flex-1 h-3 rounded-full bg-earth-100 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${values[st] ?? 0}%`, background: STAGE_COLORS[st] }} />
            </div>
            <span className="w-12 text-right font-mono">{values[st] == null ? '—' : `${values[st]}%`}</span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-2 gap-6">
        <Group title="Women's inclusion" values={profile.women} />
        <Group title="Youth inclusion" values={profile.youth} />
      </div>
      {profile.primaryPriority && (
        <div className="rounded-xl bg-earth-50 border border-earth-200 p-4">
          <p className="text-sm text-earth-600">The system identifies:</p>
          <p className="font-display font-bold text-lg">Primary intervention priority: {profile.primaryPriority}</p>
          {profile.primaryPriority === 'Transform' && <p className="text-sm text-gray-700 mt-1">The problem is not simply getting women and youth into the association. The deeper issue is changing the structures through which leadership and decision making occur.</p>}
        </div>
      )}
      <p className="text-xs text-earth-500">Derivation: {profile.method}</p>
    </div>
  );
}

const LIGHT = { green: 'bg-green-500', amber: 'bg-amber-400', red: 'bg-red-500', grey: 'bg-gray-300' };
export function Lights({ scorecard, compact }) {
  const groups = [['Women', scorecard.women], ['Youth', scorecard.youth], ['PWDs', scorecard.pwd]];
  const dims = ['representation', 'participation', 'influence', 'leadership'];
  return (
    <div className={clsx('grid gap-4', compact ? 'grid-cols-3' : 'md:grid-cols-3')}>
      {groups.map(([name, g]) => (
        <div key={name} className="rounded-xl border border-earth-200 p-3 bg-white">
          <p className="font-bold text-sm mb-2">{name}</p>
          {dims.map(d => (
            <div key={d} className="flex items-center justify-between text-xs py-0.5">
              <span className="capitalize text-earth-700">{d}</span>
              <span className="flex items-center gap-1.5">
                {!compact && <span className="font-mono text-gray-500">{g[d].value == null ? 'no data' : `${g[d].value}%`}</span>}
                <span className={clsx('w-3 h-3 rounded-full inline-block', LIGHT[g[d].light])} title={g[d].value == null ? 'Not measured' : `${g[d].value}%`} />
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function LightsLegend() {
  return (
    <p className="text-xs text-earth-500 flex flex-wrap gap-3">
      <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-green-500 mr-1" />≥75%</span>
      <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 mr-1" />50–74%</span>
      <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 mr-1" />&lt;50%</span>
      <span><span className="inline-block w-2.5 h-2.5 rounded-full bg-gray-300 mr-1" />not measured</span>
      <span>Representation = leadership share ÷ membership share · Participation = Domain A · Influence = Domain B · Leadership = top-echelon share ÷ membership share</span>
    </p>
  );
}

export function EvidenceLinks({ files }) {
  if (!files?.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-1">
      {files.map(f => <EvidenceFile key={f.id || f.fileId} file={f} />)}
    </div>
  );
}

export function EvidenceFile({ file, onRemove }) {
  const download = async () => {
    const r = await api.get(`/evidence/files/${file.fileId}`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = url; a.download = file.fileName; a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <span className="inline-flex items-center gap-1 text-xs bg-earth-50 border border-earth-200 rounded-lg px-2 py-1">
      <button type="button" onClick={download} className="text-growth-700 hover:underline">📎 {file.fileName}</button>
      {onRemove && <button type="button" onClick={onRemove} className="text-red-500 ml-1">×</button>}
    </span>
  );
}
