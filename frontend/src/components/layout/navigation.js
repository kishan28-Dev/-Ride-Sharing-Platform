/**
 * Menu items for each mode. The first 4 also appear in the mobile bottom bar.
 */
import {
  Search,
  Ticket,
  CreditCard,
  Receipt,
  Route,
  PlusCircle,
  Car,
  Wallet,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
  FileCheck2,
  Siren,
  Users,
  Package,
  LifeBuoy,
} from 'lucide-react';

export const NAV = {
  RIDER: [
    { to: '/app/rider/search', label: 'Find a ride', icon: Search },
    { to: '/app/rider/bookings', label: 'My bookings', icon: Ticket },
    { to: '/app/rider/plans', label: 'Plans', icon: CreditCard },
    { to: '/app/rider/billing', label: 'Billing', icon: Receipt },
  ],
  DRIVER: [
    { to: '/app/driver/rides', label: 'My rides', icon: Route },
    { to: '/app/driver/offer', label: 'Offer a ride', icon: PlusCircle },
    { to: '/app/driver/vehicles', label: 'Vehicles', icon: Car },
    { to: '/app/driver/earnings', label: 'Earnings', icon: Wallet },
  ],
  ADMIN: [
    { to: '/app/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/admin/verifications', label: 'ID checks', icon: ShieldCheck },
    { to: '/app/admin/documents', label: 'Documents', icon: FileCheck2 },
    { to: '/app/admin/incidents', label: 'Incidents', icon: Siren },
    { to: '/app/admin/users', label: 'Users', icon: Users },
    { to: '/app/admin/plans', label: 'Plans', icon: Package },
  ],
};

/** Account links under the main menu. `hideFor` = modes that do not need the link. */
export const ACCOUNT_NAV = [
  { to: '/app/incidents', label: 'Help & safety', icon: LifeBuoy, hideFor: ['ADMIN'] },
  { to: '/app/verification', label: 'Verification', icon: ShieldCheck, hideFor: ['ADMIN'] },
  { to: '/app/profile', label: 'Profile', icon: UserRound },
];
