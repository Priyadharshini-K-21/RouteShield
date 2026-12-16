import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractApiErrorMessage(err, fallback = 'Request failed.') {
  if (!err) return fallback;
  if (err.code === 'ECONNABORTED') {
    return 'Request timed out waiting for the routing or weather service. Please try again.';
  }
  if (!err.response) {
    return `Unable to reach the Django backend at ${API_BASE_URL}. Ensure the backend server is running.`;
  }

  const data = err.response.data;
  if (typeof data === 'string' && data.trim()) {
    return data;
  }
  if (data?.detail) {
    return String(data.detail);
  }
  if (data && typeof data === 'object') {
    const messages = Object.entries(data)
      .map(([key, val]) => {
        const text = Array.isArray(val) ? val.join(', ') : String(val);
        return key === 'non_field_errors' ? text : `${key}: ${text}`;
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(' | ');
  }
  return `Server returned HTTP ${err.response.status}.`;
}

export default apiClient;
