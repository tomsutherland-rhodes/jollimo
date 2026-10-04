-- Resend tells us a message was accepted, not that it arrived. A bad address bounces
-- some time later as a webhook, so without somewhere to match it we would keep showing
-- "sent" for mail that never landed. provider_id is the id Resend handed back at send time.
alter table messages add column if not exists provider_id text;

create index if not exists messages_provider_id on messages(provider_id);