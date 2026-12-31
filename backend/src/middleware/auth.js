import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { ALL_ROLES } from '../constants/roles.js';
import db from '../db/index.js';

dotenv.config();

export const COOKIE_NAME = 'ewaste_token';

const JWT_SECRET = process.env.JWT_SECRET?.trim();
if (!JWT_SECRET || JWT_SECRET.length < 32 || /insecure|change_in_production|^your_/i.test(JWT_SECRET)) {
  throw new Error('JWT_SECRET must be configured with at least 32 non-placeholder characters before the API can start.');
}

/**
 * Returns conservative cookie options for JWT session management.
 * Supports optional cross-site staging override only when explicitly configured over HTTPS.
 * @returns {import('express').CookieOptions}
 */
export function getCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  const sameSiteOverride = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
  const sameSite = ['strict', 'lax', 'none'].includes(sameSiteOverride)
    ? sameSiteOverride
    : (isProduction ? 'strict' : 'lax');

  return {
    httpOnly: true,
    secure: isProduction || sameSite === 'none',
    sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

/**
 * Issues a signed JWT with a unique `jti` (supports instant revocation) and sets the HttpOnly cookie.
 */
export function issueTokenAndCookie(
  res,
  user,
  { isDemo = false, workspaceId = null, workspaceCode = null, expiresIn = null, maxAgeMs = null } = {}
) {
  const jti = crypto.randomUUID();
  const effectiveWorkspaceId = workspaceId || user.workspace_id || user.workspaceId || null;
  const payload = {
    jti,
    sub: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name || user.fullName,
    recyclerId: user.recycler_id || user.recyclerId || null,
    ...(isDemo ? { isDemo: true } : {}),
    ...(effectiveWorkspaceId ? { workspaceId: effectiveWorkspaceId } : {}),
    ...(workspaceCode ? { workspaceCode } : {}),
  };

  const resolvedExpiresIn = expiresIn || (isDemo ? '30m' : process.env.JWT_EXPIRES_IN || '7d');
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: resolvedExpiresIn });

  const cookieOpts = getCookieOptions();
  if (typeof maxAgeMs === 'number' && maxAgeMs > 0) {
    cookieOpts.maxAge = maxAgeMs;
  } else if (isDemo) {
    cookieOpts.maxAge = 30 * 60 * 1000;
  }

  res.cookie(COOKIE_NAME, token, cookieOpts);
  return token;
}

/**
 * Clears the authentication cookie on logout.
 */
export function clearAuthCookie(res) {
  const options = { ...getCookieOptions() };
  delete options.maxAge;
  res.clearCookie(COOKIE_NAME, options);
}

/**
 * Extracts raw JWT string from HttpOnly cookie or Bearer Authorization header.
 */
export function extractTokenFromRequest(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return req.headers.authorization.slice(7).trim();
  }
  return null;
}

/**
 * Persists a revoked JWT `jti` into PostgreSQL so logout / role-switch immediately
 * invalidates even copied Bearer tokens.
 */
