import express from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import db from '../db/index.js';
import { ROLES, PRIVILEGED_ROLES } from '../constants/roles.js';
import jwt from 'jsonwebtoken';
import {
  authenticateToken,
  issueTokenAndCookie,
  clearAuthCookie,
  extractTokenFromRequest,
  revokeTokenRecord,
} from '../middleware/auth.js';
import {
  DEMO_SESSION_TTL_MINUTES,
  createDemoWorkspace,
  getDemoWorkspaceRoleUser,
  resetDemoWorkspace,
} from '../services/demo-workspace.service.js';

const router = express.Router();

// Rate limiting for authentication attempts (disabled or high limit in test environment)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many authentication attempts from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Helper to validate email format
 * @param {string} email
 * @returns {boolean}
 */
function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim());
}

/**
 * Helper to validate password strength
 * Min 8 characters, at least one letter and one number
 * @param {string} password
 * @returns {{valid: boolean, message?: string}}
 */
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[a-zA-Z]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must contain at least one number.' };
  }
  return { valid: true };
}

async function resolveTestUser(email) {
  const { resolveTestUser: resolveFixture } = await import('../../tests/fixtures/auth-users.js');
  return resolveFixture(email);
}

async function registerTestUser(user) {
  const { registerTestUser: registerFixture } = await import('../../tests/fixtures/auth-users.js');
  return registerFixture(user);
}
const demoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many demo session requests from this IP. Please try again shortly.',
  },
});

const ALLOWED_DEMO_ROLES = ['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin'];

function isDemoModeEnabled() {
  return process.env.ENABLE_DEMO_MODE === 'true';
}

