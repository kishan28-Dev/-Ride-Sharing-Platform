/**
 * Show backend errors in a React Hook Form form:
 *  - field errors ({ field: 'email', message }) appear under the matching input
 *  - the general message appears in a toast
 */
import toast from 'react-hot-toast';
import { getErrorMessage, getFieldErrors } from '../api/client';

export function handleFormError(error, setError, { fieldMap = {}, silent = false } = {}) {
  const fieldErrors = getFieldErrors(error);
  let shownOnField = false;
  for (const { field, message } of fieldErrors) {
    const name = fieldMap[field] || field;
    if (setError && name && name !== '(root)') {
      setError(name, { type: 'server', message });
      shownOnField = true;
    }
  }
  if (silent) return;
  const message = getErrorMessage(error);
  // A generic "Validation failed" is replaced by a hint, a specific message is shown as it is
  toast.error(shownOnField && message === 'Validation failed' ? 'Please fix the highlighted fields' : message);
}

/** Toast the backend message for any failed mutation. */
export function toastError(error) {
  toast.error(getErrorMessage(error));
}
