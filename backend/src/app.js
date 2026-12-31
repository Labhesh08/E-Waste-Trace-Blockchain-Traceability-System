import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import db from './db/index.js';
import authRouter from './routes/auth.routes.js';
import ewasteRouter from './routes/ewaste.routes.js';
import pickupRouter from './routes/pickup.routes.js';
import collectionRouter from './routes/collection.routes.js';
import transportRouter from './routes/transport.routes.js';
import recyclerRouter from './routes/recycler.routes.js';
import blockchainRouter from './routes/blockchain.routes.js';
import publicRouter from './routes/public.routes.js';
import authorityRouter from './routes/authority.routes.js';
import complaintRouter from './routes/complaint.routes.js';
import evidenceRouter from './routes/evidence.routes.js';
import adminRouter from './routes/admin.routes.js';
import {
  authenticateToken,
  requireRole,
  validateOrigin,
  getAllowedOrigins,
} from './middleware/auth.js';
import { ROLES } from './constants/roles.js';

const app = express();

// 0. Reverse Proxy Trust (essential for accurate client IP rate-limiting & secure cookies behind Render/Cloudflare)
function parseTrustProxySetting(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return process.env.NODE_ENV === 'production' ? 1 : false;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  if (normalized === 'true') return true;
  const num = Number.parseInt(normalized, 10);
  return Number.isFinite(num) && num >= 0 ? num : normalized;
}
app.set('trust proxy', parseTrustProxySetting(process.env.TRUST_PROXY));

// 1. Security HTTP Headers
app.use(helmet());

// 2. Strict CORS Configuration
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, server-to-server) or matching allowed origins
    if (!origin) {
      return callback(null, true);
    }
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (getAllowedOrigins().has(normalizedOrigin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS blocked: Origin not allowed'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// 3. Body Parsers with conservative payload limits
// Skip the global 100kb JSON parser on /api/evidence/upload so its route-level
// 15mb parser can handle validated PDF/image uploads (capped at 1MB in demo mode).
const defaultJsonParser = express.json({ limit: '100kb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && req.path === '/api/evidence/upload') {
    return next();
  }
  return defaultJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// 4. Cookie Parser
app.use(cookieParser());

// 5. Origin / CSRF Defense for mutating cookie requests
app.use(validateOrigin);

// ============================================================================
// SYSTEM & HEALTH ENDPOINTS
// ============================================================================

// Core Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'e-waste-journey-tracker-api',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
  });
});

// Database Health Check Endpoint
app.get('/api/health/db', async (req, res) => {
  const dbHealth = await db.checkHealth();

  if (!dbHealth.configured) {
    return res.status(503).json({
      status: 'unconfigured',
      service: 'e-waste-journey-tracker-api',
      database: {
        configured: false,
        connected: false,
        message: dbHealth.message,
      },
      timestamp: new Date().toISOString(),
    });
  }

  if (!dbHealth.connected) {
    return res.status(503).json({
      status: 'degraded',
      service: 'e-waste-journey-tracker-api',
      database: {
        configured: true,
        connected: false,
        message: dbHealth.message,
      },
      timestamp: new Date().toISOString(),
    });
  }

  return res.status(200).json({
    status: 'healthy',
    service: 'e-waste-journey-tracker-api',
    database: {
      configured: true,
      connected: true,
      latency_ms: dbHealth.latency_ms,
      server_time: dbHealth.server_time,
    },
    timestamp: new Date().toISOString(),
  });
});

// Runtime business routes must never drop into in-memory fixture branches when
// PostgreSQL is missing or unavailable. Tests opt into isolated fixtures through
// tests/setup.js; health checks, blockchain status, and logout remain available.
app.use('/api', async (req, res, next) => {
  if (process.env.NODE_ENV === 'test' ||
      req.path === '/' ||
      req.path === '/health' ||
      req.path === '/health/db' ||
      req.path === '/blockchain/status' ||
      (req.method === 'POST' && req.path === '/auth/logout')) {
    return next();
  }

  if (!db.isConfigured()) {
    return res.status(503).json({
      error: 'Service Unavailable',
      message: 'PostgreSQL is not configured. Business data is unavailable.',
    });
  }

  try {
    await db.query('SELECT 1');
    return next();
  } catch {
    return res.status(503).json({
      error: 'Service Unavailable',
      message: 'PostgreSQL is unavailable. Business data is temporarily unavailable.',
    });
  }
});

