import { useState } from 'react';
import { Download, Upload, CheckCircle2 } from 'lucide-react';
import api from '../lib/api.js';
import { errorMessage } from '../lib/instrument.js';
import { Modal, Alert } from './ui.jsx';

const COLUMNS = [
  ['name', 'Name of association / cooperative (required)'],
  ['state', 'State (required)'],
  ['lga', 'LGA'],
  ['community', 'Community'],
  ['code', 'Code (optional, unique)'],
  ['valueChain', 'Value chain'],
  ['associationType', 'Type of association'],
  ['yearEstablished', 'Year established'],
  ['entryPathway', 'existing | formation (required)'],
  ['cacStatus', 'CAC: yes | no | not yet registered (formation only)'],
  ['isSeedProducer', 'Seed producer: yes | no'],
  ['nascStatus', 'NASC (seed producers): yes | no | not yet registered'],
  ['nascYear', 'Year of NASC registration (if yes)'],
];
const EXAMPLE = ['Akinyele Seed Growers', 'Oyo', 'Akinyele', 'Moniya', '', 'Maize seed', 'Seed producers cooperative', '2015', 'existing', 'yes', 'yes', 'yes', '2018'];

// RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF).
export function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}

const norm = h => h.replace(/^﻿/, '').trim().toLowerCase().replace(/[^a-z]/g, '');
const KEYS = Object.fromEntries(COLUMNS.map(([k]) => [norm(k), k]));

export default function ImportAssociationsModal({ onClose, onDone }) {
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState('');
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const template = () => {
    const csv = [COLUMNS.map(c => c[0]).join(','), EXAMPLE.map(v => `"${v}"`).join(',')].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'associations-import-template.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const pick = async file => {
    if (!file) return;
    setError(''); setCheck(null); setFileName(file.name);
    if (!/\.csv$/i.test(file.name)) { setError('Save the spreadsheet as CSV (File → Save As → CSV) and choose that file.'); return; }
    const table = parseCsv(await file.text());
    if (table.length < 2) { setError('The file has no data rows under the header.'); return; }
    const header = table[0].map(h => KEYS[norm(h)]);
    if (!header.includes('name') || !header.includes('entryPathway')) { setError('The header row must use the template column names (name, state, entryPathway, …).'); return; }
    const parsed = table.slice(1).map(r => Object.fromEntries(header.map((k, i) => [k, (r[i] ?? '').trim()]).filter(([k]) => k)));
    setRows(parsed);
    validate(parsed);
  };

  const validate = async list => {
    setBusy(true);
    try { setCheck((await api.post('/associations/import', { rows: list, dryRun: true })).data.data); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const doImport = async () => {
    setBusy(true); setError('');
    try { const r = await api.post('/associations/import', { rows }); onDone(r.data.data.imported); } catch (e) {
      if (e.response?.data?.data) setCheck(e.response.data.data); setError(errorMessage(e));
    } finally { setBusy(false); }
  };

  return (
    <Modal wide title="Import associations from a spreadsheet" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p className="text-earth-700">Register many associations at once. Each row is checked with the same rules as the registration form (pathway, CAC and NASC status). Nothing is saved until every row is valid.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={template}><Download size={15} /> Download template</button>
          <label className="btn-primary cursor-pointer"><Upload size={15} /> {fileName || 'Choose CSV file'}<input type="file" accept=".csv,text/csv" className="hidden" onChange={e => { pick(e.target.files[0]); e.target.value = ''; }} /></label>
        </div>
        <details><summary className="cursor-pointer text-earth-700 font-semibold">Columns</summary>
          <ul className="grid md:grid-cols-2 gap-x-6 mt-2 text-xs">{COLUMNS.map(([k, d]) => <li key={k}><code className="font-mono">{k}</code> — {d}</li>)}</ul>
        </details>
        <Alert>{error}</Alert>
        {busy && <p className="text-earth-600">Checking…</p>}
        {check && (
          <>
            <div className="flex gap-3">
              <span className="badge bg-green-50 text-green-700 border border-green-200">{check.valid} valid</span>
              {check.invalid > 0 && <span className="badge bg-red-50 text-red-700 border border-red-200">{check.invalid} with problems</span>}
            </div>
            <div className="max-h-72 overflow-y-auto border border-earth-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-earth-50 text-left sticky top-0"><tr><th className="p-2 w-12">Row</th><th className="p-2">Association</th><th className="p-2">Pathway</th><th className="p-2">Check</th></tr></thead>
                <tbody>
                  {check.rows.map((r, i) => (
                    <tr key={r.row} className="border-t border-earth-100 align-top">
                      <td className="p-2">{r.row + 1}</td><td className="p-2">{r.name || '—'}</td><td className="p-2">{rows?.[i]?.entryPathway}</td>
                      <td className="p-2">{r.errors.length ? <ul className="text-red-600 list-disc pl-4">{r.errors.map(e => <li key={e}>{e}</li>)}</ul> : <span className="text-green-700"><CheckCircle2 size={12} className="inline" /> OK</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {check.invalid > 0 && <p className="text-xs text-earth-600">Row numbers match the spreadsheet (the header is row 1). Correct the file and choose it again.</p>}
          </>
        )}
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy || !check || check.invalid > 0} onClick={doImport}>Import {check?.valid || ''} association(s)</button>
        </div>
      </div>
    </Modal>
  );
}
