/**
 * Rider cancels a booking. The warning changes when it is past the free-cancel
 * time (the ride is then NOT added back to the plan).
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { bookingApi } from '../../api/rideApi';
import { Button, ConfirmDialog } from '../ui';
import { formatDateTime } from '../../utils/format';
import { toastError } from '../../utils/forms';

export default function CancelBookingButton({ booking, size = 'sm' }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancel = useMutation({
    mutationFn: (reason) => bookingApi.cancel(booking.id, reason),
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['rides'] });
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
      setOpen(false);
    },
    onError: toastError,
  });

  const info = booking.cancellation;
  if (!info?.canCancel) return null;

  return (
    <>
      <Button variant="secondary" size={size} onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={(reason) => cancel.mutate(reason)}
        loading={cancel.isPending}
        danger
        askReason
        reasonLabel="Reason (optional)"
        title="Cancel this booking?"
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        message={
          info.quotaWillBeRefunded ? (
            <p>Free cancellation: the ride will be added back to your plan.</p>
          ) : (
            <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
              The free-cancel time ended at <b>{formatDateTime(info.freeCancelUntil)}</b>. If you cancel now, the ride will <b>not</b> be added back to your plan.
            </p>
          )
        }
      />
    </>
  );
}
