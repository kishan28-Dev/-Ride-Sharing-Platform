/**
 * Protected files (ID images, vehicle documents, incident photos) need the
 * access token, so a plain <img src> cannot load them. These components load
 * the file with axios (useBlobUrl) and show it from a temporary local URL.
 *
 *   <SecureFileViewer fileUrl="/api/vehicles/documents/123/file" />  - image or PDF, zoom + rotate
 *   <SecureImage path="/api/incidents/1/photos/0" alt="Photo 1" />   - small thumbnail
 */
import { useState } from 'react';
import { RotateCw, ZoomIn, ZoomOut, Maximize2, ImageOff } from 'lucide-react';
import { useBlobUrl } from '../../hooks/useUtils';
import { Skeleton, ErrorState, Button } from '../ui';

export default function SecureFileViewer({ fileUrl, title = 'Document', height = 'h-[420px]' }) {
  const { url, type, loading, error } = useBlobUrl(fileUrl);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  if (!fileUrl) return <div className={`flex ${height} items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500`}>No file available</div>;
  if (loading) return <Skeleton className={`w-full ${height}`} />;
  if (error) return <ErrorState error={error} title="Could not open the file" />;

  const isPdf = type === 'application/pdf';
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <span className="truncate text-sm font-medium text-slate-700">{title}</span>
        <div className="flex items-center gap-1">
          {!isPdf && (
            <>
              <Button size="sm" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="w-10 text-center text-xs text-slate-600">{Math.round(zoom * 100)}%</span>
              <Button size="sm" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" aria-label="Rotate" onClick={() => setRotation((r) => (r + 90) % 360)}>
                <RotateCw className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" aria-label="Open in a new tab" onClick={() => window.open(url, '_blank', 'noopener')}>
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {isPdf ? (
        <iframe src={url} title={title} className={`w-full ${height} bg-white`} />
      ) : (
        <div className={`flex ${height} items-center justify-center overflow-auto bg-slate-100`}>
          <img src={url} alt={title} className="max-h-full max-w-full transition-transform" style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} />
        </div>
      )}
    </div>
  );
}

/** Small protected image (click opens it full size in a new tab). */
export function SecureImage({ path, alt, className = 'h-24 w-24' }) {
  const { url, loading, error } = useBlobUrl(path);
  if (loading) return <Skeleton className={className} />;
  if (error || !url) {
    return (
      <span className={`flex items-center justify-center rounded-lg bg-slate-100 text-slate-400 ${className}`} title="Could not load the photo">
        <ImageOff className="h-5 w-5" aria-label="Photo not available" />
      </span>
    );
  }
  return (
    <button type="button" onClick={() => window.open(url, '_blank', 'noopener')} className={`overflow-hidden rounded-lg ring-1 ring-slate-200 ${className}`} aria-label={`Open ${alt}`}>
      <img src={url} alt={alt} className="h-full w-full object-cover" />
    </button>
  );
}
