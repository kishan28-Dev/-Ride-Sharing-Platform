/**
 * ride-service: rides, bookings, ratings.
 */
import api, { unwrap } from './client';

export const rideApi = {
  farePreview: (body) => unwrap(api.post('/rides/fare-preview', body)),
  offer: (body) => unwrap(api.post('/rides', body)),
  search: (params) => unwrap(api.get('/rides/search', { params })),
  listMine: (params) => unwrap(api.get('/rides/mine', { params })),
  get: (id, seats = 1) => unwrap(api.get(`/rides/${id}`, { params: { seats } })),
  start: (id, body) => unwrap(api.post(`/rides/${id}/start`, body)),
  end: (id) => unwrap(api.post(`/rides/${id}/end`)),
  cancel: (id, reason) => unwrap(api.post(`/rides/${id}/cancel`, { reason })),
};

export const bookingApi = {
  create: (body) => unwrap(api.post('/bookings', body)),
  listMine: (params) => unwrap(api.get('/bookings/me', { params })),
  get: (id) => unwrap(api.get(`/bookings/${id}`)),
  cancel: (id, reason) => unwrap(api.post(`/bookings/${id}/cancel`, { reason })),
};

export const ratingApi = {
  create: (body) => unwrap(api.post('/ratings', body)),
  forUser: (userId) => unwrap(api.get(`/ratings/users/${userId}`)),
};
