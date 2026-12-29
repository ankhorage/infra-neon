import type { InfraResult } from '@ankhorage/contracts/infra';

export interface NeonProject {
  readonly id: string;
  readonly name: string;
  readonly regionId: string;
}

interface NeonBranch {
  readonly id: string;
  readonly name: string;
}

interface NeonDatabase {
  readonly name: string;
  readonly ownerName: string;
}

/** Public Neon Auth endpoints of one branch; never contains credentials. */
export interface NeonAuth {
  readonly baseUrl: string;
  readonly jwksUrl: string;
}

export interface NeonControlPlaneRequest {
  readonly token: string;
  readonly signal?: AbortSignal;
}

export interface NeonControlPlane {
  listProjectsAsync(request: NeonControlPlaneRequest): Promise<InfraResult<readonly NeonProject[]>>;
  createProjectAsync(
    request: NeonControlPlaneRequest & { readonly name: string; readonly regionId: string },
  ): Promise<InfraResult<NeonProject>>;
  deleteProjectAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string },
  ): Promise<InfraResult<null>>;
  listBranchesAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string },
  ): Promise<InfraResult<readonly NeonBranch[]>>;
  /** Create a branch together with its read-write compute. */
  createBranchAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly name: string },
  ): Promise<InfraResult<NeonBranch>>;
  deleteBranchAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<null>>;
  listBranchEndpointTypesAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<readonly string[]>>;
  /** Add the read-write compute to a branch that has none. */
  createReadWriteEndpointAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<null>>;
  listDatabasesAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<readonly NeonDatabase[]>>;
  createDatabaseAsync(
    request: NeonControlPlaneRequest & {
      readonly projectId: string;
      readonly branchId: string;
      readonly name: string;
      readonly ownerName: string;
    },
  ): Promise<InfraResult<null>>;
  deleteDatabaseAsync(
    request: NeonControlPlaneRequest & {
      readonly projectId: string;
      readonly branchId: string;
      readonly name: string;
    },
  ): Promise<InfraResult<null>>;
  listRoleNamesAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<readonly string[]>>;
  createRoleAsync(
    request: NeonControlPlaneRequest & {
      readonly projectId: string;
      readonly branchId: string;
      readonly name: string;
    },
  ): Promise<InfraResult<null>>;
  /** Read the branch's Neon Auth endpoints; `null` when Neon Auth is not provisioned. */
  getAuthAsync(
    request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string },
  ): Promise<InfraResult<NeonAuth | null>>;
  /** Enable Managed Better Auth on one branch database. */
  enableAuthAsync(
    request: NeonControlPlaneRequest & {
      readonly projectId: string;
      readonly branchId: string;
      readonly databaseName: string;
    },
  ): Promise<InfraResult<null>>;
  deleteRoleAsync(
    request: NeonControlPlaneRequest & {
      readonly projectId: string;
      readonly branchId: string;
      readonly name: string;
    },
  ): Promise<InfraResult<null>>;
}

export interface NeonAdapterOptions {
  readonly controlPlane?: NeonControlPlane;
}
