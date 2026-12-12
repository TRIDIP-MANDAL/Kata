const API_BASE_URL = 'http://localhost:5000/api';

export async function createBooking(eventId, tickets) {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}/book`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ tickets }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to book tickets. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}
