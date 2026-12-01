/**
 * DEMO DATA for vehicle-service (run via `npm run seed:demo` from the repo root).
 * 2 ACTIVE vehicles with approved RC / Insurance / PUC (sample PDFs).
 * The Honda City's PUC expires soon and a renewed PUC is waiting in the
 * admin review queue, flagged by the AI (vehicle number misread).
 */
const { runSeed, storage, dates } = require('@rs/shared');
const { Vehicle } = require('../src/models/Vehicle');
const { VehicleDocument } = require('../src/models/VehicleDocument');
const documentRules = require('../src/services/documentRules');
const { makeDemoPdf } = require('../../../scripts/demoAssets');
const config = require('../src/config');
const logger = require('../src/utils/logger');

const { dayjs } = dates;
const day = (offset) => dayjs().add(offset, 'day').startOf('day').toDate();
const fmt = (d) => (d ? dayjs(d).format('DD-MM-YYYY') : '');

function pdfFor(docType, f) {
  const title = { RC: 'CERTIFICATE OF REGISTRATION', INSURANCE: 'MOTOR INSURANCE CERTIFICATE', PUC: 'POLLUTION UNDER CONTROL CERTIFICATE' }[docType];
  const lines = [`Registration No: ${f.vehicleNumber}`];
  if (f.ownerName) lines.push(`${docType === 'RC' ? 'Owner Name' : 'Insured Name'}: ${f.ownerName}`);
  if (f.registrationDate) lines.push(`Date of Registration: ${fmt(f.registrationDate)}`);
  if (f.policyNumber) lines.push(`${docType === 'PUC' ? 'Certificate No' : 'Policy No'}: ${f.policyNumber}`);
  if (f.validFrom) lines.push(`Valid From: ${fmt(f.validFrom)}`);
  if (f.validTill) lines.push(`Valid Upto: ${fmt(f.validTill)}`);
  return makeDemoPdf(title, lines);
}

async function createDoc({ vehicle, driverName, docType, version, fields, approved, createdAt, aiOverride }) {
  const key = await storage.saveFile(pdfFor(docType, fields), { folder: 'vehicle-documents', extension: 'pdf' });
  const aiFields = { docType, ...fields, ...(aiOverride || {}) };
  const evaluation = documentRules.evaluateDocument({ docType, fields: aiFields, vehicleNumber: vehicle.vehicleNumber, driverName });
  const score = documentRules.confidenceScore({ ...evaluation, ocrConfidence: 88 });
  const aiStatus = documentRules.decideAiStatus(evaluation.ruleResults, score);
  const finalEval = documentRules.evaluateDocument({ docType, fields: { ...fields, docType }, vehicleNumber: vehicle.vehicleNumber, driverName });

  return VehicleDocument.create({
    vehicleId: vehicle._id,
    driverId: vehicle.driverId,
    docType,
    version,
    file: { key, fileType: 'pdf', mimeType: 'application/pdf', originalName: `${docType}-${vehicle.vehicleNumber}.pdf`, size: 1500 },
    ai: { status: aiStatus, extracted: aiFields, ruleResults: evaluation.ruleResults, ocrConfidence: 88, confidenceScore: score, processedAt: createdAt },
    reviewPriority: aiStatus === 'AI_PASSED' ? 1 : 2,
    reviewStatus: approved ? 'APPROVED' : 'PENDING_REVIEW',
    review: approved ? { reviewedBy: 'seed-admin', reviewedAt: createdAt, editedFields: [], ruleResults: finalEval.ruleResults } : undefined,
    finalFields: approved ? { ...fields, docType } : undefined,
    expiresAt: approved ? finalEval.expiresAt : undefined,
    createdAt,
  });
}

runSeed({
  config,
  logger,
  seed: async (plan) => {
    let documents = 0;
    for (const v of Object.values(plan.vehicles)) {
      const driver = plan.users[v.driver];
      const vehicle = await Vehicle.create({
        _id: v.id,
        driverId: driver.id,
        vehicleNumber: v.vehicleNumber,
        make: v.make,
        model: v.model,
        color: v.color,
        type: v.type,
        seats: v.seats,
        fuelType: v.fuelType,
        registrationYear: v.registrationYear,
        status: 'ACTIVE',
        statusReason: 'All documents approved',
        activatedAt: day(-20),
      });
      const isCity = v.vehicleNumber === 'MH14CD5678';
      const common = { vehicle, driverName: driver.name, version: 1, approved: true, createdAt: day(-21) };

      await createDoc({ ...common, docType: 'RC', fields: { vehicleNumber: v.vehicleNumber, ownerName: driver.name.toUpperCase(), registrationDate: new Date(`${v.registrationDate}T00:00:00+05:30`) } });
      await createDoc({ ...common, docType: 'INSURANCE', fields: { vehicleNumber: v.vehicleNumber, ownerName: driver.name, validFrom: day(-60), validTill: day(304), policyNumber: `POL-${v.vehicleNumber.slice(-4)}-2026` } });
      // City: PUC expires in 12 days (shows the expiry warning)
      await createDoc({ ...common, docType: 'PUC', fields: { vehicleNumber: v.vehicleNumber, validFrom: isCity ? day(-170) : day(-15), validTill: isCity ? day(12) : null, policyNumber: `PUC-${v.vehicleNumber.slice(-4)}` } });
      documents += 3;

      if (isCity) {
        // Renewed PUC uploaded today; the AI misread one digit of the number -> AI_FLAGGED, waiting for the admin
        await createDoc({
          vehicle,
          driverName: driver.name,
          docType: 'PUC',
          version: 2,
          approved: false,
          createdAt: dayjs().subtract(2, 'hour').toDate(),
          fields: { vehicleNumber: v.vehicleNumber, validFrom: day(-1), validTill: null, policyNumber: 'PUC-5678-R' },
          aiOverride: { vehicleNumber: 'MH14CD5578' },
        });
        documents += 1;
      }
    }
    return `${Object.keys(plan.vehicles).length} vehicles, ${documents} documents`;
  },
});
