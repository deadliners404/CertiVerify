export const notFound = (req, res) => {
  res.status(404).json({ message: `No route for ${req.method} ${req.originalUrl}` });
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err?.name === 'ZodError') {
    return res.status(422).json({
      message: 'Please correct the highlighted fields.',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || { field: 1 })[0];
    return res.status(409).json({ message: `${field} is already in use.` });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier in request.' });
  }

  const status = err.status || 500;
  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl} ->`, err);
  }

  const body = {
    message: status >= 500 ? 'Something went wrong on the server.' : err.message
  };

  // Outside production the real reason is included so the UI can show it.
  if (status >= 500 && process.env.NODE_ENV !== 'production') {
    body.detail = err.message;
    body.stack = String(err.stack || '').split('\n').slice(0, 4).join(' | ');
  }

  return res.status(status).json(body);
};
