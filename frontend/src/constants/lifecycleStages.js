export const LIFECYCLE_STAGES = [
  {
    id: 1,
    key: 'REGISTRATION',
    name: 'Device Registration',
    description: 'A consumer or authorized organization records device details.',
  },
  {
    id: 2,
    key: 'PICKUP_REQUESTED',
    name: 'Pickup Request',
    description: 'A consumer submits a request for collection.',
  },
  {
    id: 3,
    key: 'COLLECTION',
    name: 'Collection & Handover',
    description: 'An authorized collector records collection and custody handoff.',
  },
  {
    id: 4,
    key: 'FACILITY_INTAKE',
    name: 'Transport & Facility Intake',
    description: 'Transport milestones and recycler receipt can be recorded.',
  },
  {
    id: 5,
    key: 'INSPECTION_DISMANTLING',
    name: 'Inspection & Processing',
    description: 'A recycler records inspection, dismantling, and material recovery.',
  },
  {
    id: 6,
    key: 'RECYCLING_COMPLETION',
    name: 'Recycling Completion',
    description: 'A recycler records completion after the required processing details are validated.',
  },
];
