-- Seed Script: database/seed.sql
-- Description: Fictional development & staging seed data for E-Waste Journey Tracker
-- WARNING: DO NOT RUN THIS IN PRODUCTION. Intended for local development and test environments only.

-- ============================================================================
-- 1. SEED USERS (Fixed UUIDs for consistent relationship linking)
-- ============================================================================
INSERT INTO users (id, full_name, email, password_hash, role, phone, city, is_active) VALUES
  ('a1111111-1111-1111-1111-111111111111', 'Aditi Sharma', 'aditi.sharma@example.com', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'customer', '+91 98765 43210', 'Bengaluru', true),
  ('a2222222-2222-2222-2222-222222222222', 'Rohan Mehta', 'rohan.mehta@example.com', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'customer', '+91 98111 22334', 'Mumbai', true),
  ('a3333333-3333-3333-3333-333333333333', 'Priya Iyer', 'priya.iyer@example.com', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'customer', '+91 97222 33445', 'Hyderabad', true),
  ('a4444444-4444-4444-4444-444444444444', 'Vikram M. (Collector #14)', 'vikram.collector@greenroute.example', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'collector', '+91 96333 44556', 'Bengaluru', true),
  ('a5555555-5555-5555-5555-555555555555', 'Rajesh K. (Transit Fleet #28)', 'rajesh.transit@cargoexpress.example', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'transporter', '+91 95444 55667', 'Mumbai', true),
  ('a6666666-6666-6666-6666-666666666666', 'Dr. S. Patel (QA Chief)', 'spatel@ecotechrecyclers.example', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'recycler', '+91 94555 66778', 'Bengaluru', true),
  ('a7777777-7777-7777-7777-777777777777', 'Compliance Auditor Admin', 'auditor.cpcb@platform.example', '$2a$10$xyMrOrwZS5nxoEG4TRwQoOebHkQmIdcfhPrnQPhjdTaZLi2S5rlOO', 'admin', '+91 93666 77889', 'New Delhi', true)
ON CONFLICT (email) DO NOTHING;

-- ============================================================================
-- 2. SEED COLLECTION CENTERS
-- ============================================================================
INSERT INTO collection_centers (id, name, address, city, state, postal_code, contact_details, is_active) VALUES
  ('b1111111-1111-1111-1111-111111111111', 'Bengaluru Urban E-Waste Hub #1', '12 Industrial Suburb, Yeshwanthpur', 'Bengaluru', 'Karnataka', '560022', '{"phone": "+91 80 2345 6789", "email": "blr-hub1@greenroute.example"}'::jsonb, true),
  ('b2222222-2222-2222-2222-222222222222', 'Mumbai Western Transit Hub', 'B-Wing, MIDC Andheri East', 'Mumbai', 'Maharashtra', '400093', '{"phone": "+91 22 2834 1122", "email": "mum-west@greenroute.example"}'::jsonb, true)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 3. SEED RECYCLERS
-- ============================================================================
INSERT INTO recyclers (id, organization_name, registration_or_license_reference, address, contact_details, verification_status, is_active) VALUES
  ('c1111111-1111-1111-1111-111111111111', 'EcoTech Recyclers Pvt Ltd (Plant #4)', 'CPCB/E-WASTE/2021/KA-0492', 'Plot 48, 2nd Phase Peenya Industrial Area, Bengaluru', '{"contact_person": "Dr. S. Patel", "phone": "+91 80 2839 0011", "email": "intake@ecotech.example"}'::jsonb, 'verified', true),
  ('c2222222-2222-2222-2222-222222222222', 'CircularSmart Facilities Limited', 'CPCB/E-WASTE/2022/MH-0118', 'TTC Industrial Area, MIDC Pawane, Navi Mumbai', '{"contact_person": "K. Rao", "phone": "+91 22 2761 4455", "email": "plant@circularsmart.example"}'::jsonb, 'verified', true)
ON CONFLICT (registration_or_license_reference) DO NOTHING;

