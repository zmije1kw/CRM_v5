import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState } from '../state/store.js';

const ACTIVITY_TYPES = ['call', 'email', 'meeting', 'task', 'note'];

export async function renderActivities(container) {
  const { tenantId } = getState();
  if (!tenantId) {
    container.innerHTML = '<div class="panel"><p class="panel__subtitle">Select a user to manage tasks.</p></div>';
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Create task</h2>
          <p class="panel__subtitle">Log maintenance, leasing, and follow-up work tied to residents or properties.</p>
        </div>
      </div>
      <form id="activity-form" class="form-grid">
        <label class="field">
          <span class="field__label">Type</span>
          <select class="field__input" name="type">
            ${ACTIVITY_TYPES.map((type) => `<option value="${type}">${capitalize(type)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Subject</span>
          <input class="field__input" name="subject" placeholder="Follow-up call" />
        </label>
        <label class="field">
          <span class="field__label">Due date</span>
          <input class="field__input" name="dueDate" type="datetime-local" />
        </label>
        <label class="field">
          <span class="field__label">Resident</span>
          <select class="field__input" name="contactId" id="activity-contact"></select>
        </label>
        <label class="field">
          <span class="field__label">Property</span>
          <select class="field__input" name="companyId" id="activity-company"></select>
        </label>
        <div class="field" style="grid-column: 1 / -1;">
          <span class="field__label">Notes</span>
          <textarea class="field__input" name="note" rows="3"></textarea>
        </div>
        <div class="field" style="grid-column: 1 / -1; text-align: right;">
          <button class="button" type="submit">Save activity</button>
        </div>
      </form>
    </div>
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">Task log</h2>
          <p class="panel__subtitle">Stay organized with upcoming work and completed follow-ups.</p>
        </div>
      </div>
      <table class="table" id="activities-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Subject</th>
            <th>Due</th>
            <th>Resident</th>
            <th>Property</th>
            <th>Done</th>
            <th></th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
      <p class="empty-state" id="activities-empty">No tasks yet.</p>
    </div>
  `;

  const form = document.getElementById('activity-form');
  const contactSelect = document.getElementById('activity-contact');
  const companySelect = document.getElementById('activity-company');
  const tableBody = document.querySelector('#activities-table tbody');
  const emptyState = document.getElementById('activities-empty');

  const [contacts, companies] = await Promise.all([api.listContacts(), api.listCompanies()]);
  populateSelect(contactSelect, contacts, 'Select resident', (contact) => `${contact.firstName} ${contact.lastName}`);
  populateSelect(companySelect, companies, 'Select property');

  const loadActivities = async () => {
    try {
      const activities = await api.listActivities();
      renderActivitiesTable(activities, contacts, companies, tableBody, emptyState);
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to load tasks', 'error');
    }
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    payload.completed = false;
    try {
      await api.createActivity(payload);
      form.reset();
      await loadActivities();
      showToast('Task created', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to create task', 'error');
    }
  });

  tableBody.addEventListener('change', async (event) => {
    const checkbox = event.target.closest('input[data-activity-id]');
    if (!checkbox) return;
    try {
      await api.updateActivity(checkbox.dataset.activityId, { completed: checkbox.checked });
      showToast('Task updated', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to update task', 'error');
    }
  });

  tableBody.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-activity-delete]');
    if (!button) return;
    if (!confirm('Remove this task?')) return;
    try {
      await api.deleteActivity(button.dataset.activityDelete);
      await loadActivities();
      showToast('Task removed', 'success');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Failed to remove task', 'error');
    }
  });

  loadActivities();
}

function renderActivitiesTable(activities, contacts, companies, tableBody, emptyState) {
  if (!activities.length) {
    tableBody.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';
  tableBody.innerHTML = activities
    .map((activity) => {
      const contact = contacts.find((c) => c.id === activity.contactId);
      const property = companies.find((c) => c.id === activity.companyId);
      return `
        <tr>
          <td>${capitalize(activity.type)}</td>
          <td>${activity.subject || '-'}</td>
          <td>${formatDate(activity.dueDate)}</td>
          <td>${contact ? `${contact.firstName} ${contact.lastName}` : '-'}</td>
          <td>${property ? property.name : '-'}</td>
          <td style="text-align:center;">
            <input type="checkbox" ${activity.completed ? 'checked' : ''} data-activity-id="${activity.id}" />
          </td>
          <td style="text-align:right;">
            <button class="button button--secondary" data-activity-delete="${activity.id}">Remove</button>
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

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return date.toLocaleString();
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
