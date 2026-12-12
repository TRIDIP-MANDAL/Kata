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

export async function searchEvents(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value).trim());
    }
  });

  const query = params.toString();
  const url = query
    ? `${API_BASE_URL}/events/search?${query}`
    : `${API_BASE_URL}/events/search`;

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to search events. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function createEvent(payload) {
  const response = await fetch(`${API_BASE_URL}/events`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to create event. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function updateEvent(eventId, payload) {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to update event. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function deleteEvent(eventId) {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to delete event. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function addSeats(eventId, seats) {
  const response = await fetch(`${API_BASE_URL}/events/${eventId}/add-seats`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ seats }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || 'Unable to add seats. Please try again.');
    error.status = response.status;
    throw error;
  }

  return data;
}
