import { randomUUID } from 'node:crypto';
import { ROLES } from '../../src/constants/roles.js';

const knownUsers = {
  'aditi.sharma@example.com': { id: 'a1111111-1111-1111-1111-111111111111', full_name: 'Aditi Sharma', role: ROLES.CUSTOMER, phone: '+91 98765 43210', city: 'Bengaluru' },
  'aarav.sharma@example.com': { id: 'a1111111-1111-1111-1111-111111111112', full_name: 'Aarav Sharma', role: ROLES.CUSTOMER, phone: '+91 98765 43211', city: 'Bengaluru' },
  'rohan.mehta@example.com': { id: 'a2222222-2222-2222-2222-222222222222', full_name: 'Rohan Mehta', role: ROLES.CUSTOMER, phone: '+91 98111 22334', city: 'Mumbai' },
  'priya.iyer@example.com': { id: 'a3333333-3333-3333-3333-333333333333', full_name: 'Priya Iyer', role: ROLES.CUSTOMER, phone: '+91 97222 33445', city: 'Hyderabad' },
  'vikram.collector@greenroute.example': { id: 'a4444444-4444-4444-4444-444444444444', full_name: 'Vikram M. (Collector #14)', role: ROLES.COLLECTOR, phone: '+91 96333 44556', city: 'Bengaluru' },
  'rajesh.transit@cargoexpress.example': { id: 'a5555555-5555-5555-5555-555555555555', full_name: 'Rajesh K. (Transit Fleet #28)', role: ROLES.TRANSPORTER, phone: '+91 95444 55667', city: 'Mumbai' },
  'rajesh.transporter@greenroute.example': { id: 'a5555555-5555-5555-5555-555555555556', full_name: 'Rajesh K. (Transit Fleet #28)', role: ROLES.TRANSPORTER, phone: '+91 95444 55667', city: 'Mumbai' },
  'spatel@ecotechrecyclers.example': { id: 'a6666666-6666-6666-6666-666666666666', full_name: 'Dr. S. Patel (QA Chief)', role: ROLES.RECYCLER, recycler_id: 'c1111111-1111-1111-1111-111111111111', recycler_name: 'EcoTech Recyclers Pvt Ltd (Plant #4)', phone: '+91 94555 66778', city: 'Bengaluru' },
  'auditor.cpcb@platform.example': { id: 'a7777777-7777-7777-7777-777777777777', full_name: 'Compliance Auditor Admin', role: ROLES.ADMIN, phone: '+91 93666 77889', city: 'New Delhi' },
  'auditor@ewaste-trace.org': { id: 'a8888888-8888-8888-8888-888888888888', full_name: 'Independent Compliance Auditor', role: ROLES.AUTHORITY, phone: '+91 91234 56789', city: 'New Delhi' },
  'authority@cpcb.gov.in': { id: 'a8888888-8888-8888-8888-888888888888', full_name: 'Independent Compliance Auditor', role: ROLES.AUTHORITY, phone: '+91 91234 56789', city: 'New Delhi' },
};

const registeredUsers = new Map();

export function registerTestUser(user) {
  const testUser = {
    ...user,
    id: randomUUID(),
    recycler_id: null,
    recycler_name: null,
    created_at: new Date().toISOString(),
  };
  registeredUsers.set(testUser.email, testUser);
  return testUser;
}

export function resolveTestUser(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const stored = registeredUsers.get(normalizedEmail);
  if (stored) return stored;

  const known = knownUsers[normalizedEmail];
  if (known) {
    return {
      ...known,
      email: normalizedEmail,
      phone: known.phone || null,
      city: known.city || 'Bengaluru',
      recycler_id: known.recycler_id || null,
      recycler_name: known.recycler_name || null,
      created_at: null,
    };
  }

  let role = ROLES.CUSTOMER;
  let full_name = 'Registered User';
  if (normalizedEmail.includes('collector')) {
    role = ROLES.COLLECTOR;
    full_name = 'Collection Agent';
  } else if (normalizedEmail.includes('transit') || normalizedEmail.includes('transporter')) {
    role = ROLES.TRANSPORTER;
    full_name = 'Transit Fleet Agent';
  } else if (normalizedEmail.includes('recycler')) {
    role = ROLES.RECYCLER;
    full_name = 'Recycling Facility Chief';
  } else if (normalizedEmail.includes('authority')) {
    role = ROLES.AUTHORITY;
    full_name = 'Regulatory Authority Officer';
  } else if (normalizedEmail.includes('admin') || normalizedEmail.includes('auditor')) {
    role = ROLES.ADMIN;
    full_name = 'System Administrator';
  }

  return {
    id: '00000000-0000-0000-0000-000000000001',
    full_name,
    email: normalizedEmail,
    role,
    phone: null,
    city: 'Bengaluru',
    recycler_id: role === ROLES.RECYCLER ? 'c1111111-1111-1111-1111-111111111111' : null,
    recycler_name: role === ROLES.RECYCLER ? 'EcoTech Recyclers Pvt Ltd' : null,
    created_at: null,
  };
}
