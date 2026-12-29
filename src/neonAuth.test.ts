import type { InfraExecutionContext } from '@ankhorage/contracts/infra';
import { describe, expect, it } from 'bun:test';

import { createFetchNeonControlPlane, createInfraAdapter, type NeonControlPlane } from './index.js';

const ok = <T>(value: T) => Promise.resolve({ ok: true as const, value, diagnostics: [] });
const credentials = { source: 'control-plane', name: 'NEON_API_KEY' } as const;

const context = (withBranch = true): InfraExecutionContext => ({
  projectId: 'zefix',
  environment: 'production',
  desired: {
    deployment: { runtime: { provider: 'workers' } } as never,
    database: {
      provider: 'neon',
      project: { name: 'zefix', regionId: 'aws-eu-central-1', credentials },
      ...(withBranch ? { branch: { name: 'production' }, database: { name: 'leads' } } : {}),
    },
    auth: { provider: 'neon' },
  },
  credentials: {
    findAsync: () => ok(null),
    resolveAsync: () => ok({ NEON_API_KEY: 'private-token' }),
    persistAsync: () => ok(null),
  },
  secrets: { resolveAsync: () => ok('unused') },
});

function fakeControlPlane(authEnabled: boolean) {
  const calls: string[] = [];
  let enabled = authEnabled;
  const record = <T>(name: string, value: T) => {
    calls.push(name);
    return ok(value);
  };
  const controlPlane: NeonControlPlane = {
    listProjectsAsync: () =>
      record('projects', [{ id: 'p1', name: 'zefix', regionId: 'aws-eu-central-1' }]),
    createProjectAsync: () => record('createProject', { id: 'p1', name: 'zefix', regionId: 'r' }),
    deleteProjectAsync: () => record('deleteProject', null),
    listBranchesAsync: () => record('branches', [{ id: 'b1', name: 'production' }]),
    createBranchAsync: () => record('createBranch', { id: 'b1', name: 'production' }),
    deleteBranchAsync: () => record('deleteBranch', null),
    listBranchEndpointTypesAsync: () => record('endpoints', ['read_write']),
    createReadWriteEndpointAsync: () => record('createEndpoint', null),
    listDatabasesAsync: () => record('databases', [{ name: 'leads', ownerName: 'neondb_owner' }]),
    createDatabaseAsync: () => record('createDatabase', null),
    deleteDatabaseAsync: () => record('deleteDatabase', null),
    listRoleNamesAsync: () => record('roles', []),
    createRoleAsync: () => record('createRole', null),
    deleteRoleAsync: () => record('deleteRole', null),
    getAuthAsync: () =>
      record(
        'getAuth',
        enabled
          ? {
              baseUrl: 'https://ep.neonauth.example/leads/auth',
              jwksUrl: 'https://ep.neonauth.example/leads/auth/.well-known/jwks.json',
            }
          : null,
      ),
    enableAuthAsync: () => {
      enabled = true;
      return record('enableAuth', null);
    },
  };
  return { controlPlane, calls };
}

describe('Neon Auth provisioning', () => {
  it('enables Neon Auth once and publishes only public endpoints', async () => {
    const fake = fakeControlPlane(false);
    const result = await createInfraAdapter({ controlPlane: fake.controlPlane }).reconcileAsync(
      context(),
      [],
    );
    expect(fake.calls.filter((call) => call === 'enableAuth')).toHaveLength(1);
    expect(result.ok && result.value.outputs.map((output) => output.name)).toEqual([
      'auth-base-url',
      'auth-jwks-url',
    ]);
    expect(result.ok && result.value.outputs.map((output) => output.environmentVariable)).toEqual([
      'NEON_AUTH_BASE_URL',
      'NEON_AUTH_JWKS_URL',
    ]);
    expect(JSON.stringify(result)).not.toContain('private-token');
    expect(
      result.ok && result.value.resources.map(({ identity }) => identity.resourceId),
    ).toContain('auth');
  });

  it('does not re-enable an already provisioned branch', async () => {
    const fake = fakeControlPlane(true);
    await createInfraAdapter({ controlPlane: fake.controlPlane }).reconcileAsync(context(), []);
    expect(fake.calls).not.toContain('enableAuth');
  });

  it('requires a managed branch and database for Neon Auth', async () => {
    const fake = fakeControlPlane(false);
    const result = await createInfraAdapter({ controlPlane: fake.controlPlane }).validateAsync(
      context(false),
    );
    expect(result).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'neon-auth-database-required' }],
    });
  });

  it('reports auth status from the branch', async () => {
    const adapter = createInfraAdapter({ controlPlane: fakeControlPlane(true).controlPlane });
    const status = await adapter.statusAsync(context());
    expect(status.ok && status.value.find((item) => item.owner.resourceId === 'auth')?.state).toBe(
      'ready',
    );
  });
});

describe('Neon Auth control plane', () => {
  it('treats a missing branch auth as unprovisioned and enables Better Auth on the database', async () => {
    const bodies: string[] = [];
    const controlPlane = createFetchNeonControlPlane((_input, init) => {
      if (init?.method === 'POST' && typeof init.body === 'string') bodies.push(init.body);
      return Promise.resolve(
        init?.method === 'GET' ? new Response('', { status: 404 }) : Response.json({}),
      );
    });
    const request = { token: 'private-token', projectId: 'p1', branchId: 'b1' };
    expect(await controlPlane.getAuthAsync(request)).toEqual({
      ok: true,
      value: null,
      diagnostics: [],
    });
    await controlPlane.enableAuthAsync({ ...request, databaseName: 'leads' });
    expect(JSON.parse(bodies[0] ?? '{}')).toEqual({
      auth_provider: 'better_auth',
      database_name: 'leads',
    });
  });
});
