/**
 * Protected files (ID images, vehicle documents, invoices, incident photos)
 * need the Authorization header, so <img src="..."> cannot load them directly.
 * We download them with axios as a Blob and make a temporary local URL.
 */
import api from './client';

/** path like '/api/vehicles/documents/123/file' (as returned by the backend) */
function toApiPath(path) {
  return path.startsWith('/api/') ? path.slice(4) : path; // our axios baseURL already ends in /api
}

export async function fetchFileBlob(path) {
  try {
    const res = await api.get(toApiPath(path), { responseType: 'blob' });
    return res.data; // Blob with the right type (image/png, application/pdf, ...)
  } catch (error) {
    // With responseType 'blob' even the JSON error comes back as a Blob: read it
    // so getErrorMessage() can show the backend's message.
    const data = error.response?.data;
    if (data instanceof Blob && data.type.includes('json')) {
      error.response.data = JSON.parse(await data.text());
    }
    throw error;
  }
}

/** Download a protected file to the user's computer, e.g. an invoice PDF. */
export async function downloadFile(path, fileName) {
  const blob = await fetchFileBlob(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
