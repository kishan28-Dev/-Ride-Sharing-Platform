/**
 * Driver: one vehicle's RC / INSURANCE / PUC.
 * For each document: upload (drag & drop), then the AI result - extracted
 * fields, every rule as pass/fail with its reason, confidence and status.
 * While the AI is working the page polls every 3 s (useVehicle).
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, FileText, Loader2, Eye, EyeOff, Trash2, Info } from 'lucide-react';
import { useVehicle } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { vehicleApi } from '../../api/vehicleApi';
import { Card, Button, FileUpload, Alert, QueryState, SkeletonList, ConfirmDialog } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import ConfidenceMeter from '../../components/shared/ConfidenceMeter';
import RuleResults from '../../components/shared/RuleResults';
import ExtractedFields from '../../components/shared/ExtractedFields';
import SecureFileViewer from '../../components/shared/SecureFile';
import { DOCUMENT_TYPES, DOCUMENT_UPLOAD } from '../../utils/constants';
import { formatDate, formatDateTime, humanize } from '../../utils/format';
import { toastError } from '../../utils/forms';

function AiResult({ doc }) {
  const [showFile, setShowFile] = useState(false);
  if (doc.ai.status === 'PROCESSING') {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-sky-50 p-4 text-sm text-sky-900" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        <div>
          <p className="font-medium">Checking your document…</p>
          <p className="text-sky-800/80">Our AI is reading the text and checking the rules. This usually takes under a minute.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">AI result:</span>
        <StatusBadge status={doc.ai.status} />
        <span className="text-sm text-slate-500">Review:</span>
        <StatusBadge status={doc.reviewStatus} />
      </div>
      {doc.ai.note && (
        <Alert tone="info" icon={Info}>
          {doc.ai.note}. An admin will check it by hand.
        </Alert>
      )}
      {doc.reviewStatus === 'REJECTED' && (
        <Alert tone="error" title="Rejected by admin">
          {doc.review?.reason || 'Please upload a clear, valid document again.'}
        </Alert>
      )}
      <ConfidenceMeter score={doc.ai.confidenceScore} />
      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-800">What the AI read</h4>
        <ExtractedFields fields={doc.finalFields || doc.ai.extracted} />
      </div>
      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-800">Rule checks</h4>
        <RuleResults rules={doc.review?.ruleResults?.length ? doc.review.ruleResults : doc.ai.ruleResults} />
      </div>
      {doc.fileUrl && (
        <div>
          <Button variant="secondary" size="sm" icon={showFile ? EyeOff : Eye} onClick={() => setShowFile((s) => !s)}>
            {showFile ? 'Hide file' : 'View uploaded file'}
          </Button>
          {showFile && (
            <div className="mt-3">
              <SecureFileViewer fileUrl={doc.fileUrl} title={`${doc.docType} v${doc.version}`} height="h-80" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DocumentCard({ vehicleId, type, docs }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const ofType = docs.filter((d) => d.docType === type.value).sort((a, b) => b.version - a.version);
  const latest = ofType[0];
  const approved = ofType.find((d) => d.reviewStatus === 'APPROVED');

  const upload = useMutation({
    mutationFn: () => vehicleApi.uploadDocument(vehicleId, type.value, file),
    onSuccess: () => {
      setFile(null);
      toast.success(`${type.short} uploaded. The AI check has started.`);
      queryClient.invalidateQueries({ queryKey: keys.vehicles.all });
    },
    onError: toastError,
  });

  const processing = latest?.ai.status === 'PROCESSING';
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-semibold text-slate-900">{type.label}</h3>
            <p className="text-xs text-slate-500">{type.hint}</p>
          </div>
        </div>
        {latest && <span className="text-xs text-slate-500">v{latest.version} · {formatDateTime(latest.uploadedAt)}</span>}
      </div>

      {approved && approved.id !== latest.id && (
        <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Version {approved.version} is approved and in use until {formatDate(approved.expiresAt)} while the new version is reviewed.
        </p>
      )}
      {latest?.reviewStatus === 'APPROVED' && latest.expiresAt && <p className="mb-4 text-sm text-slate-600">Approved · counts until {formatDate(latest.expiresAt)}</p>}

      {latest ? <AiResult doc={latest} /> : <p className="mb-2 text-sm text-slate-500">Not uploaded yet.</p>}

      <div className="mt-5 border-t border-slate-100 pt-4">
        <FileUpload
          label={latest ? 'Upload a new version' : 'Upload document'}
          accept={DOCUMENT_UPLOAD.accept}
          types={DOCUMENT_UPLOAD.types}
          maxSizeMb={DOCUMENT_UPLOAD.maxSizeMb}
          hint={`Image or PDF (first page is read) - max ${DOCUMENT_UPLOAD.maxSizeMb} MB`}
          value={file}
          onChange={setFile}
          disabled={upload.isPending || processing}
        />
        {file && (
          <Button className="mt-3" onClick={() => upload.mutate()} loading={upload.isPending}>
            Upload {type.short}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function VehicleDocumentsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useVehicle(id);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const remove = useMutation({
    mutationFn: () => vehicleApi.remove(id),
    onSuccess: () => {
      toast.success('Vehicle removed');
      queryClient.invalidateQueries({ queryKey: keys.vehicles.all });
      navigate('/app/driver/vehicles');
    },
    onError: toastError,
  });

  return (
    <>
      <Link to="/app/driver/vehicles" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My vehicles
      </Link>
      <QueryState query={query} skeleton={<SkeletonList rows={3} height="h-56" />}>
        {({ vehicle, documents }) => (
          <>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold text-slate-900">
                    {vehicle.make} {vehicle.model}
                  </h1>
                  <StatusBadge status={vehicle.status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {vehicle.vehicleNumber} · {humanize(vehicle.type)} · {vehicle.seats} seats · {humanize(vehicle.fuelType)} · {vehicle.registrationYear}
                </p>
                {vehicle.statusReason && vehicle.status !== 'ACTIVE' && <p className="mt-1 text-sm text-amber-700">{vehicle.statusReason}</p>}
              </div>
              <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setConfirmRemove(true)}>
                Remove vehicle
              </Button>
            </div>
            {vehicle.status === 'ACTIVE' && (
              <div className="mb-6">
                <Alert tone="success" title="This vehicle is active">
                  You can now <Link to="/app/driver/offer" className="font-medium underline">offer rides</Link> with it.
                </Alert>
              </div>
            )}
            <div className="grid gap-4 xl:grid-cols-3">
              {DOCUMENT_TYPES.map((type) => (
                <DocumentCard key={type.value} vehicleId={vehicle.id} type={type} docs={documents} />
              ))}
            </div>
            <ConfirmDialog
              open={confirmRemove}
              onClose={() => setConfirmRemove(false)}
              onConfirm={() => remove.mutate()}
              loading={remove.isPending}
              danger
              title="Remove this vehicle?"
              message="Its future rides will be hidden from riders. The documents are kept for records."
              confirmLabel="Remove"
            />
          </>
        )}
      </QueryState>
    </>
  );
}
