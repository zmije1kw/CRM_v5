import { getState } from './state/store.js';

let tenantResolver = () => getState().tenantId;
let apiBaseResolver = () => getState().apiBase;

export function configureApi({ getTenantId, getApiBase }) {
  if (typeof getTenantId === 'function') {
    tenantResolver = getTenantId;
  }
  if (typeof getApiBase === 'function') {
    apiBaseResolver = getApiBase;
  }
}

function buildUrl(path, params) {
  const base = apiBaseResolver() || 'http://localhost:4000/api';
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  if (!params) {
    return `${normalizedBase}${path}`;
  }
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, value);
    }
  });
  const query = search.toString();
  return query ? `${normalizedBase}${path}?${query}` : `${normalizedBase}${path}`;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const tenantId = tenantResolver();
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (tenantId) {
    headers.set('X-Tenant-Id', tenantId);
  }

  const response = await fetch(buildUrl(path, options.params), {
    method: options.method || 'GET',
    headers,
    body: options.body,
    signal: options.signal
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = new Error((data && data.message) || 'Request failed');
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

export const api = {
  listTenants: () => request('/tenants'),
  createTenant: (payload) =>
    request('/tenants', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  listUsers: () => request('/users'),
  createUser: (payload) =>
    request('/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  listCompanies: () => request('/companies'),
  createCompany: (payload) =>
    request('/companies', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateCompany: (id, payload) =>
    request(`/companies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  listContacts: (filters) =>
    request('/contacts', {
      params: filters
    }),
  createContact: (payload) =>
    request('/contacts', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateContact: (id, payload) =>
    request(`/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteContact: (id) =>
    request(`/contacts/${id}`, {
      method: 'DELETE'
    }),
  listDeals: (filters) =>
    request('/deals', {
      params: filters
    }),
  createDeal: (payload) =>
    request('/deals', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateDeal: (id, payload) =>
    request(`/deals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteDeal: (id) =>
    request(`/deals/${id}`, {
      method: 'DELETE'
    }),
  listActivities: (filters) =>
    request('/activities', {
      params: filters
    }),
  createActivity: (payload) =>
    request('/activities', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateActivity: (id, payload) =>
    request(`/activities/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteActivity: (id) =>
    request(`/activities/${id}`, {
      method: 'DELETE'
    }),
  getDashboard: () => request('/dashboard')
};
