import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState } from '../state/store.js';

const DEAL_STAGES = ['inquiry', 'tour scheduled', 'application submitted', 'screening', 'lease signed'];
const DEAL_STATUS = ['active', 'leased', 'lost'];

export async function renderDeals(container) {
  const { tenantId } = getState();
  if (!tenantId) {
    container.innerHTML = '<div class="panel"><p class="panel__subtitle">Select a user to manage leases.</p></div>';
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Create lease</h2>
          <p class="panel__subtitle">Track leasing opportunities and their pipeline stages.</p>
        </div>
      </div>
      <form id="deal-form" class="form-grid">
        <label class="field">
          <span class="field__label">Lease name</span>
          <input class="field__input" name="name" required />
        </label>
        <label class="field">
          <span class="field__label">Expected monthly rent (USD)</span>
          <input class="field__input" name="value" type="number" min="0" step="0.01" />
        </label>
        <label class="field">
          <span class="field__label">Stage</span>
          <select class="field__input" name="stage">
            ${DEAL_STAGES.map((stage) => `<option value="${stage}">${capitalize(stage)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Status</span>
          <select class="field__input" name="status">
            ${DEAL_STATUS.map((status) => `<option value="${status}">${capitalize(status)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Target move-in date</span>
          <input class="field__input" name="closeDate" type="date" />
        </label>
        <label class="field">
          <span class="field__label">Property</span>
          <select class="field__input" name="companyId" id="deal-company"></select>
        </label>
        <label class="field">
          <span class="field__label">Resident lead</span>
          <select class="field__input" name="contactId" id="deal-contact"></select>
        </label>
        <label class="field">
          <span class="field__label">Manager</span>
          <select class="field__input" name="ownerId" id="deal-owner"></select>
        </label>
        <div class="field" style="grid-column: 1 / -1; text-align: right;">
          <button class="button" type="submit">Save lease</button>
        </div>
      </form>
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Leases</h2>
          <p class="panel__subtitle">Monitor leasing stages, rent, and outcomes.</p>
        </div>
      </div>
      <table class="table" id="deals-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Rent</th>
            <th>Stage</th>
            <th>Status</th>
            <th>Property</th>
            <th>Resident</th>
            <th>Manager</th>
            <th></th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
      <p class="empty-state" id="deals-empty">No leases yet.</p>
    </div>
  `;

  const form = document.getElementById('deal-form');
  const companySelect = document.getElementById('deal-company');
  const contactSelect = document.getElementById('deal-contact');
  const ownerSelect = document.getElementById('deal-owner');
  const tableBody = document.querySelector('#deals-table tbody');
  const emptyState = document.getElementById('deals-empty');

  const [companies, contacts, users] = await Promise.all([
    api.listCompanies(),
    api.listContacts(),
    api.listUsers()
  ]);

  populateSelect(companySelect, companies, 'Select property');
  populateSelect(contactSelect, contacts, 'Select resident', (contact) => `${contact.firstName} ${contact.lastName}`);
  populateSelect(ownerSelect, users, 'Select manager');

  const loadDeals = async () => {
    try {
      const deals = await api.listDeals();
      renderDealsTable(deals, companies, contacts, users, tableBody, emptyState);
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to load leases', 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
      await api.createDeal(payload);
      form.reset();
      await loadDeals();
      showToast('Lease saved', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to save lease', 'error');
    }
  });

  tableBody.addEventListener('change', async (event) => {
    const stageSelect = event.target.closest('select[data-deal-stage]');
    const statusSelect = event.target.closest('select[data-deal-status]');
    const dealId = stageSelect?.dataset.dealStage || statusSelect?.dataset.dealStatus;
    if (!dealId) return;
    try {
      const updates = {};
      if (stageSelect) {
        updates.stage = stageSelect.value;
      }
      if (statusSelect) {
        updates.status = statusSelect.value;
      }
      await api.updateDeal(dealId, updates);
      showToast('Lease updated', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to update lease', 'error');
    }
  });

  tableBody.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-deal-delete]');
    if (!button) return;
    if (!confirm('Remove this lease?')) return;
    try {
      await api.deleteDeal(button.dataset.dealDelete);
      await loadDeals();
      showToast('Lease removed', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to remove lease', 'error');
    }
  });

  loadDeals();
}

function renderDealsTable(deals, companies, contacts, users, tableBody, emptyState) {
  if (!deals.length) {
    tableBody.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';
  tableBody.innerHTML = deals
    .map((deal) => {
      const property = companies.find((c) => c.id === deal.companyId);
      const resident = contacts.find((c) => c.id === deal.contactId);
      const manager = users.find((u) => u.id === deal.ownerId);
      return `
        <tr>
          <td>${deal.name}</td>
          <td>$${Number(deal.value || 0).toLocaleString()}/mo</td>
          <td>
            <select class="field__input" data-deal-stage="${deal.id}">
              ${DEAL_STAGES.map((stage) => `<option value="${stage}" ${stage === deal.stage ? 'selected' : ''}>${capitalize(stage)}</option>`).join('')}
            </select>
          </td>
          <td>
            <select class="field__input" data-deal-status="${deal.id}">
              ${DEAL_STATUS.map((status) => `<option value="${status}" ${status === deal.status ? 'selected' : ''}>${capitalize(status)}</option>`).join('')}
            </select>
          </td>
          <td>${property ? property.name : '-'}</td>
          <td>${resident ? `${resident.firstName} ${resident.lastName}` : '-'}</td>
          <td>${manager ? manager.name : '-'}</td>
          <td style="text-align:right;">
            <button class="button button--secondary" data-deal-delete="${deal.id}">Remove</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function populateSelect(select, records, placeholder, formatter = (record) => record.name) {
  select.innerHTML = `<option value="">${placeholder}</option>`;
  records.forEach((record) => {
    select.insertAdjacentHTML('beforeend', `<option value="${record.id}">${formatter(record)}</option>`);
  });
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
