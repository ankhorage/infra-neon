# @ankhorage/infra-neon

## 0.4.0

### Minor Changes

- c080284: Abort with `neon-project-list-incomplete` when Neon cannot load every project, and address project
  listing and creation to the correct organization: `NEON_ORG_ID` from the credential bundle, the
  organization of an organization API key, or the only organization of a personal API key.

## 0.3.0

### Minor Changes

- 13c625c: Create the read-write compute together with a new managed branch, read all project list pages so an existing project is not created twice, send `owner_name` when creating a database (the configured role, otherwise the single owner already on the branch), and retry requests Neon rejects with `423 Locked`. `NeonControlPlane` replaces `listDatabaseNamesAsync` with `listDatabasesAsync` and requires `ownerName` in `createDatabaseAsync`.

## 0.2.0

### Minor Changes

- d6f2841: Provision optional Neon Auth (Managed Better Auth) on the managed Neon branch database when `auth.provider` is `neon`, idempotently, and publish its public base and JWKS URLs as outputs (`NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`).

## 0.1.0

### Minor Changes

- 9e5f5d8: Implement the canonical Neon database infrastructure adapter.

### Patch Changes

- 8acdfc7: update packages
- f1d8036: initial project setup

## 0.0.0

Initial unpublished package state.
