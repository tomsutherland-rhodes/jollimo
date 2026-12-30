-- Jollimo door schema baseline, generated from the production catalog.
-- Regenerate with: node scripts/export-schema.mjs
-- Apply once to an empty database, then run: node scripts/migrate.mjs --mark-all
create schema if not exists door;

create sequence if not exists "door"."events_id_seq" start with 1 increment by 1 minvalue 1 maxvalue 9223372036854775807 cache 1;

create table if not exists "door"."accounts" (
  "id" uuid default gen_random_uuid() not null,
  "identifier" text not null,
  "code_sealed" text,
  "password_hash" text not null,
  "role" text default 'pupil'::text not null,
  "active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "provenance" text default 'school'::text not null,
  "outside_consent_by" text,
  "pen_name" text,
  "is_operator" boolean default false not null,
  "banned_at" timestamp with time zone,
  "ban_reason" text,
  "banned_by" uuid,
  "archived_at" timestamp with time zone,
  "archived_by" uuid,
  "email" text,
  "email_verified_at" timestamp with time zone
);

create table if not exists "door"."assignments" (
  "id" uuid default gen_random_uuid() not null,
  "section_id" uuid not null,
  "book" text not null,
  "unit" text not null,
  "due_on" date,
  "note" text default ''::text not null,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "archived" boolean default false not null,
  "unit_key" text
);

create table if not exists "door"."atlas_attention" (
  "account_id" uuid not null,
  "book" text not null,
  "unit" text not null,
  "seconds" double precision default 0 not null,
  "last_beat" timestamp with time zone default now() not null
);

create table if not exists "door"."atlas_clearances" (
  "account_id" uuid not null,
  "box" text not null,
  "gateway_book" text not null,
  "attention_seconds" double precision default 0 not null,
  "cleared_at" timestamp with time zone default now() not null
);

create table if not exists "door"."challenges" (
  "id" text not null,
  "claim_id" text not null,
  "account_id" uuid,
  "argument" text,
  "evidence_id" text,
  "status" text default 'open'::text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."chat_messages" (
  "id" uuid not null,
  "section_id" uuid not null,
  "book" text not null,
  "account_id" uuid not null,
  "body" text not null,
  "created_at" timestamp with time zone default now() not null,
  "deleted_at" timestamp with time zone
);

create table if not exists "door"."claims" (
  "id" text not null,
  "club_id" uuid,
  "assignment_id" text,
  "publication_id" text,
  "unit_id" text,
  "annotation_id" text,
  "element" text not null,
  "status" text default 'provisional'::text not null,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "settled_at" timestamp with time zone
);

create table if not exists "door"."club_members" (
  "club_id" uuid not null,
  "account_id" uuid not null,
  "role" text default 'member'::text not null,
  "joined_at" timestamp with time zone default now() not null
);

create table if not exists "door"."club_scores" (
  "id" uuid default gen_random_uuid() not null,
  "club_id" uuid not null,
  "taken_at" timestamp with time zone default now() not null,
  "window_days" integer default 7 not null,
  "readers" integer default 0 not null,
  "cooperation" numeric default 0 not null,
  "annotation" numeric default 0 not null,
  "engagement" numeric default 0 not null,
  "coop_pct" numeric default 0 not null,
  "ann_pct" numeric default 0 not null,
  "eng_pct" numeric default 0 not null,
  "overall" numeric default 0 not null,
  "league" integer default 1 not null,
  "position" integer default 1 not null,
  "eligible" boolean default false not null,
  "common_reads" integer default 0 not null,
  "texts_opened" integer default 0 not null,
  "answered_notes" integer default 0 not null,
  "engaged_threads" integer default 0 not null
);

create table if not exists "door"."club_texts" (
  "club_id" uuid not null,
  "book" text not null,
  "added_by" uuid,
  "added_at" timestamp with time zone default now() not null
);

create table if not exists "door"."clubs" (
  "id" uuid default gen_random_uuid() not null,
  "section_id" uuid not null,
  "name" text not null,
  "charter" text default ''::text not null,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "active" boolean default true not null,
  "archived_at" timestamp with time zone,
  "archived_by" uuid
);

create table if not exists "door"."data_requests" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "note" text default ''::text not null,
  "status" text default 'requested'::text not null,
  "requested_at" timestamp with time zone default now() not null,
  "handled_by" uuid,
  "handled_at" timestamp with time zone
);

