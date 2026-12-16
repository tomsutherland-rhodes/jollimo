-- Jollimo phase 6: target ontology schema
-- DRAFT / NOT APPLIED. See migrations/phase6/README.md before running.
--
-- This creates the four semantic schemas from docs/ONTOLOGY-V2.md:
-- catalog, reading, learning and assessment.
-- Authentication, sessions, devices, push transport, settings and operator
-- workflows remain infrastructure and are intentionally not redefined here.
--
-- IDs:
--   catalog.ulid is the 26-character Crockford ULID text domain used by the
--   catalog, learning and assessment entities. reading.account and club/circle
--   entities keep UUID identity because those IDs are already referenced by the
--   authentication and membership infrastructure.

BEGIN;

CREATE SCHEMA IF NOT EXISTS catalog;
CREATE SCHEMA IF NOT EXISTS reading;
CREATE SCHEMA IF NOT EXISTS learning;
CREATE SCHEMA IF NOT EXISTS assessment;

CREATE DOMAIN catalog.ulid AS text
  CHECK (VALUE ~ '^[0-9A-HJKMNP-TV-Z]{26}$');

-- ---------------------------------------------------------------------------
-- Identity/account (ontology Account; auth infrastructure references this id)
-- ---------------------------------------------------------------------------

CREATE TABLE reading.account (
  id                 uuid PRIMARY KEY,
  identifier         text NOT NULL UNIQUE,
  role               text NOT NULL CHECK (role IN ('pupil', 'teacher')),
  pen_name           text,
  provenance         text NOT NULL,
  active             boolean NOT NULL DEFAULT true,
  archived_at        timestamptz,
  archived_by        uuid REFERENCES reading.account(id),
  consent_by         uuid REFERENCES reading.account(id),
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

CREATE TABLE catalog.work (
  id                 catalog.ulid PRIMARY KEY,
  canonical_slug     text NOT NULL UNIQUE,
  title              text NOT NULL,
  original_language  text NOT NULL,
  first_publication  date,
  status             text NOT NULL CHECK (status IN ('public', 'archive', 'withdrawn')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE catalog.agent (
  id                 catalog.ulid PRIMARY KEY,
  kind               text NOT NULL CHECK (kind IN ('person', 'organisation', 'pseudonym')),
  preferred_name     text NOT NULL,
  sort_name          text NOT NULL,
  birth              date,
  death              date,
  wikidata_id        text,
  viaf_id            text,
  openlibrary_id     text
);

CREATE TABLE catalog.expression (
  id                 catalog.ulid PRIMARY KEY,
  work_id            catalog.ulid NOT NULL REFERENCES catalog.work(id),
  kind               text NOT NULL CHECK (kind IN ('original', 'translation', 'adaptation', 'revision', 'abridgement')),
  language           text NOT NULL,
  title              text NOT NULL,
  date               date,
  derived_from       catalog.ulid REFERENCES catalog.expression(id)
);
CREATE INDEX expression_work_idx ON catalog.expression (work_id);

CREATE TABLE catalog.rights_statement (
  id                 catalog.ulid PRIMARY KEY,
  status             text NOT NULL CHECK (status IN ('public_domain', 'licensed', 'unknown')),
  basis              text,
  jurisdictions      text[] NOT NULL DEFAULT '{}',
  available_from     date,
  license_uri        text,
  source             text,
  confidence         text NOT NULL CHECK (confidence IN ('verified', 'probable', 'unknown')),
  note               text
);

CREATE TABLE catalog.publication (
  id                 catalog.ulid PRIMARY KEY,
  expression_id      catalog.ulid NOT NULL REFERENCES catalog.expression(id),
  slug               text NOT NULL UNIQUE,
  publisher          text,
  place              text,
  year               integer,
  format             text NOT NULL CHECK (format IN ('text', 'epub', 'pdf', 'audio', 'print')),
  source             text,
  source_url         text,
  rights_id          catalog.ulid NOT NULL REFERENCES catalog.rights_statement(id),
  status             text NOT NULL CHECK (status IN ('active', 'superseded', 'withdrawn')),
  text_hash          text NOT NULL,
  ocr_status         text NOT NULL DEFAULT 'none' CHECK (ocr_status IN ('none', 'raw', 'corrected')),
  proofread          boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX publication_expression_idx ON catalog.publication (expression_id);

CREATE TABLE catalog.asset (
  id                 catalog.ulid PRIMARY KEY,
  storage_key        text NOT NULL,
  media_type         text NOT NULL,
  bytes              bigint NOT NULL CHECK (bytes >= 0),
  sha256             text NOT NULL
);

CREATE TABLE catalog.unit (
  id                 catalog.ulid PRIMARY KEY,
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  ordinal            integer NOT NULL CHECK (ordinal > 0),
  title              text NOT NULL,
  word_count         integer NOT NULL CHECK (word_count >= 0),
  content_asset_id   catalog.ulid NOT NULL REFERENCES catalog.asset(id),
  text_hash          text NOT NULL,
  CONSTRAINT unit_publication_ordinal_key UNIQUE (publication_id, ordinal)
);
CREATE INDEX unit_publication_idx ON catalog.unit (publication_id);

CREATE TABLE catalog.contribution (
  id                 catalog.ulid PRIMARY KEY,
  agent_id           catalog.ulid NOT NULL REFERENCES catalog.agent(id),
  work_id            catalog.ulid NOT NULL REFERENCES catalog.work(id),
  expression_id      catalog.ulid REFERENCES catalog.expression(id),
  role               text NOT NULL CHECK (role IN ('author', 'translator', 'editor', 'illustrator', 'narrator', 'adaptor')),
  ordinal            integer NOT NULL
);
CREATE INDEX contribution_work_idx ON catalog.contribution (work_id);

CREATE TABLE catalog.publication_event (
  id                 catalog.ulid PRIMARY KEY,
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  kind               text NOT NULL CHECK (kind IN ('first_publication', 'this_edition', 'translation', 'reissue')),
  date               date NOT NULL,
  place              text,
  publisher          text,
  confidence         text NOT NULL CHECK (confidence IN ('verified', 'probable', 'unknown')),
  source             text,
  checked_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX publication_event_publication_idx ON catalog.publication_event (publication_id);

CREATE TABLE catalog.subject (
  id                 catalog.ulid PRIMARY KEY,
  scheme             text NOT NULL,
  label              text NOT NULL,
  parent_id          catalog.ulid REFERENCES catalog.subject(id)
);

CREATE TABLE catalog.work_subject (
  work_id            catalog.ulid NOT NULL REFERENCES catalog.work(id),
  subject_id         catalog.ulid NOT NULL REFERENCES catalog.subject(id),
  PRIMARY KEY (work_id, subject_id)
);

CREATE TABLE catalog.collection (
  id                 catalog.ulid PRIMARY KEY,
  slug               text NOT NULL UNIQUE,
  title              text NOT NULL,
  kind               text NOT NULL CHECK (kind IN ('shelf', 'course', 'canon')),
  description        text,
  visibility         text NOT NULL
);

CREATE TABLE catalog.collection_item (
  collection_id      catalog.ulid NOT NULL REFERENCES catalog.collection(id),
  work_id            catalog.ulid NOT NULL REFERENCES catalog.work(id),
  ordinal            integer NOT NULL,
  note               text,
  added_by           uuid REFERENCES reading.account(id),
  PRIMARY KEY (collection_id, work_id)
);

CREATE TABLE catalog.lens (
  id                 catalog.ulid PRIMARY KEY,
  label              text NOT NULL,
  scope              text NOT NULL,
  color              text,
  description        text
);

CREATE TABLE catalog.work_lens (
  work_id            catalog.ulid NOT NULL REFERENCES catalog.work(id),
  lens_id            catalog.ulid NOT NULL REFERENCES catalog.lens(id),
  weight             numeric,
  source             text,
  PRIMARY KEY (work_id, lens_id)
);

CREATE TABLE catalog.identifier (
  id                 catalog.ulid PRIMARY KEY,
  entity_type        text NOT NULL,
  entity_id          text NOT NULL,
  scheme             text NOT NULL,
  value              text NOT NULL,
  url                text,
  confidence         text,
  CONSTRAINT identifier_scheme_value_key UNIQUE (scheme, value)
);

CREATE TABLE catalog.slug_alias (
  slug               text NOT NULL,
  entity_type        text NOT NULL,
  entity_id          text NOT NULL,
  is_canonical       boolean NOT NULL DEFAULT false,
  PRIMARY KEY (slug, entity_type)
);

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

CREATE TABLE reading.reading_event (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id            catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  kind               text NOT NULL CHECK (kind IN ('open', 'heartbeat', 'complete', 'annotate')),
  seconds            integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  position           jsonb,
  occurred_at        timestamptz NOT NULL,
  client             text,
  idempotency_key    text NOT NULL UNIQUE
);
CREATE INDEX reading_event_account_idx ON reading.reading_event (account_id, occurred_at);
CREATE INDEX reading_event_unit_idx ON reading.reading_event (unit_id, occurred_at);

CREATE TABLE reading.reading_state (
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  completion         numeric NOT NULL DEFAULT 0,
  last_unit_id       catalog.ulid REFERENCES catalog.unit(id),
  last_position      jsonb,
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, publication_id)
);

CREATE TABLE reading.annotation (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id            catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  body               text NOT NULL,
  visibility         text NOT NULL CHECK (visibility IN ('private', 'club', 'public')),
  thread_id          catalog.ulid REFERENCES reading.annotation(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz
);
CREATE INDEX annotation_account_idx ON reading.annotation (account_id);
CREATE INDEX annotation_unit_idx ON reading.annotation (unit_id);

CREATE TABLE reading.selector (
  annotation_id      catalog.ulid PRIMARY KEY REFERENCES reading.annotation(id),
  quote              text NOT NULL,
  prefix             text NOT NULL DEFAULT '',
  suffix             text NOT NULL DEFAULT '',
  start_offset       integer NOT NULL CHECK (start_offset >= 0),
  end_offset         integer NOT NULL CHECK (end_offset >= start_offset),
  text_hash          text NOT NULL
);

CREATE TABLE reading.intertext_link (
  id                 catalog.ulid PRIMARY KEY,
  from_publication_id catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  from_unit_id       catalog.ulid REFERENCES catalog.unit(id),
  to_work_id         catalog.ulid NOT NULL REFERENCES catalog.work(id),
  to_unit_id         catalog.ulid REFERENCES catalog.unit(id),
  created_by         uuid NOT NULL REFERENCES reading.account(id),
  note               text,
  status             text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reading.notification (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  kind               text NOT NULL,
  object_type        text,
  object_id          text,
  read_at            timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_account_idx ON reading.notification (account_id, created_at);

CREATE TABLE reading.attention_event (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id            catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  seconds            integer NOT NULL CHECK (seconds >= 0),
  occurred_at        timestamptz NOT NULL
);
CREATE INDEX attention_event_account_idx ON reading.attention_event (account_id, occurred_at);

CREATE TABLE reading.atlas_clearance (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  lens_id            catalog.ulid REFERENCES catalog.lens(id),
  gateway_work_id    catalog.ulid REFERENCES catalog.work(id),
  attention_seconds  integer NOT NULL DEFAULT 0 CHECK (attention_seconds >= 0),
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- Target entity required by the assessment ledger. Current checkpoints are
-- private notes with a checkpoint:* tag; see ONTOLOGY-V2 §7.2 and §14 Q7.
CREATE TABLE reading.checkpoint_response (
  id                 catalog.ulid PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id            catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  prompt_key         text NOT NULL,
  prompt             text NOT NULL,
  response           text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  CONSTRAINT checkpoint_response_prompt_key UNIQUE (account_id, unit_id, prompt_key)
);

-- ---------------------------------------------------------------------------
-- Learning
-- ---------------------------------------------------------------------------

CREATE TABLE learning.club (
  id                 uuid PRIMARY KEY,
  name               text NOT NULL,
  owner_account_id   uuid NOT NULL REFERENCES reading.account(id),
  status             text NOT NULL CHECK (status IN ('active', 'archived')),
  archived_at        timestamptz,
  archived_by        uuid REFERENCES reading.account(id),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.membership (
  id                 uuid PRIMARY KEY,
  club_id            uuid NOT NULL REFERENCES learning.club(id),
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  role               text NOT NULL CHECK (role IN ('reader', 'club_lead')),
  status             text NOT NULL CHECK (status IN ('active', 'left')),
  joined_at          timestamptz NOT NULL DEFAULT now(),
  left_at            timestamptz,
  CONSTRAINT membership_club_account_key UNIQUE (club_id, account_id)
);

CREATE TABLE learning.circle (
  id                 uuid PRIMARY KEY,
  club_id            uuid NOT NULL REFERENCES learning.club(id),
  name               text NOT NULL,
  charter            text,
  status             text NOT NULL CHECK (status IN ('active', 'archived')),
  archived_at        timestamptz,
  archived_by        uuid REFERENCES reading.account(id),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.circle_membership (
  circle_id          uuid NOT NULL REFERENCES learning.circle(id),
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  role               text NOT NULL CHECK (role IN ('host', 'member')),
  joined_at          timestamptz NOT NULL DEFAULT now(),
  left_at            timestamptz,
  PRIMARY KEY (circle_id, account_id)
);

CREATE TABLE learning.assignment (
  id                 catalog.ulid PRIMARY KEY,
  club_id            uuid NOT NULL REFERENCES learning.club(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_start         integer NOT NULL,
  unit_end           integer NOT NULL,
  title              text NOT NULL,
  instructions       text,
  opens_at           timestamptz,
  due_at             timestamptz,
  created_by         uuid NOT NULL REFERENCES reading.account(id),
  status             text NOT NULL CHECK (status IN ('draft', 'open', 'closed', 'archived')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (unit_end >= unit_start)
);

CREATE TABLE learning.claim (
  id                 catalog.ulid PRIMARY KEY,
  club_id            uuid NOT NULL REFERENCES learning.club(id),
  assignment_id      catalog.ulid REFERENCES learning.assignment(id),
  publication_id     catalog.ulid NOT NULL REFERENCES catalog.publication(id),
  unit_id            catalog.ulid NOT NULL REFERENCES catalog.unit(id),
  annotation_id      catalog.ulid REFERENCES reading.annotation(id),
  element            text NOT NULL,
  status             text NOT NULL CHECK (status IN ('provisional', 'challenged', 'settled', 'withdrawn')),
  created_by         uuid NOT NULL REFERENCES reading.account(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  settled_at         timestamptz
);

CREATE TABLE learning.challenge (
  id                 catalog.ulid PRIMARY KEY,
  claim_id           catalog.ulid NOT NULL REFERENCES learning.claim(id),
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  argument           text NOT NULL,
  evidence_id        catalog.ulid REFERENCES reading.annotation(id),
  status             text NOT NULL CHECK (status IN ('open', 'upheld', 'rejected')),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.verdict (
  id                 catalog.ulid PRIMARY KEY,
  claim_id           catalog.ulid NOT NULL REFERENCES learning.claim(id),
  verdict            text NOT NULL CHECK (verdict IN ('sustained', 'revised', 'rejected')),
  rationale          text NOT NULL,
  decided_by         uuid NOT NULL REFERENCES reading.account(id),
  decided_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.conversation (
  id                 catalog.ulid PRIMARY KEY,
  club_id            uuid NOT NULL REFERENCES learning.club(id),
  publication_id     catalog.ulid REFERENCES catalog.publication(id),
  unit_id            catalog.ulid REFERENCES catalog.unit(id),
  visibility         text NOT NULL,
  created_by         uuid NOT NULL REFERENCES reading.account(id),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learning.message (
  id                 catalog.ulid PRIMARY KEY,
  conversation_id    catalog.ulid NOT NULL REFERENCES learning.conversation(id),
  account_id         uuid NOT NULL REFERENCES reading.account(id),
  body               text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz
);

-- ---------------------------------------------------------------------------
-- Assessment: AI judgment ledger (ONTOLOGY-V2 §7)
-- ---------------------------------------------------------------------------

CREATE TABLE assessment.judgment (
  id                     catalog.ulid PRIMARY KEY,
  subject_type           text NOT NULL,
  subject_id             text NOT NULL,
  kind                   text NOT NULL,
  producer_kind          text NOT NULL CHECK (producer_kind IN ('model', 'rule', 'hybrid', 'unknown')),
  provider               text,
  model                  text,
  model_version          text,
  prompt_version         text,
  prompt_hash            text,
  rule_version           text,
  policy_version         text NOT NULL,
  input_hash             text NOT NULL,
  output                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_schema_version  text NOT NULL,
  confidence             numeric CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  disposition            text NOT NULL CHECK (disposition IN ('published', 'held', 'flagged', 'proposed', 'no_action', 'error')),
  held_reason            text,
  fallback               boolean NOT NULL DEFAULT false,
  latency_ms             integer CHECK (latency_ms IS NULL OR latency_ms >= 0),
  error_code             text,
  occurred_at            timestamptz NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  supersedes             catalog.ulid REFERENCES assessment.judgment(id)
);
CREATE INDEX judgment_subject_idx ON assessment.judgment (subject_type, subject_id, occurred_at DESC);
CREATE INDEX judgment_kind_idx ON assessment.judgment (kind, occurred_at DESC);

CREATE TABLE assessment.judgment_review (
  id                 catalog.ulid PRIMARY KEY,
  judgment_id        catalog.ulid NOT NULL REFERENCES assessment.judgment(id),
  reviewer_id        uuid NOT NULL REFERENCES reading.account(id),
  decision           text NOT NULL CHECK (decision IN ('accept', 'override', 'reject')),
  note               text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX judgment_review_judgment_idx ON assessment.judgment_review (judgment_id);

COMMIT;
