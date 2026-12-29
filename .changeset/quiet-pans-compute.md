---
'@ankhorage/infra-neon': minor
---

Create the read-write compute together with a new managed branch, read all project list pages so an existing project is not created twice, send `owner_name` when creating a database (the configured role, otherwise the single owner already on the branch), and retry requests Neon rejects with `423 Locked`. `NeonControlPlane` replaces `listDatabaseNamesAsync` with `listDatabasesAsync` and requires `ownerName` in `createDatabaseAsync`.
