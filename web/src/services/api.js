// Single fetch wrapper. Cookies carry the session, so no token handling here.
const request = async (path, { method = 'GET', body, form, signal } = {}) => {
  const options = { method, credentials: 'include', signal, headers: {} };

  if (form) {
    options.body = form;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const res = await fetch(path.startsWith('/api') ? path : `/api${path}`, options);
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let payload = {};
    if (contentType.includes('application/json')) {
      payload = await res.json().catch(() => ({}));
      message = payload.message || message;
    } else if (res.status === 413) {
      message = 'File is too large for upload (max 4 MB per file). Please compress or choose a smaller file.';
    } else if (res.status >= 500) {
      const isLocal = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
      message = isLocal
        ? 'The API server is not responding. Check that `npm run dev` is running and that http://localhost:4000/api/health returns UP.'
        : 'The API server failed to respond (500). Check the server configuration and deployment logs.';
    }
    const error = new Error(message);
    error.status = res.status;
    error.payload = payload;
    throw error;
  }

  if (contentType.includes('application/json')) return res.json();
  return res;
};

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
  del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  upload: (path, form, opts) => request(path, { ...opts, method: 'POST', form }),
  raw: request
};

export const downloadPdf = async (path, filename) => {
  const res = await fetch(path, { credentials: 'include' });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.message || 'Could not download the document.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'document.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export default api;
