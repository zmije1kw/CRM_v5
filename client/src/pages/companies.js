import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState } from '../state/store.js';

export async function renderCompanies(container) {
  const { tenantId } = getState();
  if (!tenantId) {
    container.innerHTML = '<div class="panel"><p class="panel__subtitle">Select a user to manage properties.</p></div>';
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Add property</h2>
          <p class="panel__subtitle">Track rental properties tied to your leasing pipeline.</p>
        </div>
      </div>
      <form id="company-form" class="form-grid">
        <label class="field">
          <span class="field__label">Property name</span>
          <input class="field__input" name="name" required />
        </label>
        <label class="field">
          <span class="field__label">Address</span>
          <input class="field__input" name="address" placeholder="123 Main St" />
        </label>
        <label class="field">
          <span class="field__label">City</span>
          <input class="field__input" name="city" />
        </label>
        <label class="field">
          <span class="field__label">State</span>
          <input class="field__input" name="state" placeholder="MI" />
        </label>
        <label class="field">
          <span class="field__label">Units</span>
          <input class="field__input" name="units" placeholder="10" />
        </label>
        <div class="field" style="grid-column: 1 / -1; text-align: right;">
          <button class="button" type="submit">Save property</button>
        </div>
      </form>
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Properties</h2>
          <p class="panel__subtitle">Overview of units and buildings in your portfolio.</p>
        </div>
      </div>
      <table class="table" id="companies-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th>City</th>
            <th>State</th>
            <th>Units</th>
            <th>Open tasks</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
      <p class="empty-state" id="companies-empty">No properties yet.</p>
    </div>
  `;

  const form = document.getElementById('company-form');
  const tableBody = document.querySelector('#companies-table tbody');
  const emptyState = document.getElementById('companies-empty');

  const loadCompanies = async () => {
    try {
      const companies = await api.listCompanies();
      if (!companies.length) {
        tableBody.innerHTML = '';
        emptyState.style.display = 'block';
        return;
      }
      emptyState.style.display = 'none';
      tableBody.innerHTML = companies
        .map(
          (company) => `
            <tr>
              <td>${company.name}</td>
              <td>${company.address || '-'}</td>
              <td>${company.city || '-'}</td>
              <td>${company.state || '-'}</td>
              <td>${company.units || '-'}</td>
              <td>${company.openTasks ?? 0}</td>
            </tr>
          `
        )
        .join('');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to load properties', 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
      await api.createCompany(payload);
      form.reset();
      await loadCompanies();
      showToast('Property saved', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to save property', 'error');
    }
  });

  loadCompanies();
}
