const state = {
  tenantId: localStorage.getItem('crm_tenant_id') || '',
  apiBase: localStorage.getItem('crm_api_base') || 'http://localhost:4000/api',
  tenants: []
};

const listeners = new Set();

export function getState() {
  return { ...state };
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) {
    listener(getState());
  }
}

export function setTenant(tenantId) {
  state.tenantId = tenantId;
  if (tenantId) {
    localStorage.setItem('crm_tenant_id', tenantId);
  } else {
    localStorage.removeItem('crm_tenant_id');
  }
  notify();
}

export function setApiBase(apiBase) {
  state.apiBase = apiBase;
  if (apiBase) {
    localStorage.setItem('crm_api_base', apiBase);
  } else {
    localStorage.removeItem('crm_api_base');
  }
  notify();
}

export function setTenants(tenants) {
  state.tenants = tenants;
  notify();
}
