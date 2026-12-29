---
'@ankhorage/infra-neon': minor
---

Create the read-write compute for a managed branch, send `owner_name` when creating a database (the configured role, otherwise the single owner already on the branch), and retry requests Neon rejects with `423 Locked`. `NeonControlPlane` replaces `listDatabaseNamesAsync` with `listDatabasesAsync`, requires `ownerName` in `createDatabaseAsync`, and adds `listBranchEndpointTypesAsync` and `createReadWriteEndpointAsync`.
