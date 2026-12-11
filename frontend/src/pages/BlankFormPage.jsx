import { Link } from 'react-router-dom';
import { Printer, ChevronLeft } from 'lucide-react';
import { useInstrument } from '../lib/instrument.js';
import { Loader } from '../components/ui.jsx';

// Printable blank LQoR data collection form (Table 1, Table 2, Tables 4A–4E) for facilitators
// who collect data on paper before entering it on the platform.
export default function BlankFormPage() {
  const instrument = useInstrument();
  if (!instrument) return <Loader />;
  const t1 = instrument.table1;
  const blank = <span className="inline-block w-24 border-b border-gray-400" />;
  return (
    <div className="max-w-[900px] mx-auto p-6 print:p-0 text-[13px] text-gray-900 bg-white">
      <div className="flex justify-between items-center mb-6 print:hidden">
        <Link to="/assessments" className="inline-flex items-center gap-1 text-sm text-earth-600"><ChevronLeft size={15} /> Back</Link>
        <button className="btn-primary" onClick={() => window.print()}><Printer size={15} /> Print form</button>
      </div>
      <style>{'@media print { @page { size: A4; margin: 14mm; } .page-break { break-before: page; } }'}</style>

      <h1 className="text-xl font-bold">Leadership Quality of Representation (LQoR) Assessment Tool</h1>
      <p className="mb-1">Measures the quality of representation women and youths get in organizational leadership.</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 my-4">
        <p>Assessment round: {blank}{blank}</p><p>Date: {blank}</p>
        <p>Facilitator: {blank}{blank}</p><p>Location: {blank}{blank}</p>
      </div>

      <h2 className="font-bold text-base mt-4 mb-2">{t1.title}</h2>
      <table className="w-full border border-gray-500 border-collapse">
        <tbody>
          {[['Name of Association/Cooperative'], ['Type of Association/Cooperative'], ['Total Number of Members (1+2+3+4)']].map(([k]) => <Row key={k} k={k} />)}
          {t1.members.map(f => <Row key={f.key} k={f.label} indent />)}
          {t1.pwd.map(f => <Row key={f.key} k={f.label} />)}
          <Row k="Total Leadership Positions (i+ii+iii+iv)" />
          {t1.leaders.map(f => <Row key={f.key} k={f.label} indent />)}
          <Row k="Leadership selection method (Election / Appointment / Others: specify)" />
          <Row k="Definition of youth used by the association (Age range)" />
        </tbody>
      </table>

      <h2 className="font-bold text-base mt-6 mb-1">Table 2: Leadership Position Register</h2>
      <p className="text-xs mb-2">Key decision role: {instrument.keyDecisionRoles.map(k => `${k.level} = ${k.label}`).join(' · ')}</p>
      <table className="w-full border border-gray-500 border-collapse">
        <thead><tr className="bg-gray-100">{['Leadership Position', 'Holder', 'Sex (F/M)', 'Age', 'PWD (Y/N)', 'Key decision role (1–4)'].map(h => <th key={h} className="border border-gray-500 p-1.5 text-left">{h}</th>)}</tr></thead>
        <tbody>{Array.from({ length: 12 }).map((_, i) => <tr key={i}>{Array.from({ length: 6 }).map((__, j) => <td key={j} className="border border-gray-500 h-7">{j === 0 && i < instrument.defaultPositions.length ? <span className="px-1.5">{instrument.defaultPositions[i]}</span> : null}</td>)}</tr>)}</tbody>
      </table>

      <div className="page-break" />
      <h2 className="font-bold text-base mt-6 mb-1">Tables 4A–4E: LQoR indicators</h2>
      <p className="text-xs mb-3">Score each indicator: {instrument.scoreScale.map(s => `${s.score} = ${s.label}`).join(' · ')}</p>
      {instrument.domains.map(d => (
        <div key={d.code} className="mb-5 break-inside-avoid-page">
          <h3 className="font-bold">{d.table} · {d.code}. {d.title}{d.subtitle ? ` (${d.subtitle})` : ''}</h3>
          <p className="text-xs italic mb-1">{d.question}</p>
          <table className="w-full border border-gray-500 border-collapse">
            <thead><tr className="bg-gray-100"><th className="border border-gray-500 p-1.5 w-8">S/N</th><th className="border border-gray-500 p-1.5 text-left">Indicator / what to measure</th>{[1, 2, 3, 4, 5].map(n => <th key={n} className="border border-gray-500 w-8">{n}</th>)}<th className="border border-gray-500 p-1.5 w-1/4 text-left">Observations / evidence</th></tr></thead>
            <tbody>
              {d.items.map(i => (
                <tr key={i.no} className="break-inside-avoid">
                  <td className="border border-gray-500 p-1.5 text-center align-top">{i.no}</td>
                  <td className="border border-gray-500 p-1.5 align-top"><p className="font-medium">{i.text}</p><p className="text-xs text-gray-600">{i.measure}</p></td>
                  {[1, 2, 3, 4, 5].map(n => <td key={n} className="border border-gray-500 text-center align-middle">☐</td>)}
                  <td className="border border-gray-500" />
                </tr>
              ))}
              <tr><td colSpan={2} className="border border-gray-500 p-1.5 text-right font-bold">Domain total (max {d.items.length * 5})</td><td colSpan={6} className="border border-gray-500" /></tr>
            </tbody>
          </table>
        </div>
      ))}
      <p className="mt-4">Signature of facilitator: {blank}{blank} &nbsp;&nbsp; Association representative: {blank}{blank}</p>
    </div>
  );
}

function Row({ k, indent }) {
  return <tr><td className={`border border-gray-500 p-1.5 ${indent ? 'pl-6' : 'font-medium'}`}>{k}</td><td className="border border-gray-500 w-1/3" /></tr>;
}