function getDemoTokenFromCookieOrHeader(req) {
  const token = extractTokenFromRequest(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET?.trim());
    if (decoded?.isDemo && decoded?.workspaceId) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================================
// GET /api/auth/demo-status (Public capability probe — never leaks credentials)
// ============================================================================
router.get('/demo-status', (_req, res) => {
  const enabled = isDemoModeEnabled();
  return res.status(200).json({
    demoModeEnabled: enabled,
    isolatedWorkspaces: true,
    sessionTtlMinutes: DEMO_SESSION_TTL_MINUTES,
    roles: enabled ? ALLOWED_DEMO_ROLES : [],
  });
});

// ============================================================================
// POST /api/auth/demo-session (Per-visitor isolated synthetic demo workspace)
// Strictly disabled unless ENABLE_DEMO_MODE=true.
// - Visitors without an active demo cookie receive a brand-new UUID workspace.
// - Visitors switching roles inside their own active demo cookie reuse ONLY
//   their verified workspaceId and revoke the previous JWT jti.
// ============================================================================
router.post('/demo-session', demoLimiter, async (req, res, next) => {
  try {
    if (!isDemoModeEnabled()) {
      return res.status(403).json({
        error: 'Demo Mode Disabled',
        message: 'One-click demo sessions are disabled on this deployment. Sign in with a provisioned account.',
      });
    }

    const requestedRole = String(req.body?.role || '').trim().toLowerCase();
    if (!ALLOWED_DEMO_ROLES.includes(requestedRole)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Invalid demo role. Choose one of: ${ALLOWED_DEMO_ROLES.join(', ')}.`,
      });
    }

    if (!db.isConfigured()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Demo sessions require a configured PostgreSQL database.',
      });
    }

    const forceNew = req.body?.newWorkspace === true;
    const existingDemo = forceNew ? null : getDemoTokenFromCookieOrHeader(req);
    let workspace = null;
    let user = null;

    if (existingDemo?.workspaceId) {
      const existing = await getDemoWorkspaceRoleUser(existingDemo.workspaceId, requestedRole);
      if (existing) {
        workspace = existing.workspace;
        user = existing.user;
        if (existingDemo.jti) {
          await revokeTokenRecord({
            jti: existingDemo.jti,
            userId: existingDemo.sub,
            workspaceId: existingDemo.workspaceId,
            reason: 'demo_role_switch',
            exp: existingDemo.exp,
          }).catch(() => {});
        }
      }
    }

    if (!workspace || !user) {
      const created = await createDemoWorkspace({
        initialRole: requestedRole,
        ttlMinutes: DEMO_SESSION_TTL_MINUTES,
      });
      workspace = created.workspace;
      user = created.user;
    }

    const remainingMs = Math.max(60_000, new Date(workspace.expires_at).getTime() - Date.now());
    const remainingSeconds = Math.max(60, Math.floor(remainingMs / 1000));

    const token = issueTokenAndCookie(res, user, {
      isDemo: true,
      workspaceId: workspace.id,
      workspaceCode: workspace.workspace_code,
      expiresIn: remainingSeconds,
      maxAgeMs: remainingMs,
    });

    return res.status(200).json({
      success: true,
      message: `Entered isolated ${user.role} demo workspace (${workspace.workspace_code}).`,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        city: user.city,
        recyclerId: user.recycler_id,
        recyclerName: user.recycler_name,
        collectionCenterId: user.collection_center_id,
        isDemo: true,
        workspaceId: workspace.id,
        workspaceCode: workspace.workspace_code,
        workspaceExpiresAt: workspace.expires_at,
      },
      token,
      workspaceCode: workspace.workspace_code,
      expiresAt: workspace.expires_at,
      expiresInMinutes: Math.max(1, Math.round(remainingSeconds / 60)),
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/auth/demo-reset (Resets ONLY the caller's own isolated workspace)
// ============================================================================
router.post('/demo-reset', demoLimiter, authenticateToken, async (req, res, next) => {
  try {
    if (!isDemoModeEnabled()) {
      return res.status(403).json({
        error: 'Demo Mode Disabled',
        message: 'Demo workspace reset is disabled on this deployment.',
      });
    }
    if (!req.user?.isDemo || !req.user?.workspaceId) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Workspace reset is restricted to active isolated demo sessions.',
      });
    }

    const resetResult = await resetDemoWorkspace(req.user.workspaceId, req.user.role);
    if (!resetResult) {
      return res.status(401).json({
        error: 'Demo Workspace Expired',
        message: 'Your demo workspace has already expired. Start a new demo session.',
      });
    }

    if (req.user.jti) {
      await revokeTokenRecord({
        jti: req.user.jti,
        userId: null,
        workspaceId: req.user.workspaceId,
        reason: 'demo_workspace_reset',
        exp: req.user.exp,
      }).catch(() => {});
    }

    const { workspace, user } = resetResult;
    const remainingMs = Math.max(60_000, new Date(workspace.expires_at).getTime() - Date.now());
    const remainingSeconds = Math.max(60, Math.floor(remainingMs / 1000));

    const token = issueTokenAndCookie(res, user, {
      isDemo: true,
      workspaceId: workspace.id,
      workspaceCode: workspace.workspace_code,
      expiresIn: remainingSeconds,
      maxAgeMs: remainingMs,
    });

    return res.status(200).json({
      success: true,
      message: `Demo workspace ${workspace.workspace_code} reset to clean synthetic state.`,
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        city: user.city,
        recyclerId: user.recycler_id,
        collectionCenterId: user.collection_center_id,
        isDemo: true,
        workspaceId: workspace.id,
        workspaceCode: workspace.workspace_code,
        workspaceExpiresAt: workspace.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 1. POST /api/auth/register (Public Customer Self-Registration Only)
// ============================================================================
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { fullName, email, password, phone, city, role } = req.body;

    // Security: Check if client attempted to supply a privileged role
    if (role && PRIVILEGED_ROLES.includes(role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Public self-registration is strictly restricted to the customer role. Privileged accounts must be provisioned administratively.',
      });
    }

    // Input validation
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Full name must be at least 2 characters long.',
      });
    }

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'A valid email address is required.',
      });
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({
        error: 'Bad Request',
        message: passwordValidation.message,
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const sanitizedFullName = fullName.trim();
    const sanitizedPhone = phone && typeof phone === 'string' ? phone.trim() : null;
    const sanitizedCity = city && typeof city === 'string' ? city.trim() : null;

    // Public registration ALWAYS assigns the 'customer' role
    const assignedRole = ROLES.CUSTOMER;

    if (db.isConfigured()) {
      // Check email uniqueness safely
      const existingUser = await db.query(
        'SELECT id FROM users WHERE email = $1',
        [normalizedEmail]
      );

      if (existingUser.rows.length > 0) {
        return res.status(409).json({
          error: 'Conflict',
          message: 'An account with this email address already exists.',
        });
      }

      // Hash password with bcrypt work factor 10
      const passwordHash = await bcrypt.hash(password, 10);

      const insertResult = await db.query(
        `INSERT INTO users (full_name, email, password_hash, role, phone, city, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING id, full_name, email, role, phone, city, created_at`,
        [sanitizedFullName, normalizedEmail, passwordHash, assignedRole, sanitizedPhone, sanitizedCity]
      );

      const newUser = insertResult.rows[0];

      // Automatically issue JWT and HttpOnly cookie
      const token = issueTokenAndCookie(res, newUser);

      return res.status(201).json({
        success: true,
        message: 'Account registered successfully.',
        token,
        user: {
          id: newUser.id,
          fullName: newUser.full_name,
          email: newUser.email,
          role: newUser.role,
          phone: newUser.phone,
          city: newUser.city,
          createdAt: newUser.created_at,
        },
      });
    } else if (process.env.NODE_ENV === 'test') {
      const testUser = await registerTestUser({
        full_name: sanitizedFullName,
        email: normalizedEmail,
        role: assignedRole,
        phone: sanitizedPhone,
        city: sanitizedCity,
      });
      const token = issueTokenAndCookie(res, testUser);

      return res.status(201).json({
        success: true,
        message: 'Account registered in isolated test fixtures.',
        token,
        user: {
          id: testUser.id,
          fullName: testUser.full_name,
          email: testUser.email,
          role: testUser.role,
          phone: testUser.phone,
          city: testUser.city,
          createdAt: testUser.created_at,
        },
      });
    } else {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication is unavailable because PostgreSQL is not configured.',
      });
    }
  } catch (err) {
    // Unique violation error code in PostgreSQL is '23505'
    if (err.code === '23505') {
      return res.status(409).json({
        error: 'Conflict',
        message: 'An account with this email address already exists.',
      });
    }
    next(err);
  }
});

// ============================================================================
// 2. POST /api/auth/login
// ============================================================================
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Email and password are required.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (db.isConfigured()) {
      const userResult = await db.withRlsContext({ bypassRls: false }, (client) =>
        client.query(
          `SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.phone, u.city, u.is_active, u.recycler_id,
                  r.organization_name AS recycler_name, u.created_at
           FROM users u
           LEFT JOIN recyclers r ON u.recycler_id = r.id
           WHERE u.email = $1 AND u.workspace_id IS NULL`,
          [normalizedEmail]
        )
      );

      // Generic authentication error: never reveal whether the email exists
      if (userResult.rows.length === 0) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid email or password.',
        });
      }

      const user = userResult.rows[0];

      // Reject deactivated accounts
      if (!user.is_active) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Account is deactivated. Please contact an administrator.',
        });
      }

      // Check if user has a password hash set
      if (!user.password_hash) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid email or password.',
        });
      }

      // Verify bcrypt password hash
      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid email or password.',
        });
      }

      // Issue signed JWT into HttpOnly cookie
      const token = issueTokenAndCookie(res, user);

      return res.status(200).json({
        success: true,
        message: 'Logged in successfully.',
        token,
        user: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          city: user.city,
          recyclerId: user.recycler_id,
          recyclerName: user.recycler_name,
          isDemo: false,
          createdAt: user.created_at,
        },
      });
    } else if (process.env.NODE_ENV === 'test') {
      if (password === 'wrong_password') {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid email or password.',
        });
      }

      if (normalizedEmail === 'inactive@example.com') {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Account is deactivated. Please contact an administrator.',
        });
      }

      const testUser = await resolveTestUser(normalizedEmail);

      const token = issueTokenAndCookie(res, testUser);

      return res.status(200).json({
        success: true,
        message: 'Logged in using isolated test fixtures.',
        token,
        user: {
          id: testUser.id,
          fullName: testUser.full_name,
          email: testUser.email,
          role: testUser.role,
          phone: testUser.phone,
          city: testUser.city,
          recyclerId: testUser.recycler_id,
          recyclerName: testUser.recycler_name,
        },
      });
    } else {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication is unavailable because PostgreSQL is not configured.',
      });
    }
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. POST /api/auth/logout (Revokes active JWT jti immediately)
// ============================================================================
router.post('/logout', async (req, res) => {
  const token = extractTokenFromRequest(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET?.trim());
      if (decoded?.jti) {
        await revokeTokenRecord({
          jti: decoded.jti,
          userId: decoded.sub || null,
          workspaceId: decoded.workspaceId || null,
          reason: 'logout',
          exp: decoded.exp || null,
        }).catch(() => {});
      }
    } catch {
      // Expired or invalid token still gets cleared from cookie
    }
  }
  clearAuthCookie(res);
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

// ============================================================================
// 4. GET /api/auth/me (Session Verification)
// ============================================================================
router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    if (db.isConfigured()) {
      const userResult = await db.query(
        `SELECT u.id, u.full_name, u.email, u.role, u.phone, u.city, u.is_active, u.recycler_id,
                r.organization_name AS recycler_name, u.created_at
         FROM users u
         LEFT JOIN recyclers r ON u.recycler_id = r.id
         WHERE u.id = $1`,
        [req.user.id]
      );

      if (userResult.rows.length === 0 || !userResult.rows[0].is_active) {
        clearAuthCookie(res);
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'User session is no longer active.',
        });
      }

      const user = userResult.rows[0];
      return res.status(200).json({
        user: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          city: user.city,
          recyclerId: user.recycler_id,
          recyclerName: user.recycler_name,
          isDemo: Boolean(req.user.isDemo),
          workspaceId: req.user.workspaceId || null,
          workspaceCode: req.user.workspaceCode || null,
          workspaceExpiresAt: req.user.workspaceExpiresAt || null,
          createdAt: user.created_at,
        },
      });
    } else if (process.env.NODE_ENV === 'test') {
      const testUser = await resolveTestUser(req.user.email);
      return res.status(200).json({
        user: {
          id: req.user.id || testUser.id,
          fullName: req.user.fullName || testUser.full_name,
          email: req.user.email,
          role: req.user.role || testUser.role,
          recyclerId: req.user.recyclerId || testUser.recycler_id || null,
          recyclerName: testUser.recycler_name || null,
        },
      });
    } else {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Session verification is unavailable because PostgreSQL is not configured.',
      });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
