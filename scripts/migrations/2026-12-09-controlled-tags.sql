-- Jollimo cleanup: controlled note tags
-- Generated from lib/tags.mjs. Apply in the Supabase SQL editor only after
-- the preflight distinct-tag check.
--
-- Both intentional lowercase chip tags and capitalised lens tags are included.
-- Claims, checkpoints, verdicts, board posts and gloss debates use prefixes.

begin;

alter table door.notes
  add constraint notes_tag_controlled
  check (
    tag is null
    or tag in (
      'observation',
      'moderation-anchor',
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
      'silence'
    )
    or tag like 'claim:%'
    or tag like 'challenge:%'
    or tag like 'claim-verdict:%'
    or tag like 'claim-verdict-quarantine:%'
    or tag like 'checkpoint:%'
    or tag like 'checkpoint-judgment:%'
    or tag like 'gloss-debate:%'
  );

commit;