create table if not exists "door"."definition_votes" (
  "id" uuid default gen_random_uuid() not null,
  "definition_id" uuid not null,
  "account_id" uuid not null,
  "value" integer not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."definitions" (
  "id" uuid default gen_random_uuid() not null,
  "book" text not null,
  "chapter" text not null,
  "unit" text not null,
  "word" text not null,
  "cefr" text not null,
  "body" text not null,
  "example" text default ''::text not null,
  "quote" text default ''::text not null,
  "account_id" uuid,
  "created_at" timestamp with time zone default now() not null,
  "active" boolean default true not null,
  "language" text default 'en'::text not null,
  "section_id" uuid
);

create table if not exists "door"."devices" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "token_hash" text not null,
  "label" text default ''::text not null,
  "held" boolean default false not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."enrolment_tokens" (
  "id" uuid default gen_random_uuid() not null,
  "token_hash" text not null,
  "account_id" uuid,
  "used_at" timestamp with time zone,
  "expires_at" timestamp with time zone not null,
  "created_by" uuid,
  "created_at" timestamp with time zone default now() not null,
  "section_id" uuid
);

create table if not exists "door"."events" (
  "id" bigint default nextval('door.events_id_seq'::regclass) not null,
  "at" timestamp with time zone default now() not null,
  "kind" text not null,
  "account_id" uuid,
  "unit" text,
  "leaf" integer,
  "seconds" real,
  "meta" jsonb
);

create table if not exists "door"."flags" (
  "id" uuid default gen_random_uuid() not null,
  "note_id" uuid not null,
  "categories" text[] default '{}'::text[] not null,
  "score" numeric default 0 not null,
  "urgent" boolean default false not null,
  "excerpt" text default ''::text not null,
  "source" text default 'screener'::text not null,
  "status" text default 'open'::text not null,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "rationale" text
);

create table if not exists "door"."game_content" (
  "id" text not null,
  "kind" text not null,
  "book" text not null,
  "unit" text default ''::text not null,
  "slug" text default ''::text not null,
  "body" jsonb not null,
  "published" boolean default false not null,
  "version" integer default 1 not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists "door"."handouts" (
  "id" uuid default gen_random_uuid() not null,
  "section_id" uuid not null,
  "club_id" uuid,
  "created_by" uuid,
  "title" text not null,
  "source" text default ''::text not null,
  "body" text not null,
  "words" integer default 0 not null,
  "permission" boolean default false not null,
  "accepted_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "archived_at" timestamp with time zone
);

create table if not exists "door"."health" (
  "id" integer not null,
  "checked_at" timestamp with time zone default now() not null
);

create table if not exists "door"."intertext_links" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "source_book" text not null,
  "source_unit" text not null,
  "source_from" integer not null,
  "source_to" integer not null,
  "source_quote" text not null,
  "target_book" text not null,
  "target_unit" text not null,
  "target_from" integer not null,
  "target_to" integer not null,
  "target_quote" text not null,
  "relation" text not null,
  "evidence" text not null,
  "status" text default 'listed'::text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."leaf_requirements" (
  "unit" text not null,
  "leaf" integer not null,
  "words" integer not null,
  "need" real not null
);

create table if not exists "door"."lifts" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "note_id" uuid not null,
  "reason" text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."messages" (
  "id" uuid default gen_random_uuid() not null,
  "section_id" uuid not null,
  "reader_id" uuid not null,
  "steward_id" uuid not null,
  "sender_id" uuid not null,
  "body" text not null,
  "created_at" timestamp with time zone default now() not null,
  "read_at" timestamp with time zone,
  "audit" jsonb default '{}'::jsonb not null,
  "categories" text[] default '{}'::text[] not null,
  "urgent" boolean default false not null,
  "audit_source" text default 'rules'::text not null,
  "held" boolean default false not null,
  "note_id" uuid,
  "quote" text default ''::text not null,
  "paste_meta" jsonb
);

create table if not exists "door"."notes" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "unit" text not null,
  "from_word" integer not null,
  "to_word" integer not null,
  "quote" text not null,
  "body" text not null,
  "tag" text default 'observation'::text not null,
  "created_at" timestamp with time zone default now() not null,
  "deleted_at" timestamp with time zone,
  "shared" boolean default false not null,
  "parent_id" uuid,
  "thread_id" uuid,
  "text_hash" text,
  "held_at" timestamp with time zone,
  "held_reason" text,
  "prefix" text,
  "suffix" text,
  "unit_id" text,
  "subtype" text,
  "paste_meta" jsonb
);

create table if not exists "door"."notifications" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "kind" text not null,
  "section_id" uuid,
  "actor_id" uuid,
  "target_url" text not null,
  "preview" text,
  "created_at" timestamp with time zone default now() not null,
  "read_at" timestamp with time zone,
  "dismissed_at" timestamp with time zone
);

