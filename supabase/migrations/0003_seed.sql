-- Demo users + realistic seed properties (replace via CSV import when the real
-- Aspire/HubSpot export is available).
-- Logins:  pm@etchoutdoor.com / EtchDemo2026!   admin@etchoutdoor.com / EtchDemo2026!

do $$
declare
  pm_id uuid := '11111111-1111-4111-8111-111111111111';
  admin_id uuid := '22222222-2222-4222-8222-222222222222';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
    email_change, email_change_token_new)
  values
    ('00000000-0000-0000-0000-000000000000', pm_id, 'authenticated', 'authenticated',
     'pm@etchoutdoor.com', crypt('EtchDemo2026!', gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"name":"Jenna Bartelme","role":"project_manager"}',
     now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', admin_id, 'authenticated', 'authenticated',
     'admin@etchoutdoor.com', crypt('EtchDemo2026!', gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"name":"Etch Admin","role":"admin"}',
     now(), now(), '', '', '', '')
  on conflict (id) do nothing;

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values
    (gen_random_uuid(), pm_id, pm_id::text,
     jsonb_build_object('sub', pm_id::text, 'email', 'pm@etchoutdoor.com', 'email_verified', true),
     'email', now(), now(), now()),
    (gen_random_uuid(), admin_id, admin_id::text,
     jsonb_build_object('sub', admin_id::text, 'email', 'admin@etchoutdoor.com', 'email_verified', true),
     'email', now(), now(), now())
  on conflict do nothing;

  update public.users set phone = '515-823-8117' where id = pm_id;

  insert into public.properties
    (name, address_line_1, city, state, postal_code, assigned_pm_user_id,
     owner_contact_name, owner_contact_email, owner_contact_phone, external_source)
  values
    ('Cornerstone Commons HOA', '4200 Cornerstone Dr', 'West Des Moines', 'IA', '50266', pm_id,
     'Mark Reynolds', 'mreynolds@cornerstonecommons.example.com', '515-555-0141', 'manual'),
    ('Prairie Trail Office Park', '1305 SW Vintage Pkwy', 'Ankeny', 'IA', '50023', pm_id,
     'Susan Hartley', 'shartley@prairietrailop.example.com', '515-555-0192', 'manual'),
    ('Jordan Creek Medical Plaza', '6800 Mills Civic Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'David Kim', 'dkim@jcmedicalplaza.example.com', '515-555-0117', 'manual'),
    ('The Reserve at Glen Oaks', '1401 Glen Oaks Dr', 'West Des Moines', 'IA', '50266', pm_id,
     'Patricia Vance', 'pvance@reserveglenoaks.example.com', '515-555-0163', 'manual'),
    ('Brookview Senior Living', '2910 Westown Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'Tom Caldwell', 'tcaldwell@brookviewliving.example.com', '515-555-0128', 'manual'),
    ('Heritage Bank — Urbandale Branch', '8800 Douglas Ave', 'Urbandale', 'IA', '50322', pm_id,
     'Angela Foster', 'afoster@heritagebank.example.com', '515-555-0174', 'manual'),
    ('Stonebridge Townhomes', '5520 NW 86th St', 'Johnston', 'IA', '50131', pm_id,
     'Carlos Mendez', 'cmendez@stonebridgetownhomes.example.com', '515-555-0156', 'manual'),
    ('Raccoon River Corporate Center', '1080 Jordan Creek Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'Lisa Tran', 'ltran@raccoonrivercc.example.com', '515-555-0135', 'manual'),
    ('Maple Grove Retail Plaza', '2150 E 1st St', 'Grimes', 'IA', '50111', pm_id,
     'Brian Olsen', 'bolsen@maplegroveplaza.example.com', '515-555-0149', 'manual'),
    ('Kyndal''s House', '812 42nd St', 'Des Moines', 'IA', '50312', pm_id,
     'Kyndal Brown', 'kyndal.brown@example.com', '515-555-0102', 'manual');
end $$;
