/**
 * Validate part of the request with a Zod schema.
 *
 *   router.post('/register', validate(registerSchema), controller.register);
 *   router.get('/search', validate(searchSchema, 'query'), controller.search);
 *
 * The cleaned data is stored in req.validated[source].
 * For the body we also replace req.body with the cleaned data.
 * (In Express 5 req.query is read-only, so use req.validated.query.)
 */
const ApiError = require('../utils/ApiError');
const { formatZodIssues } = require('../utils/response');

function validate(schema, source = 'body') {
  return function validateRequest(req, res, next) {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      return next(ApiError.badRequest('Validation failed', formatZodIssues(result.error.issues)));
    }

    req.validated = { ...(req.validated || {}), [source]: result.data };
    if (source === 'body') req.body = result.data;
    return next();
  };
}

module.exports = { validate };
