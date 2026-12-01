/** Rate the other person of a completed booking (1-5 stars + comment). */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ratingApi } from '../../api/rideApi';
import { Modal, Button, Textarea } from '../ui';
import RatingStars from './RatingStars';
import { toastError } from '../../utils/forms';
import { keys } from '../../hooks/queryKeys';

export default function RateModal({ booking, personName, open, onClose }) {
  const queryClient = useQueryClient();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const rate = useMutation({
    mutationFn: () => ratingApi.create({ bookingId: booking.id, stars, comment: comment.trim() || undefined }),
    onSuccess: () => {
      toast.success('Thanks for your rating!');
      // Refresh both lists so "Rate" turns into "Rated" (rider bookings / driver rides)
      queryClient.invalidateQueries({ queryKey: keys.bookings.all });
      queryClient.invalidateQueries({ queryKey: keys.rides.all });
      onClose();
    },
    onError: toastError,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={`Rate ${personName || 'your ride'}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Later</Button>
          <Button onClick={() => rate.mutate()} disabled={stars === 0} loading={rate.isPending}>
            Submit rating
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-center">
        <RatingStars value={stars} onChange={setStars} size="lg" />
        <Textarea label="Comment (optional)" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} placeholder="On time, safe driving, friendly…" />
      </div>
    </Modal>
  );
}
