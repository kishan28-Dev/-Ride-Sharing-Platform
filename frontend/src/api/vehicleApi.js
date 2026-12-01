/**
 * vehicle-service: vehicles + RC / INSURANCE / PUC documents.
 */
import api, { unwrap } from './client';

export const vehicleApi = {
  listMine: () => unwrap(api.get('/vehicles/mine')),
  create: (body) => unwrap(api.post('/vehicles', body)),
  get: (id) => unwrap(api.get(`/vehicles/${id}`)),
  update: (id, body) => unwrap(api.patch(`/vehicles/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/vehicles/${id}`)),

  listDocuments: (id, history = false) => unwrap(api.get(`/vehicles/${id}/documents`, { params: { history } })),
  getDocument: (docId) => unwrap(api.get(`/vehicles/documents/${docId}`)),
  uploadDocument: (vehicleId, docType, file) => {
    const form = new FormData();
    form.append('file', file);
    return unwrap(api.post(`/vehicles/${vehicleId}/documents/${docType}`, form));
  },
};
