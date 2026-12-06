// Wraps a zod schema so route handlers get clean, typed input.
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) return next(result.error);
  req.validated = { ...(req.validated || {}), [source]: result.data };
  return next();
};
