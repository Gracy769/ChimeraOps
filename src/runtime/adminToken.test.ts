import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminTokenField } from '../components/AdminTokenField.tsx';
import { adminFailureMessage, adminHeaders, getAdminToken, setAdminToken } from './adminToken.ts';

const g = globalThis as unknown as { window?: unknown };
const original = g.window;

beforeEach(() => {
  const store = new Map<string, string>();
  g.window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});
afterEach(() => {
  g.window = original;
});

test('admin token is stored, sent as a header and cleared', () => {
  assert.deepEqual(adminHeaders(), {});
  setAdminToken('s3cret');
  assert.equal(getAdminToken(), 's3cret');
  assert.deepEqual(adminHeaders(), { 'x-admin-token': 's3cret' });
  setAdminToken('');
  assert.equal(getAdminToken(), '');
});

test('AdminTokenField renders a password input prefilled from storage', () => {
  setAdminToken('abc');
  const html = renderToStaticMarkup(createElement(AdminTokenField));
  assert.match(html, /type="password"/);
  assert.match(html, /value="abc"/);
  assert.match(html, /aria-label="Admin token"/);
});

test('storage failures degrade to no token', () => {
  g.window = { sessionStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } };
  assert.equal(getAdminToken(), '');
  assert.doesNotThrow(() => setAdminToken('x'));
});

test('adminFailureMessage maps auth statuses', () => {
  assert.match(adminFailureMessage({ status: 'unauthorized' }) ?? '', /Unauthorized/);
  assert.match(adminFailureMessage({ status: 'admin_not_configured' }) ?? '', /ADMIN_TOKEN/);
  assert.equal(adminFailureMessage({ status: 'ok' }), null);
});
