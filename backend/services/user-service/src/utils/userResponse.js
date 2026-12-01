/**
 * Convert a User document into the safe object we send to clients.
 * Written out field by field so it is obvious that hashes, OTP data and
 * file keys are NEVER returned.
 */
function toIdVerificationResponse(idv, { forAdmin = false } = {}) {
  if (!idv || !idv.docType) return null;
  const response = {
    docType: idv.docType,
    idLast4: idv.idLast4,
    submittedAt: idv.submittedAt,
    aiStatus: idv.ai?.status || null,
    reviewedAt: idv.reviewedAt || null,
    rejectionReason: idv.rejectionReason || null,
    hasFile: Boolean(idv.fileKey),
  };
  if (forAdmin) {
    response.ai = idv.ai
      ? {
          status: idv.ai.status,
          extracted: idv.ai.extracted,
          checks: idv.ai.checks,
          nameMatchScore: idv.ai.nameMatchScore,
          ocrConfidence: idv.ai.ocrConfidence,
          confidenceScore: idv.ai.confidenceScore,
          note: idv.ai.note,
          processedAt: idv.ai.processedAt,
        }
      : null;
    response.reviewedBy = idv.reviewedBy || null;
  }
  return response;
}

function toUserResponse(user, { forAdmin = false } = {}) {
  const response = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    roles: user.roles,
    status: user.status,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    idVerification: toIdVerificationResponse(user.idVerification, { forAdmin }),
    createdAt: user.createdAt,
  };
  if (user.status === 'SUSPENDED') {
    response.suspension = { reason: user.suspension?.reason, suspendedAt: user.suspension?.suspendedAt };
  }
  if (forAdmin) response.lastLoginAt = user.lastLoginAt || null;
  return response;
}

module.exports = { toUserResponse, toIdVerificationResponse };