-- ============================================================================
-- 4. SEED E-WASTE ITEMS
-- ============================================================================
INSERT INTO ewaste_items (id, waste_code, public_tracking_token, owner_id, device_type, brand, model, serial_number, approximate_weight_grams, condition, description, current_status) VALUES
  ('d1111111-1111-1111-1111-111111111111', 'EW-2025-LAP-0891', 'trk_d1111111111111111111111111111111', 'a1111111-1111-1111-1111-111111111111', 'laptop', 'ThinkPad', 'X1 Carbon Gen 8', 'PF2K890B', 1200, 'Non-functional motherboard', 'Corporate laptop retired after 4 years of use', 'materials_recovered'),
  ('d2222222-2222-2222-2222-222222222222', 'EW-2025-PHN-4312', 'trk_d2222222222222222222222222222222', 'a2222222-2222-2222-2222-222222222222', 'mobile_phone', 'Apple', 'iPhone 11 Pro 64GB', 'C39ZK09PN6T7', 188, 'Cracked display & depleted battery', 'Personal phone surrendered for circular recycling', 'recycled'),
  ('d3333333-3333-3333-3333-333333333333', 'EW-2025-LAP-1044', 'trk_d3333333333333333333333333333333', 'a3333333-3333-3333-3333-333333333333', 'laptop', 'Dell', 'Latitude 5420', '8H92KP2', 1400, 'Working with battery swelling', 'Doorstep pickup completed, en route to hub', 'collected'),
  ('d4444444-4444-4444-4444-444444444444', 'EW-2025-PHN-5120', 'trk_d4444444444444444444444444444444', 'a1111111-1111-1111-1111-111111111111', 'mobile_phone', 'Samsung', 'Galaxy S20 FE', 'R58M30T82Y', 190, 'Dead motherboard', 'Registered by user, waiting for pickup scheduling', 'registered')
ON CONFLICT (waste_code) DO NOTHING;

