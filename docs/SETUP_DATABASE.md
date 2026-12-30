> **Legacy note (2026-12-28):** This document was written against an earlier project state and may overstate implemented behavior. Use the current [README](../README.md), [project audit](../PROJECT_AUDIT.md), [implementation progress](../IMPLEMENTATION_PROGRESS.md), and the current root-level architecture/security/API notes as the source of truth.

# Supabase PostgreSQL Setup & Migration Guide

This guide provides step-by-step instructions to configure **Supabase PostgreSQL** for the **E-Waste Journey Tracker** backend and apply database migrations.

---

## 1. Create a Supabase Project

1. Navigate to [Supabase](https://supabase.com/) and sign in.
2. Click **New Project**.
3. Fill in the project details:
   - **Name**: `ewaste-journey-tracker` (or your preferred name)
   - **Database Password**: Choose a strong password and **save it in your password manager**.
   - **Region**: Choose the region closest to you (e.g. `ap-south-1` for Mumbai / India, or your nearest cloud region).
4. Click **Create new project** and wait ~2 minutes for PostgreSQL to provision.

---

## 2. Obtain Your PostgreSQL Connection String

1. In your Supabase project dashboard, open the left navigation and click **Project Settings** (gear icon at the bottom).
2. Click **Database**.
3. Scroll down to the **Connection string** section.
4. Under the **URI** tab, choose your connection mode:
   - **Transaction Pooler (Port 6543)** *(Recommended)*:
     ```text
     postgresql://postgres.[YOUR-PROJECT-REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
     ```
   - **Session Pooler or Direct Connection (Port 5432)**:
     ```text
     postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
     ```
5. Copy the connection URI and replace `[YOUR-PASSWORD]` with the actual database password you created in Step 1.

> **Tip for Passwords with Special Characters**: If your database password contains special characters (like `@`, `#`, `$`, `%`, `&`, etc.), URL-encode them (e.g., `#` becomes `%23`, `@` becomes `%40`) so PostgreSQL connection string parsers do not fail.

---

## 3. Configure Local Environment

In your project root, navigate to the `backend/` folder and create or update your `.env` file:

```bash
# In backend/.env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5188
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
```

---

## 4. Run Migrations

You can apply the database schema using either **Option A (Automated CLI Migration)** or **Option B (Supabase Web SQL Editor)**.

### Option A: Automated CLI Migration (Recommended)

From the `backend/` directory:

1. **Test dry run** (validates migration files without altering the database):
   ```bash
   npm run migrate:dry
   ```

2. **Apply migrations**:
   ```bash
   npm run migrate
   ```
   This will execute the versioned SQL scripts in order:
   - `001_initial_schema.sql` (Tables, UUID extensions, auto-updating timestamp triggers)
   - `002_indexes_and_constraints.sql` (Performance and partial uniqueness indexes)
   - `003_row_level_security.sql` (Supabase RLS policies for defense-in-depth)

3. **(Optional) Seed fictional development demo data**:
   ```bash
   npm run migrate:seed
   ```
   > ⚠️ **Warning**: Never seed demo data into production! The seed script inserts fictional ThinkPad and iPhone demo journeys for local UI testing.

---

### Option B: Supabase Web SQL Editor (Manual Alternative)

If you prefer applying the schema directly through the Supabase web dashboard:

1. In your Supabase dashboard, click **SQL Editor** in the left navigation.
2. Click **New Query**.
3. Open the consolidated [`database/schema.sql`](file:///c:/Users/labhe/OneDrive/Desktop/Blockchain%20Cp/database/schema.sql) file in your IDE.
4. Copy the entire file contents and paste them into the Supabase SQL Editor.
5. Click **Run** (green button).
6. Verify that 9 tables appear in your **Table Editor**:
   - `users`
   - `collection_centers`
   - `recyclers`
   - `ewaste_items`
   - `pickup_requests`
   - `journey_events`
   - `material_recoveries`
   - `recycling_certificates`
   - `blockchain_transactions`
   - `schema_migrations`
7. If you want sample data, create another query, paste the contents of [`database/seed.sql`](file:///c:/Users/labhe/OneDrive/Desktop/Blockchain%20Cp/database/seed.sql), and click **Run**.

---

## 5. Verify Database Connectivity

Start the Express backend API:

```bash
cd backend
npm run dev
```

Test the database health check endpoint using your browser, curl, or Postman:

```bash
curl http://localhost:5000/api/health/db
```

### Expected Response When Connected:
```json
{
  "status": "healthy",
  "service": "e-waste-journey-tracker-api",
  "database": {
    "configured": true,
    "connected": true,
    "latency_ms": 14,
    "server_time": "2026-10-25T12:05:00.123Z"
  },
  "timestamp": "2026-10-25T12:05:00.125Z"
}
```

### Expected Response If DATABASE_URL Is Missing:
```json
{
  "status": "unconfigured",
  "service": "e-waste-journey-tracker-api",
  "database": {
    "configured": false,
    "connected": false,
    "message": "DATABASE_URL environment variable is not configured"
  },
  "timestamp": "2026-10-25T12:05:00.125Z"
}
```

---

## 6. Troubleshooting

- **`connect ETIMEDOUT` or `ENOTFOUND`**: Check your network connection and verify that your Supabase project is active (not paused).
- **`password authentication failed`**: Verify your database password in `backend/.env`. If you forgot your password, reset it in Supabase under **Project Settings -> Database -> Database Password**.
- **SSL error (`self-signed certificate in certificate chain`)**: Our connection pool in `backend/src/db/index.js` automatically enables `{ ssl: { rejectUnauthorized: false } }` for cloud providers like Supabase.
- **Port 5432 vs 6543**: If you are behind a corporate firewall or VPN that blocks port 5432, use Supabase's Transaction Pooler port **6543**.
