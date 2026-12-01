/**
 * Admin: review one vehicle document - split view.
 *   left:  the uploaded file (SecureFileViewer: zoom / rotate / PDF)
 *   right: the fields the AI read (editable), the rule results, the confidence,
 *          and approve / reject
 *
 * Only the fields the admin actually changed are sent ("fields"); the backend
 * re-runs the rules with them and records which fields were edited.
 * An expired document cannot be approved (backend code DOCUMENT_EXPIRED).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, X, Info, Loader2, PencilLine } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { useDocumentDetail } from '../../hooks/useQueries';
import { Card, CardHeader, Button, Input, PageHeader, QueryState, Skeleton, ConfirmDialog, Alert } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import ConfidenceMeter from '../../components/shared/ConfidenceMeter';
import RuleResults from '../../components/shared/RuleResults';
import SecureFileViewer from '../../components/shared/SecureFile';
import { DOCUMENT_TYPES } from '../../utils/constants';
import { formatDate, formatDateTime, humanize, toDateInput } from '../../utils/format';
import { handleFormError } from '../../utils/forms';

// Which fields belong on each document type
const FIELDS = {
  RC: ['vehicleNumber', 'ownerName', 'registrationDate'],
  INSURANCE: ['vehicleNumber', 'ownerName', 'policyNumber', 'validFrom', 'validTill'],
  PUC: ['vehicleNumber', 'policyNumber', 'validFrom', 'validTill'],
};
const LABELS = {
  vehicleNumber: 'Vehicle number',
  ownerName: 'Owner / insured name',
  registrationDate: 'Registration date',
  validFrom: 'Valid from',
  validTill: 'Valid till',
  policyNumber: 'Policy / certificate no.',
};
const DATE_FIELDS = ['registrationDate', 'validFrom', 'validTill'];

/** AI values -> form values (dates as "YYYY-MM-DD" for <input type="date">) */
function toFormValues(docType, extracted) {
  return Object.fromEntries(
    FIELDS[docType].map((key) => {
      const value = extracted?.[key];
      return [key, value ? (DATE_FIELDS.includes(key) ? toDateInput(value) : String(value)) : ''];
    })
  );
}

function FieldEditor({ document, values, original, onChange, disabled }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS[document.docType].map((key) => {
        const edited = values[key] !== original[key];
        return (
          <Input
            key={key}
            label={
              <span className="inline-flex items-center gap-1">
                {LABELS[key]}
                {edited && <PencilLine className="h-3.5 w-3.5 text-amber-600" aria-label="edited" />}
              </span>
            }
            type={DATE_FIELDS.includes(key) ? 'date' : 'text'}
            value={values[key]}
            onChange={(e) => onChange(key, e.target.value)}
            disabled={disabled}
            hint={!original[key] ? 'The AI could not read this' : edited ? `AI read: ${DATE_FIELDS.includes(key) ? formatDate(original[key]) : original[key]}` : undefined}
          />
        );
      })}
    </div>
  );
}

