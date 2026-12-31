> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Authentication & Role-Based Access Control (RBAC) Architecture

## Project: E-Waste Journey Tracker
**Security Standard**: Stateless JWT in Secure HttpOnly Cookies + Server-Side RBAC  
**Status**: Step 3 Complete

---

## 1. How Authentication Works

The authentication system employs a secure, cookie-based session pattern designed to eliminate XSS token theft vulnerabilities while providing seamless cross-tab state restoration:

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant API as Express API Server
    participant DB as Supabase PostgreSQL

    Note over User,API: 1. Registration & Login Flow
    User->>API: POST /api/auth/login (email, password)
    API->>DB: Query user by normalized lowercase email
    DB-->>API: Returns user row (id, password_hash, role, is_active)
    API->>API: Verify bcrypt hash & check is_active
    API->>API: Sign JWT (sub: user.id, email, role, fullName)
    API-->>User: Set HttpOnly Cookie ("ewaste_token") + JSON User Data

    Note over User,API: 2. Session Restoration & Verification
    User->>API: GET /api/auth/me (Cookie automatically sent)
    API->>API: Verify JWT signature & expiration
    API->>DB: Verify user exists and is_active = true
    API-->>User: Returns authenticated user profile

    Note over User,API: 3. Logout Flow
    User->>API: POST /api/auth/logout
    API-->>User: Clear Cookie (Max-Age=0)
```

### Key Security Properties:
1. **No Tokens in LocalStorage**: The JWT is delivered and stored inside a `SameSite=Lax` (or `Strict` in production), `HttpOnly`, `Secure` cookie named `ewaste_token`. Malicious scripts executing in browser context cannot extract authentication tokens.
2. **Server-Side Validation**: Role permissions are independently verified on the server via `requireRole(...)` middleware. Client-side state is never trusted for authorization.
3. **Normalized Emails**: Emails are trimmed and converted to lowercase on both client and server before querying or inserting (`chk_email_normalized` SQL check constraint).
4. **Bcrypt Work Factor**: Passwords are hashed using `bcryptjs` with salt round cost factor 10. Plaintext passwords or hashes are never logged or returned.
5. **Generic Error Messages**: Login failures return a generic `"Invalid email or password."` response to prevent user enumeration attacks.
6. **Origin & CSRF Defense**: Mutating state-changing requests (`POST`, `PUT`, `DELETE`) verified against the authorized frontend origin (`FRONTEND_URL`).

---

## 2. How Roles Are Assigned

The platform strictly enforces 5 distinct roles:

| Role Name | Identifier | Assignment Mechanism | Permitted Dashboards |
| :--- | :--- | :--- | :--- |
| **Customer** | `customer` | **Public Self-Registration** (`POST /api/auth/register`) or Admin Provisioning | Customer Portal (`/dashboard/customer`) |
| **Collector** | `collector` | **Administrative Provisioning Only** | Collection & Logistics Hub (`/dashboard/collection`) |
| **Transporter** | `transporter`| **Administrative Provisioning Only** | Collection & Transit Hub (`/dashboard/collection`) |
| **Recycler** | `recycler` | **Institutional / Admin Onboarding Only** | Recycler Plant (`/dashboard/recycler`) |
| **Administrator**| `admin` | **Direct Database / CLI Seeding Only** | Platform Analytics & Audit (`/dashboard/admin`) |

> 🛡️ **Anti-Privilege Escalation Rule**: The `POST /api/auth/register` endpoint ignores or rejects any client-supplied `role` parameter. All public self-registrations are deterministically created with `role = 'customer'`.

---

## 3. How to Create Privileged Accounts Securely

Because public self-registration cannot create privileged accounts, use either of the following two approved methods to provision collectors, recyclers, or admins:

### Method A: Using the Development Seed Script
Run the automated seed script to populate pre-verified test accounts:
```bash
cd backend
npm run migrate:seed
```
This provisions the following test accounts (Password: `<configured-local-test-password>`):
- **Admin**: `auditor.cpcb@platform.example`
- **Recycler Plant**: `spatel@ecotechrecyclers.example`
- **Collector**: `vikram.collector@greenroute.example`
- **Transporter**: `rajesh.transit@cargoexpress.example`
- **Customer**: `aditi.sharma@example.com`

### Method B: Direct SQL Provisioning via Supabase SQL Editor
In the Supabase SQL Editor, run:
```sql
-- 1. Generate a bcrypt hash for the user password (e.g. using Node or openssl)
-- Generate a bcrypt hash (10 rounds) locally for your configured password:
-- e.g. '$2a$10$...'

-- 2. Insert the privileged user
INSERT INTO users (full_name, email, password_hash, role, phone, city, is_active)
VALUES (
  'Chief Plant Recycler',
  'plant.manager@certified-recycler.org',
  '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', -- replace with your hash
  'recycler', -- Or 'admin', 'collector', 'transporter'
  '+91 80 1234 5678',
  'Bengaluru',
  true
);
```

---

## 4. Environment Variables Configuration

In `backend/.env`:

```bash
# Server port
PORT=5000
NODE_ENV=development

# Allowed Frontend URL for CORS and CSRF Origin checks
FRONTEND_URL=http://localhost:5188
FRONTEND_ORIGIN=http://localhost:5188

# PostgreSQL Supabase connection string
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres

# JWT Secret (generate a strong 256-bit random key)
JWT_SECRET=c8f8b0e5d12a93b4820194827dcefa490182374982734bca819238479218274a
JWT_EXPIRES_IN=7d
```

To generate a secure random 32-byte hexadecimal secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 5. Starting the Application

### 1. Start the Backend API:
```bash
cd backend
npm run dev
```
Listens on `http://localhost:5000`.

### 2. Start the Frontend Web Application:
```bash
cd frontend
npm run dev
```
Starts at `http://localhost:5188`. Open in any browser.

---

## 6. Running Automated Tests

Run the complete backend test suite:
```bash
cd backend
npm test
```

### Test Coverage Highlights:
- **`tests/auth.test.js`**: Customer registration, duplicate email rejection, role escalation prevention, password validation, login, inactive user rejection, logout cookie clearance, session verification via cookie and bearer header, expired and malformed tokens, role-based route enforcement (`403 Forbidden`), and CSRF origin validation.
- **`tests/health.test.js`**: Core health check and database probe.
- **`tests/migrations.test.js`**: Versioned migration discovery and SHA-256 checksum tracking.
- **`tests/schema_rules.test.js`**: Relational constraints, UUID keys, and foreign-key `ON DELETE RESTRICT` rules.
