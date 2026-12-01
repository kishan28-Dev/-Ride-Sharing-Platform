import { PageHeader } from '../../components/ui';
import VerificationProgress from '../../components/shared/VerificationProgress';

export default function VerificationPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Account verification" subtitle="Four quick steps keep every rider and driver safe. Only verified users can book or offer rides." />
      <VerificationProgress />
    </div>
  );
}
