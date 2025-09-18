import { api } from '../api.js';
import { showToast } from '../components/toast.js';
import { getState } from '../state/store.js';

export async function renderDashboard(container) {
  const { tenantId } = getState();
  if (!tenantId) {
    container.innerHTML = `<div class="panel"><h2>Welcome!</h2><p class="panel__subtitle">Create a user to begin managing your rentals.</p></div>`;
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel__header">
        <div>
          <h2 class="panel__title">User metrics</h2>
          <p class="panel__subtitle">Snapshot of your rentals and leasing pipeline.</p>
        </div>
      </div>
      <div id="dashboard-metrics" class="grid grid--metrics"></div>
    </div>
    <div class="grid">
      <div class="panel">
        <div class="panel__header">
          <div>
            <h2 class="panel__title">Leasing pipeline</h2>
            <p class="panel__subtitle">Stage distribution and rent value for active leases.</p>
          </div>
        </div>
        <div id="pipeline-content"></div>
      </div>
      <div class="panel">
        <div class="panel__header">
          <div>
            <h2 class="panel__title">Upcoming tasks</h2>
            <p class="panel__subtitle">Stay on top of move-ins, inspections, and follow-ups.</p>
          </div>
        </div>
        <div id="activity-timeline" class="timeline"></div>
      </div>
    </div>
  `;

  try {
    const data = await api.getDashboard();
    renderMetrics(data);
    renderPipeline(data);
    renderActivities(data);
  } catch (error) {
    console.error(error);
    showToast(error.message || 'Failed to load dashboard', 'error');
  }
}

function renderMetrics(data) {
  const container = document.getElementById('dashboard-metrics');
  if (!container) return;
  const metrics = [
    { label: 'Customers', value: data.totals.contacts },
    { label: 'Properties', value: data.totals.companies },
    { label: 'Leases', value: data.totals.deals },
    { label: 'Tasks', value: data.totals.activities },
    {
      label: 'Pipeline rent',
      value: `$${Number(data.pipeline.totalValue || 0).toLocaleString()}/mo`
    },
    {
      label: 'Active leases',
      value: data.pipeline.openDeals
    }
  ];

  container.innerHTML = metrics
    .map(
      (metric) => `
        <div class="metric-card">
          <h3>${metric.label}</h3>
          <strong>${metric.value}</strong>
        </div>
      `
    )
    .join('');
}

function renderPipeline(data) {
  const container = document.getElementById('pipeline-content');
  if (!container) return;
  const stages = Object.entries(data.pipeline.stages || {});
  if (!stages.length) {
    container.innerHTML = '<p class="empty-state">No leases in the pipeline yet.</p>';
    return;
  }
  container.innerHTML = `
    <table class="table">
      <thead>
        <tr>
          <th>Stage</th>
          <th>Leases</th>
        </tr>
      </thead>
      <tbody>
        ${stages
          .map(
            ([stage, count]) => `
              <tr>
                <td>${capitalize(stage)}</td>
                <td>${count}</td>
              </tr>
            `
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderActivities(data) {
  const container = document.getElementById('activity-timeline');
  if (!container) return;
  const upcoming = data.activity.upcoming || [];
  if (!upcoming.length) {
    container.innerHTML = '<p class="empty-state">No scheduled tasks. Add one to stay organized.</p>';
    return;
  }
  container.innerHTML = upcoming
    .map(
      (activity) => `
        <div class="timeline__item">
          <div class="timeline__date">${formatDate(activity.dueDate)}</div>
          <div><strong>${capitalize(activity.type)}</strong> — ${activity.subject || 'No subject'}</div>
          ${activity.note ? `<p class="panel__subtitle">${activity.note}</p>` : ''}
        </div>
      `
    )
    .join('');
}

function capitalize(value) {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(value) {
  if (!value) return 'No due date';
  const date = new Date(value);
  return date.toLocaleString();
}
