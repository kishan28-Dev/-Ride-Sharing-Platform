/**
 * Profile, verification progress, admin user management and the
 * internal lookups other services use.
 */
const { ApiError, emailService } = require('@rs/shared');
const { User, USER_STATUS, AI_STATUS } = require('../models/User');
const otpService = require('./otpService');
const tokenService = require('./tokenService');
const emailTemplates = require('./emailTemplates');
const logger = require('../utils/logger');

async function getUserOrThrow(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

// ---------- Profile ----------

/**
 * Name can change until the ID is submitted (the AI compares the ID name with it).
 * Phone can change until it is verified.
 */
async function updateProfile(userId, { name, phone }) {
  const user = await getUserOrThrow(userId);

  if (name !== undefined && name !== user.name) {
    const locked = [USER_STATUS.ID_SUBMITTED, USER_STATUS.VERIFIED, USER_STATUS.SUSPENDED];
    if (locked.includes(user.status)) {
      throw ApiError.conflict('Your name is locked after ID submission. Contact support to change it');
    }
    user.name = name;
  }

  if (phone !== undefined && phone !== user.phone) {
    if (user.phoneVerified) throw ApiError.conflict('A verified phone number cannot be changed. Contact support');
    if (await User.exists({ phone, _id: { $ne: user._id } })) {
      throw ApiError.conflict('This phone number is already used by another account');
    }
    user.phone = phone;
    user.otp = undefined; // an OTP sent to the old number is no longer valid
  }

  await user.save();
  return user;
}

async function addRole(userId, role) {
  const user = await getUserOrThrow(userId);
  if (user.roles.includes(role)) throw ApiError.conflict(`You already have the ${role} role`);
  user.roles.push(role);
  await user.save();
  return user;
}

/** Everything the frontend needs for the "verification progress" screen. */
async function getVerificationProgress(userId) {
  const user = await getUserOrThrow(userId);
  const idv = user.idVerification;

  const steps = [
    { key: 'EMAIL', label: 'Verify email', done: user.emailVerified },
    { key: 'PHONE', label: 'Verify phone (OTP)', done: user.phoneVerified },
    // REJECTED counts as "not done": the user must upload again
    {
      key: 'ID_UPLOAD',
      label: 'Upload government ID',
      done: [USER_STATUS.ID_SUBMITTED, USER_STATUS.VERIFIED].includes(user.status),
    },
    { key: 'ADMIN_APPROVAL', label: 'Admin approval', done: user.status === USER_STATUS.VERIFIED },
  ];
  const current = steps.find((s) => !s.done);

  return {
    status: user.status,
    isVerified: user.status === USER_STATUS.VERIFIED,
    currentStep: user.status === USER_STATUS.SUSPENDED ? null : current?.key || null,
    steps,
    otp: user.phoneVerified ? null : otpService.getOtpState(user),
    idVerification: idv?.docType
      ? {
          docType: idv.docType,
          idLast4: idv.idLast4,
          submittedAt: idv.submittedAt,
          aiStatus: idv.ai?.status || null,
          rejectionReason: user.status === USER_STATUS.REJECTED ? idv.rejectionReason : null,
        }
      : null,
    suspension: user.status === USER_STATUS.SUSPENDED ? { reason: user.suspension?.reason } : null,
  };
}

// ---------- Admin ----------

/** Escape user text before using it inside a RegExp (stops regex injection). */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function listUsers({ status, role, aiStatus, search, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (role) filter.roles = role;
  if (aiStatus) filter['idVerification.ai.status'] = aiStatus;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  // The verification queue shows flagged/manual-review first, then oldest first
  const sort =
    status === USER_STATUS.ID_SUBMITTED
      ? { 'idVerification.reviewPriority': -1, 'idVerification.submittedAt': 1 }
      : { createdAt: -1 };

  const [items, total] = await Promise.all([
    User.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function suspendUser(userId, reason, suspendedBy) {
  const user = await getUserOrThrow(userId);
  if (user.roles.includes('ADMIN')) throw ApiError.forbidden('Admin accounts cannot be suspended');
  if (user.status === USER_STATUS.SUSPENDED) throw ApiError.conflict('User is already suspended');

  user.suspension = {
    reason,
    suspendedAt: new Date(),
    suspendedBy,
    statusBeforeSuspension: user.status,
  };
  user.status = USER_STATUS.SUSPENDED;
  await user.save();

  await tokenService.revokeAllSessions(user._id); // logs the user out everywhere
  await emailService.sendEmail({ to: user.email, ...emailTemplates.accountSuspended(user.name, reason) }, logger);
  return user;
}

async function unsuspendUser(userId) {
  const user = await getUserOrThrow(userId);
  if (user.status !== USER_STATUS.SUSPENDED) throw ApiError.conflict('User is not suspended');

  user.status = user.suspension?.statusBeforeSuspension || USER_STATUS.PENDING;
  user.suspension = undefined;
  await user.save();
  return user;
}

/** Counts for the admin dashboard (read by the gateway via /internal/stats). */
async function getStats() {
  const [byStatus, total, pendingReview, flagged] = await Promise.all([
    User.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.countDocuments(),
    User.countDocuments({ status: USER_STATUS.ID_SUBMITTED }),
    User.countDocuments({
      status: USER_STATUS.ID_SUBMITTED,
      'idVerification.ai.status': { $in: [AI_STATUS.AI_FLAGGED, AI_STATUS.NEEDS_MANUAL_REVIEW] },
    }),
  ]);
  return {
    total,
    pendingIdReview: pendingReview,
    flaggedIdReview: flagged,
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
  };
}

// ---------- Internal (other services) ----------

function toSummary(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    roles: user.roles,
    status: user.status,
    isVerified: user.status === USER_STATUS.VERIFIED,
  };
}

async function lookupUsers(ids) {
  const users = await User.find({ _id: { $in: ids } });
  return users.map(toSummary);
}

module.exports = {
  getUserOrThrow,
  updateProfile,
  addRole,
  getVerificationProgress,
  listUsers,
  suspendUser,
  unsuspendUser,
  getStats,
  toSummary,
  lookupUsers,
};
