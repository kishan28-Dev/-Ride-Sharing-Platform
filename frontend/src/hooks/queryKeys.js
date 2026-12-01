/**
 * All React Query keys in one place, so invalidating after a change is easy:
 *   queryClient.invalidateQueries({ queryKey: keys.vehicles.all })
 */
export const keys = {
  verification: ['verification'],
  plans: ['plans'],
  subscription: ['subscription'],
  payments: (params) => ['payments', params],
  earnings: { summary: ['earnings', 'summary'], list: (params) => ['earnings', 'list', params] },
  vehicles: {
    all: ['vehicles'],
    mine: ['vehicles', 'mine'],
    one: (id) => ['vehicles', id],
    documents: (id) => ['vehicles', id, 'documents'],
  },
  rides: {
    all: ['rides'],
    search: (params) => ['rides', 'search', params],
    one: (id, seats) => ['rides', 'one', id, seats],
    mine: (params) => ['rides', 'mine', params],
  },
  bookings: { all: ['bookings'], mine: (params) => ['bookings', 'mine', params] },
  incidents: {
    all: ['incidents'],
    eligible: ['incidents', 'eligible'],
    mine: (params) => ['incidents', 'mine', params],
    one: (id) => ['incidents', 'one', id],
    queue: (params) => ['incidents', 'queue', params],
  },
  admin: {
    dashboard: ['admin', 'dashboard'],
    users: (params) => ['admin', 'users', params],
    user: (id) => ['admin', 'users', 'one', id],
    documents: (params) => ['admin', 'documents', params],
    document: (id) => ['admin', 'documents', 'one', id],
    plans: ['admin', 'plans'],
  },
};
