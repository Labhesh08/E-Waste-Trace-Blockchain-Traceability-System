import { ROLES } from '../constants/roles.js';

/**
 * Canonical e-waste lifecycle states, including exception/recovery states.
 */
export const LIFECYCLE_STATES = Object.freeze({
  REGISTERED: 'registered',
  PICKUP_REQUESTED: 'pickup_requested',
  ASSIGNED: 'assigned',
  COLLECTED: 'collected',
  RECEIVED_AT_COLLECTION_CENTER: 'received_at_collection_center',
  IN_TRANSIT: 'in_transit',
  DELIVERED_TO_RECYCLER: 'delivered_to_recycler',
  RECEIVED_BY_RECYCLER: 'received_by_recycler',
  INSPECTED: 'inspected',
  DISMANTLED: 'dismantled',
  MATERIALS_RECOVERED: 'materials_recovered',
  RECYCLED: 'recycled',
  // Exception & recovery states
  PICKUP_CANCELLED: 'pickup_cancelled',
  COLLECTION_FAILED: 'collection_failed',
  DELIVERY_REJECTED: 'delivery_rejected',
  DISPUTED: 'disputed',
  CERTIFICATE_REVOKED: 'certificate_revoked',
});

/**
 * Allowed lifecycle transitions and authorized actor roles.
 * Administrators cannot silently rewrite historical custody events; they may
 * intervene for operational recovery or dispute resolution only where listed.
 */
export const TRANSITION_RULES = Object.freeze({
  [LIFECYCLE_STATES.REGISTERED]: [
    { to: LIFECYCLE_STATES.PICKUP_REQUESTED, roles: [ROLES.CUSTOMER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.CUSTOMER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.PICKUP_REQUESTED]: [
    { to: LIFECYCLE_STATES.ASSIGNED, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.COLLECTED, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.PICKUP_CANCELLED, roles: [ROLES.CUSTOMER, ROLES.COLLECTOR, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.COLLECTION_FAILED, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.CUSTOMER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.ASSIGNED]: [
    { to: LIFECYCLE_STATES.COLLECTED, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.PICKUP_CANCELLED, roles: [ROLES.CUSTOMER, ROLES.COLLECTOR, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.COLLECTION_FAILED, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.PICKUP_CANCELLED]: [
    { to: LIFECYCLE_STATES.PICKUP_REQUESTED, roles: [ROLES.CUSTOMER, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.COLLECTION_FAILED]: [
    { to: LIFECYCLE_STATES.PICKUP_REQUESTED, roles: [ROLES.CUSTOMER, ROLES.COLLECTOR, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.PICKUP_CANCELLED, roles: [ROLES.CUSTOMER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.CUSTOMER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.COLLECTED]: [
    { to: LIFECYCLE_STATES.RECEIVED_AT_COLLECTION_CENTER, roles: [ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.IN_TRANSIT, roles: [ROLES.TRANSPORTER, ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.CUSTOMER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.RECEIVED_AT_COLLECTION_CENTER]: [
    { to: LIFECYCLE_STATES.IN_TRANSIT, roles: [ROLES.TRANSPORTER, ROLES.COLLECTOR, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.IN_TRANSIT]: [
    { to: LIFECYCLE_STATES.DELIVERED_TO_RECYCLER, roles: [ROLES.TRANSPORTER, ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DELIVERY_REJECTED, roles: [ROLES.RECYCLER, ROLES.TRANSPORTER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.DELIVERY_REJECTED]: [
    { to: LIFECYCLE_STATES.IN_TRANSIT, roles: [ROLES.TRANSPORTER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.RECEIVED_AT_COLLECTION_CENTER, roles: [ROLES.COLLECTOR, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.RECYCLER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.DELIVERED_TO_RECYCLER]: [
    { to: LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DELIVERY_REJECTED, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.RECEIVED_BY_RECYCLER]: [
    { to: LIFECYCLE_STATES.INSPECTED, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.RECYCLER, ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.INSPECTED]: [
    { to: LIFECYCLE_STATES.DISMANTLED, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.DISPUTED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.DISMANTLED]: [
    { to: LIFECYCLE_STATES.MATERIALS_RECOVERED, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.MATERIALS_RECOVERED]: [
    { to: LIFECYCLE_STATES.RECYCLED, roles: [ROLES.RECYCLER, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.RECYCLED]: [
    { to: LIFECYCLE_STATES.CERTIFICATE_REVOKED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.DISPUTED]: [
    { to: LIFECYCLE_STATES.RECEIVED_BY_RECYCLER, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.PICKUP_REQUESTED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.PICKUP_CANCELLED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
    { to: LIFECYCLE_STATES.CERTIFICATE_REVOKED, roles: [ROLES.AUTHORITY, ROLES.ADMIN] },
  ],
  [LIFECYCLE_STATES.CERTIFICATE_REVOKED]: [],
});

/**
 * Validates whether `actorRole` may transition an item from `fromState` to `toState`.
 * @returns {{ allowed: boolean, reason?: string }}
 */
export function validateTransition(fromState, toState, actorRole) {
  const normalizedFrom = String(fromState || '').trim().toLowerCase();
  const normalizedTo = String(toState || '').trim().toLowerCase();
  const normalizedRole = String(actorRole || '').trim().toLowerCase();

  const rules = TRANSITION_RULES[normalizedFrom];
  if (!rules) {
    return { allowed: false, reason: `Unknown source lifecycle state: ${normalizedFrom}` };
  }

  const rule = rules.find((r) => r.to === normalizedTo);
  if (!rule) {
    return { allowed: false, reason: `Invalid lifecycle transition from ${normalizedFrom} to ${normalizedTo}` };
  }

  if (!rule.roles.includes(normalizedRole)) {
    return { allowed: false, reason: `Role '${normalizedRole}' is not authorized for ${normalizedFrom} -> ${normalizedTo}` };
  }

  return { allowed: true };
}

/**
 * Returns contextual next actions available to `actorRole` from `currentState`.
 */
export function getAvailableActions(currentState, actorRole) {
  const normalizedState = String(currentState || '').trim().toLowerCase();
  const normalizedRole = String(actorRole || '').trim().toLowerCase();
  const rules = TRANSITION_RULES[normalizedState] || [];
  return rules.filter((r) => r.roles.includes(normalizedRole)).map((r) => r.to);
}

export default {
  LIFECYCLE_STATES,
  TRANSITION_RULES,
  validateTransition,
  getAvailableActions,
};
