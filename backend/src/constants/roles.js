/**
 * Centralized Role and Permission Definitions for E-WASTE TRACE
 * Primary User Roles: CUSTOMER, RECYCLER, ADMIN, AUTHORITY
 */
export const ROLES = {
  CUSTOMER: 'customer',
  RECYCLER: 'recycler',
  ADMIN: 'admin',
  AUTHORITY: 'authority',
  // Internal organization sub-roles supported within Recycler facilities
  COLLECTOR: 'collector',
  TRANSPORTER: 'transporter',
};

export const PRIMARY_ROLES = Object.freeze([
  ROLES.CUSTOMER,
  ROLES.RECYCLER,
  ROLES.ADMIN,
  ROLES.AUTHORITY,
]);

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

/**
 * Roles that are strictly disallowed from public self-registration.
 * Only CUSTOMER accounts can self-register.
 * Recyclers, Administrators, and Independent Authorities are provisioned by Admin.
 */
export const PRIVILEGED_ROLES = Object.freeze([
  ROLES.RECYCLER,
  ROLES.ADMIN,
  ROLES.AUTHORITY,
  ROLES.COLLECTOR,
  ROLES.TRANSPORTER,
]);

/**
 * Lifecycle State Machine Definition (9 Stages)
 */
export const LIFECYCLE_STAGES = Object.freeze({
  REGISTERED: 'registered',                      // Stage 1
  DISPOSAL_REQUESTED: 'pickup_requested',        // Stage 2
  PICKUP_ACCEPTED: 'pickup_accepted',            // Stage 3
  DEVICE_COLLECTED: 'collected',                 // Stage 4
  RECEIVED_AT_FACILITY: 'received_by_recycler',  // Stage 5
  INSPECTION_COMPLETED: 'inspected',             // Stage 6
  DISMANTLING_COMPLETED: 'dismantled',           // Stage 7
  MATERIALS_RECOVERED: 'materials_recovered',    // Stage 8
  RECYCLING_COMPLETED: 'recycled',               // Stage 9
  CANCELLED: 'cancelled',
});

export const STAGE_PREREQUISITES = Object.freeze({
  [LIFECYCLE_STAGES.DISPOSAL_REQUESTED]: [LIFECYCLE_STAGES.REGISTERED],
  [LIFECYCLE_STAGES.PICKUP_ACCEPTED]: [LIFECYCLE_STAGES.DISPOSAL_REQUESTED],
  [LIFECYCLE_STAGES.DEVICE_COLLECTED]: [LIFECYCLE_STAGES.PICKUP_ACCEPTED, LIFECYCLE_STAGES.DISPOSAL_REQUESTED],
  [LIFECYCLE_STAGES.RECEIVED_AT_FACILITY]: [LIFECYCLE_STAGES.DEVICE_COLLECTED, 'in_transit', 'prepared_for_transport'],
  [LIFECYCLE_STAGES.INSPECTION_COMPLETED]: [LIFECYCLE_STAGES.RECEIVED_AT_FACILITY],
  [LIFECYCLE_STAGES.DISMANTLING_COMPLETED]: [LIFECYCLE_STAGES.INSPECTION_COMPLETED],
  [LIFECYCLE_STAGES.MATERIALS_RECOVERED]: [LIFECYCLE_STAGES.DISMANTLING_COMPLETED],
  [LIFECYCLE_STAGES.RECYCLING_COMPLETED]: [LIFECYCLE_STAGES.MATERIALS_RECOVERED],
});

export function canTransitionTo(currentStatus, targetStatus) {
  if (targetStatus === LIFECYCLE_STAGES.CANCELLED) {
    return currentStatus === LIFECYCLE_STAGES.REGISTERED || currentStatus === LIFECYCLE_STAGES.DISPOSAL_REQUESTED;
  }
  const allowedPrereqs = STAGE_PREREQUISITES[targetStatus];
  if (!allowedPrereqs) return true;
  return allowedPrereqs.includes(currentStatus);
}

/**
 * Permissions mapping for fine-grained authorization
 */
export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.CUSTOMER]: Object.freeze([
    'items:register',
    'items:view_own',
    'pickup:request',
    'certificates:view_own',
    'complaints:create',
    'complaints:view_own',
    'blockchain:verify',
  ]),
  [ROLES.RECYCLER]: Object.freeze([
    'pickup:view_assigned',
    'pickup:accept_reject',
    'pickup:assign_collector',
    'pickup:confirm_collection',
    'plant:intake_shipment',
    'plant:inspect_item',
    'plant:dismantle_item',
    'plant:recover_materials',
    'plant:issue_certificate',
    'complaints:respond',
    'blockchain:anchor',
  ]),
  [ROLES.COLLECTOR]: Object.freeze([
    'pickup:view_assigned',
    'pickup:verify_qr',
    'pickup:update_status',
  ]),
  [ROLES.TRANSPORTER]: Object.freeze([
    'transit:view_manifests',
    'transit:update_status',
    'transit:deliver_to_plant',
  ]),
  [ROLES.ADMIN]: Object.freeze([
    'users:manage',
    'customers:manage',
    'recyclers:approve',
    'facilities:manage',
    'system:view_health',
    'blockchain:manage',
    'audit_logs:view',
  ]),
  [ROLES.AUTHORITY]: Object.freeze([
    'investigations:view',
    'investigations:create',
    'investigations:update',
    'complaints:view',
    'complaints:investigate',
    'complaints:resolve',
    'devices:search_audit',
    'unmask:request',
    'blockchain:verify_audit',
  ]),
});
