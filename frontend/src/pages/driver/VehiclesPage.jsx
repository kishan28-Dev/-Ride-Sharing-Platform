/**
 * Driver: my vehicles with status and per-document state + expiry warnings.
 */
import { Link } from 'react-router-dom';
import { Car, Plus, AlertTriangle, ChevronRight } from 'lucide-react';
import { useMyVehicles } from '../../hooks/useQueries';
import { Card, Button, PageHeader, QueryState, EmptyState, SkeletonList } from '../../components/ui';
import StatusBadge from '../../components/shared/StatusBadge';
import { DOCUMENT_TYPES } from '../../utils/constants';
import { humanize } from '../../utils/format';

function DocumentChip({ type, info }) {
  const status = info.latest ? (info.latest.aiStatus === 'PROCESSING' ? 'PROCESSING' : info.latest.reviewStatus) : null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
      <span className="text-xs font-medium text-slate-600">{type}</span>
      {status ? <StatusBadge status={status} /> : <span className="text-xs text-slate-400">Not uploaded</span>}
    </div>
  );
}

function VehicleCard({ vehicle }) {
  const warnings = DOCUMENT_TYPES.map((d) => vehicle.documents[d.value]?.expiryWarning).filter(Boolean);
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Car className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold text-slate-900">
              {vehicle.make} {vehicle.model}
            </h2>
            <p className="text-sm text-slate-500">
              {vehicle.vehicleNumber} · {humanize(vehicle.type)} · {vehicle.seats} seats
            </p>
          </div>
        </div>
        <StatusBadge status={vehicle.status} />
      </div>
      {vehicle.status !== 'ACTIVE' && vehicle.statusReason && <p className="mt-3 text-sm text-slate-600">{vehicle.statusReason}</p>}

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {DOCUMENT_TYPES.map((d) => (
          <DocumentChip key={d.value} type={d.short} info={vehicle.documents[d.value]} />
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{warnings.join('. ')}. Upload the renewed document to keep the vehicle active.</span>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button as={Link} to={`/app/driver/vehicles/${vehicle.id}`} variant="secondary" size="sm">
          Documents & AI results <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}

export default function VehiclesPage() {
  const query = useMyVehicles();
  return (
    <>
      <PageHeader
        title="My vehicles"
        subtitle="A vehicle becomes ACTIVE when its RC, insurance and PUC are approved."
        actions={
          <Button as={Link} to="/app/driver/vehicles/new" icon={Plus}>
            Add vehicle
          </Button>
        }
      />
      <QueryState
        query={query}
        skeleton={<SkeletonList rows={2} height="h-48" />}
        isEmpty={(d) => d.vehicles.length === 0}
        empty={
          <EmptyState
            icon={Car}
            title="No vehicles yet"
            message="Add your car or bike, then upload its RC, insurance and PUC. Our AI checks them and an admin approves them."
            action={
              <Button as={Link} to="/app/driver/vehicles/new" icon={Plus}>
                Add your first vehicle
              </Button>
            }
          />
        }
      >
        {(data) => (
          <div className="grid gap-4 lg:grid-cols-2">
            {data.vehicles.map((v) => (
              <VehicleCard key={v.id} vehicle={v} />
            ))}
          </div>
        )}
      </QueryState>
    </>
  );
}
