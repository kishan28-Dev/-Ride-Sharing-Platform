/**
 * Axios client for service-to-service REST calls.
 * It always sends the internal service token, and converts failures into
 * ApiError so the calling service returns a clean error response.
 *
 *   const subscriptionClient = createServiceClient(config.subscriptionServiceUrl, 'ride-service');
 *   const { data } = await subscriptionClient.post('/internal/quota/consume', { riderId, distanceKm });
 */
const axios = require('axios');
const ApiError = require('../utils/ApiError');
const { SERVICE_TOKEN_HEADER, SERVICE_NAME_HEADER } = require('../middlewares/serviceAuth');

function createServiceClient(baseURL, callerName, { timeoutMs = 5000 } = {}) {
  const client = axios.create({ baseURL, timeout: timeoutMs });

  // Add the token on every request (read at call time, so .env changes apply)
  client.interceptors.request.use((request) => {
    request.headers[SERVICE_TOKEN_HEADER] = process.env.INTERNAL_SERVICE_TOKEN;
    request.headers[SERVICE_NAME_HEADER] = callerName;
    return request;
  });

  client.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response) {
        const { status, data } = error.response;
        // 4xx business errors (e.g. "no rides left") are passed on as they are.
        // A 401 here means OUR service token is wrong, and 5xx is their bug:
        // both are server problems, not the user's fault -> 502.
        if (status === 401 || status >= 500) {
          return Promise.reject(ApiError.badGateway(`${callerName} -> ${baseURL} failed (HTTP ${status})`));
        }
        return Promise.reject(new ApiError(status, data?.message || 'Request failed', data?.errors, data?.code));
      }
      // No response at all: service is down or timed out
      return Promise.reject(ApiError.serviceUnavailable(`Service at ${baseURL} is unavailable`));
    }
  );

  return client;
}

module.exports = { createServiceClient };
