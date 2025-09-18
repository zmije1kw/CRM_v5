import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState } from '../state/store.js';

const CONTACT_STATUSES = ['prospect', 'applicant', 'resident'];
const CONTACT_APPROVAL_STATUSES = ['pending', 'approved', 'unapproved'];
const DEFAULT_APPROVAL_STATUS = 'pending';

export async function renderContacts(container) {
  const { tenantId } = getState();
  if (!tenantId) {
    container.innerHTML = '<div class="panel"><p class="panel__subtitle">Select a user to manage residents.</p></div>';
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Add resident or lead</h2>
          <p class="panel__subtitle">Track resident leads and connect them to properties or managers.</p>
        </div>
      </div>
      <form id="contact-form" class="form-grid">
        <label class="field">
          <span class="field__label">First name</span>
          <input class="field__input" name="firstName" required />
        </label>
        <label class="field">
          <span class="field__label">Last name</span>
          <input class="field__input" name="lastName" required />
        </label>
        <label class="field">
          <span class="field__label">Email</span>
          <input class="field__input" name="email" type="email" required />
        </label>
        <label class="field">
          <span class="field__label">Phone</span>
          <input class="field__input" name="phone" />
        </label>
        <label class="field">
          <span class="field__label">Stage</span>
          <select class="field__input" name="status">
            ${CONTACT_STATUSES.map((status) => `<option value="${status}">${capitalize(status)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Property</span>
          <select class="field__input" name="companyId" id="contact-company"></select>
        </label>
        <label class="field">
          <span class="field__label">Manager</span>
          <select class="field__input" name="ownerId" id="contact-owner"></select>
        </label>
        <div class="field">
          <span class="field__label">Metadata (JSON)</span>
          <textarea class="field__input" name="metadata" rows="3" placeholder='{"source":"web"}'></textarea>
        </div>
        <div class="field" style="grid-column: 1 / -1; text-align: right;">
          <button class="button" type="submit">Save resident</button>
        </div>
      </form>
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Residents</h2>
          <p class="panel__subtitle">Manage prospective and current residents across your portfolio.</p>
        </div>
      </div>
      <div class="table-wrapper">
        <table class="table" id="contacts-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Stage</th>
              <th>Approval</th>
              <th>Property</th>
              <th>Manager</th>
              <th></th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
        <p class="empty-state" id="contacts-empty">No residents yet.</p>
      </div>
    </div>
  `;

  const form = document.getElementById('contact-form');
  const companySelect = document.getElementById('contact-company');
  const ownerSelect = document.getElementById('contact-owner');
  const tableBody = document.querySelector('#contacts-table tbody');
  const emptyState = document.getElementById('contacts-empty');

  const [companies, users] = await Promise.all([api.listCompanies(), api.listUsers()]);
  populateSelect(companySelect, companies, 'Select property');
  populateSelect(ownerSelect, users, 'Select manager');

  const loadContacts = async () => {
    try {
      const contacts = await api.listContacts();
      renderTable(contacts, companies, users, tableBody, emptyState);
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to load residents', 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
      payload.metadata = parseMetadata(payload.metadata);
      await api.createContact(payload);
      form.reset();
      await loadContacts();
      showToast('Resident saved', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to save resident', 'error');
    }
  });

  tableBody.addEventListener('change', async (event) => {
    const statusSelect = event.target.closest('select[data-contact-status-id]');
    const approvalSelect = event.target.closest('select[data-contact-approval-id]');
    const contactId = statusSelect?.dataset.contactStatusId || approvalSelect?.dataset.contactApprovalId;
    if (!contactId) return;
    try {
      const updates = {};
      let message = 'Resident updated';
      if (statusSelect) {
        updates.status = statusSelect.value;
        message = 'Resident stage updated';
      }
      if (approvalSelect) {
        updates.approvalStatus = approvalSelect.value;
        message = 'Resident approval updated';
      }
      await api.updateContact(contactId, updates);
      showToast(message, 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to update resident', 'error');
    }
  });

  tableBody.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-delete-id]');
    if (!button) return;
    const contactId = button.dataset.deleteId;
    if (!confirm('Remove this resident?')) {
      return;
    }
    try {
      await api.deleteContact(contactId);
      await loadContacts();
      showToast('Resident removed', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to remove resident', 'error');
    }
  });

  loadContacts();
}

function renderTable(contacts, companies, users, tableBody, emptyState) {
  if (!contacts.length) {
    tableBody.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';
  tableBody.innerHTML = contacts
    .map((contact) => {
      const property = companies.find((c) => c.id === contact.companyId);
      const owner = users.find((u) => u.id === contact.ownerId);
      return `
        <tr>
          <td>${contact.firstName} ${contact.lastName}</td>
          <td>${contact.email}</td>
          <td>
            <select class="field__input" data-contact-status-id="${contact.id}">
              ${CONTACT_STATUSES.map((status) => `
                <option value="${status}" ${status === contact.status ? 'selected' : ''}>${capitalize(status)}</option>
              `).join('')}
            </select>
          </td>
          <td>
            <select class="field__input" data-contact-approval-id="${contact.id}">
              ${CONTACT_APPROVAL_STATUSES.map((status) => `
                <option value="${status}" ${status === (contact.approvalStatus || DEFAULT_APPROVAL_STATUS) ? 'selected' : ''}>${capitalize(status)}</option>
              `).join('')}
            </select>
          </td>
          <td>${property ? property.name : '-'}</td>
          <td>${owner ? owner.name : '-'}</td>
          <td style="text-align:right;">
            <button class="button button--secondary" data-delete-id="${contact.id}">Remove</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function populateSelect(select, records, placeholder) {
  select.innerHTML = `<option value="">${placeholder}</option>`;
  records.forEach((record) => {
    select.insertAdjacentHTML('beforeend', `<option value="${record.id}">${record.name}</option>`);
  });
}

function parseMetadata(value) {
  if (!value) return {};
  try {
    return JSON.parse(value);
  } catch (error) {
    const parsingError = new Error('Metadata must be valid JSON');
    parsingError.cause = error;
    throw parsingError;
  }
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
