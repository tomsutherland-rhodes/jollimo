-- Jollimo reader annotation families and subtypes.
-- Apply in the Supabase SQL editor only after the preflight and a snapshot.
--
-- Adds:
--   * door.notes.subtype (nullable; text)
--   * the Hulu literary + argument annotation families to the note tag constraint
--   * a pair constraint so a subtype is only valid for its own family
--
-- Legacy lens tags remain valid with no subtype. Existing notes are untouched.
begin;

alter table door.notes
  add column if not exists subtype text;

alter table door.notes
  drop constraint if exists notes_tag_controlled;

alter table door.notes
  add constraint notes_tag_controlled
  check (
    tag is null
    or tag in (
      'observation',
      'reply',
      'discourse_prompt',
      'discourse_working',
      'discourse_done',
      'board_answer',
      'board_comment',
      'banner_choice',
      'esl',
      'Interpretation',
      'Character',
      'Narration',
      'Setting',
      'Structure',
      'Imagery',
      'Style',
      'Theme',
      'Conflict',
      'Pacing',
      'Speaker note',
      'Tone',
      'Figurative language',
      'Sound',
      'Rhythm and metre',
      'Line break',
      'Form',
      'Diction',
      'Turn',
      'Dialogue',
      'Staging',
      'Soliloquy',
      'Dramatic irony',
      'Language',
      'character',
      'imagery',
      'narration',
      'setting',
      'structure',
      'line',
      'enjambment',
      'rhythm',
      'rhyme',
      'sound',
      'image',
      'diction',
      'turn',
      'speech',
      'action',
      'want',
      'tactic',
      'subtext',
      'power',
      'staging',
      'address',
      'stage',
      'irony',
      'soliloquy',
      'pace',
      'silence',
      'literature',
      'argument'
    )
    or tag like 'claim:%'
    or tag like 'challenge:%'
    or tag like 'claim-verdict:%'
    or tag like 'claim-verdict-quarantine:%'
    or tag like 'checkpoint:%'
    or tag like 'checkpoint-judgment:%'
    or tag like 'gloss-debate:%'
  );

alter table door.notes
  drop constraint if exists notes_subtype_controlled;

alter table door.notes
  add constraint notes_subtype_controlled
  check (
    subtype is null
    or (tag = 'literature' and subtype in ('character', 'setting', 'plot', 'conflict', 'theme', 'narration', 'structure_form', 'foreshadowing', 'figurative_language', 'imagery', 'sound_devices', 'symbolism', 'irony', 'motif', 'allusion', 'tone', 'mood', 'diction', 'syntax', 'lineation', 'context'))
    or (tag = 'argument' and subtype in ('thesis', 'commentary', 'line_of_reasoning', 'organisation', 'sophistication'))
  );

commit;
