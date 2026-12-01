/**
 * Admin actions on one incident ticket (shown on the ticket page for admins):
 *   - AI suggestion (priority + one-line summary) and manual triage
 *   - status buttons: only the moves the backend allows (OPEN -> IN_PROGRESS -> RESOLVED/REJECTED -> CLOSED)
 *     RESOLVED / REJECTED need a comment (it is shown to the reporter)
 *   - suspend the reported user
 */
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Sparkles, Loader2, UserX, Save } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { keys } from '../../hooks/queryKeys';
import { Card, CardHeader, Button, Select, Input, ConfirmDialog, Alert } from '../ui';
import StatusBadge from '../shared/StatusBadge';
import { PRIORITIES, INCIDENT_TRANSITIONS } from '../../utils/constants';
import { humanize } from '../../utils/format';
import { toastError } from '../../utils/forms';

const ACTION_LABELS = { IN_PROGRESS: 'Start working on it', RESOLVED: 'Mark resolved', REJECTED: 'Reject', CLOSED: 'Close ticket' };
const NEEDS_COMMENT = ['RESOLVED', 'REJECTED'];

function AiSuggestion({ ai }) {
  if (!ai || ai.status === 'PENDING') {
    return (
      <p className="flex items-center gap-2 text-sm text-sky-800" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> AI is reading the report…
      </p>
    );
  }
  if (ai.status === 'UNAVAILABLE') {
    return <p className="text-sm text-slate-500">No AI suggestion ({ai.note}). The default priority for this type is used.</p>;
  }
  return (
    <div className="rounded-xl bg-purple-50 p-3 text-sm text-purple-900 ring-1 ring-purple-200">
      <p className="flex items-center gap-2 font-medium">
        <Sparkles className="h-4 w-4" aria-hidden="true" /> AI suggests <StatusBadge status={ai.priority} />
      </p>
      <p className="mt-1">{ai.summary}</p>
    </div>
  );
}

export default function IncidentAdminPanel({ incident }) {
  const queryClient = useQueryClient();
  const [priority, setPriority] = useState(incident.priority);
  const [summary, setSummary] = useState(incident.summary || '');
  const [nextStatus, setNextStatus] = useState(null);
  const [suspendOpen, setSuspendOpen] = useState(false);

  // When the AI suggestion arrives (polling), show the new values
  useEffect(() => {
    setPriority(incident.priority);
    setSummary(incident.summary || '');
  }, [incident.priority, incident.summary]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: keys.incidents.all });
    queryClient.invalidateQueries({ queryKey: keys.admin.dashboard });
  };

  const triage = useMutation({
    mutationFn: () => {
      const body = {};
      if (priority !== incident.priority) body.priority = priority;
      if (summary.trim() !== (incident.summary || '')) body.summary = summary.trim();
      return adminApi.triageIncident(incident.id, body);
    },
    onSuccess: () => {
      toast.success('Ticket updated');
      refresh();
    },
    onError: toastError,
  });

  const changeStatus = useMutation({
    mutationFn: ({ status, comment }) => adminApi.changeIncidentStatus(incident.id, { status, comment }),
    onSuccess: (_, { status }) => {
      toast.success(`Ticket ${humanize(status).toLowerCase()}`);
      setNextStatus(null);
      refresh();
    },
    onError: toastError,
  });

  const suspend = useMutation({
    mutationFn: (reason) => adminApi.suspendReportedUser(incident.id, reason),
    onSuccess: ({ suspendedUser }) => {
      toast.success(`${suspendedUser.name} is suspended`);
      setSuspendOpen(false);
      refresh();
    },
    onError: toastError,
  });

  const allowed = INCIDENT_TRANSITIONS[incident.status] || [];
  const triageChanged = priority !== incident.priority || (summary.trim() && summary.trim() !== (incident.summary || ''));
  const reported = incident.reportedUser;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Triage" subtitle="Priority decides the queue order" />
        <div className="space-y-4">
          <AiSuggestion ai={incident.aiSuggestion} />
          <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} options={PRIORITIES.map((p) => ({ value: p, label: humanize(p) }))} hint={incident.priorityManuallySet ? 'Set by an admin (the AI will not change it)' : undefined} />
          <Input label="One-line summary" value={summary} maxLength={160} onChange={(e) => setSummary(e.target.value)} />
          <Button variant="secondary" icon={Save} onClick={() => triage.mutate()} loading={triage.isPending} disabled={!triageChanged || summary.trim().length < 3}>
            Save triage
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Status" subtitle={<>Now: <StatusBadge status={incident.status} /></>} />
        {allowed.length === 0 ? (
          <p className="text-sm text-slate-500">This ticket is closed. No more changes.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {allowed.map((status) => (
              <Button key={status} variant={status === 'REJECTED' ? 'secondary' : 'primary'} onClick={() => setNextStatus(status)}>
                {ACTION_LABELS[status]}
              </Button>
            ))}
          </div>
        )}
      </Card>

      {reported && (
        <Card>
          <CardHeader title="Reported user" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{reported.name || 'Unknown user'}</p>
              <p className="text-xs text-slate-500">The {incident.reporterRole === 'RIDER' ? 'driver' : 'rider'} on this booking</p>
            </div>
            {reported.status && <StatusBadge status={reported.status} />}
          </div>
          {reported.status === 'SUSPENDED' ? (
            <div className="mt-3">
              <Alert tone="warning">This user is suspended. Unsuspend from the Users page.</Alert>
            </div>
          ) : (
            <Button className="mt-4" variant="danger" icon={UserX} onClick={() => setSuspendOpen(true)}>
              Suspend user
            </Button>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(nextStatus)}
        onClose={() => setNextStatus(null)}
        onConfirm={(comment) => changeStatus.mutate({ status: nextStatus, comment })}
        loading={changeStatus.isPending}
        danger={nextStatus === 'REJECTED'}
        title={nextStatus ? `${ACTION_LABELS[nextStatus]}?` : ''}
        message={nextStatus && NEEDS_COMMENT.includes(nextStatus) ? 'The reporter will see your comment on their ticket.' : 'You can add an optional note for the timeline.'}
        confirmLabel={nextStatus ? ACTION_LABELS[nextStatus] : 'Confirm'}
        askReason
        reasonLabel="Comment"
        reasonRequired={Boolean(nextStatus && NEEDS_COMMENT.includes(nextStatus))}
      />
      <ConfirmDialog
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        onConfirm={(reason) => suspend.mutate(reason)}
        loading={suspend.isPending}
        danger
        title={`Suspend ${reported?.name || 'this user'}?`}
        message="They are logged out on all devices and get an email with your reason. You can undo this on the Users page."
        confirmLabel="Suspend"
        askReason
        reasonRequired
      />
    </div>
  );
}
