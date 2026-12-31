import axios from 'axios';

const defaultBaseUrl = import.meta.env.PROD ? '/api' : 'http://127.0.0.1:5088/api';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || defaultBaseUrl,
  withCredentials: true, // Send & receive HttpOnly cookies cleanly
  headers: {
    'Content-Type': 'application/json',
  },
  // 45s timeout accommodates free-tier hosting cold starts (e.g. Render spin-down ~30-60s)
  timeout: 45000,
});

// Response interceptor to surface honest cold-start and service-unavailable messages
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    let message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'An unexpected network error occurred.';

    if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '')) {
      message =
        'The server is taking longer than usual to respond (free-tier hosting may be waking from idle sleep). Please retry in a few seconds.';
    } else if (!error.response && error.message === 'Network Error') {
      message =
        'Unable to reach the API right now. The service may be starting up or temporarily unavailable — please retry shortly.';
    } else if (status === 502 || status === 504) {
      message =
        'The backend service is waking up or temporarily unavailable. Please wait a moment and try again.';
    }

    const wrapped = new Error(message);
    wrapped.response = error.response;
    wrapped.status = status;
    return Promise.reject(wrapped);
  }
);

export { api };
export default api;
