const path = require('path');
const { buildSwaggerSpec } = require('@rs/shared');
const config = require('./index');

const ruleResult = {
  type: 'object',
  properties: { rule: { type: 'string', example: 'NAME_MATCH' }, passed: { type: 'boolean' }, reason: { type: 'string' } },
};

const schemas = {
  User: {
    type: 'object',
    properties: {
      id: { type: 'string', example: '6742f1c2a1b2c3d4e5f60789' },
      name: { type: 'string', example: 'Rahul Sharma' },
      email: { type: 'string', example: 'rahul@example.com' },
      phone: { type: 'string', example: '+919876543210' },
      roles: { type: 'array', items: { type: 'string', enum: ['RIDER', 'DRIVER', 'ADMIN'] } },
      status: {
        type: 'string',
        enum: ['PENDING', 'EMAIL_VERIFIED', 'PHONE_VERIFIED', 'ID_SUBMITTED', 'VERIFIED', 'REJECTED', 'SUSPENDED'],
      },
      emailVerified: { type: 'boolean' },
      phoneVerified: { type: 'boolean' },
      idVerification: {
        type: 'object',
        nullable: true,
        properties: {
          docType: { type: 'string', enum: ['AADHAAR', 'DRIVING_LICENCE', 'PAN'] },
          idLast4: { type: 'string', example: '0123' },
          submittedAt: { type: 'string', format: 'date-time' },
          aiStatus: { type: 'string', enum: ['PROCESSING', 'AI_PASSED', 'AI_FLAGGED', 'NEEDS_MANUAL_REVIEW'] },
          rejectionReason: { type: 'string', nullable: true },
          hasFile: { type: 'boolean' },
          ai: {
            type: 'object',
            description: 'Admin only',
            properties: {
              extracted: {
                type: 'object',
                properties: { docType: { type: 'string' }, fullName: { type: 'string' }, idNumberLast4: { type: 'string' } },
              },
              checks: { type: 'array', items: ruleResult },
              nameMatchScore: { type: 'number', example: 0.92 },
              ocrConfidence: { type: 'number', example: 81 },
              confidenceScore: { type: 'number', example: 88 },
              note: { type: 'string' },
            },
          },
        },
      },
      createdAt: { type: 'string', format: 'date-time' },
    },
  },
  AuthResponse: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      data: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/User' },
          accessToken: { type: 'string', description: 'JWT, valid 15 minutes. Refresh token is set as httpOnly cookie.' },
        },
      },
    },
  },
};

module.exports = buildSwaggerSpec({
  title: 'User Service API',
  description:
    'Auth, profile, email/OTP verification and government ID verification.\n\n' +
    'Login returns an **accessToken** (send as Bearer) and sets the **refreshToken** httpOnly cookie (path /api/auth).',
  port: config.port,
  schemas,
  // swagger-jsdoc reads the @openapi comments in these files
  apis: [path.join(__dirname, '../routes/*.js').replace(/\\/g, '/')],
});
