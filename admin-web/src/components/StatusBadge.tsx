import { STATUS_LABELS } from '../lib/labels';
import type { RequestStatus } from '../lib/requests';

export default function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status]}</span>;
}
