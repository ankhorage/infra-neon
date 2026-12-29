import { describe, expect, it } from 'bun:test';

import { createFetchNeonControlPlane } from './index.js';

const project = { id: 'p1', name: 'acquisition', region_id: 'aws-eu-central-1' };

/*** Answer control-plane paths from a fixed table and record every call. */
function fakeNeon(responses: Readonly<Record<string, unknown>>) {
  const calls: { readonly path: string; readonly body: unknown }[] = [];
  const controlPlane = createFetchNeonControlPlane((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    const path = url.replace('https://console.neon.tech/api/v2', '');
    calls.push({
      path,
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    });
    return Promise.resolve(Response.json(new Map(Object.entries(responses)).get(path) ?? {}));
  });
  return { calls, controlPlane };
}

describe('Neon project list completeness', () => {
  it('fails when Neon could not load every project, on any page', async () => {
    const { controlPlane } = fakeNeon({
      '/projects?limit=400&org_id=org-a': { projects: [project], pagination: { cursor: 'p1' } },
      '/projects?limit=400&org_id=org-a&cursor=p1': {
        projects: [],
        unavailable_project_ids: ['p2'],
      },
    });

    const result = await controlPlane.listProjectsAsync({ token: 't', orgId: 'org-a' });

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('neon-project-list-incomplete');
  });
});

describe('Neon organization scope', () => {
  it('scopes a personal key to its only organization for listing and creation', async () => {
    const { calls, controlPlane } = fakeNeon({
      '/auth': { auth_method: 'api_key_user' },
      '/users/me/organizations': { organizations: [{ id: 'org-a' }] },
      '/projects?limit=400&org_id=org-a': { projects: [], unavailable_project_ids: [] },
      '/projects': { project },
    });

    expect((await controlPlane.listProjectsAsync({ token: 't' })).ok).toBe(true);
    await controlPlane.createProjectAsync({
      token: 't',
      name: 'acquisition',
      regionId: 'aws-eu-central-1',
    });

    expect(calls.at(-1)).toEqual({
      path: '/projects',
      body: { project: { name: 'acquisition', region_id: 'aws-eu-central-1', org_id: 'org-a' } },
    });
  });

  it('refuses to guess between several organizations', async () => {
    const { calls, controlPlane } = fakeNeon({
      '/auth': { auth_method: 'api_key_user' },
      '/users/me/organizations': { organizations: [{ id: 'org-a' }, { id: 'org-b' }] },
    });

    const result = await controlPlane.listProjectsAsync({ token: 't' });

    expect(result.diagnostics[0]?.code).toBe('neon-organization-unresolved');
    expect(calls.some(({ path }) => path.startsWith('/projects'))).toBe(false);
  });

  it('lets an organization key imply its organization', async () => {
    const { controlPlane } = fakeNeon({
      '/auth': { auth_method: 'api_key_org' },
      '/projects?limit=400': { projects: [project] },
    });

    const result = await controlPlane.listProjectsAsync({ token: 't' });

    expect(result).toEqual({
      ok: true,
      value: [{ id: 'p1', name: 'acquisition', regionId: 'aws-eu-central-1' }],
      diagnostics: [],
    });
  });
});
