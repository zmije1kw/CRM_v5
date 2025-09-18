import { test, before, after } from 'node:test';
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { createApp } from '../src/server.js';

let server;
let baseUrl;
let tempDir;

before(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'crm-test-'));
  const dataPath = path.join(tempDir, 'store.json');
  server = await createApp({ dataPath });
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://${address.address}:${address.port}/api`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(tempDir, { recursive: true, force: true });
});

test('end-to-end portfolio workflow', async () => {
  const tenantResponse = await fetch(`${baseUrl}/tenants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Sunset Holdings', domain: 'sunset.test' })
  });
  assert.strictEqual(tenantResponse.status, 201);
  const tenant = await tenantResponse.json();
  assert.ok(tenant.id);

  const tenantListResponse = await fetch(`${baseUrl}/tenants`);
  assert.strictEqual(tenantListResponse.status, 200);
  const tenants = await tenantListResponse.json();
  assert.ok(Array.isArray(tenants));
  assert.strictEqual(tenants.length, 1);

  const headers = {
    'Content-Type': 'application/json',
    'x-tenant-id': tenant.id
  };

  const userResponse = await fetch(`${baseUrl}/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Maria Landlord', email: 'maria@sunset.test', role: 'owner' })
  });
  assert.strictEqual(userResponse.status, 201);
  const user = await userResponse.json();
  assert.equal(user.name, 'Maria Landlord');

  const companyResponse = await fetch(`${baseUrl}/companies`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Maple Apartments',
      address: '123 Maple Ave',
      city: 'Austin',
      state: 'TX',
      units: '24'
    })
  });
  assert.strictEqual(companyResponse.status, 201);
  const company = await companyResponse.json();
  assert.equal(company.name, 'Maple Apartments');
  assert.equal(company.address, '123 Maple Ave');

  const contactResponse = await fetch(`${baseUrl}/contacts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      firstName: 'Jordan',
      lastName: 'Lee',
      email: 'jordan@maple.test',
      phone: '123',
      status: 'prospect',
      companyId: company.id,
      ownerId: user.id
    })
  });
  assert.strictEqual(contactResponse.status, 201);
  const contact = await contactResponse.json();
  assert.equal(contact.email, 'jordan@maple.test');
  assert.equal(contact.approvalStatus, 'pending');

  const dealResponse = await fetch(`${baseUrl}/deals`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Maple Apt 2B Lease',
      value: 1800,
      stage: 'tour scheduled',
      status: 'active',
      companyId: company.id,
      contactId: contact.id,
      ownerId: user.id
    })
  });
  assert.strictEqual(dealResponse.status, 201);
  const deal = await dealResponse.json();
  assert.equal(deal.stage, 'tour scheduled');

  const activityResponse = await fetch(`${baseUrl}/activities`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      type: 'meeting',
      subject: 'Lease signing walkthrough',
      dueDate: new Date().toISOString(),
      completed: false,
      contactId: contact.id,
      companyId: company.id,
      ownerId: user.id
    })
  });
  assert.strictEqual(activityResponse.status, 201);
  const activity = await activityResponse.json();
  assert.equal(activity.type, 'meeting');

  const companiesListResponse = await fetch(`${baseUrl}/companies`, { headers });
  assert.strictEqual(companiesListResponse.status, 200);
  const companiesList = await companiesListResponse.json();
  const companyWithTasks = companiesList.find((item) => item.id === company.id);
  assert.ok(companyWithTasks);
  assert.equal(companyWithTasks.openTasks, 1);

  const dashboardResponse = await fetch(`${baseUrl}/dashboard`, {
    headers: { 'x-tenant-id': tenant.id }
  });
  assert.strictEqual(dashboardResponse.status, 200);
  const dashboard = await dashboardResponse.json();
  assert.equal(dashboard.totals.contacts, 1);
  assert.equal(dashboard.pipeline.openDeals, 1);

  const contactsListResponse = await fetch(`${baseUrl}/contacts`, { headers: { 'x-tenant-id': tenant.id } });
  assert.strictEqual(contactsListResponse.status, 200);
  const contacts = await contactsListResponse.json();
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].firstName, 'Jordan');
  assert.equal(contacts[0].approvalStatus, 'pending');

  const updateContactResponse = await fetch(`${baseUrl}/contacts/${contact.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ status: 'resident', approvalStatus: 'approved' })
  });
  assert.strictEqual(updateContactResponse.status, 200);
  const updatedContact = await updateContactResponse.json();
  assert.equal(updatedContact.status, 'resident');
  assert.equal(updatedContact.approvalStatus, 'approved');

  const deleteActivityResponse = await fetch(`${baseUrl}/activities/${activity.id}`, {
    method: 'DELETE',
    headers
  });
  assert.strictEqual(deleteActivityResponse.status, 200);

  const refreshedCompaniesResponse = await fetch(`${baseUrl}/companies`, { headers });
  assert.strictEqual(refreshedCompaniesResponse.status, 200);
  const refreshedCompanies = await refreshedCompaniesResponse.json();
  const refreshedCompany = refreshedCompanies.find((item) => item.id === company.id);
  assert.ok(refreshedCompany);
  assert.equal(refreshedCompany.openTasks, 0);
});
