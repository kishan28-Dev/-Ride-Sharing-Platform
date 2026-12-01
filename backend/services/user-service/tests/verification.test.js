const memoryDb = require('@rs/shared/testing/memoryDb');
const { aiClient, ocr } = require('@rs/shared');
const { register, registerPhoneVerified, tokenFromLastEmail, FAKE_PNG, waitFor } = require('./helpers');
const { User } = require('../src/models/User');
const { testHooks } = require('../src/services/otpService');

beforeAll(memoryDb.start);
afterAll(memoryDb.stop);
afterEach(async () => {
  await memoryDb.clear();
  jest.restoreAllMocks();
});

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('mobile OTP', () => {
  async function emailVerifiedUser() {
    const ctx = await register();
    await ctx.agent.post('/api/auth/verify-email').send({ token: tokenFromLastEmail(ctx.data.email) });
    return ctx;
  }

  test('OTP needs a verified email first', async () => {
    const { agent, accessToken } = await register();
    const res = await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    expect(res.status).toBe(409);
  });

  test('correct OTP -> PHONE_VERIFIED and a new access token; OTP stored only as a hash', async () => {
    const { agent, accessToken, data } = await emailVerifiedUser();
    const sent = await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    expect(sent.status).toBe(200);
    expect(sent.body.data.otp).toMatchObject({ active: true, attemptsLeft: 3 });
    expect(JSON.stringify(sent.body)).not.toContain(testHooks.lastMockOtp);

    const saved = await User.findOne({ email: data.email });
    expect(saved.otp.codeHash).not.toBe(testHooks.lastMockOtp);

    const res = await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: testHooks.lastMockOtp });
    expect(res.status).toBe(200);
    expect(res.body.data.user.status).toBe('PHONE_VERIFIED');
    expect(res.body.data.accessToken).toBeDefined();
  });

  test('resend is blocked for 60 seconds', async () => {
    const { agent, accessToken } = await emailVerifiedUser();
    await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    const again = await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    expect(again.status).toBe(429);
    expect(again.body.message).toMatch(/wait \d+ seconds/);
  });

  test('3 wrong tries -> locked, even the right OTP is refused afterwards', async () => {
    const { agent, accessToken } = await emailVerifiedUser();
    await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    const right = testHooks.lastMockOtp;
    const wrong = right === '000000' ? '111111' : '000000';

    const r1 = await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: wrong });
    expect(r1.body.message).toBe('Wrong OTP. 2 tries left');
    await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: wrong });
    const r3 = await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: wrong });
    expect(r3.body.message).toMatch(/No tries left/);

    const r4 = await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: right });
    expect(r4.status).toBe(429);
  });

  test('parallel wrong guesses cannot exceed the 3-try limit', async () => {
    const { agent, accessToken, data } = await emailVerifiedUser();
    await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    const wrong = testHooks.lastMockOtp === '000000' ? '111111' : '000000';

    const results = await Promise.all(
      Array.from({ length: 10 }, () => agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: wrong }))
    );
    expect(results.filter((r) => r.status === 400)).toHaveLength(3);
    expect(results.filter((r) => r.status === 429)).toHaveLength(7);
    expect((await User.findOne({ email: data.email })).otp.attempts).toBe(3);
  });

  test('expired OTP (after 5 min) is refused', async () => {
    const { agent, accessToken, data } = await emailVerifiedUser();
    await agent.post('/api/users/me/phone/send-otp').set(auth(accessToken));
    await User.updateOne({ email: data.email }, { 'otp.expiresAt': new Date(Date.now() - 1000) });
    const res = await agent.post('/api/users/me/phone/verify-otp').set(auth(accessToken)).send({ otp: testHooks.lastMockOtp });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/expired/);
  });
});

