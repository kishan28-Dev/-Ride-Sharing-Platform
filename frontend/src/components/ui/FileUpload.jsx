/**
 * Drag-and-drop (or click / keyboard) file picker. Checks type and size
 * before anything is uploaded, and shows the limits to the user.
 *   <FileUpload accept=".jpg,.png,.pdf" types={['image/png', ...]} maxSizeMb={5} value={file} onChange={setFile} />
 */
import { useId, useRef, useState } from 'react';
import { FileText, ImageIcon, UploadCloud, X } from 'lucide-react';

export default function FileUpload({ label, accept, types = [], maxSizeMb = 5, value, onChange, error, disabled, hint }) {
  const id = useId();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');

  function pick(file) {
    if (!file) return;
    if (types.length && !types.includes(file.type)) {
      setLocalError(`This file type is not allowed. Allowed: ${accept.replaceAll(',', ', ')}`);
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      setLocalError(`File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum ${maxSizeMb} MB.`);
      return;
    }
    setLocalError('');
    onChange(file);
  }

  const shownError = localError || error;
  const FileIcon = value?.type === 'application/pdf' ? FileText : ImageIcon;

  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <FileIcon className="h-8 w-8 shrink-0 text-brand-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">{value.name}</p>
            <p className="text-xs text-slate-500">{(value.size / 1024).toFixed(0)} KB</p>
          </div>
          <button type="button" onClick={() => onChange(null)} disabled={disabled} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200" aria-label="Remove file">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-describedby={`${id}-info`}
          aria-disabled={disabled || undefined}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) pick(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
            dragging ? 'border-brand-500 bg-brand-50' : shownError ? 'border-red-300 bg-red-50/40' : 'border-slate-300 bg-white hover:border-brand-400 hover:bg-brand-50/40'
          } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
        >
          <UploadCloud className="mb-2 h-8 w-8 text-brand-600" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">
            <span className="text-brand-700">Click to choose</span> or drag a file here
          </p>
          <p id={`${id}-info`} className="mt-1 text-xs text-slate-500">
            {hint || `${accept.replaceAll('.', '').replaceAll(',', ', ').toUpperCase()} - max ${maxSizeMb} MB`}
          </p>
        </div>
      )}
      <input ref={inputRef} id={id} type="file" accept={accept} className="sr-only" disabled={disabled} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {shownError && <p className="mt-1 text-xs text-red-600">{shownError}</p>}
    </div>
  );
}
