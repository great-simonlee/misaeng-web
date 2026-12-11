-- 피드 board (owner 2026-12-10): allow the 'feed' new-post alert (board 'feed', separate from 질문·자유 'anonymous').
-- Builds on push_new_post_alerts.sql. Safe to re-run. Without it, turning the 피드 alert on fails (check constraint).
-- src/lib/push/boardAlerts.server.ts BOARD_ALERT_BOARDS / src/lib/push/store.server.ts ALERT_BOARDS.

do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.push_board_alerts'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%board%'   -- only the board list rule; other checks stay
  loop
    execute format('alter table public.push_board_alerts drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.push_board_alerts
  add constraint push_board_alerts_board_check
  check (board in ('food', 'roommate', 'status', 'job-review', 'anonymous', 'feed'));
