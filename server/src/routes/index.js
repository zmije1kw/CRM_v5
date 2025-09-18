import { URL } from 'node:url';
import { parseBody } from '../utils/body.js';
import { sendJson, sendNotFound, sendValidationError } from '../utils/responses.js';

const SUCCESS = { status: 'ok' };

function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Tenant-Id');
}

function requireTenant(req, res) {
  const tenantId = req.headers['x-tenant-id'];
  if (!tenantId) {
    sendValidationError(res, 'Missing required X-Tenant-Id header');
    return null;
  }
  return tenantId;
}

function validateRequiredFields(fields, payload) {
  for (const field of fields) {
    if (!payload[field] || (typeof payload[field] === 'string' && payload[field].trim() === '')) {
      return field;
    }
  }
  return null;
}

export async function handleRequest(req, res, store) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const segments = pathname.split('/').filter(Boolean);

  if (segments[0] !== 'api') {
    sendNotFound(res);
    return;
  }

  if (segments[1] === 'health') {
    sendJson(res, 200, { ...SUCCESS, uptime: process.uptime() });
    return;
  }

  try {
    switch (segments[1]) {
      case 'tenants':
        await handleTenants(req, res, store, segments);
        return;
      case 'users':
        await handleUsers(req, res, store, segments, url.searchParams);
        return;
      case 'companies':
        await handleCompanies(req, res, store, segments);
        return;
      case 'contacts':
        await handleContacts(req, res, store, segments, url.searchParams);
        return;
      case 'deals':
        await handleDeals(req, res, store, segments, url.searchParams);
        return;
      case 'activities':
        await handleActivities(req, res, store, segments, url.searchParams);
        return;
      case 'dashboard':
        await handleDashboard(req, res, store);
        return;
      default:
        sendNotFound(res);
    }
  } catch (error) {
    if (error && error.statusCode) {
      sendJson(res, error.statusCode, { message: error.message });
      return;
    }
    console.error('Request handling error', error);
    sendJson(res, 500, { message: 'Unexpected server error' });
  }
}

async function handleTenants(req, res, store, segments) {
  const tenantId = segments[2];
  if (req.method === 'POST' && !tenantId) {
    const body = await parseBody(req);
    if (!body.name || typeof body.name !== 'string') {
      sendValidationError(res, 'User name is required');
      return;
    }
    const tenant = await store.createTenant({
      name: body.name.trim(),
      domain: body.domain || '',
      plan: body.plan || 'free',
      slug: body.slug,
      metadata: body.metadata
    });
    sendJson(res, 201, tenant);
    return;
  }

  if (req.method === 'GET' && !tenantId) {
    const tenants = await store.listTenants();
    sendJson(res, 200, tenants);
    return;
  }

  sendNotFound(res);
}

async function handleUsers(req, res, store, segments) {
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const userId = segments[2];

  if (req.method === 'GET' && !userId) {
    const users = await store.listUsers(tenantId);
    sendJson(res, 200, users);
    return;
  }

  if (req.method === 'POST' && !userId) {
    const body = await parseBody(req);
    const missing = validateRequiredFields(['name', 'email'], body);
    if (missing) {
      sendValidationError(res, `User ${missing} is required`);
      return;
    }
    const user = await store.createUser(tenantId, {
      name: body.name.trim(),
      email: body.email.trim(),
      role: body.role,
      title: body.title,
      phone: body.phone,
      metadata: body.metadata
    });
    sendJson(res, 201, user);
    return;
  }

  if (req.method === 'PUT' && userId) {
    const body = await parseBody(req);
    const user = await store.updateUser(tenantId, userId, body);
    if (!user) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, user);
    return;
  }

  if (req.method === 'DELETE' && userId) {
    const removed = await store.deleteUser(tenantId, userId);
    if (!removed) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, SUCCESS);
    return;
  }

  if (req.method === 'GET' && userId) {
    const user = await store.getUser(tenantId, userId);
    if (!user) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, user);
    return;
  }

  sendNotFound(res);
}

async function handleCompanies(req, res, store, segments) {
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const companyId = segments[2];

  if (req.method === 'GET' && !companyId) {
    const companies = await store.listCompanies(tenantId);
    sendJson(res, 200, companies);
    return;
  }

  if (req.method === 'POST' && !companyId) {
    const body = await parseBody(req);
    const missing = validateRequiredFields(['name'], body);
    if (missing) {
      sendValidationError(res, 'Property name is required');
      return;
    }
    const company = await store.createCompany(tenantId, {
      name: body.name.trim(),
      address: typeof body.address === 'string' ? body.address.trim() : body.address,
      city: typeof body.city === 'string' ? body.city.trim() : body.city,
      state: typeof body.state === 'string' ? body.state.trim() : body.state,
      ownerId: body.ownerId,
      units: body.units,
      metadata: body.metadata
    });
    sendJson(res, 201, company);
    return;
  }

  if (req.method === 'PUT' && companyId) {
    const body = await parseBody(req);
    const company = await store.updateCompany(tenantId, companyId, body);
    if (!company) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, company);
    return;
  }

  if (req.method === 'DELETE' && companyId) {
    const removed = await store.deleteCompany(tenantId, companyId);
    if (!removed) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, SUCCESS);
    return;
  }

  if (req.method === 'GET' && companyId) {
    const company = await store.getCompany(tenantId, companyId);
    if (!company) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, company);
    return;
  }

  sendNotFound(res);
}

