-- Community housing assignee + staff roles (owner 2026-12-17). Optional: no schema change (support_settings rows).
-- Preferred instead: ERP web › Team Directory › Message recipients (or the Misaeng ERP app › Admin › Message
-- recipients) › Misaeng › "Community assignees" and "Staff roles" save these same two rows (Super Admin).
-- Mimi must be active staff there (Team Directory member → support_staff row, created on her first ERP sign-in or
-- when the Team & Rotation screen loads); an inactive community assignee is skipped and the normal rotation runs.
--
--   housing.space_assignees  { space: staffEmail }   ko vi cn tw ja th global. A Misaeng member of that community gets
--                            that staff member on a new housing lead (listing chat or 전문가 상담), even when she is
--                            not in the rotation; 1h unanswered (housing hours) → escalation.final (no further step).
--   staff.roles              { staffEmail: { title, licensedAgent } }   shown to members in the chat header; the
--                            licensed agent's name / license / brokerage / phone / email come from his approved
--                            Misaeng agent license (matched by business or sign-in email).
--
-- Overwrites both rows (run again = same result).

insert into public.support_settings (key, value, updated_at, updated_by) values
  ('housing.space_assignees', '{"vi": "mimi@misaeng.com"}'::jsonb, now(), 'simon@misaeng.com'),
  ('staff.roles', '{"mimi@misaeng.com": {"title": "Sales Assistant", "licensedAgent": "simon@misaeng.com"}}'::jsonb, now(), 'simon@misaeng.com')
on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
