/**
 * Admin handlers: user list, verification queue, ID decision, suspension.
 */
const { sendSuccess } = require('@rs/shared');
const userService = require('../services/userService');
const idVerificationService = require('../services/idVerificationService');
const { toUserResponse } = require('../utils/userResponse');

const forAdmin = (user) => toUserResponse(user, { forAdmin: true });

async function listUsers(req, res) {
  const result = await userService.listUsers(req.validated.query);
  return sendSuccess(res, { ...result, items: result.items.map(forAdmin) });
}

async function getUser(req, res) {
  const user = await userService.getUserOrThrow(req.validated.params.id);
  return sendSuccess(res, { user: forAdmin(user) });
}

/** Streams the ID image. The frontend loads it with axios (responseType: 'blob'). */
async function getIdFile(req, res) {
  const { stream, mimeType } = await idVerificationService.getIdFile(req.validated.params.id);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'no-store'); // sensitive: never cache
  stream.pipe(res);
}

async function decideId(req, res) {
  const user = await idVerificationService.decide(req.validated.params.id, req.body, req.user.id);
  return sendSuccess(res, { user: forAdmin(user) });
}

async function suspend(req, res) {
  const user = await userService.suspendUser(req.validated.params.id, req.body.reason, `admin:${req.user.id}`);
  return sendSuccess(res, { user: forAdmin(user) });
}

async function unsuspend(req, res) {
  const user = await userService.unsuspendUser(req.validated.params.id);
  return sendSuccess(res, { user: forAdmin(user) });
}

async function stats(req, res) {
  return sendSuccess(res, await userService.getStats());
}

module.exports = { listUsers, getUser, getIdFile, decideId, suspend, unsuspend, stats };