async function handleContacts(req, res, store, segments, searchParams) {
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const contactId = segments[2];

  if (req.method === 'GET' && !contactId) {
    const contacts = await store.listContacts(tenantId, {
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      approvalStatus: searchParams.get('approvalStatus') || undefined,
      companyId: searchParams.get('companyId') || undefined,
      ownerId: searchParams.get('ownerId') || undefined
    });
    sendJson(res, 200, contacts);
    return;
  }

  if (req.method === 'POST' && !contactId) {
    const body = await parseBody(req);
    const missing = validateRequiredFields(['firstName', 'lastName', 'email'], body);
    if (missing) {
      sendValidationError(res, `Contact ${missing} is required`);
      return;
    }
    const contact = await store.createContact(tenantId, {
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      email: body.email.trim(),
      phone: body.phone,
      status: body.status,
      approvalStatus: body.approvalStatus,
      companyId: body.companyId,
      ownerId: body.ownerId,
      metadata: body.metadata
    });
    sendJson(res, 201, contact);
    return;
  }

  if (req.method === 'PUT' && contactId) {
    const body = await parseBody(req);
    const contact = await store.updateContact(tenantId, contactId, body);
    if (!contact) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, contact);
    return;
  }

  if (req.method === 'DELETE' && contactId) {
    const removed = await store.deleteContact(tenantId, contactId);
    if (!removed) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, SUCCESS);
    return;
  }

  if (req.method === 'GET' && contactId) {
    const contact = await store.getContact(tenantId, contactId);
    if (!contact) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, contact);
    return;
  }

  sendNotFound(res);
}

async function handleDeals(req, res, store, segments, searchParams) {
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const dealId = segments[2];

  if (req.method === 'GET' && !dealId) {
    const deals = await store.listDeals(tenantId, {
      stage: searchParams.get('stage') || undefined,
      status: searchParams.get('status') || undefined,
      ownerId: searchParams.get('ownerId') || undefined
    });
    sendJson(res, 200, deals);
    return;
  }

  if (req.method === 'POST' && !dealId) {
    const body = await parseBody(req);
    const missing = validateRequiredFields(['name'], body);
    if (missing) {
      sendValidationError(res, 'Deal name is required');
      return;
    }
    const deal = await store.createDeal(tenantId, {
      name: body.name.trim(),
      value: body.value,
      stage: body.stage,
      status: body.status,
      closeDate: body.closeDate,
      companyId: body.companyId,
      contactId: body.contactId,
      ownerId: body.ownerId,
      metadata: body.metadata
    });
    sendJson(res, 201, deal);
    return;
  }

  if (req.method === 'PUT' && dealId) {
    const body = await parseBody(req);
    const deal = await store.updateDeal(tenantId, dealId, body);
    if (!deal) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, deal);
    return;
  }

  if (req.method === 'DELETE' && dealId) {
    const removed = await store.deleteDeal(tenantId, dealId);
    if (!removed) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, SUCCESS);
    return;
  }

  if (req.method === 'GET' && dealId) {
    const deal = await store.getDeal(tenantId, dealId);
    if (!deal) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, deal);
    return;
  }

  sendNotFound(res);
}

async function handleActivities(req, res, store, segments, searchParams) {
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const activityId = segments[2];

  if (req.method === 'GET' && !activityId) {
    const completedParam = searchParams.get('completed');
    const activities = await store.listActivities(tenantId, {
      type: searchParams.get('type') || undefined,
      ownerId: searchParams.get('ownerId') || undefined,
      companyId: searchParams.get('companyId') || undefined,
      completed:
        completedParam === null
          ? undefined
          : completedParam === 'true'
    });
    sendJson(res, 200, activities);
    return;
  }

  if (req.method === 'POST' && !activityId) {
    const body = await parseBody(req);
    const activity = await store.createActivity(tenantId, {
      type: body.type,
      subject: body.subject,
      note: body.note,
      dueDate: body.dueDate,
      completed: body.completed,
      contactId: body.contactId,
      companyId: body.companyId,
      ownerId: body.ownerId,
      metadata: body.metadata
    });
    sendJson(res, 201, activity);
    return;
  }

  if (req.method === 'PUT' && activityId) {
    const body = await parseBody(req);
    const activity = await store.updateActivity(tenantId, activityId, body);
    if (!activity) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, activity);
    return;
  }

  if (req.method === 'DELETE' && activityId) {
    const removed = await store.deleteActivity(tenantId, activityId);
    if (!removed) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, SUCCESS);
    return;
  }

  if (req.method === 'GET' && activityId) {
    const activity = await store.getActivity(tenantId, activityId);
    if (!activity) {
      sendNotFound(res);
      return;
    }
    sendJson(res, 200, activity);
    return;
  }

  sendNotFound(res);
}

async function handleDashboard(req, res, store) {
  if (req.method !== 'GET') {
    sendNotFound(res);
    return;
  }
  const tenantId = requireTenant(req, res);
  if (!tenantId) {
    return;
  }
  const dashboard = await store.getDashboard(tenantId);
  sendJson(res, 200, dashboard);
}
