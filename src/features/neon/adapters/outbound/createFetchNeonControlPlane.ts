import type { InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlane, NeonControlPlaneRequest } from '../../../../types/neon.js';
import { createFetchNeonAuth } from './createFetchNeonAuth.js';
import {
  type FetchLike,
  invalidResponse,
  isRecord,
  parseJsonAsync,
  requestAsync,
} from './neonHttp.js';
import { resolveNeonOrganizationAsync } from './resolveNeonOrganizationAsync.js';

interface NeonEntity {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly region_id?: unknown;
}

/** Create the documented Neon API adapter without exposing response bodies or credentials. */
export function createFetchNeonControlPlane(fetcher: FetchLike = fetch): NeonControlPlane {
  return {
    ...createFetchNeonAuth(fetcher),
    listProjectsAsync: (request) => listScopedProjectsAsync(fetcher, request),
    createProjectAsync: (request) =>
      createProjectAsync(fetcher, request, request.name, request.regionId),
    deleteProjectAsync: (request) =>
      emptyAsync(fetcher, request, `/projects/${request.projectId}`, 'DELETE'),
    listBranchesAsync: (request) => listBranchesAsync(fetcher, request),
    createBranchAsync: (request) =>
      createBranchAsync(fetcher, request, request.projectId, request.name),
    deleteBranchAsync: (request) =>
      emptyAsync(
        fetcher,
        request,
        `/projects/${request.projectId}/branches/${request.branchId}`,
        'DELETE',
      ),
    listDatabasesAsync: (request) => listDatabasesAsync(fetcher, request),
    createDatabaseAsync: (request) =>
      emptyAsync(
        fetcher,
        request,
        `/projects/${request.projectId}/branches/${request.branchId}/databases`,
        'POST',
        { database: { name: request.name, owner_name: request.ownerName } },
      ),
    deleteDatabaseAsync: (request) => deleteNamedAsync(fetcher, request, 'databases'),
    listRoleNamesAsync: (request) => listRoleNamesAsync(fetcher, request),
    createRoleAsync: (request) =>
      emptyAsync(
        fetcher,
        request,
        `/projects/${request.projectId}/branches/${request.branchId}/roles`,
        'POST',
        { role: { name: request.name } },
      ),
    deleteRoleAsync: (request) => deleteNamedAsync(fetcher, request, 'roles'),
  };
}

/*** List the projects of the one organization the request addresses. */
async function listScopedProjectsAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
): ReturnType<NeonControlPlane['listProjectsAsync']> {
  const organization = await resolveNeonOrganizationAsync(fetcher, request);
  return organization.ok ? listProjectsAsync(fetcher, request, organization.value) : organization;
}

/** List every provider project page as a narrow, non-secret response. */
async function listProjectsAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  orgId: string | null,
  cursor?: string,
): Promise<
  InfraResult<readonly { readonly id: string; readonly name: string; readonly regionId: string }[]>
> {
  const query = cursor === undefined ? '' : `&cursor=${encodeURIComponent(cursor)}`;
  const scope = orgId === null ? '' : `&org_id=${encodeURIComponent(orgId)}`;
  const response = await requestAsync(
    fetcher,
    request,
    `/projects?limit=400${scope}${query}`,
    'GET',
  );
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  if (!payload.ok || !isRecord(payload.value) || !Array.isArray(payload.value.projects))
    return invalidResponse();
  const projects = payload.value.projects.flatMap((item) =>
    isProject(item) ? [{ id: item.id, name: item.name, regionId: item.region_id }] : [],
  );
  if (projects.length !== payload.value.projects.length) return invalidResponse();
  // Neon names projects it could not load in time; acting on such a list could duplicate one.
  if (hasUnavailableProjects(payload.value)) return incompleteProjectList();
  const { pagination } = payload.value;
  const next = isRecord(pagination) ? pagination.cursor : undefined;
  if (projects.length === 0 || typeof next !== 'string')
    return { ok: true, value: projects, diagnostics: [] };
  // A cursor that does not advance would leave the listing silently incomplete.
  if (next === cursor) return invalidResponse();
  const rest = await listProjectsAsync(fetcher, request, orgId, next);
  return rest.ok ? { ok: true, value: [...projects, ...rest.value], diagnostics: [] } : rest;
}

/*** Report whether Neon withheld any project; an unreadable marker counts as withheld. */
function hasUnavailableProjects(payload: Readonly<Record<string, unknown>>): boolean {
  const { unavailable_project_ids: unavailable } = payload;
  return unavailable !== undefined && !(Array.isArray(unavailable) && unavailable.length === 0);
}

/*** Return the stable failure for a project list that Neon could not fully load. */
function incompleteProjectList(): InfraResult<never> {
  return {
    ok: false,
    diagnostics: [
      {
        severity: 'error',
        code: 'neon-project-list-incomplete',
        message: 'Neon returned an incomplete project list; nothing was changed. Retry later.',
      },
    ],
  };
}

