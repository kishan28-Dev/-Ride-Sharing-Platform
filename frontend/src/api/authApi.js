/**
 * user-service: auth + my account + verification steps.
 * Every function returns the backend `data` object.
 */
import api, { unwrap } from './client';

export const authApi = {
  register: (body) => unwrap(api.post('/auth/register', body)),
  login: (body) => unwrap(api.post('/auth/login', body)),
  logout: () => unwrap(api.post('/auth/logout')),
  verifyEmail: (token) => unwrap(api.post('/auth/verify-email', { token })),
  forgotPassword: (email) => unwrap(api.post('/auth/forgot-password', { email })),
  resetPassword: (body) => unwrap(api.post('/auth/reset-password', body)),

  getMe: () => unwrap(api.get('/users/me')),
  updateMe: (body) => unwrap(api.patch('/users/me', body)),
  changePassword: (body) => unwrap(api.post('/users/me/change-password', body)),
  addRole: (role) => unwrap(api.post('/users/me/roles', { role })),

  getVerification: () => unwrap(api.get('/users/me/verification')),
  resendVerificationEmail: () => unwrap(api.post('/users/me/email/resend')),
  sendOtp: () => unwrap(api.post('/users/me/phone/send-otp')),
  verifyOtp: (otp) => unwrap(api.post('/users/me/phone/verify-otp', { otp })),

  /** docType, idNumber, file (File object) -> multipart/form-data */
  uploadIdDocument: ({ docType, idNumber, file }) => {
    const form = new FormData();
    form.append('docType', docType);
    form.append('idNumber', idNumber);
    form.append('file', file);
    return unwrap(api.post('/users/me/id-document', form));
  },
};