export default function DocumentReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useDocumentDetail(id);
  const [values, setValues] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  const document = query.data?.document;
  const original = useMemo(() => (document ? toFormValues(document.docType, document.finalFields || document.ai.extracted) : null), [document]);

  // Fill the form once the AI result is there
  useEffect(() => {
    if (original && document.ai.status !== 'PROCESSING') setValues((v) => v || original);
  }, [original, document]);

  /** Only the fields the admin changed; an emptied date is sent as null */
  function changedFields() {
    const fields = {};
    for (const key of Object.keys(original)) {
      if (values[key] !== original[key]) fields[key] = values[key] === '' && DATE_FIELDS.includes(key) ? null : values[key];
    }
    return fields;
  }

  const review = useMutation({
    mutationFn: (body) => adminApi.reviewDocument(id, { ...body, fields: changedFields() }),
    onSuccess: ({ vehicle }, body) => {
      toast.success(body.decision === 'APPROVE' ? `Approved. Vehicle is now ${humanize(vehicle.status).toLowerCase()}.` : 'Rejected. The driver was emailed the reason.');
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      navigate('/app/admin/documents');
    },
    onError: (error) => {
      setRejectOpen(false);
      handleFormError(error, null);
    },
  });

  return (
    <>
      <Link to="/app/admin/documents" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Vehicle documents
      </Link>
      <QueryState query={query} skeleton={<Skeleton className="h-[480px] w-full" />}>
        {({ vehicle, driver, previousVersions }) => {
          const processing = document.ai.status === 'PROCESSING';
          const pending = document.reviewStatus === 'PENDING_REVIEW';
          const typeLabel = DOCUMENT_TYPES.find((t) => t.value === document.docType)?.label || document.docType;
          const editedCount = values ? Object.keys(changedFields()).length : 0;
          return (
            <>
              <PageHeader
                title={`${typeLabel} · v${document.version}`}
                subtitle={`${vehicle ? `${vehicle.vehicleNumber} · ${vehicle.make} ${vehicle.model}` : 'Vehicle removed'} · driver ${driver?.name || '-'} · uploaded ${formatDateTime(document.uploadedAt)}`}
                actions={
                  <div className="flex items-center gap-2">
                    <StatusBadge status={document.ai.status} />
                    <StatusBadge status={document.reviewStatus} />
                  </div>
                }
              />
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Left: the file */}
                <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
                  <SecureFileViewer fileUrl={document.fileUrl} title={document.originalName || typeLabel} height="h-[360px] lg:h-[620px]" />
                  {previousVersions.length > 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      Other versions: {previousVersions.map((v) => `v${v.version} (${humanize(v.reviewStatus).toLowerCase()})`).join(', ')}
                    </p>
                  )}
                </div>

                {/* Right: AI result + decision */}
                <div className="min-w-0 space-y-6">
                  {processing ? (
                    <Card>
                      <p className="flex items-center gap-2 text-sm text-sky-800" role="status">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> The AI is still reading this document…
                      </p>
                    </Card>
                  ) : (
                    <>
                      <Card>
                        <CardHeader title="AI result" subtitle={`Checked against the vehicle (${vehicle?.vehicleNumber || '-'}) and the driver's name (${driver?.name || '-'})`} />
                        <div className="space-y-4">
                          {document.ai.note && <Alert tone="info" icon={Info}>{document.ai.note}</Alert>}
                          <ConfidenceMeter score={document.ai.confidenceScore} />
                          <div>
                            <h3 className="mb-2 text-sm font-semibold text-slate-800">Rule checks</h3>
                            <RuleResults rules={document.review?.ruleResults?.length ? document.review.ruleResults : document.ai.ruleResults} />
                          </div>
                        </div>
                      </Card>

                      <Card>
                        <CardHeader title="Fields" subtitle={pending ? 'Correct anything the AI read wrong. The rules are checked again with your values when you decide.' : 'Final values'} />
                        {values && <FieldEditor document={document} values={values} original={original} disabled={!pending || review.isPending} onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))} />}
                        {editedCount > 0 && (
                          <p className="mt-3 text-xs text-amber-700">
                            {editedCount} field{editedCount > 1 ? 's' : ''} changed.{' '}
                            <button type="button" className="font-medium underline" onClick={() => setValues(original)}>
                              Undo changes
                            </button>
                          </p>
                        )}
                      </Card>
                    </>
                  )}

                  <Card>
                    <CardHeader title="Decision" />
                    {pending ? (
                      <div className="flex flex-wrap gap-2">
                        <Button icon={Check} onClick={() => review.mutate({ decision: 'APPROVE' })} loading={review.isPending && !rejectOpen} disabled={processing}>
                          Approve{editedCount ? ' with changes' : ''}
                        </Button>
                        <Button variant="danger" icon={X} onClick={() => setRejectOpen(true)} disabled={processing || review.isPending}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        {humanize(document.reviewStatus)}
                        {document.review?.reviewedAt ? ` on ${formatDateTime(document.review.reviewedAt)}` : ''}.
                        {document.review?.reason && <span className="block">Reason: {document.review.reason}</span>}
                        {document.expiresAt && <span className="block">Counts until {formatDate(document.expiresAt)}.</span>}
                      </p>
                    )}
                  </Card>
                </div>
              </div>
              <ConfirmDialog
                open={rejectOpen}
                onClose={() => setRejectOpen(false)}
                onConfirm={(reason) => review.mutate({ decision: 'REJECT', reason })}
                loading={review.isPending}
                danger
                title="Reject this document?"
                message="The driver gets an email with your reason and can upload a new version."
                confirmLabel="Reject"
                askReason
                reasonRequired
                reasonLabel="Reason (shown to the driver)"
              />
            </>
          );
        }}
      </QueryState>
    </>
  );
}