/** Create one provider project from public desired-state fields. */
async function createProjectAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  name: string,
  regionId: string,
): Promise<InfraResult<{ readonly id: string; readonly name: string; readonly regionId: string }>> {
  const organization = await resolveNeonOrganizationAsync(fetcher, request);
  if (!organization.ok) return organization;
  const response = await requestAsync(fetcher, request, '/projects', 'POST', {
    project: {
      name,
      region_id: regionId,
      ...(organization.value === null ? {} : { org_id: organization.value }),
    },
  });
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  return payload.ok && isRecord(payload.value) && isProject(payload.value.project)
    ? {
        ok: true,
        value: {
          id: payload.value.project.id,
          name: payload.value.project.name,
          regionId: payload.value.project.region_id,
        },
        diagnostics: [],
      }
    : invalidResponse();
}

/** List branches without retaining full provider metadata. */
async function listBranchesAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest & { readonly projectId: string },
): Promise<InfraResult<readonly { readonly id: string; readonly name: string }[]>> {
  const response = await requestAsync(
    fetcher,
    request,
    `/projects/${request.projectId}/branches`,
    'GET',
  );
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  if (!payload.ok || !isRecord(payload.value) || !Array.isArray(payload.value.branches))
    return invalidResponse();
  const branches = payload.value.branches.flatMap((item) =>
    isBranch(item) ? [{ id: item.id, name: item.name }] : [],
  );
  return branches.length === payload.value.branches.length
    ? { ok: true, value: branches, diagnostics: [] }
    : invalidResponse();
}

/** Create one named branch under a known project. */
async function createBranchAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  projectId: string,
  name: string,
): Promise<InfraResult<{ readonly id: string; readonly name: string }>> {
  const response = await requestAsync(fetcher, request, `/projects/${projectId}/branches`, 'POST', {
    branch: { name },
    endpoints: [{ type: 'read_write' }],
  });
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  return payload.ok && isRecord(payload.value) && isBranch(payload.value.branch)
    ? {
        ok: true,
        value: { id: payload.value.branch.id, name: payload.value.branch.name },
        diagnostics: [],
      }
    : invalidResponse();
}

/** List databases with their owning role. */
async function listDatabasesAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
): Promise<InfraResult<readonly { readonly name: string; readonly ownerName: string }[]>> {
  const values = await listBranchCollectionAsync(fetcher, request, 'databases');
  if (!values.ok) return values;
  return values.value.every(isDatabase)
    ? {
        ok: true,
        value: values.value.map((value) => ({ name: value.name, ownerName: value.owner_name })),
        diagnostics: [],
      }
    : invalidResponse();
}

/** List role names without retaining passwords or other role fields. */
async function listRoleNamesAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
): Promise<InfraResult<readonly string[]>> {
  const values = await listBranchCollectionAsync(fetcher, request, 'roles');
  if (!values.ok) return values;
  return values.value.every(isNamed)
    ? { ok: true, value: values.value.map((value) => value.name), diagnostics: [] }
    : invalidResponse();
}

/** Read one branch-scoped collection as untrusted values. */
async function listBranchCollectionAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  collection: 'databases' | 'roles',
): Promise<InfraResult<readonly unknown[]>> {
  const response = await requestAsync(
    fetcher,
    request,
    `/projects/${request.projectId}/branches/${request.branchId}/${collection}`,
    'GET',
  );
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  const values =
    payload.ok && isRecord(payload.value)
      ? new Map(Object.entries(payload.value)).get(collection)
      : undefined;
  return Array.isArray(values)
    ? { ok: true, value: values as readonly unknown[], diagnostics: [] }
    : invalidResponse();
}

/** Delete a database or role using a path-encoded stable name. */
async function deleteNamedAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest & {
    readonly projectId: string;
    readonly branchId: string;
    readonly name: string;
  },
  collection: 'databases' | 'roles',
): Promise<InfraResult<null>> {
  return emptyAsync(
    fetcher,
    request,
    `/projects/${request.projectId}/branches/${request.branchId}/${collection}/${encodeURIComponent(request.name)}`,
    'DELETE',
  );
}

/** Execute an endpoint that exposes no response body to inner policy. */
async function emptyAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  path: string,
  method: 'POST' | 'DELETE',
  body?: unknown,
): Promise<InfraResult<null>> {
  const response = await requestAsync(fetcher, request, path, method, body);
  return response.ok ? { ok: true, value: null, diagnostics: [] } : response;
}

/** Narrow provider project response fields. */
function isProject(value: unknown): value is NeonEntity & {
  readonly id: string;
  readonly name: string;
  readonly region_id: string;
} {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.region_id === 'string'
  );
}
/** Narrow provider branch response fields. */
function isBranch(
  value: unknown,
): value is NeonEntity & { readonly id: string; readonly name: string } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}
/** Narrow provider database and role response fields. */
function isNamed(value: unknown): value is { readonly name: string } {
  return isRecord(value) && typeof value.name === 'string';
}
/** Narrow provider database response fields. */
function isDatabase(
  value: unknown,
): value is { readonly name: string; readonly owner_name: string } {
  return isRecord(value) && typeof value.name === 'string' && typeof value.owner_name === 'string';
}
