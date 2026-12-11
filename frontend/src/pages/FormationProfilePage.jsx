import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { errorMessage, useInstrument } from '../lib/instrument.js';
import { PageHeader, Section, Alert, Loader, Field } from '../components/ui.jsx';

// New Association / Cooperative Formation: Entry and Profile. Captures intended membership
// and organizational context — stored separately from Table 1 (actual leadership).
export default function FormationProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const instrument = useInstrument();
  const [a, setA] = useState(null);
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/associations/${id}`).then(r => {
      const x = r.data.data; const p = x.formationProfile || {}; const reg = x.registration || {};
      setA(x);
      setF({
        proposedName: p.proposedName ?? x.name, associationType: p.associationType ?? x.associationType ?? '', formationStatus: p.formationStatus ?? 'planning',
        intendedAdultFemale: p.intendedAdultFemale ?? '', intendedAdultMale: p.intendedAdultMale ?? '', intendedYouthFemale: p.intendedYouthFemale ?? '', intendedYouthMale: p.intendedYouthMale ?? '',
        femalePwd: p.femalePwd ?? '', malePwd: p.malePwd ?? '', youthAgeMin: p.youthAgeMin ?? 18, youthAgeMax: p.youthAgeMax ?? 35, designTeam: p.designTeam ?? '',
        cacStatus: reg.cacStatus ?? '', isSeedProducer: reg.isSeedProducer ?? false, nascStatus: reg.nascStatus ?? '', nascYear: reg.nascYear ?? '',
      });
    }).catch(e => setError(errorMessage(e)));
  }, [id]);

  if (!f || !instrument) return error ? <div className="p-4 sm:p-6 lg:p-8"><Alert>{error}</Alert></div> : <Loader />;
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }));
  const purpose = k => instrument.formationProfileFields.find(x => x.key === k)?.purpose;
  const label = k => instrument.formationProfileFields.find(x => x.key === k)?.label;
  const total = ['intendedAdultFemale', 'intendedAdultMale', 'intendedYouthFemale', 'intendedYouthMale'].reduce((s, k) => s + (Number(f[k]) || 0), 0);
  const answers = [['yes', 'Yes'], ['no', 'No'], ['not_yet_registered', 'Not yet registered']];

  const save = async e => {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      await api.put(`/associations/${id}/formation-profile`, {
        ...f, registration: { cacStatus: f.cacStatus, isSeedProducer: f.isSeedProducer, nascStatus: f.isSeedProducer ? f.nascStatus : null, nascYear: f.nascStatus === 'yes' ? f.nascYear : null },
      });
      navigate(`/associations/${id}`);
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };

  const num = k => (
    <Field label={label(k)} hint={purpose(k)}>
      <input type="number" min="0" className="input" required value={f[k]} onChange={e => set(k, e.target.value)} />
    </Field>
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <PageHeader back={{ to: `/associations/${id}`, label: a.name }} eyebrow="New Association / Cooperative Formation" title="Formation Profile"
        subtitle="The formation pathway does not require the existing leadership structure profile or Leadership Position Register as though leadership already exists. This profile captures the intended membership and organizational context needed to design the leadership structure." />
      {a.entryPathway !== 'formation' && <Alert kind="warning">This association is on the Existing Association pathway; the Formation Profile does not apply.</Alert>}
      <form onSubmit={save} className="space-y-6">
        <Alert>{error}</Alert>
        <Section title="Organization">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label={label('proposedName')} hint={purpose('proposedName')}><input className="input" required value={f.proposedName} onChange={e => set('proposedName', e.target.value)} /></Field>
            <Field label={label('associationType')} hint={purpose('associationType')}><input className="input" required value={f.associationType} onChange={e => set('associationType', e.target.value)} /></Field>
            <Field label={label('formationStatus')} hint={purpose('formationStatus')}>
              <select className="input" value={f.formationStatus} onChange={e => set('formationStatus', e.target.value)}>
                {instrument.formationStatuses.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label={label('cacStatus')} hint={purpose('cacStatus')}>
              <select className="input" required value={f.cacStatus} onChange={e => set('cacStatus', e.target.value)}>
                <option value="">Select…</option>{answers.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Seed producer?"><label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={f.isSeedProducer} onChange={e => set('isSeedProducer', e.target.checked)} /> Intends to produce seed</label></Field>
            {f.isSeedProducer && (
              <Field label={label('nascStatus')} hint={purpose('nascStatus')}>
                <div className="flex gap-2">
                  <select className="input" required value={f.nascStatus} onChange={e => set('nascStatus', e.target.value)}>
                    <option value="">Select…</option>{answers.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  {f.nascStatus === 'yes' && <input type="number" className="input w-28" placeholder="Year" required value={f.nascYear} onChange={e => set('nascYear', e.target.value)} />}
                </div>
              </Field>
            )}
          </div>
        </Section>
        <Section title="Intended membership" subtitle={`${label('intendedTotalMembers')}: ${total} (calculated from the four groups)`}>
          <div className="grid md:grid-cols-2 gap-4">
            {num('intendedAdultFemale')}{num('intendedAdultMale')}{num('intendedYouthFemale')}{num('intendedYouthMale')}{num('femalePwd')}{num('malePwd')}
            <Field label={label('youthDefinition')} hint={purpose('youthDefinition')}>
              <div className="flex items-center gap-2">
                <input type="number" className="input" value={f.youthAgeMin} onChange={e => set('youthAgeMin', e.target.value)} /> to
                <input type="number" className="input" value={f.youthAgeMax} onChange={e => set('youthAgeMax', e.target.value)} /> years
              </div>
            </Field>
          </div>
        </Section>
        <Section title={label('designTeam')} subtitle={purpose('designTeam')}>
          <textarea className="input" rows={3} required value={f.designTeam} onChange={e => set('designTeam', e.target.value)} placeholder="Names and roles of founding members and facilitators in the governance design process" />
        </Section>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => navigate(`/associations/${id}`)}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save Formation Profile'}</button>
        </div>
      </form>
    </div>
  );
}
