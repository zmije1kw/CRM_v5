import { api, configureApi } from './api.js';
import { showToast } from './components/toast.js';
import { getState, setTenant, setTenants, subscribe } from './state/store.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderContacts } from './pages/contacts.js';
import { renderCompanies } from './pages/companies.js';
import { renderDeals } from './pages/deals.js';
import { renderActivities } from './pages/activities.js';
import { renderSettings } from './pages/settings.js';

const content = document.getElementById('content');
const titleEl = document.getElementById('view-title');
const navButtons = Array.from(document.querySelectorAll('.nav-link'));
const tenantSelect = document.getElementById('tenant-select');
const createTenantBtn = document.getElementById('create-tenant-btn');
const tenantModal = document.getElementById('tenant-modal');
const tenantForm = document.getElementById('tenant-form');

const ROUTE_TITLES = {
  dashboard: 'Dashboard',
  contacts: 'Customers',
  companies: 'Properties',
  deals: 'Leases',
  activities: 'Tasks',
  settings: 'Settings'
};

configureApi({
  getTenantId: () => getState().tenantId,
  getApiBase: () => getState().apiBase
});

const routes = {
  dashboard: renderDashboard,
  contacts: renderContacts,
  companies: renderCompanies,
  deals: renderDeals,
  activities: renderActivities,
  settings: renderSettings
};

let currentRoute = 'dashboard';

function navigate(route) {
  if (!routes[route]) {
    route = 'dashboard';
  }
  currentRoute = route;
  titleEl.textContent = ROUTE_TITLES[route] || capitalize(route);
  navButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });
  routes[route](content);
}

navButtons.forEach((button) => {
  button.addEventListener('click', () => navigate(button.dataset.route));
});

if (tenantSelect) {
  tenantSelect.addEventListener('change', () => {
    const selected = tenantSelect.value;
    setTenant(selected);
    if (currentRoute === 'dashboard') {
      navigate('dashboard');
    } else {
      routes[currentRoute](content);
    }
  });
}

if (createTenantBtn) {
  createTenantBtn.addEventListener('click', () => {
    if (typeof tenantModal.showModal === 'function') {
      tenantForm.reset();
      tenantModal.showModal();
    } else {
      showToast('Your browser does not support modal dialogs', 'error');
    }
  });
}

if (tenantForm) {
  tenantForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(tenantForm);
    const payload = Object.fromEntries(formData.entries());
    try {
      const tenant = await api.createTenant(payload);
      showToast('User created', 'success');
      tenantModal.close();
      await refreshTenants(tenant.id);
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to create user', 'error');
    }
  });
}

subscribe((state) => {
  populateTenantSelect(state);
});

async function refreshTenants(selectId) {
  try {
    const tenants = await api.listTenants();
    setTenants(tenants);
    if (!tenants.length) {
      setTenant('');
    } else if (selectId) {
      setTenant(selectId);
    } else {
      const current = getState().tenantId;
      if (!current || !tenants.some((tenant) => tenant.id === current)) {
        setTenant(tenants[0].id);
      }
    }
  } catch (error) {
    console.error(error);
    showToast(error.message || 'Failed to load users', 'error');
  }
}

function populateTenantSelect(state) {
  if (!tenantSelect) return;
  tenantSelect.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = state.tenants.length ? 'Select user' : 'No users yet';
  tenantSelect.appendChild(placeholder);
  state.tenants.forEach((tenant) => {
    const option = document.createElement('option');
    option.value = tenant.id;
    option.textContent = tenant.name;
    if (tenant.id === state.tenantId) {
      option.selected = true;
    }
    tenantSelect.appendChild(option);
  });
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

(async function bootstrap() {
  await refreshTenants(getState().tenantId || undefined);
  navigate(currentRoute);
})();