// ============================================================================
// AUTHENTICATION & ACCESS CONTROL ROUTES
// ============================================================================
app.use('/api/auth', authRouter);

// ============================================================================
// E-WASTE & CUSTOMER WORKFLOW ROUTES
// ============================================================================
app.use('/api/ewaste', ewasteRouter);
app.use('/api/pickup-requests', pickupRouter);

// ============================================================================
// COLLECTION, TRANSPORTATION & RECYCLER LOGISTICS ROUTES
// ============================================================================
app.use('/api/collection', collectionRouter);
app.use('/api/transport', transportRouter);
app.use('/api/recycler', recyclerRouter);
app.use('/api/blockchain', blockchainRouter);
app.use('/api/public', publicRouter);
app.use('/api/authority', authorityRouter);
app.use('/api/complaints', complaintRouter);
app.use('/api/evidence', evidenceRouter);
app.use('/api/admin', adminRouter);

// Protected Verification Endpoints (used for RBAC testing & authorization verification)
app.get('/api/protected/profile', authenticateToken, (req, res) => {
  res.status(200).json({
    message: 'Authenticated profile access granted.',
    user: req.user,
  });
});

app.get('/api/protected/customer-only', authenticateToken, requireRole(ROLES.CUSTOMER), (req, res) => {
  res.status(200).json({
    message: 'Customer resource accessed.',
    role: req.user.role,
  });
});

app.get('/api/protected/collector-only', authenticateToken, requireRole(ROLES.COLLECTOR, ROLES.ADMIN), (req, res) => {
  res.status(200).json({
    message: 'Collector resource accessed.',
    role: req.user.role,
  });
});

app.get('/api/protected/admin-only', authenticateToken, requireRole(ROLES.ADMIN), (req, res) => {
  res.status(200).json({
    message: 'Admin resource accessed.',
    role: req.user.role,
  });
});

// Root API Endpoint
app.get('/api', (req, res) => {
  res.status(200).json({
    message: 'Welcome to E-Waste Journey Tracker API',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      databaseHealth: '/api/health/db',
      auth: {
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        logout: 'POST /api/auth/logout',
        me: 'GET /api/auth/me',
      },
      ewaste: {
        dashboardStats: 'GET /api/ewaste/dashboard-stats',
        register: 'POST /api/ewaste',
        list: 'GET /api/ewaste',
        details: 'GET /api/ewaste/:id',
        trackPublic: 'GET /api/ewaste/track/:wasteCode',
        requestPickup: 'POST /api/ewaste/:id/pickup-requests',
      },
      collection: {
        pickups: 'GET /api/collection/pickups',
        pickupDetails: 'GET /api/collection/pickups/:id',
        assign: 'POST /api/collection/pickups/:id/assign',
        schedule: 'POST /api/collection/pickups/:id/schedule',
        confirmCollection: 'POST /api/collection/pickups/:id/confirm-collection',
        confirmReceipt: 'POST /api/collection/pickups/:id/confirm-receipt',
        stats: 'GET /api/collection/stats',
      },
      transport: {
        shipments: 'GET /api/transport/shipments',
        createShipment: 'POST /api/transport/shipments',
        shipmentDetails: 'GET /api/transport/shipments/:id',
        dispatch: 'POST /api/transport/shipments/:id/dispatch',
        deliver: 'POST /api/transport/shipments/:id/deliver',
        confirmReceipt: 'POST /api/transport/shipments/:id/confirm-receipt',
      },
      recycler: {
        dashboardStats: 'GET /api/recycler/dashboard-stats',
        items: 'GET /api/recycler/items',
        itemDetails: 'GET /api/recycler/items/:id',
        inspect: 'POST /api/recycler/items/:id/inspect',
        dismantle: 'POST /api/recycler/items/:id/dismantle',
        recoverMaterials: 'POST /api/recycler/items/:id/recover-materials',
        completeRecycling: 'POST /api/recycler/items/:id/complete-recycling',
        certificate: 'GET /api/recycler/certificates/:id',
      },
      pickupRequests: {
        mine: 'GET /api/pickup-requests/mine',
      },
    },
  });
});

// 404 Not Found Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler (Sanitizes stack traces and credentials)
app.use((err, req, res, next) => {
  console.error('API Error:', err.message);

  if (err.message && err.message.includes('CORS blocked')) {
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Cross-origin request blocked.',
    });
  }

  res.status(err.status || 500).json({
    error: err.name || 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : err.message,
  });
});

export default app;
