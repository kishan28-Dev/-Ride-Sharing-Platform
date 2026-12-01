import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import { Button, EmptyState } from '../../components/ui';

export default function NotFoundPage({ inApp = false }) {
  return (
    <div className={`mx-auto max-w-lg ${inApp ? '' : 'px-4 py-20'}`}>
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        message="This page does not exist or was moved."
        action={
          <Button as={Link} to={inApp ? '/app' : '/'}>
            Go home
          </Button>
        }
      />
    </div>
  );
}
