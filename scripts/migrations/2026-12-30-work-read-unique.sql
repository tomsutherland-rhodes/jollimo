-- One completion event per reader and work. Makes the strict /beat insert
-- idempotent under retries and concurrent requests.
create unique index if not exists events_one_work_read
  on door.events (account_id, unit)
  where kind = 'work-read';

notify pgrst, 'reload schema';
