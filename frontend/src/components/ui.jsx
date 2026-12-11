import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, X, ChevronLeft } from 'lucide-react';
import clsx from 'clsx';

export function PageHeader({ title, subtitle, back, actions, eyebrow }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div>
        {back && (
          <Link to={back.to} className="inline-flex items-center gap-1 text-sm text-earth-600 hover:text-growth-700 font-medium mb-2">
            <ChevronLeft size={15} /> {back.label}
          </Link>
        )}
        {eyebrow && <p className="text-xs font-bold uppercase tracking-wider text-growth-700 mb-1">{eyebrow}</p>}
        <h1 className="section-title">{title}</h1>
        {subtitle && <p className="text-earth-600 text-sm mt-1 max-w-3xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Alert({ kind = 'error', children, onClose, className }) {
  if (!children) return null;
  const styles = {
    error: 'bg-red-50 border-red-200 text-red-700',
    success: 'bg-green-50 border-green-200 text-green-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
  };
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'info' ? Info : AlertCircle;
  return (
    <div className={clsx('border px-4 py-3 rounded-xl text-sm flex items-start gap-2', styles[kind], className)}>
      <Icon size={16} className="shrink-0 mt-0.5" />
      <div className="flex-1">{children}</div>
      {onClose && <button onClick={onClose} className="opacity-60 hover:opacity-100"><X size={14} /></button>}
    </div>
  );
}

export function ErrorList({ errors, title = 'Correct the following:' }) {
  if (!errors?.length) return null;
  return (
    <Alert kind="error">
      <p className="font-semibold mb-1">{title}</p>
      <ul className="list-disc pl-5 space-y-0.5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
    </Alert>
  );
}

export function Section({ title, subtitle, actions, children, className, tone }) {
  return (
    <section className={clsx('card p-6', tone === 'muted' && 'bg-earth-50/60', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            {title && <h2 className="font-display font-bold text-gray-900 text-lg">{title}</h2>}
            {subtitle && <p className="text-sm text-earth-600 mt-0.5">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className={clsx('bg-white rounded-2xl shadow-xl w-full max-h-[92vh] overflow-y-auto', wide ? 'max-w-4xl' : 'max-w-xl')}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={18} /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Loader() {
  return (
    <div className="p-8 space-y-4 animate-pulse">
      <div className="h-8 bg-earth-100 rounded-xl w-64" />
      <div className="h-40 bg-earth-50 rounded-2xl" />
      <div className="h-40 bg-earth-50 rounded-2xl" />
    </div>
  );
}

export function Empty({ icon: Icon, children }) {
  return (
    <div className="text-center py-12 text-gray-400">
      {Icon && <Icon size={32} className="mx-auto mb-2 opacity-30" />}
      <div className="text-sm">{children}</div>
    </div>
  );
}

export function Field({ label, hint, children, className }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      {children}
      {hint && <p className="text-xs text-earth-500 mt-1">{hint}</p>}
    </div>
  );
}

export function Stat({ label, value, sub, to, tone = 'growth' }) {
  const body = (
    <div className={clsx('stat-card', to && 'hover:border-growth-300 cursor-pointer')}>
      <p className="text-3xl font-display font-bold text-gray-900">{value ?? '—'}</p>
      <p className="text-sm text-earth-600 font-semibold mt-1">{label}</p>
      {sub && <p className={clsx('text-xs mt-1', tone === 'red' ? 'text-red-600' : 'text-earth-500')}>{sub}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export function Pill({ children, className }) {
  return <span className={clsx('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border', className)}>{children}</span>;
}
