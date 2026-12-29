import type { InfraExecutionContext } from '@ankhorage/contracts/infra';
import { describe, expect, it } from 'bun:test';

import { createFetchNeonControlPlane, createInfraAdapter } from './index.js';

const ok = <T>(value: T) => Promise.resolve({ ok: true as const, value, diagnostics: [] });

const context = (role?: string): InfraExecutionContext => ({
  projectId: 'zefix',
  environment: 'production',
  desired: {
    deployment: { runtime: { provider: 'workers' } } as never,
    database: {
      provider: 'neon',
      project: {
        name: 'zefix',
        regionId: 'aws-eu-central-1',
        credentials: { source: 'control-plane', name: 'NEON_API_KEY' },
      },
      branch: { name: 'production' },
      database: { name: 'leads' },
      ...(role === undefined ? {} : { role: { name: role } }),
    },
  },
  credentials: {
    findAsync: () => ok(null),
    resolveAsync: () => ok({ NEON_API_KEY: 'private-token' }),
    persistAsync: () => ok(null),
  },
  secrets: { resolveAsync: () => ok('unused') },
});

interface FakeState {
  readonly branch?: boolean;
  readonly databases?: readonly { readonly name: string; readonly owner_name: string }[];
}

/** Fake Neon HTTP API recording every mutation. */
function fakeNeon(state: FakeState) {
  const writes: { path: string; body: unknown }[] = [];
  const project = { id: 'p1', name: 'zefix', region_id: 'aws-eu-central-1' };
  const branch = { id: 'b1', name: 'production' };
  const controlPlane = createFetchNeonControlPlane((input, init) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname.slice(
      '/api/v2'.length,
    );
    if (init?.method === 'POST') {
      writes.push({ path, body: JSON.parse(typeof init.body === 'string' ? init.body : 'null') });
      return Promise.resolve(Response.json({ branch }, { status: 201 }));
    }
    return Promise.resolve(
      Response.json({
        auth_method: 'api_key_org',
        projects: [project],
        branches: state.branch === true ? [branch] : [],
        databases: state.databases ?? [],
        roles: [],
      }),
    );
  });
  return { adapter: createInfraAdapter({ controlPlane }), writes };
}

const inherited = { name: 'neondb', owner_name: 'neondb_owner' };

describe('Neon branch provisioning', () => {
  it('creates a new branch with compute and a database owned by the configured role', async () => {
    const fake = fakeNeon({ databases: [inherited] });
    const result = await fake.adapter.reconcileAsync(context('lead_writer'), []);
    expect(result.ok).toBe(true);
    expect(fake.writes).toEqual([
      {
        path: '/projects/p1/branches',
        body: { branch: { name: 'production' }, endpoints: [{ type: 'read_write' }] },
      },
      { path: '/projects/p1/branches/b1/roles', body: { role: { name: 'lead_writer' } } },
      {
        path: '/projects/p1/branches/b1/databases',
        body: { database: { name: 'leads', owner_name: 'lead_writer' } },
      },
    ]);
  });

  it('reuses the single existing owner without adding compute to an existing branch', async () => {
    const fake = fakeNeon({ branch: true, databases: [inherited] });
    await fake.adapter.reconcileAsync(context(), []);
    expect(fake.writes).toEqual([
      {
        path: '/projects/p1/branches/b1/databases',
        body: { database: { name: 'leads', owner_name: 'neondb_owner' } },
      },
    ]);
  });

  it('leaves an existing branch and database untouched', async () => {
    const fake = fakeNeon({
      branch: true,
      databases: [{ name: 'leads', owner_name: 'someone' }],
    });
    const result = await fake.adapter.reconcileAsync(context(), []);
    expect(result.ok).toBe(true);
    expect(fake.writes).toEqual([]);
  });
});

describe('Neon branch safety', () => {
  it('refuses to guess between several owners', async () => {
    const fake = fakeNeon({
      branch: true,
      databases: [inherited, { name: 'other', owner_name: 'other_owner' }],
    });
    const result = await fake.adapter.reconcileAsync(context(), []);
    expect(result).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'neon-database-owner-unresolved' }],
    });
    expect(fake.writes).toEqual([]);
  });

  it('retries a request that Neon rejected while the project was locked', async () => {
    const statuses = [423, 200];
    const controlPlane = createFetchNeonControlPlane(() =>
      Promise.resolve(Response.json({ projects: [] }, { status: statuses.shift() ?? 500 })),
    );
    const result = await controlPlane.listProjectsAsync({ token: 'private-token', orgId: 'org-a' });
    expect(result.ok).toBe(true);
    expect(statuses).toEqual([]);
  });
});

describe('Neon project listing', () => {
  it('finds the requested project on a later page instead of creating a duplicate', async () => {
    const project = (id: string, name: string) => ({ id, name, region_id: 'aws-eu-central-1' });
    const requests: string[] = [];
    const controlPlane = createFetchNeonControlPlane((input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.pathname.endsWith('/auth'))
        return Promise.resolve(Response.json({ auth_method: 'api_key_org' }));
      requests.push(`${init?.method} ${url.search}`);
      const later = url.searchParams.get('cursor') === 'p0';
      return Promise.resolve(
        Response.json({
          projects: [later ? project('p1', 'zefix') : project('p0', 'other')],
          ...(later ? {} : { pagination: { cursor: 'p0' } }),
        }),
      );
    });
    const result = await controlPlane.listProjectsAsync({ token: 'private-token' });
    expect(result.ok && result.value.map(({ name }) => name)).toEqual(['other', 'zefix']);
    expect(requests).toEqual(['GET ?limit=400', 'GET ?limit=400&cursor=p0']);
  });
});
