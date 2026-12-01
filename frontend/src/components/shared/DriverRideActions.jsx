/**
 * Driver actions on a ride:
 *   SCHEDULED: Start ride (enter a rider's PIN) · Cancel ride (with reason)
 *   STARTED:   Board another rider (PIN) · End ride
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Play, Flag, XCircle, UserCheck } from 'lucide-react';
import { rideApi } from '../../api/rideApi';
import { keys } from '../../hooks/queryKeys';
import { getErrorMessage } from '../../api/client';
import { Button, Modal, Select, ConfirmDialog } from '../ui';
import OtpInput from './OtpInput';
import { toastError } from '../../utils/forms';

function PinModal({ ride, open, onClose }) {
  const queryClient = useQueryClient();
  const waiting = ride.bookings.filter((b) => b.status === 'CONFIRMED' && !b.boarded);
  const [bookingId, setBookingId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const selected = bookingId || waiting[0]?.id || '';

  const start = useMutation({
    mutationFn: () => rideApi.start(ride.id, { bookingId: selected, pin }),
    onSuccess: () => {
      toast.success(ride.status === 'SCHEDULED' ? 'Ride started. Have a safe trip!' : 'Rider is on board');
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
      setPin('');
      onClose();
    },
    onError: (err) => {
      setError(getErrorMessage(err));
      setPin('');
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={ride.status === 'SCHEDULED' ? 'Start ride' : 'Board a rider'}
      description="Ask the rider for the 4-digit PIN shown in their app."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => start.mutate()} loading={start.isPending} disabled={pin.length !== 4 || !selected}>
            Confirm PIN
          </Button>
        </>
      }
    >
      {waiting.length === 0 ? (
        <p className="text-sm text-slate-600">No riders are waiting to board.</p>
      ) : (
        <div className="space-y-4">
          <Select
            label="Rider"
            value={selected}
            onChange={(e) => { setBookingId(e.target.value); setError(''); }}
            options={waiting.map((b) => ({ value: b.id, label: `${b.rider?.name || 'Rider'} · ${b.seats} seat${b.seats > 1 ? 's' : ''}` }))}
          />
          <OtpInput length={4} value={pin} onChange={(v) => { setPin(v); setError(''); }} label="Ride PIN" invalid={Boolean(error)} />
          {error && <p className="text-center text-sm text-red-600" role="alert">{error}</p>}
        </div>
      )}
    </Modal>
  );
}

export default function DriverRideActions({ ride }) {
  const queryClient = useQueryClient();
  const [pinOpen, setPinOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'end' | 'cancel'
  const waiting = ride.bookings.filter((b) => b.status === 'CONFIRMED' && !b.boarded);

  const end = useMutation({
    mutationFn: () => rideApi.end(ride.id),
    onSuccess: ({ summary }) => {
      toast.success(`Ride completed: ${summary.completed} rider(s)${summary.noShows ? `, ${summary.noShows} no-show` : ''}`);
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
      queryClient.invalidateQueries({ queryKey: ['earnings'] });
      setConfirm(null);
    },
    onError: toastError,
  });
  const cancel = useMutation({
    mutationFn: (reason) => rideApi.cancel(ride.id, reason),
    onSuccess: ({ cancelledBookings }) => {
      toast.success(`Ride cancelled${cancelledBookings ? `. ${cancelledBookings} rider(s) got their ride back` : ''}`);
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
      setConfirm(null);
    },
    onError: toastError,
  });

  if (!['SCHEDULED', 'STARTED'].includes(ride.status)) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {ride.status === 'SCHEDULED' && (
        <>
          <Button size="sm" icon={Play} onClick={() => setPinOpen(true)} disabled={waiting.length === 0} title={waiting.length === 0 ? 'No bookings yet' : undefined}>
            Start ride
          </Button>
          <Button size="sm" variant="secondary" icon={XCircle} onClick={() => setConfirm('cancel')}>
            Cancel ride
          </Button>
        </>
      )}
      {ride.status === 'STARTED' && (
        <>
          {waiting.length > 0 && (
            <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => setPinOpen(true)}>
              Board rider ({waiting.length})
            </Button>
          )}
          <Button size="sm" icon={Flag} onClick={() => setConfirm('end')}>
            End ride
          </Button>
        </>
      )}

      {pinOpen && <PinModal ride={ride} open={pinOpen} onClose={() => setPinOpen(false)} />}
      <ConfirmDialog
        open={confirm === 'end'}
        onClose={() => setConfirm(null)}
        onConfirm={() => end.mutate()}
        loading={end.isPending}
        title="End this ride?"
        message={waiting.length ? `${waiting.length} rider(s) did not board. They will be marked as "No show".` : 'All boarded riders will be marked as completed and your earnings recorded.'}
        confirmLabel="End ride"
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        onConfirm={(reason) => cancel.mutate(reason)}
        loading={cancel.isPending}
        danger
        askReason
        reasonRequired
        reasonLabel="Reason (riders will see it)"
        title="Cancel this ride?"
        message="Every booked rider is notified and gets the ride back in their plan."
        confirmLabel="Cancel ride"
        cancelLabel="Keep ride"
      />
    </div>
  );
}
