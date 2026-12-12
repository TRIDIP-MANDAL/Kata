const API_BASE_URL = 'http://localhost:5000/api';

export async function getUpcomingEvents() {
  const response = await fetch(`${API_BASE_URL}/events`, {
    method: 'GET',
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to fetch events. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}