describe('government ID upload + AI name check', () => {
  function mockAi({ fullName, docType = 'AADHAAR', idNumberLast4 = '0123', ocrConfidence = 90 }) {
    jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(true);
    jest.spyOn(ocr, 'recognizeImage').mockResolvedValue({
      text: `GOVERNMENT OF INDIA ${fullName} DOB 01/01/2000 2345 6789 0123`,
      confidence: ocrConfidence,
    });
    return jest.spyOn(aiClient, 'extractJson').mockResolvedValue({ docType, fullName, idNumberLast4 });
  }

  const upload = (agent, token, fields = {}) =>
    agent
      .post('/api/users/me/id-document')
      .set(auth(token))
      .field('docType', fields.docType || 'AADHAAR')
      .field('idNumber', fields.idNumber || '2345 6789 0123')
      .attach('file', fields.file || FAKE_PNG, { filename: 'aadhaar.png', contentType: 'image/png' });

  const aiDone = (email) => async () => {
    const user = await User.findOne({ email });
    return user.idVerification.ai.status !== 'PROCESSING' && user;
  };

  test('stores ONLY the last 4 digits and never sends the full number to the AI', async () => {
    const extractSpy = mockAi({ fullName: 'RAHUL SHARMA' });
    const { agent, accessToken, data } = await registerPhoneVerified();

    const res = await upload(agent, accessToken);
    expect(res.status).toBe(202);
    expect(res.body.data.user.status).toBe('ID_SUBMITTED');
    expect(res.body.data.user.idVerification).toMatchObject({ idLast4: '0123', aiStatus: 'PROCESSING' });

    const user = await waitFor(aiDone(data.email));
    expect(JSON.stringify(user.toObject())).not.toContain('234567890123');
    expect(extractSpy.mock.calls[0][0]).not.toMatch(/2345\s?6789\s?0123/);
    expect(extractSpy.mock.calls[0][0]).toContain('XXXXXXXX0123');
  });

  test('matching name -> AI_PASSED with a high confidence score', async () => {
    mockAi({ fullName: 'Rahul Sharma' });
    const { agent, accessToken, data } = await registerPhoneVerified();
    await upload(agent, accessToken);

    const user = await waitFor(aiDone(data.email));
    expect(user.idVerification.ai.status).toBe('AI_PASSED');
    expect(user.idVerification.ai.confidenceScore).toBeGreaterThanOrEqual(70);
    expect(user.idVerification.ai.checks.every((c) => c.passed)).toBe(true);
  });

  test('different name -> AI_FLAGGED with a failed NAME_MATCH rule', async () => {
    mockAi({ fullName: 'Priya Verma' });
    const { agent, accessToken, data } = await registerPhoneVerified();
    await upload(agent, accessToken);

    const user = await waitFor(aiDone(data.email));
    expect(user.idVerification.ai.status).toBe('AI_FLAGGED');
    const nameRule = user.idVerification.ai.checks.find((c) => c.rule === 'NAME_MATCH');
    expect(nameRule.passed).toBe(false);
    expect(user.idVerification.reviewPriority).toBe(2); // shown first in the admin queue
  });

  test('invalid AI JSON twice -> NEEDS_MANUAL_REVIEW (one retry)', async () => {
    const spy = mockAi({ fullName: 'Rahul Sharma' });
    spy.mockReset().mockResolvedValue({ unexpected: 'shape' });
    const { agent, accessToken, data } = await registerPhoneVerified();
    await upload(agent, accessToken);

    const user = await waitFor(aiDone(data.email));
    expect(user.idVerification.ai.status).toBe('NEEDS_MANUAL_REVIEW');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  test('no GEMINI_API_KEY -> NEEDS_MANUAL_REVIEW', async () => {
    jest.spyOn(aiClient, 'isAiConfigured').mockReturnValue(false);
    const { agent, accessToken, data } = await registerPhoneVerified();
    await upload(agent, accessToken);

    const user = await waitFor(aiDone(data.email));
    expect(user.idVerification.ai.status).toBe('NEEDS_MANUAL_REVIEW');
    expect(user.idVerification.ai.note).toMatch(/GEMINI_API_KEY/);
  });

  test('rejects a non-image file even if it claims to be a PNG', async () => {
    const { agent, accessToken } = await registerPhoneVerified();
    const res = await upload(agent, accessToken, { file: Buffer.from('this is not really an image at all') });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/does not match/);
  });

  test('wrong Aadhaar format -> 400 on idNumber', async () => {
    const { agent, accessToken } = await registerPhoneVerified();
    const res = await upload(agent, accessToken, { idNumber: '1234' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('idNumber');
  });

  test('upload before phone verification -> 409', async () => {
    const { agent, accessToken } = await register();
    const res = await upload(agent, accessToken);
    expect(res.status).toBe(409);
  });

  test('verification progress shows the current step', async () => {
    const { agent, accessToken } = await register();
    const res = await agent.get('/api/users/me/verification').set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'PENDING', currentStep: 'EMAIL', isVerified: false });
  });
});
