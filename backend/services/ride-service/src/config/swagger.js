const path = require('path');
const { buildSwaggerSpec } = require('@rs/shared');
const config = require('./index');

module.exports = buildSwaggerSpec({
  title: 'Ride Service API',
  description:
    'Offer rides (OSRM route + fare), geo search (2dsphere + $geoNear), booking with quota + atomic seat reservation, ride PIN, ratings.\n\n' +
    `Fare per seat = ${config.fare.baseFare} + distanceKm x perKmRate ${JSON.stringify(config.fare.perKmRate)}. ` +
    `Free cancellation until ${config.booking.freeCancelCutoffHours} h before departure.`,
  port: config.port,
  apis: [path.join(__dirname, '../routes/*.js').replace(/\\/g, '/')],
});
