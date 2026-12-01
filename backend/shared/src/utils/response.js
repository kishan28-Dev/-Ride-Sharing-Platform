/**
 * The two response shapes used by every service:
 *   success: { success: true, data }
 *   error:   { success: false, message, errors? }
 */
function sendSuccess(res, data = null, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

function sendError(res, statusCode, message, errors, code) {
  const body = { success: false, message };
  if (errors && errors.length > 0) body.errors = errors;
  if (code) body.code = code; // optional machine-readable reason, e.g. 'NO_RIDES_LEFT'
  return res.status(statusCode).json(body);
}

/** Turn Zod issues into a simple list: [{ field: 'email', message: 'Invalid email' }] */
function formatZodIssues(issues = []) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

module.exports = { sendSuccess, sendError, formatZodIssues };
