/**
 * Admin: all users with search (name / email / phone), status and role filters.
 * Click a user to see their details and suspend / unsuspend them.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Users, Search, UserX, UserCheck, ShieldCheck } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { useAdminUsers } from '../../hooks/useQueries';
import { useDebounce } from '../../hooks/useUtils';
import { Card, Table, Input, Select, Modal, Button, ConfirmDialog, PageHeader, QueryState, EmptyState, Pagination, SkeletonList, Badge } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { formatDate, formatDateTime, humanize } from '../../utils/format';
import { toastError } from '../../utils/forms';

const STATUSES = ['PENDING', 'EMAIL_VERIFIED', 'PHONE_VERIFIED', 'ID_SUBMITTED', 'VERIFIED', 'REJECTED', 'SUSPENDED'];

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-800">{children}</dd>
    </div>
  );
}

function UserModal({ user, onClose }) {
  const queryClient = useQueryClient();
  const [suspendOpen, setSuspendOpen] = useState(false);
  const done = (message) => {
    toast.success(message);
    queryClient.invalidateQueries({ queryKey: ['admin'] });
    onClose();
  };
  const suspend = useMutation({ mutationFn: (reason) => adminApi.suspendUser(user.id, reason), onSuccess: () => done(`${user.name} is suspended`), onError: toastError });
  const unsuspend = useMutation({ mutationFn: () => adminApi.unsuspendUser(user.id), onSuccess: () => done(`${user.name} can use the app again`), onError: toastError });
  const isAdmin = user.roles.includes('ADMIN');

  return (
    <>
      <Modal
        open={!suspendOpen}
        onClose={onClose}
        title={user.name}
        description={user.email}
        footer={
          <>
            {user.status === 'ID_SUBMITTED' && (
              <Button as={Link} to={`/app/admin/verifications/${user.id}`} variant="secondary" icon={ShieldCheck}>
                Review ID
              </Button>
            )}
            {!isAdmin && user.status === 'SUSPENDED' && (
              <Button icon={UserCheck} onClick={() => unsuspend.mutate()} loading={unsuspend.isPending}>
                Unsuspend
              </Button>
            )}
            {!isAdmin && user.status !== 'SUSPENDED' && (
              <Button variant="danger" icon={UserX} onClick={() => setSuspendOpen(true)}>
                Suspend
              </Button>
            )}
          </>
        }
      >
        <dl className="grid grid-cols-2 gap-4">
          <Detail label="Status"><StatusBadge status={user.status} /></Detail>
          <Detail label="Roles">{user.roles.map(humanize).join(', ')}</Detail>
          <Detail label="Phone">{user.phone}</Detail>
          <Detail label="Email / phone verified">{user.emailVerified ? 'Yes' : 'No'} / {user.phoneVerified ? 'Yes' : 'No'}</Detail>
          <Detail label="ID">{user.idVerification ? `${humanize(user.idVerification.docType)} ••${user.idVerification.idLast4}` : 'Not uploaded'}</Detail>
          <Detail label="Joined">{formatDate(user.createdAt)}</Detail>
          <Detail label="Last login">{formatDateTime(user.lastLoginAt)}</Detail>
          {user.suspension && <Detail label="Suspended because">{user.suspension.reason}</Detail>}
        </dl>
      </Modal>
      <ConfirmDialog
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        onConfirm={(reason) => suspend.mutate(reason)}
        loading={suspend.isPending}
        danger
        title={`Suspend ${user.name}?`}
        message="They are logged out on all devices and get an email with your reason."
        confirmLabel="Suspend"
        askReason
        reasonRequired
      />
    </>
  );
}

export default function UsersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounce(search.trim(), 400);

  const params = { page, limit: 20 };
  if (debouncedSearch) params.search = debouncedSearch;
  if (status) params.status = status;
  if (role) params.role = role;
  const query = useAdminUsers(params);

  const resetPage = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Users" subtitle="Everyone on the platform. Click a user for details and actions." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input label="Search" leftIcon={Search} placeholder="Name, email or phone" value={search} onChange={resetPage(setSearch)} />
        <Select label="Status" value={status} onChange={resetPage(setStatus)} options={[{ value: '', label: 'All statuses' }, ...STATUSES.map((s) => ({ value: s, label: humanize(s) }))]} />
        <Select label="Role" value={role} onChange={resetPage(setRole)} options={[{ value: '', label: 'All roles' }, ...['RIDER', 'DRIVER', 'ADMIN'].map((r) => ({ value: r, label: humanize(r) }))]} />
      </div>
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={6} height="h-12" />}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={Users} title="No users found" message="Try a different search or filter." />}
      >
        {(data) => (
          <Card padding="p-0">
            <Table
              caption="Users"
              rows={data.items}
              onRowClick={setSelected}
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  render: (u) => (
                    <span>
                      <span className="block font-medium text-slate-900">{u.name}</span>
                      <span className="text-xs text-slate-500">{u.email}</span>
                    </span>
                  ),
                },
                { key: 'phone', header: 'Phone' },
                {
                  key: 'roles',
                  header: 'Roles',
                  render: (u) => (
                    <span className="flex gap-1">
                      {u.roles.map((r) => (
                        <Badge key={r}>{humanize(r)}</Badge>
                      ))}
                    </span>
                  ),
                },
                { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
                { key: 'joined', header: 'Joined', render: (u) => formatDate(u.createdAt) },
              ]}
            />
            <div className="px-4 pb-4">
              <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} disabled={query.isFetching} />
            </div>
          </Card>
        )}
      </QueryState>
      {selected && <UserModal user={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
