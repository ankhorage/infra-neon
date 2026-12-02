---
'@ankhorage/infra-neon': minor
---

Provision optional Neon Auth (Managed Better Auth) on the managed Neon branch database when `auth.provider` is `neon`, idempotently, and publish its public base and JWKS URLs as outputs (`NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`).
