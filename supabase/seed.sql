-- Fake seed data only (T-016). Never put real people's details here.
-- Every name is "Test ..." and every address ends in .invalid, which cannot receive mail.
-- Child accounts have no email at all, as in production.

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null),
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-parent-1@example.invalid'),
  ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-mentor-1@example.invalid'),
  ('00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-council-1@example.invalid'),
  ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-operator-1@example.invalid');

insert into public.profiles (id, role, status, display_name, grade, school_text, band) values
  ('00000000-0000-0000-0000-000000000101', 'student', 'active', 'Test Student 1', 7, 'Test School', 'junior'),
  ('00000000-0000-0000-0000-000000000102', 'student', 'active', 'Test Student 2', 11, 'Test School', 'senior'),
  ('00000000-0000-0000-0000-000000000201', 'parent', 'active', 'Test Parent 1', null, null, null),
  ('00000000-0000-0000-0000-000000000301', 'mentor', 'active', 'Test Mentor 1', null, null, null),
  ('00000000-0000-0000-0000-000000000401', 'council', 'active', 'Test Council 1', 12, 'Test School', 'senior'),
  ('00000000-0000-0000-0000-000000000501', 'operator', 'active', 'Test Operator 1', null, null, null);

-- Consent scope keeps the safe default: photos, chat and leaderboard all off.
insert into public.families (parent_id, child_id, consent_version) values
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000101', 'draft-0'),
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000102', 'draft-0');

insert into public.motions (id, text, category, status, submitted_by, approved_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework in primary schools', 'education', 'approved', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000401'),
  ('00000000-0000-0000-0000-00000000a002', 'This house believes school uniforms should be abolished', 'education', 'approved', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000401'),
  ('00000000-0000-0000-0000-00000000a003', 'This house would make voting compulsory', 'politics', 'approved', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000401'),
  ('00000000-0000-0000-0000-00000000a004', 'This house regrets the rise of social media', 'society', 'approved', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000401'),
  ('00000000-0000-0000-0000-00000000a005', 'This house would pay students to attend school', 'education', 'submitted', '00000000-0000-0000-0000-000000000102', null),
  ('00000000-0000-0000-0000-00000000a006', 'This house would limit screen time by law for under 13s', 'society', 'submitted', '00000000-0000-0000-0000-000000000102', null);

insert into public.dossiers (id, motion_id, body_md, status, author_id, approved_by) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', '# Test dossier 1\n\nPlaceholder text for testing.', 'approved', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000501'),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a002', '# Test dossier 2\n\nPlaceholder text for testing.', 'draft', '00000000-0000-0000-0000-000000000102', null);

insert into public.debates (id, motion_id, starts_at, status, chair_id) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000a003', now() + interval '7 days', 'scheduled', '00000000-0000-0000-0000-000000000301'),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000a004', now() - interval '14 days', 'finished', '00000000-0000-0000-0000-000000000301');
