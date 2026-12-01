/**
 * Admin-only APIs across services (used by pages/admin).
 */
import api, { unwrap } from './client';

export const adminApi = {
  dashboard: () => unwrap(api.get('/admin/dashboard')),

  // users (user-service)
  listUsers: (params) => unwrap(api.get('/users', { params })),
  getUser: (id) => unwrap(api.get(`/users/${id}`)),
  decideId: (id, body) => unwrap(api.patch(`/users/${id}/id-verification`, body)),
  suspendUser: (id, reason) => unwrap(api.patch(`/users/${id}/suspend`, { reason })),
  unsuspendUser: (id) => unwrap(api.patch(`/users/${id}/unsuspend`)),

  // vehicle documents (vehicle-service)
  documentQueue: (params) => unwrap(api.get('/vehicles/admin/documents', { params })),
  documentDetail: (id) => unwrap(api.get(`/vehicles/admin/documents/${id}`)),
  reviewDocument: (id, body) => unwrap(api.patch(`/vehicles/admin/documents/${id}/review`, body)),
  listVehicles: (params) => unwrap(api.get('/vehicles/admin/list', { params })),

  // plans (subscription-service)
  updatePlan: (id, body) => unwrap(api.patch(`/plans/${id}`, body)),

  // incidents (incident-service)
  incidentQueue: (params) => unwrap(api.get('/incidents/admin/queue', { params })),
  changeIncidentStatus: (id, body) => unwrap(api.patch(`/incidents/${id}/status`, body)),
  triageIncident: (id, body) => unwrap(api.patch(`/incidents/${id}/triage`, body)),
  suspendReportedUser: (id, reason) => unwrap(api.post(`/incidents/${id}/suspend-user`, { reason })),
};
