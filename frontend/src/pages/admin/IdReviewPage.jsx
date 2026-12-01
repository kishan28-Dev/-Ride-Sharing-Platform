/**
 * Admin: review one user's ID - split view.
 *   left:  the uploaded ID image (protected file)
 *   right: what the AI read vs the profile, every check, confidence, approve / reject
 * After the decision the backend deletes the image (privacy) and emails the user.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, X, Info, Loader2 } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { useAdminUser } from '../../hooks/useQueries';
import { Card, CardHeader, Button, PageHeader, QueryState, Skeleton, ConfirmDialog, Alert } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import ConfidenceMeter from '../../components/shared/ConfidenceMeter';
import RuleResults from '../../components/shared/RuleResults';
import SecureFileViewer from '../../components/shared/SecureFile';
import { ID_DOC_TYPES } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';
import { toastError } from '../../utils/forms';

const docLabel = (type) => ID_DOC_TYPES.find((d) => d.value === type)?.label || type || '-';

function Compare({ label, profile, read }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="truncate font-medium text-slate-800">{profile || '-'}</span>
      <span className="truncate font-medium text-slate-800">{read || <span className="font-normal text-slate-400">Not found</span>}</span>
    </div>
  );
}

export default function IdReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useAdminUser(id);
  const [rejectOpen, setRejectOpen] = useState(false);

  const decide = useMutation({
    mutationFn: (body) => adminApi.decideId(id, body),
    onSuccess: (_, body) => {
      toast.success(body.decision === 'APPROVE' ? 'ID approved - the user is now verified' : 'ID rejected - the user was emailed the reason');
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      navigate('/app/admin/verifications');
    },
    onError: toastError,
  });

  return (
    <>
      <Link to="/app/admin/verifications" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> ID checks
      </Link>
      <QueryState query={query} skeleton={<Skeleton className="h-[480px] w-full" />}>
        {({ user }) => {
          const idv = user.idVerification;
          const ai = idv?.ai;
          const waiting = user.status === 'ID_SUBMITTED';
          const processing = idv?.aiStatus === 'PROCESSING';
          return (
            <>
              <PageHeader
                title={user.name}
                subtitle={`${user.email} · ${user.phone} · submitted ${formatDateTime(idv?.submittedAt)}`}
                actions={<StatusBadge status={user.status} />}
              />
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
                  {idv?.hasFile ? (
                    <SecureFileViewer fileUrl={`/api/users/${user.id}/id-document/file`} title={`${docLabel(idv.docType)} ••${idv.idLast4}`} height="h-[360px] lg:h-[520px]" />
                  ) : (
                    <Alert tone="info" icon={Info}>The ID image was deleted after the review (we do not keep ID photos).</Alert>
                  )}
                </div>

                <div className="min-w-0 space-y-6">
                  <Card>
                    <CardHeader title="AI check" subtitle={<>Result: <StatusBadge status={idv?.aiStatus} /></>} />
                    {processing ? (
                      <p className="flex items-center gap-2 text-sm text-sky-800" role="status">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> The AI is still reading this ID…
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {ai?.note && <Alert tone="info" icon={Info}>{ai.note}</Alert>}
                        <ConfidenceMeter score={ai?.confidenceScore} />
                        <div className="divide-y divide-slate-100 rounded-xl px-3 ring-1 ring-slate-200">
                          <div className="grid grid-cols-3 gap-2 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <span>Field</span>
                            <span>Profile / form</span>
                            <span>AI read</span>
                          </div>
                          <Compare label="Name" profile={user.name} read={ai?.extracted?.fullName} />
                          <Compare label="Document" profile={docLabel(idv?.docType)} read={ai?.extracted?.docType && docLabel(ai.extracted.docType)} />
                          <Compare label="Last 4" profile={idv?.idLast4} read={ai?.extracted?.idNumberLast4} />
                        </div>
                        {ai?.nameMatchScore !== undefined && ai?.nameMatchScore !== null && (
                          <p className="text-xs text-slate-500">Name similarity: {Math.round(ai.nameMatchScore * 100)}% (OCR quality {ai.ocrConfidence ?? '-'}%)</p>
                        )}
                        <div>
                          <h3 className="mb-2 text-sm font-semibold text-slate-800">Checks</h3>
                          <RuleResults rules={ai?.checks} />
                        </div>
                      </div>
                    )}
                  </Card>

                  <Card>
                    <CardHeader title="Decision" />
                    {waiting ? (
                      <div className="flex flex-wrap gap-2">
                        <Button icon={Check} onClick={() => decide.mutate({ decision: 'APPROVE' })} loading={decide.isPending && !rejectOpen} disabled={processing}>
                          Approve
                        </Button>
                        <Button variant="danger" icon={X} onClick={() => setRejectOpen(true)} disabled={processing || decide.isPending}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Already decided{idv?.reviewedAt ? ` on ${formatDateTime(idv.reviewedAt)}` : ''}.
                        {idv?.rejectionReason && <span className="block">Reason: {idv.rejectionReason}</span>}
                      </p>
                    )}
                  </Card>
                </div>
              </div>
              <ConfirmDialog
                open={rejectOpen}
                onClose={() => setRejectOpen(false)}
                onConfirm={(reason) => decide.mutate({ decision: 'REJECT', reason })}
                loading={decide.isPending}
                danger
                title="Reject this ID?"
                message="The user gets an email with your reason and can upload a new ID."
                confirmLabel="Reject"
                askReason
                reasonRequired
                reasonLabel="Reason (shown to the user)"
              />
            </>
          );
        }}
      </QueryState>
    </>
  );
}
