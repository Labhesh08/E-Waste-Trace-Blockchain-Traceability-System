# API overview

Updated: 2026-12-28

The Express API is mounted at `/api`. The table below describes route groups present in source; it is not an OpenAPI contract and does not mean every route has been verified against PostgreSQL.

| Prefix | Purpose | Representative operations |
|---|---|---|
| `/api/auth` | Account session | register, login, logout, current user |
| `/api/ewaste` | Device passport | register/list devices, item details, QR/token operations, tracking and proof lookups |
| `/api/pickup-requests` | Pickup requests | user and staff pickup request views |
| `/api/collection` | Collection operations | list/assign pickups, scheduling, collection and receipt milestones |
| `/api/transport` | Transport operations | shipments, dispatch, delivery and receipt |
| `/api/recycler` | Recycler operations | intake, inspection, dismantling, recovery, completion and certificate records |
| `/api/authority` | Authority workflows | dashboard counts, alerts, cases, identifier access logs and observations |
| `/api/complaints` | Complaints | submit, view, request evidence, respond and resolve |
| `/api/blockchain` | Chain operations | status, event proof details, authorized proof submission |
| `/api/public` | Public verification | tracking, verification and certificate lookup |

The former `/api/authority/simulate-external-activity` route was removed because it generated fictional telecom observations.

## Common behavior

- JSON request/response bodies are used. Request bodies have an Express size limit.
- Authentication uses a JWT cookie or bearer token depending on client flow.
- Role checks are enforced in backend route middleware.
- Public tracking is intended to use a restricted projection of device data.
- A normal API request receives `503` if PostgreSQL is not configured or cannot answer the request-entry availability check.
- Health and blockchain status endpoints can still respond while PostgreSQL is unavailable.

## Verification status

The backend suite currently uses test fixtures and an unreachable RPC endpoint. It validates input/response logic and several authorization cases but does not verify SQL persistence, all organization boundaries, or an actual chain write.

For exact route declarations, see `backend/src/routes/` and the endpoint index returned by `GET /api`. There is no generated OpenAPI specification yet.
