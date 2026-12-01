/**
 * HTTP handlers of incident-service. Business rules live in src/services.
 */
const { sendSuccess, ROLES } = require('@rs/shared');
const incidentService = require('../services/incidentService');
const statsService = require('../services/statsService');
const { markSlaBreaches } = require('../jobs/slaJob');
const clients = require('../clients');
const { toIncidentResponse } = require('../utils/responses');

async function forAdmin(incidents) {
  const users = await clients.lookupUsers(incidents.flatMap((i) => [i.reporterId, i.reportedUserId]));
  return incidents.map((i) => toIncidentResponse(i, { forAdmin: true, users }));
}
const isAdmin = (user) => user.roles.includes(ROLES.ADMIN);

const incidents = {
  async eligibleBookings(req, res) {
    return sendSuccess(res, { bookings: await incidentService.eligibleBookings(req.user.id) });
  },
  async create(req, res) {
    const incident = await incidentService.createIncident(req.user, req.body, req.files);
    return sendSuccess(res, { incident: toIncidentResponse(incident) }, 201);
  },
  async mine(req, res) {
    const result = await incidentService.listMine(req.user.id, req.validated.query);
    return sendSuccess(res, { ...result, items: result.items.map((i) => toIncidentResponse(i)) });
  },
  async getOne(req, res) {
    const incident = await incidentService.getIncidentForUser(req.validated.params.id, req.user);
    return sendSuccess(res, { incident: isAdmin(req.user) ? (await forAdmin([incident]))[0] : toIncidentResponse(incident) });
  },
  async photo(req, res) {
    const incident = await incidentService.getIncidentForUser(req.validated.params.id, req.user);
    const { stream, mimeType } = await incidentService.getPhoto(incident, req.validated.params.index);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    stream.pipe(res);
  },
  async comment(req, res) {
    const incident = await incidentService.addComment(req.validated.params.id, req.user, req.body.comment);
    return sendSuccess(res, { incident: toIncidentResponse(incident) });
  },
};

const admin = {
  async queue(req, res) {
    const result = await incidentService.adminQueue(req.validated.query);
    return sendSuccess(res, { ...result, items: await forAdmin(result.items) });
  },
  async changeStatus(req, res) {
    const incident = await incidentService.changeStatus(req.validated.params.id, req.user, req.body);
    return sendSuccess(res, { incident: (await forAdmin([incident]))[0] });
  },
  async triage(req, res) {
    const incident = await incidentService.triage(req.validated.params.id, req.user, req.body);
    return sendSuccess(res, { incident: (await forAdmin([incident]))[0] });
  },
  async suspendUser(req, res) {
    const { incident, user } = await incidentService.suspendReportedUser(req.validated.params.id, req.user, req.body.reason);
    return sendSuccess(res, { incident: (await forAdmin([incident]))[0], suspendedUser: { id: user.id, name: user.name, status: user.status } });
  },
  async stats(req, res) {
    return sendSuccess(res, await statsService.getStats());
  },
  async runSlaJob(req, res) {
    return sendSuccess(res, await markSlaBreaches(new Date()));
  },
};

const internal = {
  async stats(req, res) {
    return sendSuccess(res, await statsService.getStats());
  },
};

module.exports = { incidents, admin, internal };
