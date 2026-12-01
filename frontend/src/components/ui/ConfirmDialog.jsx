/**
 * "Are you sure?" dialog. Optionally asks for a reason (e.g. cancel ride).
 *   <ConfirmDialog open title="Cancel booking?" message="..." onConfirm={(reason) => ...} loading={mutation.isPending} />
 */
import { useEffect, useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import { Textarea } from './Input';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Go back',
  danger = false,
  loading = false,
  askReason = false,
  reasonLabel = 'Reason',
  reasonRequired = false,
  children,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  function handleConfirm() {
    if (askReason && reasonRequired && reason.trim().length < 3) {
      setError('Please give a reason (at least 3 characters)');
      return;
    }
    onConfirm(reason.trim() || undefined);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      closeDisabled={loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={handleConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <div className="text-sm text-slate-600">{message}</div>}
      {children}
      {askReason && (
        <Textarea
          className="mt-4"
          label={reasonLabel}
          required={reasonRequired}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
          data-autofocus
        />
      )}
    </Modal>
  );
}
