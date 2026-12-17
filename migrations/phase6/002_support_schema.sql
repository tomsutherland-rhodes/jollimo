-- Jollimo phase 6: support entities for the single-ontology target
-- DRAFT / NOT APPLIED. Requires 001_target_schema.sql first.
--
-- These entities carry current reading/classroom features that the first
-- ontology draft did not enumerate. They remain in the semantic schemas:
--   reading   definitions, annotation reactions, traces, structure marks,
--             leaf requirements/state and reading game content
--   learning  Circle texts, handouts, chat/message context and participants
--
-- Peripheral IDs that already exist as UUIDs in the live door schema keep UUID
-- identity so the migration can preserve the original rows. (Annotation and
-- other core ontology IDs remain ULIDs.)

BEGIN;

-- ---------------------------------------------------------------------------
-- Reading support entities
-- ---------------------------------------------------------------------------

CREATE TABLE reading.definition (
  id                    uuid PRIMARY KEY,
  publication_id        catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id               catalog.ulid REFERENCES catalog.unit(id),
  club_id               uuid REFERENCES learning.club(id),
  word                  text NOT NULL,
  language              text NOT NULL,
  cefr                  text,
  body                  text NOT NULL,
  example               text,
  quote                 text,
  contributor_account_id uuid REFERENCES reading.account(id),
  active                boolean NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX definition_publication_idx ON reading.definition (publication_id, active);

CREATE TABLE reading.definition_vote (
  id                    uuid PRIMARY KEY,
  definition_id         uuid NOT NULL REFERENCES reading.definition(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  value                 integer NOT NULL CHECK (value IN (-1, 0, 1)),
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT definition_vote_once_key UNIQUE (definition_id, account_id)
);

CREATE TABLE reading.annotation_vote (
  id                    uuid PRIMARY KEY,
  annotation_id         catalog.ulid NOT NULL REFERENCES reading.annotation(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  value                 smallint NOT NULL CHECK (value IN (-1, 0, 1)),
  reason                text,
  restatement           text NOT NULL DEFAULT '',
  q                     numeric,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX annotation_vote_annotation_idx ON reading.annotation_vote (annotation_id);

CREATE TABLE reading.annotation_vote_review (
  id                    uuid PRIMARY KEY,
  annotation_vote_id    uuid NOT NULL UNIQUE REFERENCES reading.annotation_vote(id),
  outcome               text NOT NULL CHECK (outcome IN ('upheld', 'failed')),
  note                  text,
  reviewed_by           uuid NOT NULL REFERENCES reading.account(id),
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reading.annotation_lift (
  id                    uuid PRIMARY KEY,
  annotation_id         catalog.ulid NOT NULL REFERENCES reading.annotation(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  reason                text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX annotation_lift_annotation_idx ON reading.annotation_lift (annotation_id);

CREATE TABLE reading.annotation_trace (
  id                    uuid PRIMARY KEY,
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  source_annotation_id  catalog.ulid NOT NULL REFERENCES reading.annotation(id),
  target_publication_id catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  target_unit_id        catalog.ulid REFERENCES catalog.unit(id),
  relation              text NOT NULL,
  evidence              text,
  status                text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reading.structure_mark (
  id                    uuid PRIMARY KEY,
  publication_id        catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id               catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  kind                  text NOT NULL,
  from_word             integer NOT NULL,
  to_word               integer NOT NULL,
  quote                 text,
  label                 text,
  account_id            uuid REFERENCES reading.account(id),
  created_at            timestamptz NOT NULL DEFAULT now(),
  active                boolean NOT NULL DEFAULT true,
  CHECK (to_word >= from_word)
);

CREATE TABLE reading.leaf_requirement (
  unit_id               catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  leaf                  integer NOT NULL,
  words                 integer NOT NULL,
  need                  real NOT NULL,
  PRIMARY KEY (unit_id, leaf)
);

CREATE TABLE reading.leaf_state (
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  unit_id               catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  leaf                  integer NOT NULL,
  seconds               integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  last_beat             timestamptz,
  PRIMARY KEY (account_id, unit_id, leaf)
);

CREATE TABLE reading.standing (
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  unit_id               catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  field_key             text NOT NULL,
  value                 numeric NOT NULL DEFAULT 0,
  updated_at            timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, unit_id),
  UNIQUE (account_id, field_key)
);

CREATE TABLE reading.game_content (
  id                    text PRIMARY KEY,
  kind                  text NOT NULL,
  publication_id        catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id               catalog.ulid REFERENCES catalog.unit(id),
  slug                  text NOT NULL,
  body                  jsonb NOT NULL,
  published             boolean NOT NULL DEFAULT false,
  version               integer NOT NULL DEFAULT 1,
  updated_at            timestamptz NOT NULL DEFAULT now()
);

-- Fields needed to preserve currently served reading surfaces.
ALTER TABLE reading.account
  ADD COLUMN is_operator boolean NOT NULL DEFAULT false,
  ADD COLUMN banned_at timestamptz,
  ADD COLUMN ban_reason text,
  ADD COLUMN banned_by uuid REFERENCES reading.account(id),
  ADD COLUMN consent_mode text;

ALTER TABLE reading.annotation
  ADD COLUMN tag text NOT NULL DEFAULT 'observation',
  ADD COLUMN subtype text,
  ADD COLUMN parent_id catalog.ulid REFERENCES reading.annotation(id),
  ADD COLUMN held_at timestamptz,
  ADD COLUMN held_reason text;

ALTER TABLE reading.notification
  ADD COLUMN club_id uuid REFERENCES learning.club(id),
  ADD COLUMN actor_id uuid REFERENCES reading.account(id),
  ADD COLUMN target_url text,
  ADD COLUMN preview text,
  ADD COLUMN dismissed_at timestamptz;

ALTER TABLE reading.intertext_link
  ADD COLUMN relation text,
  ADD COLUMN evidence text,
  ADD COLUMN from_quote text,
  ADD COLUMN from_start integer,
  ADD COLUMN from_end integer,
  ADD COLUMN to_quote text,
  ADD COLUMN to_start integer,
  ADD COLUMN to_end integer;

-- ---------------------------------------------------------------------------
-- Learning support entities and message/chat context
-- ---------------------------------------------------------------------------

ALTER TABLE learning.conversation
  ADD COLUMN kind text NOT NULL DEFAULT 'thread',
  ADD COLUMN context_annotation_id catalog.ulid REFERENCES reading.annotation(id),
  ADD COLUMN context_quote text;

ALTER TABLE learning.message
  ADD COLUMN read_at timestamptz,
  ADD COLUMN held boolean NOT NULL DEFAULT false,
  ADD COLUMN kind text NOT NULL DEFAULT 'message',
  ADD COLUMN state text;

CREATE TABLE learning.message_vote (
  id                    uuid PRIMARY KEY,
  message_id            catalog.ulid NOT NULL REFERENCES learning.message(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  value                 smallint NOT NULL CHECK (value IN (-1, 0, 1)),
  reason                text,
  restatement           text NOT NULL DEFAULT '',
  q                     numeric,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_vote_message_idx ON learning.message_vote (message_id);

CREATE TABLE learning.conversation_participant (
  conversation_id       catalog.ulid NOT NULL REFERENCES learning.conversation(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  role                  text NOT NULL,
  PRIMARY KEY (conversation_id, account_id)
);

CREATE TABLE learning.circle_text (
  circle_id             uuid NOT NULL REFERENCES learning.circle(id),
  publication_id        catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  added_by              uuid REFERENCES reading.account(id),
  added_at              timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, publication_id)
);

CREATE TABLE learning.handout (
  id                    uuid PRIMARY KEY,
  club_id               uuid REFERENCES learning.club(id),       -- current section_id
  circle_id             uuid REFERENCES learning.circle(id),     -- current club_id
  created_by            uuid REFERENCES reading.account(id),
  title                 text NOT NULL,
  source                text NOT NULL,
  body                  text NOT NULL,
  words                 integer NOT NULL,
  permission            boolean NOT NULL,
  accepted_at           timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  archived_at           timestamptz
);

CREATE TABLE learning.membership_history (
  id                    uuid PRIMARY KEY,
  club_id               uuid NOT NULL REFERENCES learning.club(id),
  account_id            uuid NOT NULL REFERENCES reading.account(id),
  role                  text NOT NULL CHECK (role IN ('reader', 'club_lead')),
  joined_at             timestamptz NOT NULL,
  left_at               timestamptz,
  CHECK (left_at IS NULL OR left_at >= joined_at),
  CONSTRAINT membership_history_once_key UNIQUE (club_id, account_id, joined_at)
);
CREATE INDEX membership_history_club_idx ON learning.membership_history (club_id, joined_at);

COMMIT;
