/**
 * React Query hooks: one per piece of server data.
 * Pages call these and get { data, isPending, isError, refetch, ... }.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { authApi } from '../api/authApi';
import { vehicleApi } from '../api/vehicleApi';
import { rideApi, bookingApi } from '../api/rideApi';
import { subscriptionApi, billingApi, earningsApi } from '../api/subscriptionApi';
import { incidentApi } from '../api/incidentApi';
import { adminApi } from '../api/adminApi';
import { keys } from './queryKeys';

// ---------- account ----------
/**
 * Verification progress. Polls every 3 s while the ID's AI check runs, and
 * every 30 s while waiting for the admin (so approval shows up by itself).
 */
export function useVerification(options = {}) {
  return useQuery({
    queryKey: keys.verification,
    queryFn: authApi.getVerification,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.idVerification?.aiStatus === 'PROCESSING') return 3000;
      if (data?.status === 'ID_SUBMITTED') return 30000;
      return false;
    },
    ...options,
  });
}

// ---------- vehicles ----------
export const useMyVehicles = () => useQuery({ queryKey: keys.vehicles.mine, queryFn: vehicleApi.listMine });

/** One vehicle + its documents. Polls every 3 s while any document is still being checked by the AI. */
export function useVehicle(id) {
  return useQuery({
    queryKey: keys.vehicles.one(id),
    queryFn: () => vehicleApi.get(id),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.documents?.some((d) => d.ai.status === 'PROCESSING') ? 3000 : false),
  });
}

// ---------- rides ----------
export function useSearchRides(params) {
  return useQuery({
    queryKey: keys.rides.search(params),
    queryFn: () => rideApi.search(params),
    enabled: Boolean(params),
    placeholderData: keepPreviousData, // keep old results on screen while changing filters
  });
}

export const useRide = (id, seats = 1) =>
  useQuery({ queryKey: keys.rides.one(id, seats), queryFn: () => rideApi.get(id, seats), enabled: Boolean(id), placeholderData: keepPreviousData });

export function useMyRides(params) {
  return useQuery({
    queryKey: keys.rides.mine(params),
    queryFn: () => rideApi.listMine(params),
    placeholderData: keepPreviousData,
    refetchInterval: params.tab === 'ongoing' ? 15000 : false,
  });
}

export const useMyBookings = (params) =>
  useQuery({ queryKey: keys.bookings.mine(params), queryFn: () => bookingApi.listMine(params), placeholderData: keepPreviousData });

// ---------- plans / billing ----------
export const usePlans = () => useQuery({ queryKey: keys.plans, queryFn: () => subscriptionApi.listPlans(), staleTime: 5 * 60 * 1000 });
export const useMySubscription = (options = {}) => useQuery({ queryKey: keys.subscription, queryFn: subscriptionApi.getMine, ...options });
export const usePayments = (params) => useQuery({ queryKey: keys.payments(params), queryFn: () => billingApi.listPayments(params), placeholderData: keepPreviousData });

// ---------- earnings ----------
export const useEarningsSummary = () => useQuery({ queryKey: keys.earnings.summary, queryFn: earningsApi.summary });
export const useEarningsList = (params) => useQuery({ queryKey: keys.earnings.list(params), queryFn: () => earningsApi.list(params), placeholderData: keepPreviousData });

// ---------- incidents ----------
export const useEligibleBookings = () => useQuery({ queryKey: keys.incidents.eligible, queryFn: incidentApi.eligibleBookings });
export const useMyIncidents = (params) =>
  useQuery({ queryKey: keys.incidents.mine(params), queryFn: () => incidentApi.listMine(params), placeholderData: keepPreviousData });

/** One ticket. Polls every 5 s while the AI triage is still running (admin sees the suggestion appear). */
export function useIncident(id) {
  return useQuery({
    queryKey: keys.incidents.one(id),
    queryFn: () => incidentApi.get(id),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.incident?.aiSuggestion?.status === 'PENDING' ? 5000 : false),
  });
}

// ---------- admin ----------
export const useAdminDashboard = () => useQuery({ queryKey: keys.admin.dashboard, queryFn: adminApi.dashboard, refetchInterval: 60000 });
export const useAdminUsers = (params) => useQuery({ queryKey: keys.admin.users(params), queryFn: () => adminApi.listUsers(params), placeholderData: keepPreviousData });

/** One user for the ID review screen. Polls while the AI is still reading the ID. */
export function useAdminUser(id) {
  return useQuery({
    queryKey: keys.admin.user(id),
    queryFn: () => adminApi.getUser(id),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.user?.idVerification?.aiStatus === 'PROCESSING' ? 3000 : false),
  });
}

export const useDocumentQueue = (params) =>
  useQuery({ queryKey: keys.admin.documents(params), queryFn: () => adminApi.documentQueue(params), placeholderData: keepPreviousData });

export function useDocumentDetail(id) {
  return useQuery({
    queryKey: keys.admin.document(id),
    queryFn: () => adminApi.documentDetail(id),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.document?.ai?.status === 'PROCESSING' ? 3000 : false),
  });
}

export const useAdminPlans = () => useQuery({ queryKey: keys.admin.plans, queryFn: () => subscriptionApi.listPlans(true) });

/** Admin incident queue. Refreshes every 30 s so new tickets and breaches show up. */
export const useIncidentQueue = (params) =>
  useQuery({ queryKey: keys.incidents.queue(params), queryFn: () => adminApi.incidentQueue(params), placeholderData: keepPreviousData, refetchInterval: 30000 });
