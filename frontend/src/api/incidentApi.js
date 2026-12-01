/**
 * incident-service: report and follow incident tickets (used by pages/incidents).
 */
import api, { unwrap } from './client';

export const incidentApi = {
  eligibleBookings: () => unwrap(api.get('/incidents/eligible-bookings')),
  /** { bookingId, type, description, photos: File[] } -> multipart/form-data */
  create: ({ bookingId, type, description, photos = [] }) => {
    const form = new FormData();
    form.append('bookingId', bookingId);
    form.append('type', type);
    form.append('description', description);
    photos.forEach((photo) => form.append('photos', photo));
    return unwrap(api.post('/incidents', form));
  },
  listMine: (params) => unwrap(api.get('/incidents/me', { params })),
  get: (id) => unwrap(api.get(`/incidents/${id}`)),
  comment: (id, comment) => unwrap(api.post(`/incidents/${id}/comments`, { comment })),
};
