/**
 * Centralized role dashboard routing helpers for E-WASTE TRACE
 * Primary Roles: CUSTOMER, RECYCLER, ADMIN, AUTHORITY
 */
export function getRoleDashboardPath(role) {
  switch (role) {
    case 'recycler':
      return '/dashboard/recycler';
    case 'collector':
      return '/dashboard/collector';
    case 'transporter':
      return '/dashboard/transporter';
    case 'authority':
      return '/dashboard/authority';
    case 'admin':
      return '/dashboard/admin';
    case 'customer':
    default:
      return '/dashboard/customer';
  }
}

export const ROLE_CONFIGS = {
  customer: { 
    name: 'Customer Workspace', 
    badge: 'Customer', 
    desc: 'Device registration, pickup requests, blockchain audit & disputes' 
  },
  recycler: { 
    name: 'Recycler Operations', 
    badge: 'Recycler Organization', 
    desc: 'Pickup dispatch, intake, inspection, dismantling & recovery yields' 
  },
  authority: { 
    name: 'Independent Auditor Desk', 
    badge: 'Auditor / Oversight', 
    desc: 'Grievance investigations, cryptographic proof checks & compliance reporting' 
  },
  admin: { 
    name: 'Platform Administration', 
    badge: 'Administrator', 
    desc: 'User permissions, facility approvals, blockchain health & system logs' 
  },
  // Sub-role mappings
  collector: { 
    name: 'Recycler Collection Unit', 
    badge: 'Collection Agent', 
    desc: 'Doorstep pickup & custody handoff' 
  },
  transporter: { 
    name: 'Transit Logistics Fleet', 
    badge: 'Logistics Courier', 
    desc: 'Inter-facility transfer manifests' 
  },
};
