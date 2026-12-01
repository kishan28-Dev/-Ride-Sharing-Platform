/**
 * One row per AI rule: pass / fail / warning + the reason from the backend.
 *   rules = [{ rule: 'VEHICLE_AGE', passed: true, severity: 'ERROR', reason: '...' }]
 */
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { humanize } from '../../utils/format';

const RULE_NAMES = {
  DOC_TYPE_MATCH: 'Document type matches',
  VEHICLE_NUMBER_MATCH: 'Vehicle number matches',
  OWNER_NAME_MATCH: 'Owner name matches your profile',
  VEHICLE_AGE: 'Vehicle age (max 15 years)',
  VALID_TODAY: 'Valid today',
  POLICY_PERIOD: 'Policy period (at least 1 year)',
  PUC_PERIOD: 'PUC period (6 months)',
  EXPIRING_SOON: 'Not expiring soon',
  NAME_MATCH: 'Name matches your profile',
  ID_LAST4_MATCH: 'Last 4 digits match',
};

export default function RuleResults({ rules = [] }) {
  if (!rules.length) return <p className="text-sm text-slate-500">No rule results yet.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
      {rules.map((r) => {
        const warning = !r.passed && r.severity === 'WARNING';
        const Icon = r.passed ? CheckCircle2 : warning ? AlertTriangle : XCircle;
        const color = r.passed ? 'text-emerald-600' : warning ? 'text-amber-500' : 'text-red-600';
        return (
          <li key={r.rule} className="flex gap-3 px-3 py-2.5">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">
                {RULE_NAMES[r.rule] || humanize(r.rule)}
                <span className="sr-only">: {r.passed ? 'passed' : warning ? 'warning' : 'failed'}</span>
              </p>
              <p className="text-xs text-slate-500">{r.reason}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
