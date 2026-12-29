# Public API

## createFetchNeonControlPlane

Kind: `function`
Module: `src/features/neon/adapters/outbound/createFetchNeonControlPlane.ts`
Source: `src/features/neon/adapters/outbound/createFetchNeonControlPlane.ts:20:1`

### Signatures

- `(fetcher?: FetchLike) => NeonControlPlane`
  - fetcher: `FetchLike` (optional)
  - returns: `NeonControlPlane`

## createInfraAdapter

Kind: `function`
Module: `src/features/neon/composition/createInfraAdapter.ts`
Source: `src/features/neon/composition/createInfraAdapter.ts:26:1`

### Signatures

- `(options?: NeonAdapterOptions) => InfraServiceAdapter`
  - options: `NeonAdapterOptions` (optional)
  - returns: `InfraServiceAdapter`

## infraAdapterDescriptor

Kind: `value`
Module: `src/constants/infra.ts`
Source: `src/constants/infra.ts:4:14`

## NeonAdapterOptions

Kind: `type`
Module: `src/types/neon.ts`
Source: `src/types/neon.ts:97:1`

### Members

| Name         | Kind     | Type                            | Required | Description |
| ------------ | -------- | ------------------------------- | -------- | ----------- |
| controlPlane | property | `NeonControlPlane \| undefined` | no       |             |

## NeonAuth

Kind: `type`
Module: `src/types/neon.ts`
Source: `src/types/neon.ts:20:1`

### Members

| Name    | Kind     | Type     | Required | Description |
| ------- | -------- | -------- | -------- | ----------- |
| baseUrl | property | `string` | yes      |             |
| jwksUrl | property | `string` | yes      |             |

## NeonControlPlane

Kind: `type`
Module: `src/types/neon.ts`
Source: `src/types/neon.ts:30:1`

### Members

| Name                | Kind   | Type                                                                                                                                                                               | Required | Description |
| ------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| createBranchAsync   | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly name: string; }) => Promise<InfraResult<NeonBranch>>`                                                  | yes      |             |
| createDatabaseAsync | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; readonly name: string; readonly ownerName: string; }) => Promise<InfraResult<null>>` | yes      |             |
| createProjectAsync  | method | `(request: NeonControlPlaneRequest & { readonly name: string; readonly regionId: string; }) => Promise<InfraResult<NeonProject>>`                                                  | yes      |             |
| createRoleAsync     | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; readonly name: string; }) => Promise<InfraResult<null>>`                             | yes      |             |
| deleteBranchAsync   | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; }) => Promise<InfraResult<null>>`                                                    | yes      |             |
| deleteDatabaseAsync | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; readonly name: string; }) => Promise<InfraResult<null>>`                             | yes      |             |
| deleteProjectAsync  | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; }) => Promise<InfraResult<null>>`                                                                               | yes      |             |
| deleteRoleAsync     | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; readonly name: string; }) => Promise<InfraResult<null>>`                             | yes      |             |
| enableAuthAsync     | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; readonly databaseName: string; }) => Promise<InfraResult<null>>`                     | yes      |             |
| getAuthAsync        | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; }) => Promise<InfraResult<NeonAuth \| null>>`                                        | yes      |             |
| listBranchesAsync   | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; }) => Promise<InfraResult<readonly NeonBranch[]>>`                                                              | yes      |             |
| listDatabasesAsync  | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; }) => Promise<InfraResult<readonly NeonDatabase[]>>`                                 | yes      |             |
| listProjectsAsync   | method | `(request: NeonControlPlaneRequest) => Promise<InfraResult<readonly NeonProject[]>>`                                                                                               | yes      |             |
| listRoleNamesAsync  | method | `(request: NeonControlPlaneRequest & { readonly projectId: string; readonly branchId: string; }) => Promise<InfraResult<readonly string[]>>`                                       | yes      |             |

## NeonControlPlaneRequest

Kind: `type`
Module: `src/types/neon.ts`
Source: `src/types/neon.ts:25:1`

### Members

| Name   | Kind     | Type                       | Required | Description |
| ------ | -------- | -------------------------- | -------- | ----------- |
| signal | property | `AbortSignal \| undefined` | no       |             |
| token  | property | `string`                   | yes      |             |
