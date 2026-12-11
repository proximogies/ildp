import clsx from 'clsx';

const STATUS_STYLES = {
  draft: 'bg-gray-100 text-gray-700 border border-gray-200',
  submitted: 'bg-amber-50 text-amber-700 border border-amber-200',
  flagged: 'bg-orange-50 text-orange-700 border border-orange-200',
  approved: 'bg-green-50 text-green-700 border border-green-200',
  not_started: 'bg-gray-100 text-gray-700 border border-gray-200',
  in_progress: 'bg-blue-50 text-blue-700 border border-blue-200',
  completed: 'bg-green-50 text-green-700 border border-green-200',
  overdue: 'bg-red-50 text-red-700 border border-red-200',
  blocked: 'bg-orange-50 text-orange-700 border border-orange-200',
  implemented: 'bg-green-50 text-green-700 border border-green-200',
  active: 'bg-green-50 text-green-700 border border-green-200',
  closed: 'bg-gray-100 text-gray-600 border border-gray-200',
  archived: 'bg-gray-100 text-gray-600 border border-gray-200',
  invited: 'bg-blue-50 text-blue-700 border border-blue-200',
  inactive: 'bg-gray-100 text-gray-600 border border-gray-200',
  suspended: 'bg-red-50 text-red-700 border border-red-200',
  open: 'bg-red-50 text-red-700 border border-red-200',
  addressed: 'bg-green-50 text-green-700 border border-green-200',
  dismissed: 'bg-gray-100 text-gray-500 border border-gray-200',
  pending: 'bg-gray-100 text-gray-700 border border-gray-200',
  accepted: 'bg-green-50 text-green-700 border border-green-200',
  amended: 'bg-blue-50 text-blue-700 border border-blue-200',
  rejected: 'bg-red-50 text-red-600 border border-red-200',
  existing: 'bg-earth-100 text-earth-800 border border-earth-200',
  formation: 'bg-purple-50 text-purple-700 border border-purple-200',
  baseline: 'bg-earth-100 text-earth-800 border border-earth-200',
  reassessment: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
  planning: 'bg-gray-100 text-gray-700 border border-gray-200',
  forming: 'bg-blue-50 text-blue-700 border border-blue-200',
  formally_constituted: 'bg-purple-50 text-purple-700 border border-purple-200',
  newly_operational: 'bg-green-50 text-green-700 border border-green-200',
  founding: 'bg-purple-50 text-purple-700 border border-purple-200',
  improvement: 'bg-growth-50 text-growth-700 border border-growth-200',
};

const LABELS = {
  submitted: 'Submitted · awaiting review',
  flagged: 'Flagged · returned',
  not_started: 'Not started',
  in_progress: 'In progress',
  existing: 'Existing association',
  formation: 'Formation pathway',
  formally_constituted: 'Formally constituted',
  newly_operational: 'Newly operational',
};

export default function StatusBadge({ status, label }) {
  const style = STATUS_STYLES[status] || 'bg-gray-100 text-gray-600 border border-gray-200';
  return <span className={clsx('badge font-bold tracking-tight capitalize', style)}>{label || LABELS[status] || status?.replace(/_/g, ' ')}</span>;
}
