import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { vehicleApi } from '../../api/vehicleApi';
import { keys } from '../../hooks/queryKeys';
import { Card, Button, Input, Select, PageHeader } from '../../components/ui';
import { vehicleSchema } from '../../validation/schemas';
import { VEHICLE_TYPES, FUEL_TYPES } from '../../utils/constants';
import { handleFormError } from '../../utils/forms';
import { humanize } from '../../utils/format';

export default function AddVehiclePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { register, watch, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(vehicleSchema),
    defaultValues: { type: 'HATCHBACK', seats: 5, fuelType: 'PETROL', registrationYear: new Date().getFullYear() - 2 },
  });
  const type = watch('type');
  const [minSeats, maxSeats] = VEHICLE_TYPES.find((t) => t.value === type)?.seats || [2, 8];
  const seatOptions = Array.from({ length: maxSeats - minSeats + 1 }, (_, i) => ({ value: minSeats + i, label: `${minSeats + i} seats` }));

  async function onSubmit(values) {
    try {
      const { vehicle } = await vehicleApi.create(values);
      queryClient.invalidateQueries({ queryKey: keys.vehicles.all });
      toast.success('Vehicle added. Now upload its documents.');
      navigate(`/app/driver/vehicles/${vehicle.id}`);
    } catch (error) {
      handleFormError(error, setError);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/app/driver/vehicles" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My vehicles
      </Link>
      <PageHeader title="Add a vehicle" subtitle="Enter the details exactly as on the RC - our AI compares them with your documents." />
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Input className="sm:col-span-2" label="Registration number" placeholder="MH 12 AB 1234" required autoCapitalize="characters" {...register('vehicleNumber')} error={errors.vehicleNumber?.message} />
          <Input label="Make" placeholder="Maruti Suzuki" required {...register('make')} error={errors.make?.message} />
          <Input label="Model" placeholder="Swift" required {...register('model')} error={errors.model?.message} />
          <Select label="Type" required options={VEHICLE_TYPES.map((t) => ({ value: t.value, label: t.label }))} {...register('type')} error={errors.type?.message} />
          <Select label="Seats (including driver)" required options={seatOptions} {...register('seats')} error={errors.seats?.message} hint={`You can offer up to ${maxSeats - 1} seat(s)`} />
          <Select label="Fuel" required options={FUEL_TYPES.map((f) => ({ value: f, label: humanize(f) }))} {...register('fuelType')} error={errors.fuelType?.message} />
          <Input label="Registration year" type="number" inputMode="numeric" required {...register('registrationYear')} error={errors.registrationYear?.message} />
          <Input className="sm:col-span-2" label="Colour" placeholder="White" {...register('color')} error={errors.color?.message} />
          <div className="sm:col-span-2">
            <Button type="submit" loading={isSubmitting} className="w-full sm:w-auto">
              Add vehicle
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
