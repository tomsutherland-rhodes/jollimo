-- The weekly board counts one completed session per game per week. Make that
-- true under concurrent submissions as well as in the read-then-insert path.
create unique index if not exists events_one_game_session_per_week
  on door.events (account_id, unit, date_trunc('week', at, 'Asia/Shanghai'))
  where kind = 'game-session';

notify pgrst, 'reload schema';
