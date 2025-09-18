import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DEFAULT_STRUCTURE = {
  tenants: {},
  users: {},
  contacts: {},
  companies: {},
  deals: {},
  activities: {}
};

const CONTACT_APPROVAL_VALUES = new Set(['approved', 'unapproved', 'pending']);

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {};
  }
  return metadata;
}

function normalizeApprovalStatus(value, fallback = 'pending') {
  if (typeof value !== 'string') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return CONTACT_APPROVAL_VALUES.has(normalized) ? normalized : fallback;
}

export class DataStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = deepClone(DEFAULT_STRUCTURE);
  }

  async init() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      this.data = { ...deepClone(DEFAULT_STRUCTURE), ...parsed };
      for (const key of Object.keys(DEFAULT_STRUCTURE)) {
        if (!this.data[key]) {
          this.data[key] = {};
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error('Unable to load CRM data store', error);
      }
      await this.save();
    }
  }

  async save() {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  now() {
    return new Date().toISOString();
  }

  async createEntity(collection, record) {
    const id = randomUUID();
    const timestamp = this.now();
    const entity = {
      id,
      ...record,
      createdAt: record.createdAt || timestamp,
      updatedAt: record.updatedAt || timestamp
    };
    this.data[collection][id] = entity;
    await this.save();
    return deepClone(entity);
  }

  async updateEntity(collection, id, updates, predicate = null) {
    const collectionData = this.data[collection];
    const existing = collectionData[id];
    if (!existing) {
      return null;
    }
    if (predicate && !predicate(existing)) {
      return null;
    }
    const updated = {
      ...existing,
      ...updates,
      updatedAt: this.now()
    };
    collectionData[id] = updated;
    await this.save();
    return deepClone(updated);
  }

  async deleteEntity(collection, id, predicate = null) {
    const collectionData = this.data[collection];
    const existing = collectionData[id];
    if (!existing) {
      return false;
    }
    if (predicate && !predicate(existing)) {
      return false;
    }
    delete collectionData[id];
    await this.save();
    return true;
  }

  async getEntity(collection, id) {
    const entity = this.data[collection][id];
    return entity ? deepClone(entity) : null;
  }

  async listEntities(collection, predicate = null) {
    const items = Object.values(this.data[collection] || {});
    const filtered = predicate ? items.filter(predicate) : items;
    return deepClone(filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  }

  slugify(value) {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '')
      .substring(0, 60);
  }

  // Tenant operations
  async createTenant(payload) {
    const { name, domain = '', plan = 'free' } = payload;
    const slugSource = payload.slug || name;
    const tenant = await this.createEntity('tenants', {
      name,
      domain,
      plan,
      slug: this.slugify(slugSource),
      metadata: normalizeMetadata(payload.metadata)
    });
    return tenant;
  }

  async listTenants() {
    return this.listEntities('tenants');
  }

  // User operations
  async createUser(tenantId, payload) {
    const user = await this.createEntity('users', {
      tenantId,
      name: payload.name,
      email: payload.email,
      role: payload.role || 'member',
      title: payload.title || '',
      phone: payload.phone || '',
      metadata: normalizeMetadata(payload.metadata)
    });
    return user;
  }

  async listUsers(tenantId) {
    return this.listEntities('users', (user) => user.tenantId === tenantId);
  }

  async getUser(tenantId, userId) {
    const user = await this.getEntity('users', userId);
    if (user && user.tenantId === tenantId) {
      return user;
    }
    return null;
  }

  async updateUser(tenantId, userId, payload) {
    return this.updateEntity(
      'users',
      userId,
      {
        ...payload,
        metadata: payload.metadata ? normalizeMetadata(payload.metadata) : undefined
      },
      (user) => user.tenantId === tenantId
    );
  }

  async deleteUser(tenantId, userId) {
    return this.deleteEntity('users', userId, (user) => user.tenantId === tenantId);
  }

  // Company operations
  async createCompany(tenantId, payload) {
    return this.createEntity('companies', {
      tenantId,
      name: payload.name,
      address: payload.address ? String(payload.address).trim() : '',
      city: payload.city ? String(payload.city).trim() : '',
      state: payload.state ? String(payload.state).trim() : '',
      ownerId: payload.ownerId || '',
      units: payload.units !== undefined && payload.units !== null ? String(payload.units).trim() : '',
      metadata: normalizeMetadata(payload.metadata)
    });
  }

  async listCompanies(tenantId) {
    const [companies, openActivities] = await Promise.all([
      this.listEntities('companies', (company) => company.tenantId === tenantId),
      this.listEntities(
        'activities',
        (activity) => activity.tenantId === tenantId && !activity.completed && activity.companyId
      )
    ]);

    const openTasksByCompany = openActivities.reduce((acc, activity) => {
      acc[activity.companyId] = (acc[activity.companyId] || 0) + 1;
      return acc;
    }, {});

    return companies.map((company) => ({
      ...company,
      openTasks: openTasksByCompany[company.id] || 0
    }));
  }

  async getCompany(tenantId, companyId) {
    const company = await this.getEntity('companies', companyId);
    if (company && company.tenantId === tenantId) {
      const openTasks = await this.listEntities(
        'activities',
        (activity) => activity.tenantId === tenantId && !activity.completed && activity.companyId === companyId
      );
      return {
        ...company,
        openTasks: openTasks.length
      };
    }
    return null;
  }

  async updateCompany(tenantId, companyId, payload) {
    return this.updateEntity(
      'companies',
      companyId,
      {
        ...payload,
        metadata: payload.metadata ? normalizeMetadata(payload.metadata) : undefined
      },
      (company) => company.tenantId === tenantId
    );
  }

  async deleteCompany(tenantId, companyId) {
    return this.deleteEntity('companies', companyId, (company) => company.tenantId === tenantId);
  }

  // Contact operations
  async createContact(tenantId, payload) {
    return this.createEntity('contacts', {
      tenantId,
      firstName: payload.firstName,
      lastName: payload.lastName,
      email: payload.email,
      phone: payload.phone || '',
      status: payload.status || 'prospect',
      approvalStatus: normalizeApprovalStatus(payload.approvalStatus, 'pending'),
      companyId: payload.companyId || '',
      ownerId: payload.ownerId || '',
      metadata: normalizeMetadata(payload.metadata)
    });
  }

  async listContacts(tenantId, filters = {}) {
    const contacts = await this.listEntities('contacts', (contact) => contact.tenantId === tenantId);
    const { search, status, approvalStatus, companyId, ownerId } = filters;
    const normalizedApproval =
      typeof approvalStatus === 'string' ? approvalStatus.trim().toLowerCase() : undefined;
    return contacts.filter((contact) => {
      if (status && contact.status !== status) {
        return false;
      }
      if (normalizedApproval && contact.approvalStatus !== normalizedApproval) {
        return false;
      }
      if (companyId && contact.companyId !== companyId) {
        return false;
      }
      if (ownerId && contact.ownerId !== ownerId) {
        return false;
      }
      if (search) {
        const term = search.toLowerCase();
        const combined = `${contact.firstName} ${contact.lastName} ${contact.email} ${contact.phone}`.toLowerCase();
        return combined.includes(term);
      }
      return true;
    });
  }

  async getContact(tenantId, contactId) {
    const contact = await this.getEntity('contacts', contactId);
    if (contact && contact.tenantId === tenantId) {
      return contact;
    }
    return null;
  }

  async updateContact(tenantId, contactId, payload) {
    const updates = { ...payload };
    if (Object.prototype.hasOwnProperty.call(updates, 'approvalStatus')) {
      updates.approvalStatus = normalizeApprovalStatus(updates.approvalStatus, 'pending');
    }
    if (updates.metadata) {
      updates.metadata = normalizeMetadata(updates.metadata);
    }
    return this.updateEntity('contacts', contactId, updates, (contact) => contact.tenantId === tenantId);
  }

  async deleteContact(tenantId, contactId) {
    return this.deleteEntity('contacts', contactId, (contact) => contact.tenantId === tenantId);
  }

  // Deal operations
  async createDeal(tenantId, payload) {
    return this.createEntity('deals', {
      tenantId,
      name: payload.name,
      value: Number(payload.value) || 0,
      stage: payload.stage || 'inquiry',
      status: payload.status || 'active',
      closeDate: payload.closeDate || '',
      companyId: payload.companyId || '',
      contactId: payload.contactId || '',
      ownerId: payload.ownerId || '',
      metadata: normalizeMetadata(payload.metadata)
    });
  }

  async listDeals(tenantId, filters = {}) {
    const deals = await this.listEntities('deals', (deal) => deal.tenantId === tenantId);
    const { stage, status, ownerId } = filters;
    return deals.filter((deal) => {
      if (stage && deal.stage !== stage) {
        return false;
      }
      if (status && deal.status !== status) {
        return false;
      }
      if (ownerId && deal.ownerId !== ownerId) {
        return false;
      }
      return true;
    });
  }

  async getDeal(tenantId, dealId) {
    const deal = await this.getEntity('deals', dealId);
    if (deal && deal.tenantId === tenantId) {
      return deal;
    }
    return null;
  }

  async updateDeal(tenantId, dealId, payload) {
    const updates = { ...payload };
    if (Object.prototype.hasOwnProperty.call(updates, 'value')) {
      updates.value = Number(updates.value) || 0;
    }
    if (updates.metadata) {
      updates.metadata = normalizeMetadata(updates.metadata);
    }
    return this.updateEntity('deals', dealId, updates, (deal) => deal.tenantId === tenantId);
  }

  async deleteDeal(tenantId, dealId) {
    return this.deleteEntity('deals', dealId, (deal) => deal.tenantId === tenantId);
  }

  // Activity operations
  async createActivity(tenantId, payload) {
    return this.createEntity('activities', {
      tenantId,
      type: payload.type || 'note',
      subject: payload.subject || '',
      note: payload.note || '',
      dueDate: payload.dueDate || '',
      completed: Boolean(payload.completed),
      contactId: payload.contactId || '',
      companyId: payload.companyId || '',
      ownerId: payload.ownerId || '',
      metadata: normalizeMetadata(payload.metadata)
    });
  }

  async listActivities(tenantId, filters = {}) {
    const activities = await this.listEntities('activities', (activity) => activity.tenantId === tenantId);
    const { type, completed, ownerId, companyId } = filters;
    return activities.filter((activity) => {
      if (type && activity.type !== type) {
        return false;
      }
      if (typeof completed === 'boolean' && activity.completed !== completed) {
        return false;
      }
      if (ownerId && activity.ownerId !== ownerId) {
        return false;
      }
      if (companyId && activity.companyId !== companyId) {
        return false;
      }
      return true;
    });
  }

  async getActivity(tenantId, activityId) {
    const activity = await this.getEntity('activities', activityId);
    if (activity && activity.tenantId === tenantId) {
      return activity;
    }
    return null;
  }

  async updateActivity(tenantId, activityId, payload) {
    const updates = { ...payload };
    if (Object.prototype.hasOwnProperty.call(updates, 'completed')) {
      updates.completed = Boolean(updates.completed);
    }
    if (updates.metadata) {
      updates.metadata = normalizeMetadata(updates.metadata);
    }
    return this.updateEntity('activities', activityId, updates, (activity) => activity.tenantId === tenantId);
  }

  async deleteActivity(tenantId, activityId) {
    return this.deleteEntity('activities', activityId, (activity) => activity.tenantId === tenantId);
  }

  // Dashboard metrics
  async getDashboard(tenantId) {
    const [contacts, companies, deals, activities] = await Promise.all([
      this.listContacts(tenantId),
      this.listCompanies(tenantId),
      this.listDeals(tenantId),
      this.listActivities(tenantId)
    ]);

    const openDeals = deals.filter((deal) => deal.status !== 'leased' && deal.status !== 'lost');
    const totalPipelineValue = openDeals.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0);

    const upcomingActivities = activities
      .filter((activity) => !activity.completed && activity.dueDate)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 5);

    const activityByType = activities.reduce((acc, activity) => {
      acc[activity.type] = (acc[activity.type] || 0) + 1;
      return acc;
    }, {});

    const stages = deals.reduce((acc, deal) => {
      acc[deal.stage] = (acc[deal.stage] || 0) + 1;
      return acc;
    }, {});

    return {
      totals: {
        contacts: contacts.length,
        companies: companies.length,
        deals: deals.length,
        activities: activities.length
      },
      pipeline: {
        openDeals: openDeals.length,
        totalValue: totalPipelineValue,
        stages
      },
      activity: {
        byType: activityByType,
        upcoming: upcomingActivities
      }
    };
  }
}
