/**
 * Form fields with label, hint and error message. They forward the ref, so
 * React Hook Form works with:  <Input label="Email" {...register('email')} error={errors.email?.message} />
 * The error is linked to the input with aria-describedby (screen readers read it).
 */
import { forwardRef, useId } from 'react';

const base =
  'block w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500';
const stateClass = (error) =>
  error ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-slate-300 focus:border-brand-600 focus:ring-brand-100';

export function Field({ id, label, hint, error, required, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-red-600"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id, error, hint) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export const Input = forwardRef(function Input({ label, hint, error, required, className = '', id: givenId, leftIcon: Icon, ...props }, ref) {
  const autoId = useId();
  const id = givenId || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={`${base} h-10 ${Icon ? 'pl-9' : ''} ${stateClass(error)}`}
          {...props}
        />
      </div>
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, hint, error, required, options = [], placeholder, className = '', id: givenId, ...props }, ref) {
  const autoId = useId();
  const id = givenId || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <select ref={ref} id={id} aria-invalid={Boolean(error) || undefined} aria-describedby={describedBy(id, error, hint)} className={`${base} h-10 pr-8 ${stateClass(error)}`} {...props}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, hint, error, required, className = '', id: givenId, rows = 4, ...props }, ref) {
  const autoId = useId();
  const id = givenId || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <textarea ref={ref} id={id} rows={rows} aria-invalid={Boolean(error) || undefined} aria-describedby={describedBy(id, error, hint)} className={`${base} py-2 ${stateClass(error)}`} {...props} />
    </Field>
  );
});

export const Checkbox = forwardRef(function Checkbox({ label, description, className = '', id: givenId, ...props }, ref) {
  const autoId = useId();
  const id = givenId || autoId;
  return (
    <label htmlFor={id} className={`flex cursor-pointer items-start gap-3 ${className}`}>
      <input ref={ref} id={id} type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 accent-brand-700" {...props} />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
});

/** On/off switch (role="switch" so screen readers announce on/off). */
export function Toggle({ checked, onChange, label, disabled, description }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-slate-800">{label}</p>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-brand-700' : 'bg-slate-300'}`}
      >
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

export default Input;
