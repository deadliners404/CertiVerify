import mongoose from 'mongoose';

// Wraps a zod schema so route handlers get clean, typed input.
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) return next(result.error);
  req.validated = { ...(req.validated || {}), [source]: result.data };
  return next();
};

// Reject malformed MongoDB ObjectIds upfront with a clean 400 response.
export const validateObjectId = (...params) => (req, res, next) => {
  for (const param of params) {
    if (!mongoose.isValidObjectId(req.params[param])) {
      return res.status(400).json({ message: 'Invalid identifier in request.' });
    }
  }
  return next();
};
