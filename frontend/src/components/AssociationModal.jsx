import { useState } from 'react';
import api from '../lib/api.js';
import { errorMessage, useInstrument } from '../lib/instrument.js';
import { Alert, Field, Modal } from './ui.jsx';
import clsx from 'clsx';

// Setup (Super Admin / Program Manager): register an association, choose its Association
// Type / Entry Pathway, and record Registration Status (CAC; NASC for seed producers).
export default function AssociationModal({ onClose, onSaved, initial }) {
  const instrument = useInstrument();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const reg = initial?.registration || {};
  const [f, setF] = useState({
    name: initial?.name || '', state: initial?.state || '', lga: initial?.lga || '', community: initial?.community || '',
    valueChain: initial?.valueChain || '', yearEstablished: initial?.yearEstablished || '', associationType: initial?.associationType || '',
    entryPathway: initial?.entryPathway || '',
    cacStatus: reg.cacStatus || '', isSeedProducer: reg.isSeedProducer || false, nascStatus: reg.nascStatus || '', nascYear: reg.nascYear || '',
  });
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }));
  const answers = f.entryPathway === 'formation'
    ? [['yes', 'Yes'], ['no', 'No'], ['not_yet_registered', 'Not yet registered']]
    : [['yes', 'Yes'], ['no', 'No']];

  const submit = async e => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        name: f.name, state: f.state, lga: f.lga || null, community: f.community || null, valueChain: f.valueChain || null,
        yearEstablished: f.yearEstablished ? parseInt(f.yearEstablished, 10) : null, associationType: f.associationType || null,
        entryPathway: f.entryPathway,
        registration: { cacStatus: f.cacStatus, isSeedProducer: f.isSeedProducer, nascStatus: f.isSeedProducer ? f.nascStatus : null, nascYear: f.nascStatus === 'yes' ? f.nascYear : null },
      };
      if (initial?.id) await api.put(`/associations/${initial.id}`, payload);
      else await api.post('/associations', payload);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Failed to save association.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={initial?.id ? 'Edit Association' : 'Register Association'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-6">
        <Alert>{error}</Alert>

        <div>
          <p className="label">Association Type / Entry Pathway *</p>
          <div className="grid md:grid-cols-2 gap-3">
            {(instrument?.pathways || []).map(p => (
              <button type="button" key={p.value} onClick={() => set('entryPathway', p.value)} disabled={initial?.id && initial.lockedPathway}
                className={clsx('text-left rounded-xl border-2 p-4 transition', f.entryPathway === p.value ? 'border-growth-500 bg-growth-50' : 'border-earth-200 hover:border-earth-300')}>
                <p className="font-bold text-gray-900">{p.label}</p>
                <p className="text-xs text-earth-600 mt-1">{p.startingPoint}</p>
                <p className="text-xs mt-2"><b>LQoR:</b> {p.lqor}</p>
                <p className="text-xs"><b>Canvas:</b> {p.canvas}</p>
              </button>
            ))}
          </div>
          <p className="text-xs text-earth-500 mt-2">The selected pathway controls the initial workflow. Both pathways share the same Canvas tool.</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={f.entryPathway === 'formation' ? 'Proposed / temporary name *' : 'Name of Association/Cooperative *'} className="col-span-2">
            <input className="input" required value={f.name} onChange={e => set('name', e.target.value)} />
          </Field>
          <Field label="Type of Association/Cooperative"><input className="input" value={f.associationType} onChange={e => set('associationType', e.target.value)} placeholder="e.g. Seed producers cooperative" /></Field>
          <Field label="Value chain / commodity"><input className="input" value={f.valueChain} onChange={e => set('valueChain', e.target.value)} /></Field>
          <Field label="State *"><input className="input" required value={f.state} onChange={e => set('state', e.target.value)} /></Field>
          <Field label="LGA"><input className="input" value={f.lga} onChange={e => set('lga', e.target.value)} /></Field>
          <Field label="Community"><input className="input" value={f.community} onChange={e => set('community', e.target.value)} /></Field>
          <Field label="Year established"><input type="number" className="input" value={f.yearEstablished} onChange={e => set('yearEstablished', e.target.value)} /></Field>
        </div>

        <div className="border-t border-earth-100 pt-4">
          <p className="font-semibold text-gray-900 mb-3">Registration Status</p>
          <div className="grid grid-cols-2 gap-4">
            <Field label="CAC Registration Status *">
              <select className="input" required value={f.cacStatus} onChange={e => set('cacStatus', e.target.value)}>
                <option value="">Select…</option>
                {answers.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Seed producer?">
              <label className="flex items-center gap-2 mt-3 text-sm">
                <input type="checkbox" checked={f.isSeedProducer} onChange={e => set('isSeedProducer', e.target.checked)} /> This association produces seed
              </label>
            </Field>
            {f.isSeedProducer && (
              <>
                <Field label="NASC Registration Status (for seed producers) *">
                  <select className="input" required value={f.nascStatus} onChange={e => set('nascStatus', e.target.value)}>
                    <option value="">Select…</option>
                    {answers.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                {f.nascStatus === 'yes' && (
                  <Field label="If registered with NASC, when? (Year) *">
                    <input type="number" className="input" required min="1900" max={new Date().getFullYear()} value={f.nascYear} onChange={e => set('nascYear', e.target.value)} />
                  </Field>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving || !f.entryPathway}>{saving ? 'Saving…' : initial?.id ? 'Update' : 'Register association'}</button>
        </div>
      </form>
    </Modal>
  );
}
