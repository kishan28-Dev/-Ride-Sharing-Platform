/**
 * One incident ticket: details, photos, the timeline, and a comment box.
 * Used by the reporter (/app/incidents/:id) and by admins
 * (/app/admin/incidents/:id), who also get the triage / status / suspend panel.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Send, Car, CalendarClock, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useIncident } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { incidentApi } from '../../api/incidentApi';
import { Card, CardHeader, Button, Textarea, PageHeader, QueryState, Skeleton } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import SlaTimer from '../../components/shared/SlaTimer';
import Timeline from '../../components/shared/Timeline';
import { SecureImage } from '../../components/shared/SecureFile';
import IncidentAdminPanel from '../../components/admin/IncidentAdminPanel';
import { incidentTypeLabel } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';
import { toastError } from '../../utils/forms';

function CommentBox({ incidentId }) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const send = useMutation({
    mutationFn: () => incidentApi.comment(incidentId, comment.trim()),
    onSuccess: () => {
      setComment('');
      toast.success('Comment added');
      queryClient.invalidateQueries({ queryKey: keys.incidents.all });
    },
    onError: toastError,
  });
  return (
    <form
      className="mt-6 border-t border-slate-100 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (comment.trim()) send.mutate();
      }}
    >
      <Textarea label="Add a comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything else we should know?" />
      <Button type="submit" className="mt-3" icon={Send} loading={send.isPending} disabled={!comment.trim()}>
        Send
      </Button>
    </form>
  );
}

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <div className="text-sm text-slate-800">{children}</div>
      </div>
    </div>
  );
}

export default function IncidentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = user.roles.includes('ADMIN');
  const query = useIncident(id);
  const backTo = isAdmin ? '/app/admin/incidents' : '/app/incidents';

  return (
    <>
      <Link to={backTo} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {isAdmin ? 'Incident queue' : 'Help & safety'}
      </Link>
      <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />} errorTitle="Could not open this ticket">
        {({ incident }) => (
          <>
            <PageHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">#{incident.ticketId}</span>
                  <span>{incidentTypeLabel(incident.type)}</span>
                </span>
              }
              subtitle={`Reported ${formatDateTime(incident.createdAt)}${isAdmin && incident.reporter ? ` by ${incident.reporter.name || 'a user'} (${incident.reporter.role.toLowerCase()})` : ''}`}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={incident.status} />
                  {isAdmin && <StatusBadge status={incident.priority} label={`${incident.priority} priority`} />}
                  <SlaTimer sla={incident.sla} status={incident.status} />
                </div>
              }
            />
            <div className={`grid gap-6 ${isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-5'}`}>
              <div className={`min-w-0 space-y-6 ${isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
                <Card>
                  <CardHeader title="What happened" />
                  {isAdmin && incident.summary && <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800">{incident.summary}</p>}
                  <p className="whitespace-pre-line text-sm text-slate-700">{incident.description}</p>
                  {incident.photoUrls.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-3">
                      {incident.photoUrls.map((url, i) => (
                        <SecureImage key={url} path={url} alt={`Photo ${i + 1}`} />
                      ))}
                    </div>
                  )}
                </Card>
                <Card>
                  <CardHeader title="Timeline" />
                  <Timeline entries={incident.timeline} />
                  {incident.status !== 'CLOSED' && <CommentBox incidentId={incident.id} />}
                </Card>
              </div>

              <div className={`min-w-0 space-y-6 ${isAdmin ? '' : 'lg:col-span-2'}`}>
                <Card>
                  <CardHeader title="Ride" />
                  <div className="space-y-3">
                    <InfoRow icon={CalendarClock} label="Departure">{formatDateTime(incident.rideInfo?.departureAt)}</InfoRow>
                    <InfoRow icon={Car} label="Route">
                      {incident.rideInfo?.pickup} → {incident.rideInfo?.drop}
                      {incident.rideInfo?.vehicleNumber && <span className="block text-xs text-slate-500">{incident.rideInfo.vehicleNumber}</span>}
                    </InfoRow>
                    <InfoRow icon={UserRound} label="Reported by">the {incident.reporterRole.toLowerCase()}</InfoRow>
                  </div>
                  {!isAdmin && (
                    <p className="mt-4 text-xs text-slate-500">
                      We aim to resolve {incidentTypeLabel(incident.type).toLowerCase()} tickets within {incident.sla.slaHours} hours. You will see every update in the timeline.
                    </p>
                  )}
                </Card>
                {isAdmin && <IncidentAdminPanel incident={incident} />}
              </div>
            </div>
          </>
        )}
      </QueryState>
    </>
  );
}
