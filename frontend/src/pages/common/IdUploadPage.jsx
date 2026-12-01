/**
 * Government ID upload. Only the last 4 digits of the number are kept by
 * the backend; after upload the AI check runs and the verification page polls it.
 */
import { Link, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVerification } from '../../hooks/useQueries';
import { keys } from '../../hooks/queryKeys';
import { authApi } from '../../api/authApi';
import { Card, Button, Input, Select, FileUpload, Alert, SkeletonList, ErrorState } from '../../components/ui';
import { idDocumentSchema } from '../../validation/schemas';
import { ID_DOC_TYPES, ID_UPLOAD } from '../../utils/constants';
import { handleFormError } from '../../utils/forms';

export default function IdUploadPage() {
  const { applySession } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const verification = useVerification();
  const { register, control, watch, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(idDocumentSchema),
    defaultValues: { docType: 'AADHAAR', idNumber: '', file: undefined },
  });
  const docType = watch('docType');

  async function onSubmit(values) {
    try {
      const session = await authApi.uploadIdDocument(values);
      applySession(session); // status is now ID_SUBMITTED
      queryClient.invalidateQueries({ queryKey: keys.verification });
      toast.success('ID uploaded. Our AI is checking it now.');
      navigate('/app/verification');
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  const status = verification.data?.status;
  const canUpload = ['PHONE_VERIFIED', 'REJECTED'].includes(status);

  return (
    <div className="mx-auto max-w-xl">
      <Link to="/app/verification" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Verification
      </Link>
      <Card>
        <h1 className="text-xl font-semibold text-slate-900">Upload your government ID</h1>
        <p className="mt-1 text-sm text-slate-500">The name on the ID must match your profile name.</p>

        {verification.isPending ? (
          <div className="mt-4"><SkeletonList rows={2} /></div>
        ) : verification.isError ? (
          <ErrorState error={verification.error} onRetry={verification.refetch} />
        ) : !canUpload ? (
          <div className="mt-4">
            <Alert tone="info" title={status === 'ID_SUBMITTED' ? 'Your ID is being reviewed' : status === 'VERIFIED' ? 'You are already verified' : 'Finish the earlier steps first'}>
              {status === 'ID_SUBMITTED' || status === 'VERIFIED' ? 'There is nothing to upload right now.' : 'Verify your email and phone number before uploading your ID.'}
            </Alert>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            {status === 'REJECTED' && verification.data.idVerification?.rejectionReason && (
              <Alert tone="error" title="Previous upload was rejected">
                {verification.data.idVerification.rejectionReason}
              </Alert>
            )}
            <Select label="ID type" options={ID_DOC_TYPES} {...register('docType')} error={errors.docType?.message} />
            <Input
              label="ID number"
              placeholder={ID_DOC_TYPES.find((t) => t.value === docType)?.placeholder}
              autoComplete="off"
              hint="Used to check the photo. Only the last 4 characters are stored."
              {...register('idNumber')}
              error={errors.idNumber?.message}
            />
            <Controller
              control={control}
              name="file"
              render={({ field }) => (
                <FileUpload label="Photo of the ID (front side)" accept={ID_UPLOAD.accept} types={ID_UPLOAD.types} maxSizeMb={ID_UPLOAD.maxSizeMb} value={field.value || null} onChange={(f) => field.onChange(f || undefined)} error={errors.file?.message} />
              )}
            />
            <p className="flex items-start gap-2 text-xs text-slate-500">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Only admins can see the photo, and it is deleted as soon as they approve or reject it. Long numbers are hidden before the AI reads the text.
            </p>
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Upload ID
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
