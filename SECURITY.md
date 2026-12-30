# Security notes

Updated: 2026-12-28

This is a current implementation and gap summary, not a deployment certification.

## Controls present in source

- JWT startup fails when a missing, short, or known placeholder secret is configured.
- Normal protected requests verify the token and reload the active user and role from PostgreSQL.
- Passwords use bcrypt hashing in the authentication route.
- Role middleware protects route groups. Some resource and organization ownership checks exist, but the full endpoint-by-endpoint audit is incomplete.
- Express applies Helmet, CORS/origin validation, request body limits, cookie parsing, rate limits on selected routes, and centralized error handling.
- Remote PostgreSQL TLS now validates the server certificate. Local loopback URLs are treated separately.
- Blockchain writes require an explicitly configured private key; deployment address and RPC chain ID are checked.
- Public tracking routes use field projections intended to avoid exposing personal data.

## Gaps and limits

- Route modules still contain fixture fallbacks. The API gate blocks requests when the database is missing or unavailable at request entry, but a complete audit of every route and mid-request database failure remains open.
- Organization membership and resource authorization have not been proved consistently across all endpoints.
- Cookie/session configuration needs a production deployment review, including TLS, trusted origins, secret rotation, and revocation behavior.
- File evidence storage and upload scanning/access controls are incomplete.
- PostgreSQL RLS migration policies exist, but their effective use with the application's connection role has not been established.
- No external penetration test or browser security review has been performed.

## Environment handling

Environment templates leave JWT and blockchain write secrets blank. Existing local `.env` files were not opened during this work. Do not commit them, paste their contents into tickets, or use a funded key for local testing. Rotate a credential if it was previously exposed outside the private workspace.

## Incident and operation guidance

Use a separate database and disposable local wallet for development. Keep database backups before migrations. Review API and dependency changes before exposing the service to a network. The project is not ready to handle real personal or operational data in production.
