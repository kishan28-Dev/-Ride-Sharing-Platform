/**
 * /internal handlers - only other services call these (x-service-token).
 */
const { sendSuccess } = require('@rs/shared');
const userService = require('../services/userService');

async function getUser(req, res) {
  const user = await userService.getUserOrThrow(req.validated.params.id);
  return sendSuccess(res, userService.toSummary(user));
}

async function lookupUsers(req, res) {
  return sendSuccess(res, await userService.lookupUsers(req.body.ids));
}

async function suspendUser(req, res) {
  const user = await userService.suspendUser(req.validated.params.id, req.body.reason, `${req.callerService}: ${req.body.by}`);
  return sendSuccess(res, userService.toSummary(user));
}

async function stats(req, res) {
  return sendSuccess(res, await userService.getStats());
}

module.exports = { getUser, lookupUsers, suspendUser, stats };