create table if not exists "door"."operator_totp_uses" (
  "account_id" uuid not null,
  "last_step" bigint not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists "door"."push_subscriptions" (
  "endpoint" text not null,
  "account_id" uuid not null,
  "p256dh" text not null,
  "auth" text not null,
  "user_agent" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists "door"."quote_corpus" (
  "chunk_key" text not null,
  "unit_key" text not null,
  "chunk_index" integer not null,
  "word_start" integer not null,
  "word_end" integer not null,
  "book_slug" text not null,
  "chapter" text not null,
  "unit_title" text not null,
  "book_title" text not null,
  "author" text not null,
  "genre" text default ''::text not null,
  "href" text not null,
  "text" text not null,
  "words" integer default 0 not null,
  "tsv" tsvector generated always as (to_tsvector('english'::regconfig, text)) stored
);

create table if not exists "door"."rate_limits" (
  "key" text not null,
  "window_start" timestamp with time zone default now() not null,
  "count" integer default 0 not null
);

create table if not exists "door"."reading" (
  "account_id" uuid not null,
  "unit" text not null,
  "leaf" integer not null,
  "seconds" real default 0 not null,
  "last_beat" timestamp with time zone
);

create table if not exists "door"."reviews" (
  "id" uuid default gen_random_uuid() not null,
  "vote_id" uuid not null,
  "outcome" text not null,
  "note" text,
  "reviewed_by" uuid,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."room_endorsements" (
  "message_id" uuid not null,
  "teacher_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."room_events" (
  "seq" bigint generated always as identity not null,
  "section_id" uuid not null,
  "message_id" uuid,
  "actor_id" uuid,
  "kind" text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."room_messages" (
  "id" uuid default gen_random_uuid() not null,
  "section_id" uuid not null,
  "author_id" uuid not null,
  "parent_id" uuid,
  "client_id" text,
  "kind" text default 'message'::text not null,
  "body" text default ''::text not null,
  "segments" jsonb default '[]'::jsonb not null,
  "poll" jsonb,
  "paste_meta" jsonb,
  "pinned" boolean default false not null,
  "locked" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "edited_at" timestamp with time zone,
  "deleted_at" timestamp with time zone
);

create table if not exists "door"."room_poll_votes" (
  "message_id" uuid not null,
  "account_id" uuid not null,
  "option_index" integer not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."schema_migrations" (
  "version" text not null,
  "checksum" text not null,
  "applied_at" timestamp with time zone default now() not null
);

create table if not exists "door"."seat_tokens" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "token_hash" text not null,
  "expires_at" timestamp with time zone not null,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "kind" text,
  "pending_password_hash" text
);

create table if not exists "door"."section_memberships" (
  "section_id" uuid not null,
  "account_id" uuid not null,
  "started_at" timestamp with time zone default now() not null,
  "ended_at" timestamp with time zone
);

create table if not exists "door"."sections" (
  "id" uuid default gen_random_uuid() not null,
  "teacher_id" uuid not null,
  "name" text not null,
  "created_at" timestamp with time zone default now() not null,
  "archived_at" timestamp with time zone,
  "archived_by" uuid
);

create table if not exists "door"."sessions" (
  "id" text not null,
  "account_id" uuid not null,
  "device_id" uuid,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."settings" (
  "key" text not null,
  "value" text not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists "door"."standing" (
  "account_id" uuid not null,
  "field_key" text not null,
  "value" numeric default 1 not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists "door"."steward_requests" (
  "id" uuid default gen_random_uuid() not null,
  "name" text not null,
  "contact" text not null,
  "context" text default ''::text not null,
  "message" text default ''::text not null,
  "status" text default 'new'::text not null,
  "created_at" timestamp with time zone default now() not null,
  "handled_at" timestamp with time zone
);

create table if not exists "door"."structure_marks" (
  "id" uuid default gen_random_uuid() not null,
  "book" text not null,
  "chapter" text not null,
  "unit" text not null,
  "kind" text not null,
  "from_word" integer not null,
  "to_word" integer not null,
  "quote" text default ''::text not null,
  "label" text default ''::text not null,
  "account_id" uuid,
  "created_at" timestamp with time zone default now() not null,
  "active" boolean default true not null
);

create table if not exists "door"."traces" (
  "id" uuid default gen_random_uuid() not null,
  "account_id" uuid not null,
  "source_note_id" uuid not null,
  "target_book" text not null,
  "target_unit" text default ''::text not null,
  "relation" text not null,
  "evidence" text not null,
  "status" text default 'listed'::text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "door"."verdicts" (
  "id" text not null,
  "claim_id" text not null,
  "verdict" text not null,
  "rationale" text,
  "decided_by" uuid,
  "decided_at" timestamp with time zone default now() not null
);

create table if not exists "door"."votes" (
  "id" uuid default gen_random_uuid() not null,
  "note_id" uuid not null,
  "voter_id" uuid not null,
  "value" smallint not null,
  "reason" text,
  "restatement" text not null,
  "q" numeric not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

alter table "door"."accounts" add constraint "accounts_pkey" PRIMARY KEY (id);
alter table "door"."assignments" add constraint "assignments_pkey" PRIMARY KEY (id);
alter table "door"."atlas_attention" add constraint "atlas_attention_pkey" PRIMARY KEY (account_id, book, unit);
alter table "door"."atlas_clearances" add constraint "atlas_clearances_pkey" PRIMARY KEY (account_id, box);
alter table "door"."challenges" add constraint "challenges_pkey" PRIMARY KEY (id);
alter table "door"."chat_messages" add constraint "chat_messages_pkey" PRIMARY KEY (id);
alter table "door"."claims" add constraint "claims_pkey" PRIMARY KEY (id);
alter table "door"."club_members" add constraint "club_members_pkey" PRIMARY KEY (club_id, account_id);
alter table "door"."club_scores" add constraint "club_scores_pkey" PRIMARY KEY (id);
alter table "door"."club_texts" add constraint "club_texts_pkey" PRIMARY KEY (club_id, book);
alter table "door"."clubs" add constraint "clubs_pkey" PRIMARY KEY (id);
alter table "door"."data_requests" add constraint "data_requests_pkey" PRIMARY KEY (id);
alter table "door"."definition_votes" add constraint "definition_votes_pkey" PRIMARY KEY (id);
alter table "door"."definitions" add constraint "definitions_pkey" PRIMARY KEY (id);
alter table "door"."devices" add constraint "devices_pkey" PRIMARY KEY (id);
alter table "door"."enrolment_tokens" add constraint "enrolment_tokens_pkey" PRIMARY KEY (id);
alter table "door"."events" add constraint "events_pkey" PRIMARY KEY (id);
alter table "door"."flags" add constraint "flags_pkey" PRIMARY KEY (id);
alter table "door"."game_content" add constraint "game_content_pkey" PRIMARY KEY (id);
alter table "door"."handouts" add constraint "handouts_pkey" PRIMARY KEY (id);
alter table "door"."health" add constraint "health_pkey" PRIMARY KEY (id);
alter table "door"."intertext_links" add constraint "intertext_links_pkey" PRIMARY KEY (id);
alter table "door"."leaf_requirements" add constraint "leaf_requirements_pkey" PRIMARY KEY (unit, leaf);
alter table "door"."lifts" add constraint "lifts_pkey" PRIMARY KEY (id);
alter table "door"."messages" add constraint "messages_pkey" PRIMARY KEY (id);
alter table "door"."notes" add constraint "notes_pkey" PRIMARY KEY (id);
alter table "door"."notifications" add constraint "notifications_pkey" PRIMARY KEY (id);
alter table "door"."operator_totp_uses" add constraint "operator_totp_uses_pkey" PRIMARY KEY (account_id);
alter table "door"."push_subscriptions" add constraint "push_subscriptions_pkey" PRIMARY KEY (endpoint);
alter table "door"."quote_corpus" add constraint "quote_corpus_pkey" PRIMARY KEY (chunk_key);
alter table "door"."rate_limits" add constraint "rate_limits_pkey" PRIMARY KEY (key);
alter table "door"."reading" add constraint "reading_pkey" PRIMARY KEY (account_id, unit, leaf);
alter table "door"."reviews" add constraint "reviews_pkey" PRIMARY KEY (id);
alter table "door"."room_endorsements" add constraint "room_endorsements_pkey" PRIMARY KEY (message_id, teacher_id);
alter table "door"."room_events" add constraint "room_events_pkey" PRIMARY KEY (seq);
alter table "door"."room_messages" add constraint "room_messages_pkey" PRIMARY KEY (id);
alter table "door"."room_poll_votes" add constraint "room_poll_votes_pkey" PRIMARY KEY (message_id, account_id);
alter table "door"."schema_migrations" add constraint "schema_migrations_pkey" PRIMARY KEY (version);
alter table "door"."seat_tokens" add constraint "seat_tokens_pkey" PRIMARY KEY (id);
alter table "door"."section_memberships" add constraint "section_memberships_pkey" PRIMARY KEY (section_id, account_id, started_at);
alter table "door"."sections" add constraint "sections_pkey" PRIMARY KEY (id);
alter table "door"."sessions" add constraint "sessions_pkey" PRIMARY KEY (id);
alter table "door"."settings" add constraint "settings_pkey" PRIMARY KEY (key);
alter table "door"."standing" add constraint "standing_pkey" PRIMARY KEY (account_id, field_key);
alter table "door"."steward_requests" add constraint "steward_requests_pkey" PRIMARY KEY (id);
alter table "door"."structure_marks" add constraint "structure_marks_pkey" PRIMARY KEY (id);
alter table "door"."traces" add constraint "traces_pkey" PRIMARY KEY (id);
alter table "door"."verdicts" add constraint "verdicts_pkey" PRIMARY KEY (id);
alter table "door"."votes" add constraint "votes_pkey" PRIMARY KEY (id);
alter table "door"."accounts" add constraint "accounts_identifier_key" UNIQUE (identifier);
alter table "door"."definition_votes" add constraint "definition_votes_definition_id_account_id_key" UNIQUE (definition_id, account_id);
alter table "door"."flags" add constraint "flags_note_id_source_key" UNIQUE (note_id, source);
alter table "door"."lifts" add constraint "lifts_account_id_note_id_key" UNIQUE (account_id, note_id);
alter table "door"."reviews" add constraint "reviews_vote_id_key" UNIQUE (vote_id);
alter table "door"."seat_tokens" add constraint "seat_tokens_token_hash_key" UNIQUE (token_hash);
alter table "door"."votes" add constraint "votes_note_id_voter_id_key" UNIQUE (note_id, voter_id);
alter table "door"."accounts" add constraint "accounts_pen_name_required" CHECK (((pen_name IS NOT NULL) AND (btrim(pen_name) <> ''::text)));
alter table "door"."accounts" add constraint "accounts_role_check" CHECK ((role = ANY (ARRAY['pupil'::text, 'teacher'::text])));
alter table "door"."atlas_attention" add constraint "atlas_attention_seconds_check" CHECK ((seconds >= (0)::double precision));
alter table "door"."atlas_clearances" add constraint "atlas_clearances_attention_seconds_check" CHECK ((attention_seconds >= (0)::double precision));
alter table "door"."atlas_clearances" add constraint "atlas_clearances_box_check" CHECK ((box = ANY (ARRAY['england'::text, 'usa'::text, 'africa'::text, 'australia'::text, 'india'::text, 'world'::text])));
alter table "door"."club_members" add constraint "club_members_role_check" CHECK ((role = ANY (ARRAY['host'::text, 'member'::text])));
alter table "door"."data_requests" add constraint "data_requests_status_check" CHECK ((status = ANY (ARRAY['requested'::text, 'done'::text, 'declined'::text])));
alter table "door"."definition_votes" add constraint "definition_votes_value_check" CHECK ((value = ANY (ARRAY['-1'::integer, 1])));
alter table "door"."definitions" add constraint "definitions_cefr_check" CHECK ((cefr = ANY (ARRAY['C1'::text, 'C2'::text])));
alter table "door"."flags" add constraint "flags_status_check" CHECK ((status = ANY (ARRAY['open'::text, 'reviewed'::text, 'cleared'::text])));
alter table "door"."game_content" add constraint "game_content_kind_check" CHECK ((kind = ANY (ARRAY['item'::text, 'edge'::text, 'thesis'::text, 'metatext'::text])));
alter table "door"."intertext_links" add constraint "intertext_links_check" CHECK ((source_to >= source_from));
alter table "door"."intertext_links" add constraint "intertext_links_check1" CHECK ((target_to >= target_from));
alter table "door"."intertext_links" add constraint "intertext_links_relation_check" CHECK ((relation = ANY (ARRAY['echo'::text, 'source'::text, 'answer'::text, 'translation'::text, 'adaptation'::text])));
alter table "door"."intertext_links" add constraint "intertext_links_source_from_check" CHECK ((source_from >= 0));
alter table "door"."intertext_links" add constraint "intertext_links_status_check" CHECK ((status = ANY (ARRAY['listed'::text, 'contested'::text, 'removed'::text])));
alter table "door"."intertext_links" add constraint "intertext_links_target_from_check" CHECK ((target_from >= 0));
alter table "door"."intertext_links" add constraint "intertext_not_self" CHECK ((NOT ((source_book = target_book) AND (source_unit = target_unit))));
alter table "door"."messages" add constraint "messages_paste_meta_object" CHECK (((paste_meta IS NULL) OR (jsonb_typeof(paste_meta) = 'object'::text)));
alter table "door"."notes" add constraint "notes_paste_meta_object" CHECK (((paste_meta IS NULL) OR (jsonb_typeof(paste_meta) = 'object'::text)));
alter table "door"."notes" add constraint "notes_subtype_controlled" CHECK (((subtype IS NULL) OR ((tag = 'literature'::text) AND (subtype = ANY (ARRAY['character'::text, 'setting'::text, 'plot'::text, 'conflict'::text, 'theme'::text, 'narration'::text, 'structure_form'::text, 'foreshadowing'::text, 'figurative_language'::text, 'imagery'::text, 'sound_devices'::text, 'symbolism'::text, 'irony'::text, 'motif'::text, 'allusion'::text, 'tone'::text, 'mood'::text, 'diction'::text, 'syntax'::text, 'lineation'::text, 'context'::text]))) OR ((tag = 'argument'::text) AND (subtype = ANY (ARRAY['thesis'::text, 'commentary'::text, 'line_of_reasoning'::text, 'organisation'::text, 'sophistication'::text])))));
alter table "door"."notes" add constraint "notes_tag_controlled" CHECK (((tag IS NULL) OR (tag = ANY (ARRAY['observation'::text, 'reply'::text, 'discourse_prompt'::text, 'discourse_working'::text, 'discourse_done'::text, 'board_answer'::text, 'board_comment'::text, 'banner_choice'::text, 'esl'::text, 'Interpretation'::text, 'Character'::text, 'Narration'::text, 'Setting'::text, 'Structure'::text, 'Imagery'::text, 'Style'::text, 'Theme'::text, 'Conflict'::text, 'Pacing'::text, 'Speaker note'::text, 'Tone'::text, 'Figurative language'::text, 'Sound'::text, 'Rhythm and metre'::text, 'Line break'::text, 'Form'::text, 'Diction'::text, 'Turn'::text, 'Dialogue'::text, 'Staging'::text, 'Soliloquy'::text, 'Dramatic irony'::text, 'Language'::text, 'character'::text, 'imagery'::text, 'narration'::text, 'setting'::text, 'structure'::text, 'line'::text, 'enjambment'::text, 'rhythm'::text, 'rhyme'::text, 'sound'::text, 'image'::text, 'diction'::text, 'turn'::text, 'speech'::text, 'action'::text, 'want'::text, 'tactic'::text, 'subtext'::text, 'power'::text, 'staging'::text, 'address'::text, 'stage'::text, 'irony'::text, 'soliloquy'::text, 'pace'::text, 'silence'::text, 'literature'::text, 'argument'::text])) OR (tag ~~ 'claim:%'::text) OR (tag ~~ 'challenge:%'::text) OR (tag ~~ 'claim-verdict:%'::text) OR (tag ~~ 'claim-verdict-quarantine:%'::text) OR (tag ~~ 'checkpoint:%'::text) OR (tag ~~ 'checkpoint-judgment:%'::text) OR (tag ~~ 'gloss-debate:%'::text) OR (tag = 'moderation-anchor'::text)));
alter table "door"."reviews" add constraint "reviews_outcome_check" CHECK ((outcome = ANY (ARRAY['upheld'::text, 'failed'::text])));
alter table "door"."room_messages" add constraint "room_messages_kind_check" CHECK ((kind = ANY (ARRAY['message'::text, 'poll'::text])));
alter table "door"."room_messages" add constraint "room_messages_paste_meta_check" CHECK (((paste_meta IS NULL) OR (jsonb_typeof(paste_meta) = 'object'::text)));
alter table "door"."room_messages" add constraint "room_messages_segments_check" CHECK ((jsonb_typeof(segments) = 'array'::text));
alter table "door"."room_poll_votes" add constraint "room_poll_votes_option_index_check" CHECK ((option_index >= 0));
alter table "door"."steward_requests" add constraint "steward_requests_status_check" CHECK ((status = ANY (ARRAY['new'::text, 'created'::text, 'declined'::text])));
alter table "door"."traces" add constraint "traces_relation_check" CHECK ((relation = ANY (ARRAY['echo'::text, 'source'::text, 'answer'::text, 'translation'::text, 'adaptation'::text])));
alter table "door"."traces" add constraint "traces_status_check" CHECK ((status = ANY (ARRAY['listed'::text, 'vetoed'::text])));
alter table "door"."votes" add constraint "votes_reason_check" CHECK ((reason = ANY (ARRAY['off'::text, 'misread'::text, 'hostile'::text])));
alter table "door"."votes" add constraint "votes_value_check" CHECK ((value = ANY (ARRAY['-1'::integer, 1])));
alter table "door"."accounts" add constraint "accounts_banned_by_fkey" FOREIGN KEY (banned_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."assignments" add constraint "assignments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."assignments" add constraint "assignments_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."atlas_attention" add constraint "atlas_attention_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."atlas_clearances" add constraint "atlas_clearances_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."chat_messages" add constraint "chat_messages_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."chat_messages" add constraint "chat_messages_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."club_members" add constraint "club_members_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."club_members" add constraint "club_members_club_id_fkey" FOREIGN KEY (club_id) REFERENCES door.clubs(id) ON DELETE CASCADE;
alter table "door"."club_scores" add constraint "club_scores_club_id_fkey" FOREIGN KEY (club_id) REFERENCES door.clubs(id) ON DELETE CASCADE;
alter table "door"."club_texts" add constraint "club_texts_added_by_fkey" FOREIGN KEY (added_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."club_texts" add constraint "club_texts_club_id_fkey" FOREIGN KEY (club_id) REFERENCES door.clubs(id) ON DELETE CASCADE;
alter table "door"."clubs" add constraint "clubs_created_by_fkey" FOREIGN KEY (created_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."clubs" add constraint "clubs_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."data_requests" add constraint "data_requests_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."data_requests" add constraint "data_requests_handled_by_fkey" FOREIGN KEY (handled_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."definition_votes" add constraint "definition_votes_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."definition_votes" add constraint "definition_votes_definition_id_fkey" FOREIGN KEY (definition_id) REFERENCES door.definitions(id) ON DELETE CASCADE;
alter table "door"."definitions" add constraint "definitions_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."definitions" add constraint "definitions_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE SET NULL;
alter table "door"."devices" add constraint "devices_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."enrolment_tokens" add constraint "enrolment_tokens_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."enrolment_tokens" add constraint "enrolment_tokens_created_by_fkey" FOREIGN KEY (created_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."enrolment_tokens" add constraint "enrolment_tokens_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."events" add constraint "events_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."flags" add constraint "flags_note_id_fkey" FOREIGN KEY (note_id) REFERENCES door.notes(id) ON DELETE CASCADE;
alter table "door"."flags" add constraint "flags_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."handouts" add constraint "handouts_club_id_fkey" FOREIGN KEY (club_id) REFERENCES door.clubs(id) ON DELETE CASCADE;
alter table "door"."handouts" add constraint "handouts_created_by_fkey" FOREIGN KEY (created_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."handouts" add constraint "handouts_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."intertext_links" add constraint "intertext_links_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."lifts" add constraint "lifts_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."lifts" add constraint "lifts_note_id_fkey" FOREIGN KEY (note_id) REFERENCES door.notes(id) ON DELETE CASCADE;
alter table "door"."messages" add constraint "messages_note_id_fkey" FOREIGN KEY (note_id) REFERENCES door.notes(id) ON DELETE SET NULL;
alter table "door"."messages" add constraint "messages_reader_id_fkey" FOREIGN KEY (reader_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."messages" add constraint "messages_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."messages" add constraint "messages_sender_id_fkey" FOREIGN KEY (sender_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."messages" add constraint "messages_steward_id_fkey" FOREIGN KEY (steward_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."notes" add constraint "notes_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."notes" add constraint "notes_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES door.notes(id) ON DELETE CASCADE;
alter table "door"."notifications" add constraint "notifications_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."notifications" add constraint "notifications_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."notifications" add constraint "notifications_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE SET NULL;
alter table "door"."operator_totp_uses" add constraint "operator_totp_uses_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."push_subscriptions" add constraint "push_subscriptions_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."reading" add constraint "reading_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."reviews" add constraint "reviews_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."reviews" add constraint "reviews_vote_id_fkey" FOREIGN KEY (vote_id) REFERENCES door.votes(id) ON DELETE CASCADE;
alter table "door"."room_endorsements" add constraint "room_endorsements_message_id_fkey" FOREIGN KEY (message_id) REFERENCES door.room_messages(id) ON DELETE CASCADE;
alter table "door"."room_endorsements" add constraint "room_endorsements_teacher_id_fkey" FOREIGN KEY (teacher_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."room_events" add constraint "room_events_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."room_messages" add constraint "room_messages_author_id_fkey" FOREIGN KEY (author_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."room_messages" add constraint "room_messages_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES door.room_messages(id) ON DELETE CASCADE;
alter table "door"."room_messages" add constraint "room_messages_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."room_poll_votes" add constraint "room_poll_votes_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."room_poll_votes" add constraint "room_poll_votes_message_id_fkey" FOREIGN KEY (message_id) REFERENCES door.room_messages(id) ON DELETE CASCADE;
alter table "door"."seat_tokens" add constraint "seat_tokens_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."section_memberships" add constraint "section_memberships_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."section_memberships" add constraint "section_memberships_section_id_fkey" FOREIGN KEY (section_id) REFERENCES door.sections(id) ON DELETE CASCADE;
alter table "door"."sections" add constraint "sections_teacher_id_fkey" FOREIGN KEY (teacher_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."sessions" add constraint "sessions_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."sessions" add constraint "sessions_device_id_fkey" FOREIGN KEY (device_id) REFERENCES door.devices(id) ON DELETE SET NULL;
alter table "door"."standing" add constraint "standing_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."structure_marks" add constraint "structure_marks_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE SET NULL;
alter table "door"."traces" add constraint "traces_account_id_fkey" FOREIGN KEY (account_id) REFERENCES door.accounts(id) ON DELETE CASCADE;
alter table "door"."traces" add constraint "traces_source_note_id_fkey" FOREIGN KEY (source_note_id) REFERENCES door.notes(id) ON DELETE CASCADE;
alter table "door"."votes" add constraint "votes_note_id_fkey" FOREIGN KEY (note_id) REFERENCES door.notes(id) ON DELETE CASCADE;
alter table "door"."votes" add constraint "votes_voter_id_fkey" FOREIGN KEY (voter_id) REFERENCES door.accounts(id) ON DELETE CASCADE;

create unique index if not exists accounts_email_unique ON door.accounts USING btree (lower(email)) WHERE (email IS NOT NULL);
create unique index if not exists accounts_identifier_key ON door.accounts USING btree (identifier);
create index if not exists accounts_operator ON door.accounts USING btree (is_operator) WHERE (is_operator = true);
create unique index if not exists accounts_pkey ON door.accounts USING btree (id);
create unique index if not exists assignments_active_unique ON door.assignments USING btree (section_id, book, COALESCE(unit_key, unit)) WHERE (archived = false);
create unique index if not exists assignments_pkey ON door.assignments USING btree (id);
create index if not exists assignments_section ON door.assignments USING btree (section_id, archived, created_at DESC);
create index if not exists atlas_attention_account ON door.atlas_attention USING btree (account_id, book);
create unique index if not exists atlas_attention_pkey ON door.atlas_attention USING btree (account_id, book, unit);
create unique index if not exists atlas_clearances_pkey ON door.atlas_clearances USING btree (account_id, box);
create unique index if not exists challenges_pkey ON door.challenges USING btree (id);
create unique index if not exists chat_messages_pkey ON door.chat_messages USING btree (id);
create index if not exists chat_messages_room_idx ON door.chat_messages USING btree (section_id, book, created_at DESC);
create unique index if not exists claims_pkey ON door.claims USING btree (id);
create unique index if not exists club_members_pkey ON door.club_members USING btree (club_id, account_id);
create unique index if not exists club_scores_pkey ON door.club_scores USING btree (id);
create index if not exists club_scores_taken ON door.club_scores USING btree (taken_at DESC, league, "position");
create unique index if not exists club_texts_pkey ON door.club_texts USING btree (club_id, book);
create unique index if not exists clubs_pkey ON door.clubs USING btree (id);
create index if not exists clubs_section ON door.clubs USING btree (section_id, active);
create index if not exists data_requests_account ON door.data_requests USING btree (account_id, status);
create unique index if not exists data_requests_pkey ON door.data_requests USING btree (id);
create index if not exists data_requests_status ON door.data_requests USING btree (status, requested_at);
create unique index if not exists definition_votes_definition_id_account_id_key ON door.definition_votes USING btree (definition_id, account_id);
create unique index if not exists definition_votes_pkey ON door.definition_votes USING btree (id);
create index if not exists definitions_lookup ON door.definitions USING btree (book, chapter, lower(word), language) WHERE active;
create unique index if not exists definitions_pkey ON door.definitions USING btree (id);
create index if not exists definitions_section_lookup ON door.definitions USING btree (section_id, book, chapter) WHERE active;
create unique index if not exists devices_pkey ON door.devices USING btree (id);
create index if not exists door_events_account ON door.events USING btree (account_id, at DESC);
create index if not exists door_events_at ON door.events USING btree (at DESC);
create index if not exists door_events_kind ON door.events USING btree (kind, at DESC);
create index if not exists door_notes_account ON door.notes USING btree (account_id) WHERE (deleted_at IS NULL);
create index if not exists door_reading_account ON door.reading USING btree (account_id);
create index if not exists door_sessions_expiry ON door.sessions USING btree (expires_at);
create unique index if not exists enrolment_tokens_pkey ON door.enrolment_tokens USING btree (id);
create unique index if not exists events_one_game_session_per_week ON door.events USING btree (account_id, unit, date_trunc('week'::text, at, 'Asia/Shanghai'::text)) WHERE (kind = 'game-session'::text);
create unique index if not exists events_one_work_read ON door.events USING btree (account_id, unit) WHERE (kind = 'work-read'::text);
create unique index if not exists events_pkey ON door.events USING btree (id);
create index if not exists flags_note ON door.flags USING btree (note_id);
create unique index if not exists flags_note_id_source_key ON door.flags USING btree (note_id, source);
create index if not exists flags_open ON door.flags USING btree (status, urgent DESC, created_at DESC);
create unique index if not exists flags_pkey ON door.flags USING btree (id);
create index if not exists game_content_lookup ON door.game_content USING btree (kind, book, unit, published);
create unique index if not exists game_content_pkey ON door.game_content USING btree (id);
create index if not exists game_content_published ON door.game_content USING btree (kind, published);
create index if not exists handouts_club ON door.handouts USING btree (club_id);
create unique index if not exists handouts_pkey ON door.handouts USING btree (id);
create index if not exists handouts_section ON door.handouts USING btree (section_id);
create unique index if not exists health_pkey ON door.health USING btree (id);
create unique index if not exists intertext_links_once ON door.intertext_links USING btree (account_id, source_book, source_unit, source_from, source_to, target_book, target_unit, target_from, target_to, relation);
create unique index if not exists intertext_links_pkey ON door.intertext_links USING btree (id);
create index if not exists intertext_links_source ON door.intertext_links USING btree (source_book, source_unit, created_at DESC);
create index if not exists intertext_links_target ON door.intertext_links USING btree (target_book, target_unit, created_at DESC);
create unique index if not exists leaf_requirements_pkey ON door.leaf_requirements USING btree (unit, leaf);
create index if not exists lifts_account ON door.lifts USING btree (account_id, created_at DESC);
create unique index if not exists lifts_account_id_note_id_key ON door.lifts USING btree (account_id, note_id);
create index if not exists lifts_note ON door.lifts USING btree (note_id);
create unique index if not exists lifts_pkey ON door.lifts USING btree (id);
create index if not exists messages_note ON door.messages USING btree (note_id) WHERE (note_id IS NOT NULL);
create unique index if not exists messages_pkey ON door.messages USING btree (id);
create index if not exists messages_reader ON door.messages USING btree (reader_id, created_at DESC);
create index if not exists messages_steward ON door.messages USING btree (steward_id, created_at DESC);
create index if not exists messages_thread ON door.messages USING btree (section_id, reader_id, steward_id, created_at);
create index if not exists messages_urgent ON door.messages USING btree (urgent) WHERE urgent;
create index if not exists notes_held ON door.notes USING btree (held_at) WHERE (held_at IS NOT NULL);
create unique index if not exists notes_one_per_range ON door.notes USING btree (account_id, unit, from_word, to_word) WHERE ((parent_id IS NULL) AND (deleted_at IS NULL));
create index if not exists notes_parent ON door.notes USING btree (parent_id);
create unique index if not exists notes_pkey ON door.notes USING btree (id);
create index if not exists notes_thread ON door.notes USING btree (thread_id);
create unique index if not exists notifications_pkey ON door.notifications USING btree (id);
create index if not exists notifications_unread_idx ON door.notifications USING btree (account_id, created_at DESC) WHERE (read_at IS NULL);
create unique index if not exists operator_totp_uses_pkey ON door.operator_totp_uses USING btree (account_id);
create index if not exists push_subscriptions_account ON door.push_subscriptions USING btree (account_id);
create unique index if not exists push_subscriptions_pkey ON door.push_subscriptions USING btree (endpoint);
create unique index if not exists quote_corpus_pkey ON door.quote_corpus USING btree (chunk_key);
create index if not exists quote_corpus_tsv_idx ON door.quote_corpus USING gin (tsv);
create unique index if not exists quote_corpus_unit_chunk_idx ON door.quote_corpus USING btree (unit_key, chunk_index);
create index if not exists quote_corpus_unit_range_idx ON door.quote_corpus USING btree (unit_key, word_start, word_end);
create unique index if not exists rate_limits_pkey ON door.rate_limits USING btree (key);
create unique index if not exists reading_pkey ON door.reading USING btree (account_id, unit, leaf);
create unique index if not exists reviews_pkey ON door.reviews USING btree (id);
create index if not exists reviews_teacher ON door.reviews USING btree (reviewed_by, created_at DESC);
create index if not exists reviews_vote ON door.reviews USING btree (vote_id);
create unique index if not exists reviews_vote_id_key ON door.reviews USING btree (vote_id);
create unique index if not exists room_endorsements_pkey ON door.room_endorsements USING btree (message_id, teacher_id);
create unique index if not exists room_events_pkey ON door.room_events USING btree (seq);
create index if not exists room_events_section_seq_idx ON door.room_events USING btree (section_id, seq);
create unique index if not exists room_messages_client_idx ON door.room_messages USING btree (section_id, author_id, client_id) WHERE (client_id IS NOT NULL);
create index if not exists room_messages_parent_created_idx ON door.room_messages USING btree (parent_id, created_at);
create unique index if not exists room_messages_pkey ON door.room_messages USING btree (id);
create index if not exists room_messages_section_created_idx ON door.room_messages USING btree (section_id, created_at);
create unique index if not exists room_poll_votes_pkey ON door.room_poll_votes USING btree (message_id, account_id);
create unique index if not exists schema_migrations_pkey ON door.schema_migrations USING btree (version);
create index if not exists seat_tokens_account ON door.seat_tokens USING btree (account_id);
create unique index if not exists seat_tokens_pkey ON door.seat_tokens USING btree (id);
create unique index if not exists seat_tokens_token_hash_key ON door.seat_tokens USING btree (token_hash);
create unique index if not exists section_memberships_active_unique ON door.section_memberships USING btree (section_id, account_id) WHERE (ended_at IS NULL);
create unique index if not exists section_memberships_pkey ON door.section_memberships USING btree (section_id, account_id, started_at);
create unique index if not exists sections_pkey ON door.sections USING btree (id);
create unique index if not exists sessions_pkey ON door.sessions USING btree (id);
create unique index if not exists settings_pkey ON door.settings USING btree (key);
create unique index if not exists standing_pkey ON door.standing USING btree (account_id, field_key);
create unique index if not exists steward_requests_pkey ON door.steward_requests USING btree (id);
create index if not exists steward_requests_queue ON door.steward_requests USING btree (status, created_at);
create unique index if not exists structure_marks_pkey ON door.structure_marks USING btree (id);
create index if not exists structure_marks_unit ON door.structure_marks USING btree (book, chapter, active);
create unique index if not exists traces_pkey ON door.traces USING btree (id);
create index if not exists traces_source ON door.traces USING btree (source_note_id);
create index if not exists traces_target ON door.traces USING btree (target_book, status);
create unique index if not exists verdicts_pkey ON door.verdicts USING btree (id);
create index if not exists votes_note ON door.votes USING btree (note_id);
create unique index if not exists votes_note_id_voter_id_key ON door.votes USING btree (note_id, voter_id);
create unique index if not exists votes_pkey ON door.votes USING btree (id);
create index if not exists votes_voter ON door.votes USING btree (voter_id);

-- function: consume_operator_totp
CREATE OR REPLACE FUNCTION door.consume_operator_totp(p_account uuid, p_step bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'door', 'pg_catalog'
AS $function$
declare
  changed integer;
begin
  insert into door.operator_totp_uses (account_id, last_step)
  values (p_account, p_step)
  on conflict (account_id) do update
    set last_step = excluded.last_step,
        updated_at = now()
    where door.operator_totp_uses.last_step < excluded.last_step;
  get diagnostics changed = row_count;
  return changed > 0;
end
$function$;
revoke all on function "door"."consume_operator_totp"(p_account uuid, p_step bigint) from public;
grant execute on function "door"."consume_operator_totp"(p_account uuid, p_step bigint) to service_role;

-- function: erase_account
CREATE OR REPLACE FUNCTION door.erase_account(p_account uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'door', 'pg_catalog'
AS $function$
declare
  c jsonb := '{}'::jsonb;
  n integer;
  is_op boolean;
begin
  if p_account is null then
    raise exception 'account required';
  end if;
  select is_operator into is_op from door.accounts where id = p_account;
  if is_op is null then
    return jsonb_build_object('ok', false, 'error', 'account not found');
  end if;
  if is_op then
    raise exception 'operator account cannot be erased';
  end if;

  delete from door.events where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('events', n);

  delete from door.room_events where actor_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_events', n);

  delete from door.notifications where account_id = p_account or actor_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('notifications', n);

  delete from door.enrolment_tokens where account_id = p_account or created_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('enrolment_tokens', n);

  delete from door.definitions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('definitions', n);

  delete from door.club_texts where added_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('club_texts', n);

  delete from door.structure_marks where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('structure_marks', n);

  delete from door.chat_messages where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('chat_messages', n);

  delete from door.challenges where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('challenges', n);

  delete from door.claims where created_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('claims', n);

  delete from door.flags where reviewed_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('flags_reviewed', n);

  delete from door.reviews where reviewed_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('reviews', n);

  delete from door.messages where reader_id = p_account or sender_id = p_account or steward_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('messages', n);

  delete from door.room_messages where author_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_messages', n);

  delete from door.notes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('notes', n);

  delete from door.reading where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('reading', n);

  delete from door.intertext_links where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('intertext_links', n);

  delete from door.lifts where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('lifts', n);

  delete from door.traces where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('traces', n);

  delete from door.votes where voter_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('votes', n);

  delete from door.definition_votes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('definition_votes', n);

  delete from door.room_poll_votes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_poll_votes', n);

  delete from door.room_endorsements where teacher_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_endorsements', n);

  delete from door.push_subscriptions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('push_subscriptions', n);

  delete from door.sessions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('sessions', n);

  delete from door.devices where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('devices', n);

  delete from door.seat_tokens where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('seat_tokens', n);

  delete from door.section_memberships where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('memberships', n);

  delete from door.club_members where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('club_members', n);

  delete from door.atlas_attention where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('atlas_attention', n);

  delete from door.atlas_clearances where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('atlas_clearances', n);

  delete from door.standing where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('standing', n);

  delete from door.data_requests where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('data_requests', n);

  delete from door.accounts where id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('accounts', n);

  return c || jsonb_build_object('ok', true);
end
$function$;
revoke all on function "door"."erase_account"(p_account uuid) from public;
grant execute on function "door"."erase_account"(p_account uuid) to service_role;

-- function: game_content_touch
CREATE OR REPLACE FUNCTION door.game_content_touch()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;
revoke all on function "door"."game_content_touch"() from public;
grant execute on function "door"."game_content_touch"() to service_role;

-- function: rate_hit
CREATE OR REPLACE FUNCTION door.rate_hit(p_key text, p_max integer, p_window_seconds integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'door', 'public'
AS $function$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  insert into door.rate_limits as rl (key, window_start, count)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set count = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds::double precision) then 1
          else rl.count + 1
        end,
        window_start = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds::double precision) then v_now
          else rl.window_start
        end
  returning rl.count into v_count;
  -- Keep the table small without needing a cron job.
  if random() < 0.02 then
    delete from door.rate_limits where window_start < v_now - interval '1 day';
  end if;
  return v_count > p_max;
end;
$function$;
revoke all on function "door"."rate_hit"(p_key text, p_max integer, p_window_seconds integer) from public;
grant execute on function "door"."rate_hit"(p_key text, p_max integer, p_window_seconds integer) to service_role;

-- function: search_quote_units
CREATE OR REPLACE FUNCTION door.search_quote_units(p_tsquery text, p_limit integer DEFAULT 6)
 RETURNS TABLE(chunk_key text, unit_key text, word_start integer, word_end integer, book_slug text, chapter text, unit_title text, book_title text, author text, genre text, href text, text text, headline text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'door', 'public'
AS $function$
  with q as (
    select to_tsquery('english', coalesce(p_tsquery, '')) as query
  ),
  matches as (
    select
      c.*,
      ts_rank(c.tsv, q.query) as rank
    from door.quote_corpus c
    cross join q
    where q.query <> ''::tsquery
      and c.tsv @@ q.query
  ),
  best as (
    -- One best chunk per unit keeps results varied; the chunk's word_start is
    -- added to local indices so the quote still points at the full unit.
    select distinct on (unit_key) *
    from matches
    order by unit_key, rank desc, chunk_index asc
  ),
  top as (
    select *
    from best
    order by rank desc, char_length(text) asc, book_title asc, chapter asc
    limit least(greatest(coalesce(p_limit, 6), 1), 12)
  )
  select
    t.chunk_key, t.unit_key, t.word_start, t.word_end,
    t.book_slug, t.chapter, t.unit_title, t.book_title, t.author, t.genre, t.href, t.text,
    ts_headline(
      'english',
      t.text,
      q.query,
      'StartSel=⟦, StopSel=⟧, MaxWords=34, MinWords=16, MaxFragments=0, ShortWord=1, HighlightAll=false'
    ) as headline
  from top t
  cross join q
  order by
    t.rank desc,
    char_length(t.text) asc,
    t.book_title asc,
    t.chapter asc;
$function$;
revoke all on function "door"."search_quote_units"(p_tsquery text, p_limit integer) from public;
grant execute on function "door"."search_quote_units"(p_tsquery text, p_limit integer) to service_role;

create table if not exists door.schema_migrations (
  version text primary key,
  checksum text not null,
  applied_at timestamptz not null default now()
);

grant usage on schema door to service_role;
grant all on all tables in schema door to service_role;
grant all on all sequences in schema door to service_role;
grant all on all routines in schema door to service_role;
revoke all on schema door from public;
revoke all on all tables in schema door from public;
notify pgrst, 'reload schema';
