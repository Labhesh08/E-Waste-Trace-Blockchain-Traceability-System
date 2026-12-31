import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import db from '../db/index.js';
import { ROLES } from '../constants/roles.js';
import { authenticateToken, requireRole, blockDemoAdminMutation } from '../middleware/auth.js';

const router = express.Router();

// All routes in this module require an active administrator account
router.use(authenticateToken, requireRole(ROLES.ADMIN));

const ALLOWED_ROLES = Object.values(ROLES);

// ============================================================================
// GET /api/admin/users — List, search, and filter users (never exposes password_hash)
// ============================================================================
router.get('/users', async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
    const { search = '', role = '' } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (search && String(search).trim().length > 0) {
      conditions.push(`(LOWER(u.full_name) LIKE $${idx} OR LOWER(u.email) LIKE $${idx})`);
      params.push(`%${String(search).trim().toLowerCase()}%`);
      idx++;
    }
    if (role && ALLOWED_ROLES.includes(String(role).toLowerCase())) {
      conditions.push(`u.role = $${idx++}`);
      params.push(String(role).toLowerCase());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.phone, u.city,
              u.collection_center_id, u.recycler_id, u.is_active,
              u.created_at, u.updated_at,
              cc.name AS collection_center_name,
              r.organization_name AS recycler_name
       FROM users u
       LEFT JOIN collection_centers cc ON u.collection_center_id = cc.id
       LEFT JOIN recyclers r ON u.recycler_id = r.id
       ${whereClause}
       ORDER BY u.created_at DESC
       LIMIT 100`,
      params
    );

    return res.status(200).json({ success: true, users: result.rows });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/admin/users — Provision an operational or staff account securely
// ============================================================================
router.post('/users', blockDemoAdminMutation, async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
    const {
      fullName,
      email,
      password,
      role,
      city = null,
      phone = null,
      collectionCenterId = null,
      recyclerId = null,
    } = req.body || {};

    if (!fullName || String(fullName).trim().length < 2) {
      return res.status(400).json({ error: 'Bad Request', message: 'Full name must be at least 2 characters.' });
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Bad Request', message: 'A valid email address is required.' });
    }
    const normalizedRole = String(role || '').trim().toLowerCase();
    if (!ALLOWED_ROLES.includes(normalizedRole)) {
      return res.status(400).json({ error: 'Bad Request', message: `Role must be one of: ${ALLOWED_ROLES.join(', ')}.` });
    }
    if (!password || String(password).length < 8) {
      return res.status(400).json({ error: 'Bad Request', message: 'Password must be at least 8 characters long.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    const ins = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, city, collection_center_id, recycler_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING id, full_name, email, role, phone, city, collection_center_id, recycler_id, is_active, created_at`,
      [
        String(fullName).trim(),
        normalizedEmail,
        passwordHash,
        normalizedRole,
        phone ? String(phone).trim() : null,
        city ? String(city).trim() : null,
        collectionCenterId || null,
        recyclerId || null,
      ]
    );

    return res.status(201).json({ success: true, user: ins.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Conflict', message: 'An account with this email already exists.' });
    }
    next(err);
  }
});

// ============================================================================
// PATCH /api/admin/users/:id/status — Activate/deactivate account
// Protects against deactivating the last active administrator.
// ============================================================================
router.patch('/users/:id/status', blockDemoAdminMutation, async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
    const { id } = req.params;
    const { isActive } = req.body || {};
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'Bad Request', message: 'isActive boolean is required.' });
    }

    const result = await db.withTransaction(async (client) => {
      const targetRes = await client.query(
        'SELECT id, role, is_active FROM users WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (targetRes.rows.length === 0) {
        throw { status: 404, message: 'User not found.' };
      }
      const target = targetRes.rows[0];

      if (!isActive && target.role === ROLES.ADMIN && target.is_active) {
        const countRes = await client.query(
          `SELECT COUNT(*)::int AS active_admins FROM users WHERE role = 'admin' AND is_active = true`
        );
        if ((countRes.rows[0]?.active_admins || 0) <= 1) {
          throw { status: 409, message: 'Cannot deactivate the last active administrator account.' };
        }
      }

      const upd = await client.query(
        `UPDATE users
         SET is_active = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, full_name, email, role, is_active, updated_at`,
        [isActive, id]
      );
      return upd.rows[0];
    });

    return res.status(200).json({ success: true, user: result });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.status === 404 ? 'Not Found' : 'Conflict', message: err.message });
    }
    next(err);
  }
});

// ============================================================================
// GET /api/admin/organizations — List collection centers & recyclers
// ============================================================================
router.get('/organizations', async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
    const [centersRes, recyclersRes] = await Promise.all([
      db.query('SELECT id, name, address, city, state, postal_code, is_active, created_at FROM collection_centers ORDER BY created_at DESC'),
      db.query('SELECT id, organization_name, registration_or_license_reference, address, verification_status, is_active, created_at FROM recyclers ORDER BY created_at DESC'),
    ]);
    return res.status(200).json({
      success: true,
      collectionCenters: centersRes.rows,
      recyclers: recyclersRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/admin/organizations — Create a collection center or recycling facility
// ============================================================================
router.post('/organizations', blockDemoAdminMutation, async (req, res, next) => {
  try {
    if (!db.isConfigured()) {
      return res.status(503).json({ error: 'Service Unavailable', message: 'PostgreSQL is required.' });
    }
    const { type, name, address, city, state, postalCode, reference } = req.body || {};
    if (!name || String(name).trim().length < 2 || !address || String(address).trim().length < 3) {
      return res.status(400).json({ error: 'Bad Request', message: 'name and address are required.' });
    }

    if (type === 'collection_center') {
      if (!city || !state || !postalCode) {
        return res.status(400).json({ error: 'Bad Request', message: 'city, state, and postalCode are required for collection centers.' });
      }
      const ins = await db.query(
        `INSERT INTO collection_centers (name, address, city, state, postal_code, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         RETURNING id, name, address, city, state, postal_code, is_active, created_at`,
        [String(name).trim(), String(address).trim(), String(city).trim(), String(state).trim(), String(postalCode).trim()]
      );
      return res.status(201).json({ success: true, type, organization: ins.rows[0] });
    }

    if (type === 'recycler') {
      const refCode = reference ? String(reference).trim() : `PLAT-FAC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const ins = await db.query(
        `INSERT INTO recyclers (organization_name, registration_or_license_reference, address, verification_status, is_active)
         VALUES ($1, $2, $3, 'pending', true)
         RETURNING id, organization_name, registration_or_license_reference, address, verification_status, is_active, created_at`,
        [String(name).trim(), refCode, String(address).trim()]
      );
      return res.status(201).json({ success: true, type, organization: ins.rows[0] });
    }

    return res.status(400).json({ error: 'Bad Request', message: 'type must be collection_center or recycler.' });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Conflict', message: 'An organization with that reference already exists.' });
    }
    next(err);
  }
});

export default router;
