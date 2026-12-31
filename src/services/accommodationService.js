const API_BASE = '/api';

export async function fetchAccommodations(options = {}) {
  const params = new URLSearchParams();
  if (options.viewAll) {
    params.append('viewAll', 'true');
  }
  if (options.from_date) {
    params.append('from_date', options.from_date);
  }
  if (options.venue_ids) {
    params.append('venue_ids', options.venue_ids);
  }
  if (options.includeCancelled) {
    params.append('include_cancelled', 'true');
  }
  const url = params.toString() ? `${API_BASE}/accommodations?${params}` : `${API_BASE}/accommodations`;
  const response = await fetch(url, {
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error('Error al cargar alojamientos');
  }
  return response.json();
}

export async function getAccommodationById(id) {
  const response = await fetch(`${API_BASE}/accommodations/${id}`, {
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error('Error al cargar alojamiento');
  }
  return response.json();
}

export async function createAccommodation(data) {
  const response = await fetch(`${API_BASE}/accommodations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('No autorizado. Inicia sesión para continuar.');
    }
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Error al crear alojamiento');
  }
  return response.json();
}

export async function updateAccommodation(id, data) {
  const response = await fetch(`${API_BASE}/accommodations/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('No autorizado. Inicia sesión para continuar.');
    }
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Error al actualizar alojamiento');
  }
  return response.json();
}

export async function deleteAccommodation(id) {
  const response = await fetch(`${API_BASE}/accommodations/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('No autorizado. Inicia sesión para continuar.');
    }
    throw new Error('Error al eliminar alojamiento');
  }
  return response.json();
}
