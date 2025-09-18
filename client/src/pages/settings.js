import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState, setApiBase } from '../state/store.js';

export async function renderSettings(container) {
  const state = getState();
  const tenant = state.tenants.find((item) => item.id === state.tenantId);

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">API configuration</h2>
          <p class="panel__subtitle">Update the backend endpoint used by this user manager.</p>
        </div>
      </div>
      <form id="api-base-form" class="form-grid">
        <label class="field" style="grid-column: 1 / -1;">
          <span class="field__label">API base URL</span>
          <input class="field__input" name="apiBase" value="${state.apiBase}" placeholder="http://localhost:4000/api" required />
        </label>
        <div class="field" style="grid-column: 1 / -1; text-align: right;">
          <button class="button" type="submit">Save</button>
        </div>
      </form>
      <p class="panel__subtitle">Changes persist in local storage for this browser only.</p>
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">User details</h2>
          <p class="panel__subtitle">Reference information for multi-user API calls.</p>
        </div>
      </div>
      ${tenant ? renderTenantInfo(tenant) : '<p class="panel__subtitle">Select a user to view details.</p>'}
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Users</h2>
          <p class="panel__subtitle">Manage team members for the selected user.</p>
        </div>
      </div>
      ${state.tenantId ? renderUserForm() : '<p class="panel__subtitle">Select a user to manage team members.</p>'}
      <div id="users-list"></div>
    </div>
  `;

  const apiForm = document.getElementById('api-base-form');
  apiForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(apiForm);
    const apiBase = formData.get('apiBase');
    setApiBase(apiBase);
    showToast('API base saved', 'success');
  });

  if (!state.tenantId) {
    document.getElementById('users-list').innerHTML = '';
    return;
  }

  const userForm = document.getElementById('user-form');
  userForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(userForm);
    const payload = Object.fromEntries(formData.entries());
    try {
      await api.createUser(payload);
      userForm.reset();
      await loadUsers();
      showToast('User created', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to create user', 'error');
    }
  });

  async function loadUsers() {
    try {
      const users = await api.listUsers();
      renderUsers(users);
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to load users', 'error');
    }
  }

  function renderUsers(users) {
    const list = document.getElementById('users-list');
    if (!users.length) {
      list.innerHTML = '<p class="empty-state">No users yet. Create one above.</p>';
      return;
    }
    list.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          ${users
            .map(
              (user) => `
                <tr>
                  <td>${user.name}</td>
                  <td>${user.email}</td>
                  <td>${user.role}</td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  loadUsers();
}

function renderTenantInfo(tenant) {
  return `
    <div class="grid">
      <div>
        <p class="field__label">User name</p>
        <p>${tenant.name}</p>
      </div>
      <div>
        <p class="field__label">User ID</p>
        <code>${tenant.id}</code>
      </div>
      <div>
        <p class="field__label">Slug</p>
        <code>${tenant.slug}</code>
      </div>
      <div>
        <p class="field__label">Plan</p>
        <p>${tenant.plan}</p>
      </div>
    </div>
    <p class="panel__subtitle">Use the user ID in the <code>X-Tenant-Id</code> header when calling the API.</p>
  `;
}

function renderUserForm() {
  return `
    <form id="user-form" class="form-grid" style="margin-bottom: 16px;">
      <label class="field">
        <span class="field__label">Name</span>
        <input class="field__input" name="name" required />
      </label>
      <label class="field">
        <span class="field__label">Email</span>
        <input class="field__input" name="email" type="email" required />
      </label>
      <label class="field">
        <span class="field__label">Role</span>
        <input class="field__input" name="role" placeholder="property manager" />
      </label>
      <div class="field" style="grid-column: 1 / -1; text-align: right;">
        <button class="button" type="submit">Add user</button>
      </div>
    </form>
  `;
}
