import { useEffect, useState } from 'react';
import api from './api.js';

// The GY-ILM instrument (tables, indicators, bands, Canvas content) is served by the API so
// there is a single source of truth for wording and scoring.
let cache = null;
let pending = null;

export function loadInstrument() {
  if (cache) return Promise.resolve(cache);
  pending ||= api.get('/instrument').then(r => { cache = r.data.data; return cache; }).finally(() => { pending = null; });
  return pending;
}

export function useInstrument() {
  const [instrument, setInstrument] = useState(cache);
  useEffect(() => { if (!cache) loadInstrument().then(setInstrument); }, []);
  return instrument;
}

export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const d = err?.response?.data;
  if (d?.errors?.length) return d.errors.map(e => (typeof e === 'string' ? e : e.msg)).join(' ');
  return d?.message || fallback;
};

export const fullName = u => (u ? `${u.firstName} ${u.lastName}` : '—');
export const fmtPct = v => (v == null ? '—' : `${Number(v).toFixed(1).replace(/\.0$/, '')}%`);
export const ratioText = r => (r ? `${r.count} ÷ ${r.denominator}${r.percent != null ? ` = ${fmtPct(r.percent)}` : ''}` : '—');

export const STAGE_COLORS = { Reach: '#dc2626', Benefit: '#f59e0b', Empower: '#2563eb', Transform: '#16a34a' };
export const BAND_STYLES = {
  Weak: 'bg-red-50 text-red-700 border-red-200',
  Moderate: 'bg-amber-50 text-amber-700 border-amber-200',
  Good: 'bg-blue-50 text-blue-700 border-blue-200',
  Excellent: 'bg-green-50 text-green-700 border-green-200',
};