-- ============================================================================
-- 5. SEED PICKUP REQUESTS
-- ============================================================================
INSERT INTO pickup_requests (id, ewaste_item_id, customer_id, collection_center_id, assigned_collector_id, requested_pickup_date, pickup_address, operational_details, status, notes) VALUES
  ('e1111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'a4444444-4444-4444-4444-444444444444', '2025-05-12', '42 Orchid Residency, 12th Main Indiranagar, Bengaluru', '{"phone": "+91 98765 43210", "slot": "2:00 PM - 4:00 PM"}'::jsonb, 'collected', 'Doorstep pickup completed with QR scan'),
  ('e2222222-2222-2222-2222-222222222222', 'd2222222-2222-2222-2222-222222222222', 'a2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'a5555555-5555-5555-5555-555555555555', '2025-05-09', '701 sea Breeze Apts, Bandra West, Mumbai', '{"phone": "+91 98111 22334", "slot": "10:00 AM - 12:00 PM"}'::jsonb, 'collected', 'Collected and routed to Navi Mumbai facility'),
  ('e3333333-3333-3333-3333-333333333333', 'd3333333-3333-3333-3333-333333333333', 'a3333333-3333-3333-3333-333333333333', 'b1111111-1111-1111-1111-111111111111', 'a4444444-4444-4444-4444-444444444444', '2025-05-19', 'Plot 48 Financial District, Gachibowli, Hyderabad', '{"phone": "+91 97222 33445", "slot": "4:00 PM - 6:00 PM"}'::jsonb, 'collected', 'Picked up by Agent Vikram'),
  ('e4444444-4444-4444-4444-444444444444', 'd4444444-4444-4444-4444-444444444444', 'a1111111-1111-1111-1111-111111111111', NULL, NULL, '2025-05-25', 'B-14 Connaught Place, New Delhi', '{"phone": "+91 98765 43210", "slot": "Morning"}'::jsonb, 'requested', 'Awaiting hub routing assignment')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 6. SEED JOURNEY EVENTS
-- ============================================================================
INSERT INTO journey_events (id, ewaste_item_id, event_type, previous_status, new_status, actor_id, collection_center_id, recycler_id, location_description, event_description, evidence_reference, data_hash, blockchain_transaction_hash, blockchain_network, blockchain_status, occurred_at) VALUES
  -- EW-2025-LAP-0891 (ThinkPad Journey)
  ('f1111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111111', 'REGISTRATION', NULL, 'registered', 'a1111111-1111-1111-1111-111111111111', NULL, NULL, 'Indiranagar, Bengaluru', 'Laptop registered with serial PF2K890B by Aditi Sharma', 'DOC-REG-0891', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', '0xa100000000000000000000000000000000000000000000000000000000000881', 'sepolia', 'confirmed', '2025-05-10 10:15:00+05:30'),
  ('f1111111-1111-1111-1111-111111111112', 'd1111111-1111-1111-1111-111111111111', 'PICKUP_REQUESTED', 'registered', 'pickup_requested', 'a1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', NULL, 'Bengaluru Dispatch Hub', 'Pickup slot reserved for May 12 afternoon', 'REQ-PICK-0891', '4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b', '0xb200000000000000000000000000000000000000000000000000000000000902', 'sepolia', 'confirmed', '2025-05-10 10:20:00+05:30'),
  ('f1111111-1111-1111-1111-111111111113', 'd1111111-1111-1111-1111-111111111111', 'COLLECTION', 'pickup_requested', 'collected', 'a4444444-4444-4444-4444-444444444444', 'b1111111-1111-1111-1111-111111111111', NULL, 'Doorstep, Indiranagar', 'Collected and verified via QR scan by Agent Vikram M.', 'PROOF-COL-0891', '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8', '0xc300000000000000000000000000000000000000000000000000000000000114', 'sepolia', 'confirmed', '2025-05-12 14:40:00+05:30'),
  ('f1111111-1111-1111-1111-111111111114', 'd1111111-1111-1111-1111-111111111111', 'TRANSPORTATION', 'collected', 'in_transit', 'a4444444-4444-4444-4444-444444444444', 'b1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'NH-44 Corridor Transit', 'Dispatched in batch #BLR-TR-042 to EcoTech plant', 'MANIFEST-042', '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a', '0xd400000000000000000000000000000000000000000000000000000000000229', 'sepolia', 'confirmed', '2025-05-13 09:00:00+05:30'),
  ('f1111111-1111-1111-1111-111111111115', 'd1111111-1111-1111-1111-111111111111', 'RECYCLER_RECEIPT', 'in_transit', 'received_by_recycler', 'a6666666-6666-6666-6666-666666666666', NULL, 'c1111111-1111-1111-1111-111111111111', 'Peenya Industrial Area', 'Unloaded and weighed at EcoTech Plant #4', 'GATE-PASS-0891', 'ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d', '0xe500000000000000000000000000000000000000000000000000000000000341', 'sepolia', 'confirmed', '2025-05-14 11:30:00+05:30'),
  ('f1111111-1111-1111-1111-111111111116', 'd1111111-1111-1111-1111-111111111111', 'INSPECTION', 'received_by_recycler', 'inspected', 'a6666666-6666-6666-6666-666666666666', NULL, 'c1111111-1111-1111-1111-111111111111', 'QA Bay 2, Peenya', 'Battery de-energized, non-hazardous motherboard confirm', 'INSPECT-0891', '875203294c431a3738666f423363200a686443dd30f5943e8327d4b56fe97a0e', '0xf600000000000000000000000000000000000000000000000000000000000492', 'sepolia', 'confirmed', '2025-05-15 13:15:00+05:30'),
  ('f1111111-1111-1111-1111-111111111117', 'd1111111-1111-1111-1111-111111111111', 'DISMANTLING', 'inspected', 'dismantled', 'a6666666-6666-6666-6666-666666666666', NULL, 'c1111111-1111-1111-1111-111111111111', 'Disassembly Line B', 'Chassis, screen, lithium pack, and PCB separated', 'DISMANTLE-0891', '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', '0x1700000000000000000000000000000000000000000000000000000000000583', 'sepolia', 'confirmed', '2025-05-16 16:00:00+05:30'),
  ('f1111111-1111-1111-1111-111111111118', 'd1111111-1111-1111-1111-111111111111', 'MATERIAL_RECOVERY', 'dismantled', 'materials_recovered', 'a6666666-6666-6666-6666-666666666666', NULL, 'c1111111-1111-1111-1111-111111111111', 'Hydrometallurgy Division', 'Refined copper (142g), aluminum (420g), plastics (380g)', 'YIELD-0891', '7f4c9a81e92d4b31a89c7d05e2f18374a8b901cd6e245a892b3cf17d84a9e210', '0x7f4c9a81e92d4b31a89c7d05e2f18374a8b901cd6e245a892b3cf17d84a9e210', 'sepolia', 'confirmed', '2025-05-17 10:00:00+05:30'),

  -- EW-2025-PHN-4312 (iPhone 11 Pro Journey - Certified Recycled)
  ('f2222222-2222-2222-2222-222222222221', 'd2222222-2222-2222-2222-222222222222', 'REGISTRATION', NULL, 'registered', 'a2222222-2222-2222-2222-222222222222', NULL, NULL, 'Bandra, Mumbai', 'iPhone 11 Pro registered with cracked screen', 'DOC-REG-4312', '1111c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', '0x81000000000000000000000000000000000000000000000000000000000000a1', 'sepolia', 'confirmed', '2025-05-08 09:30:00+05:30'),
  ('f2222222-2222-2222-2222-222222222229', 'd2222222-2222-2222-2222-222222222222', 'RECYCLING_COMPLETED', 'materials_recovered', 'recycled', 'a6666666-6666-6666-6666-666666666666', NULL, 'c2222222-2222-2222-2222-222222222222', 'Navi Mumbai', 'Circular recycling completion certificate minted', 'CERT-99812', '3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b', '0x3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b', 'sepolia', 'confirmed', '2025-05-13 10:10:00+05:30')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 7. SEED MATERIAL RECOVERIES (Quantified Grams)
-- ============================================================================
INSERT INTO material_recoveries (id, ewaste_item_id, recycler_id, material_type, quantity_grams, recorded_by) VALUES
  ('g1111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'copper', 142, 'a6666666-6666-6666-6666-666666666666'),
  ('g1111111-1111-1111-1111-111111111112', 'd1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'aluminum', 420, 'a6666666-6666-6666-6666-666666666666'),
  ('g1111111-1111-1111-1111-111111111113', 'd1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'plastics', 380, 'a6666666-6666-6666-6666-666666666666'),
  ('g1111111-1111-1111-1111-111111111114', 'd1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'steel', 190, 'a6666666-6666-6666-6666-666666666666'),
  ('g2222222-2222-2222-2222-222222222221', 'd2222222-2222-2222-2222-222222222222', 'c2222222-2222-2222-2222-222222222222', 'copper', 18, 'a6666666-6666-6666-6666-666666666666'),
  ('g2222222-2222-2222-2222-222222222222', 'd2222222-2222-2222-2222-222222222222', 'c2222222-2222-2222-2222-222222222222', 'cobalt', 10, 'a6666666-6666-6666-6666-666666666666')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 8. SEED RECYCLING CERTIFICATES
-- ============================================================================
INSERT INTO recycling_certificates (id, ewaste_item_id, recycler_id, certificate_number, completion_date, total_processed_weight_grams, certificate_file_reference, verification_hash) VALUES
  ('h2222222-2222-2222-2222-222222222222', 'd2222222-2222-2222-2222-222222222222', 'c2222222-2222-2222-2222-222222222222', 'CERT-EWASTE-2025-99812', '2025-05-13', 188, 'https://storage.supabase.co/certificates/CERT-99812.pdf', '3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b')
ON CONFLICT (certificate_number) DO NOTHING;

-- ============================================================================
-- 9. SEED BLOCKCHAIN TRANSACTIONS
-- ============================================================================
INSERT INTO blockchain_transactions (id, journey_event_id, network_name, chain_id, contract_address, transaction_hash, transaction_status, block_number, retry_count) VALUES
  ('j1111111-1111-1111-1111-111111111111', 'f1111111-1111-1111-1111-111111111118', 'sepolia', 11155111, '0x7E35fE613d96417fae8701B4B6409542a275bA41', '0x7f4c9a81e92d4b31a89c7d05e2f18374a8b901cd6e245a892b3cf17d84a9e210', 'confirmed', 19842104, 0),
  ('j2222222-2222-2222-2222-222222222222', 'f2222222-2222-2222-2222-222222222229', 'sepolia', 11155111, '0x7E35fE613d96417fae8701B4B6409542a275bA41', '0x3a92ef88147dca89021e90b7654a32cd18f990ac77eb401923184cdfe0179a3b', 'confirmed', 19844390, 0)
ON CONFLICT (journey_event_id, network_name) DO NOTHING;
