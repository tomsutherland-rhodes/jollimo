-- Jollimo cleanup: controlled note tags
-- Apply in the Supabase SQL editor. Do not run before the post-cleanup
-- distinct-tag check returns only the values below.
--
-- The five lens tags were normalised on 2026-12-09.
-- System tags and custom literary tags are deliberately preserved.

begin;

alter table door.notes
  add constraint notes_tag_controlled
  check (
    tag is null
    or tag in (
      'observation',
      'reply',
      'discourse_prompt',
      'board_answer',
      'board_comment',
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
      'image',
      'speech',
      'line',
      'power',
      'subtext',
      'sound',
      'diction',
      'Dialogue',
      'action',
      'banner_choice'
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
