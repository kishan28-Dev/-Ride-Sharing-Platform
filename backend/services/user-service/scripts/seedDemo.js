/**
 * DEMO DATA for user-service (run via `npm run seed:demo` from the repo root).
 * Creates the admin, 2 drivers, 2 riders (all VERIFIED) and 1 user whose ID
 * is waiting in the admin verification queue (AI_FLAGGED).
 */
const bcrypt = require('bcryptjs');
const { runSeed, storage, dates } = require('@rs/shared');
const { User } = require('../src/models/User');
const { makeDemoPng } = require('../../../scripts/demoAssets');
const config = require('../src/config');
const logger = require('../src/utils/logger');

runSeed({
  config,
  logger,
  seed: async (plan) => {
    const demoHash = await bcrypt.hash(plan.password, 10);
    const now = new Date();

    for (const [key, u] of Object.entries(plan.users)) {
      const doc = {
        _id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        roles: u.roles,
        status: u.status,
        passwordHash: key === 'admin' ? await bcrypt.hash(u.password, 10) : demoHash,
        emailVerified: true,
        phoneVerified: true,
        createdAt: dates.dayjs(now).subtract(30, 'day').toDate(),
      };

      if (u.status === 'VERIFIED' && key !== 'admin') {
        // Already reviewed: only doc type + last 4 kept, image deleted (privacy rule)
        doc.idVerification = {
          docType: 'AADHAAR',
          idLast4: String(1000 + Object.keys(plan.users).indexOf(key)),
          submittedAt: dates.dayjs(now).subtract(25, 'day').toDate(),
          ai: { status: 'AI_PASSED', confidenceScore: 91, nameMatchScore: 1, ocrConfidence: 84, checks: [], processedAt: dates.dayjs(now).subtract(25, 'day').toDate() },
          reviewedAt: dates.dayjs(now).subtract(24, 'day').toDate(),
          reviewedBy: plan.users.admin.id,
        };
      }

      if (u.status === 'ID_SUBMITTED') {
        // Waiting for the admin: AI read a slightly different name -> flagged
        const fileKey = await storage.saveFile(makeDemoPng(), { folder: 'id-documents', extension: 'png' });
        doc.idVerification = {
          docType: 'AADHAAR',
          idLast4: '4321',
          fileKey,
          fileMimeType: 'image/png',
          submittedAt: dates.dayjs(now).subtract(3, 'hour').toDate(),
          reviewPriority: 2,
          ai: {
            status: 'AI_FLAGGED',
            extracted: { docType: 'AADHAAR', fullName: 'NEHA GUPTHA', idNumberLast4: '4321' },
            checks: [
              { rule: 'NAME_MATCH', passed: false, reason: '"NEHA GUPTHA" vs profile "Neha Gupta": similarity 0.78 (need 0.8)' },
              { rule: 'DOC_TYPE_MATCH', passed: true, reason: 'Document looks like AADHAAR, user selected AADHAAR' },
              { rule: 'ID_LAST4_MATCH', passed: true, reason: 'Last 4 on document: 4321, entered: 4321' },
            ],
            nameMatchScore: 0.78,
            ocrConfidence: 71,
            confidenceScore: 85,
            processedAt: dates.dayjs(now).subtract(3, 'hour').toDate(),
          },
        };
      }
      await User.create(doc);
    }
    return `${Object.keys(plan.users).length} users`;
  },
});
