export const LIFECYCLE_STAGES = [
  {
    id: 1,
    key: 'REGISTRATION',
    name: 'Registration',
    description: 'A consumer or authorized participant records device specifications and condition.',
  },
  {
    id: 2,
    key: 'PICKUP_REQUESTED',
    name: 'Pickup Request',
    description: 'A consumer submits a doorstep collection request and preferred schedule.',
  },
  {
    id: 3,
    key: 'COLLECTION',
    name: 'Collection',
    description: 'An authorized collector verifies physical handover and checks the device into a hub.',
  },
  {
    id: 4,
    key: 'TRANSPORTATION',
    name: 'Transportation',
    description: 'A transporter dispatches the shipment manifest and records arrival at the facility.',
  },
  {
    id: 5,
    key: 'FACILITY_INTAKE',
    name: 'Intake',
    description: 'The receiving recycling facility confirms physical arrival and takes custody.',
  },
  {
    id: 6,
    key: 'INSPECTION',
    name: 'Inspect',
    description: 'Facility staff verify condition, device category, and calibrated measured weight.',
  },
  {
    id: 7,
    key: 'DISMANTLING',
    name: 'Dismantle',
    description: 'Components are separated and hazardous assemblies are isolated safely.',
  },
  {
    id: 8,
    key: 'MATERIAL_RECOVERY',
    name: 'Recover',
    description: 'Recovered material fractions are quantified and validated against input weight.',
  },
  {
    id: 9,
    key: 'RECYCLING_COMPLETION',
    name: 'Complete',
    description: 'A completion record and platform recycling certificate reference are issued.',
  },
];