export async function revokeTokenRecord({ jti, userId = null, workspaceId = null, reason = 'logout', exp = null }) {
  if (!jti || !db.isConfigured() || process.env.NODE_ENV === 'test') {
    return false;
  }
  const expiresAt = exp
    ? new Date(exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.withRlsContext({ bypassRls: true }, async (client) => {
    await client.query(
      `INSERT INTO revoked_tokens (jti, user_id, workspace_id, reason, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (jti) DO NOTHING`,
      [jti, userId || null, workspaceId || null, reason, expiresAt]
    );
  });
  return true;
}

/**
 * Authentication middleware: verifies JWT signature, expiry, revocation status,
 * active demo workspace expiry, and active user record — then binds the request
 * inside an AsyncLocalStorage PostgreSQL RLS context so every downstream DB query
 * is strictly tenant-isolated at the database layer.
 */
export function authenticateToken(req, res, next) {
  const token = extractTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required. Please sign in to continue.',
    });
  }

  jwt.verify(token, JWT_SECRET, async (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Your session has expired. Please sign in again.',
        });
      }
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or malformed authentication token.',
      });
    }

    if (!decoded || !decoded.sub || !decoded.role || !ALL_ROLES.includes(decoded.role)) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid authentication claims.',
      });
    }

    if (process.env.NODE_ENV === 'test') {
      req.user = {
        id: decoded.sub,
        email: decoded.email,
        role: decoded.role,
        fullName: decoded.fullName,
        recyclerId: decoded.recyclerId || null,
        isDemo: Boolean(decoded.isDemo),
        workspaceId: decoded.workspaceId || null,
        workspaceCode: decoded.workspaceCode || null,
        jti: decoded.jti || null,
        exp: decoded.exp || null,
      };
      return next();
    }

    if (!db.isConfigured()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication cannot be verified because PostgreSQL is not configured.',
      });
    }

    try {
      const checkResult = await db.withRlsContext({ bypassRls: true }, async (client) => {
        // 1. Reject revoked JWTs immediately
        if (decoded.jti) {
          const revRes = await client.query(
            `SELECT 1 FROM revoked_tokens WHERE jti = $1 LIMIT 1`,
            [decoded.jti]
          );
          if (revRes.rows.length > 0) {
            return { errorStatus: 401, error: 'Token Revoked', message: 'This session has been revoked. Please sign in again.' };
          }
        }

        // 2. Reject expired / purged demo workspaces
        let demoWorkspace = null;
        if (decoded.isDemo) {
          if (!decoded.workspaceId) {
            return { errorStatus: 401, error: 'Invalid Demo Session', message: 'Demo workspace identity missing. Start a fresh demo session.' };
          }
          const wsRes = await client.query(
            `SELECT id, workspace_code, status, expires_at
             FROM demo_workspaces
             WHERE id = $1
             LIMIT 1`,
            [decoded.workspaceId]
          );
          if (wsRes.rows.length === 0 || wsRes.rows[0].status !== 'active' || new Date(wsRes.rows[0].expires_at) <= new Date()) {
            return { errorStatus: 401, error: 'Demo Workspace Expired', message: 'Your 30-minute isolated demo workspace has expired. Launch a new demo session to continue.' };
          }
          demoWorkspace = wsRes.rows[0];
        }

        // 3. Verify active user matches both id and workspace isolation claim
        const userRes = await client.query(
          `SELECT u.id, u.email, u.full_name, u.role, u.recycler_id, u.collection_center_id,
                  u.is_active, u.workspace_id, r.organization_name AS recycler_name
           FROM users u
           LEFT JOIN recyclers r ON r.id = u.recycler_id
           WHERE u.id = $1`,
          [decoded.sub]
        );
        const user = userRes.rows[0];
        const expectedWs = decoded.workspaceId || null;
        if (!user || !user.is_active || !ALL_ROLES.includes(user.role) || (user.workspace_id || null) !== expectedWs) {
          return { errorStatus: 401, error: 'Unauthorized', message: 'User session is no longer active.' };
        }

        return { user, demoWorkspace };
      });

      if (checkResult.errorStatus) {
        return res.status(checkResult.errorStatus).json({
          error: checkResult.error,
          message: checkResult.message,
        });
      }

      const { user, demoWorkspace } = checkResult;
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        fullName: user.full_name,
        recyclerId: user.recycler_id || null,
        collectionCenterId: user.collection_center_id || null,
        recyclerName: user.recycler_name || null,
        isDemo: Boolean(decoded.isDemo),
        workspaceId: user.workspace_id || null,
        workspaceCode: demoWorkspace?.workspace_code || decoded.workspaceCode || null,
        workspaceExpiresAt: demoWorkspace?.expires_at || null,
        jti: decoded.jti || null,
        exp: decoded.exp || null,
      };

      // Bind every downstream query in this HTTP request to PostgreSQL FORCE RLS!
      return db.runWithRlsContext(
        {
          userId: req.user.id,
          role: req.user.role,
          workspaceId: req.user.workspaceId,
          bypassRls: false,
        },
        () => next()
      );
    } catch {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication could not be verified because PostgreSQL is unavailable.',
      });
    }
  });
}

/**
 * Blocks administrative and destructive system-wide mutations inside demo sessions.
 */
export function blockDemoAdminMutation(req, res, next) {
  if (req.user?.isDemo) {
    return res.status(403).json({
      error: 'Demo Mode Read-Only',
      message: 'This administrative mutation is disabled in demo mode to protect system-wide records.',
    });
  }
  return next();
}

/**
 * Role-Based Access Control (RBAC) middleware factory.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access denied. Role '${req.user.role}' lacks permission to access this resource.`,
      });
    }

    next();
  };
}

/**
 * Returns a Set of allowed frontend origin URLs for CORS and CSRF defense.
 */
export function getAllowedOrigins() {
  const rawOrigins = [
    process.env.FRONTEND_URL,
    process.env.FRONTEND_ORIGIN,
    process.env.CORS_ORIGIN,
    'http://localhost:5188',
    'http://127.0.0.1:5188',
  ]
    .filter(Boolean)
    .flatMap((entry) => entry.split(',').map((o) => o.trim().replace(/\/+$/, '')));

  return new Set(rawOrigins);
}

/**
 * Strict Origin / CSRF validation middleware for cookie-authenticated state-changing requests.
 */
export function validateOrigin(req, res, next) {
  const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!mutatingMethods.includes(req.method)) {
    return next();
  }

  const hasCookie = Boolean(req.cookies && req.cookies[COOKIE_NAME]);
  if (!hasCookie) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowedOrigins = getAllowedOrigins();

  if (origin) {
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (!allowedOrigins.has(normalizedOrigin)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Cross-origin request blocked by CSRF protection policy.',
      });
    }
  } else if (referer) {
    try {
      const refererOrigin = new URL(referer).origin.replace(/\/+$/, '');
      if (!allowedOrigins.has(refererOrigin)) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Cross-origin referer blocked by CSRF protection policy.',
        });
      }
    } catch {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid referer header.',
      });
    }
  }

  next();
}
