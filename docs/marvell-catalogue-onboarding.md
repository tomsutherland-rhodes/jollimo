# Andrew Marvell catalogue onboarding

Generated 2026-12-28T10:50:26.011Z. Source pack: `docs/marvell-catalogue-source.json`. Raw AllPoetry list snapshot: `docs/allpoetry-marvell-list.json`. Onboarding script: `scripts/onboard-marvell-catalogue.mjs` (dry-run by default; `--apply` upserts; `--verify` re-checks everything including generated reader pages).

## Scope

- **62 distinct Andrew Marvell poems** are in the catalogue: the pre-existing *To His Coy Mistress*, **61** added works, and every poem printed in Aitken's 1898 edition.
- **All 62 AllPoetry rows are accounted for**: 58 rows map to catalogue works (57 distinct slugs; the two Blake victory rows map to the same work), and 4 rows are excerpts, variants or duplicate listings (below).
- The 62-row AllPoetry list is not a complete Marvell bibliography. Five works absent from it were added from Aitken 1898 and early printings: *Upon the Death of the Lord Hastings*, *The Loyal Scot*, the Latin *In eandem Reginae Sueciae transmissam*, *Ad Regem Carolum, Parodia*, and the Greek epigram *To King Charles I*.
- **Scope boundary.** This catalogue covers the 1681 Miscellaneous Poems, the 62-row AllPoetry checklist, and every poem in Aitken's 1898 Poems, including the later 1649, 1689 and 1694 pieces. Prose pieces and further state satires attributed to Marvell outside those witnesses (for example Advice to a Painter, Hodge's Vision and Britannia and Raleigh) are not included.
- Four 1681 prose/dedication pages are deliberately not poems and are not in the poetry catalogue:
  - To the Reader — Mary Marvell's prose preface to the 1681 folio, not an Andrew Marvell poem.
  - To Sir John Trott — prose dedication, not a poem.
  - Janae Oxenbrigiae Epitaphium — Latin prose epitaph.
  - The first 'An Epitaph upon —' entry (the prose epitaph; the 20-line verse 'An Epitaph upon —' is catalogued).

## First-publication corrections

The 1681 folio is the text source for 54 of the works, but it is not the first printing of all of them. The following dates were corrected from the first printings (and are recorded with their sources in `dateSources`):

| Work | First published | Note |
|---|---:|---|
| Dignissimo suo Amico Doctori Wittie | 1651 | Prefatory Latin poem in Robert Witty's translation of Primerosius, *Popular Errours* |
| To His Worthy Friend Doctor Witty upon His Translation of the Popular Errors | 1651 | In the same 1651 volume |
| The First Anniversary of the Government under His Highness the Lord Protector | 1655 | Quarto pamphlet |
| On Mr. Milton's Paradise Lost | 1674 | In the 1674 edition of *Paradise Lost* |
| On the Victory Obtained by Blake | 1674 | First printed, abridged, in John Bulteel's *A New Collection of Poems and Songs* (1674) |
| To Christina, Queen of Sweden (Englishing) | 1694 | Printed in *Chorus Poetarum* (1694); AllPoetry's 1699 date is the Toland reprint |

## Source replacements

- **Last Instructions to a Painter** — 1689 *Third Part of the Collection of Poems on Affairs of State*, EEBO-TCP A64512 (CC0 1.0), 948 lines in 47 stanzas. Replaces the AllPoetry text, which appended the separate poem *To the King*. The 1689 Douglas episode is included; the separate *To the King* is not.
- **Nostradamus's Prophecy** — 1689 *A Collection of Poems on Affairs of State*, EEBO-TCP A80112 (CC0 1.0), 50 lines in 2 stanzas. Replaces the 46-line AllPoetry text. Attribution is doubtful and is stated on the reader page.
- **To His Noble Friend, Mr. Richard Lovelace, Upon His Poems** — 1649 *Lucasta* commendatory verses, text of W. Carew Hazlitt's 1864 edition (Project Gutenberg eBook #703), 51 lines including the salutation 'Sir,' in 3 stanzas. Replaces the AllPoetry text, which omitted a line.
- **To Christina, Queen of Sweden** — the 1694 *Chorus Poetarum* Englishing by Sir F. S. (Sir Fleetwood Shepheard), EEBO-TCP A29976 (CC0 1.0), 8 lines. The Latin original is catalogued separately.
- **A Poem upon the Death of His Late Highness the Lord Protector** — complete 324-line text from Aitken (1898), replacing the incomplete 184-line 1681 folio printing. Aitken's footnotes and page furniture are not part of the poem.
- **To His Coy Mistress** — the pre-existing modernised class-anthology text (matching poets.org) is recorded exactly in the source pack. Its installed text hash is recorded; its corpus `canonical` is rehashed to the text SHA-256 (the old stored canonical did not match its text). The reading text itself is not changed.

- **Reader provenance** — every unit page and book landing page now renders an "About this text" block with the edition, a source link, rights, and any attribution or textual notes. The doubtful authorship of *Nostradamus's Prophecy*, the translator of *To Christina*, and the incomplete 1681 printing of the *Protector* poem are therefore visible to readers.

## AllPoetry accounting

- Raw snapshot: 62 rows from `https://allpoetry.com/Andrew_Marvell?kind=poem&tab=links`, recorded in `docs/allpoetry-marvell-list.json` with the original row titles and hrefs. The checklist in the source pack is compared row-by-row against that snapshot.
- 58 rows map to catalogue works; 4 are excluded:
  - **A Garden, Written after the Civil Wars** — an excerpt from Upon Appleton House (lines 'See how the flowers, as at parade...')
  - **Aliter** — a two-line variant inside Inscribenda Luparae
  - **Cromwell's Return** — an alternative title for An Horatian Ode upon Cromwell's Return from Ireland (also listed separately in catalogue)
  - **Translator** — the English rendering of the Latin lines in In the French Translation of Lucan (also listed separately in catalogue)

## Works

| Work | First published | Text source | Lines | Words | SHA-256 |
|---|---:|---|---:|---:|---|
| [A Dialogue Between the Resolved Soul, and Created Pleasure](/book/poem-andrew-marvell-a-dialogue-between-the-resolved-soul-and-created-pleasure/1/) | 1681 | wikisource-1681 | 98 | 491 | `ce309eed39bb548d5636457c9c634e7637920032e55d363965a64b8531937c61` |
| [A Dialogue Between Thyrsis and Dorinda](/book/poem-andrew-marvell-a-dialogue-between-thyrsis-and-dorinda/1/) | 1681 | wikisource-1681 | 49 | 355 | `dd84f62529f206b6ff08096cb6f2b1a2efb23007a89a964099785840b852e8ef` |
| [A Dialogue Between the Soul and Body](/book/poem-andrew-marvell-a-dialogue-between-the-soul-and-body/1/) | 1681 | wikisource-1681 | 48 | 281 | `afc8dbc47d4b12582490d483fa91b47e5cbfc8e3a65814ebdac24e8cf3cbd556` |
| [A Letter to Doctor Ingelo](/book/poem-andrew-marvell-a-letter-to-doctor-ingelo/1/) | 1681 | wikisource-1681 | 134 | 816 | `80d6cf9563f27aad1be26a17b93da41184eaf78b1e2ad82c0552f9da38599b3b` |
| [A Poem upon the Death of His Late Highness the Lord Protector](/book/poem-andrew-marvell-a-poem-upon-the-death-of-his-late-highness-the-lord-protector/1/) | 1681 | aitken-1898 | 324 | 2530 | `6cddfc5cf7cf4af3a11e66d3d900dc825b265f2280904f73778947c3fb4ba083` |
| [Ametas and Thestylis Making Hay-Ropes](/book/poem-andrew-marvell-ametas-and-thestylis-making-hay-ropes/1/) | 1681 | wikisource-1681 | 21 | 103 | `b8afb21179d1bed8cbeb32ba478428dc85dfdad6078f032d6fb53819ebf9e559` |
| [An Epitaph upon —](/book/poem-andrew-marvell-an-epitaph-upon/1/) | 1681 | wikisource-1681 | 20 | 127 | `740f25b1ad8af2b8ad10584e5a7cc89ab823607e7b4c4a452230ae5c434b9d3d` |
| [An Horatian Ode upon Cromwell's Return from Ireland](/book/poem-andrew-marvell-an-horatian-ode-upon-cromwells-return-from-ireland/1/) | 1681 | wikisource-1681 | 120 | 657 | `f67edacb204f45ed6188b3afa7d3c554a7239f9f704b3e80806c406aa73792f7` |
| [Bermudas](/book/poem-andrew-marvell-bermudas/1/) | 1681 | wikisource-1681 | 40 | 261 | `402b1056088e8b19d1fb52a73e7a4d320649aa5da65c7c51c6eb32395954b4f8` |
| [Clorinda and Damon](/book/poem-andrew-marvell-clorinda-and-damon/1/) | 1681 | wikisource-1681 | 31 | 235 | `1f7c02270858cb8c486afe5f4f448ad8d9079a27b7c563763e37a1a279cfeef8` |
| [Damon the Mower](/book/poem-andrew-marvell-damon-the-mower/1/) | 1681 | wikisource-1681 | 88 | 573 | `8486c30b4e9e52530f834c1d20dd0956e1254489e78a5c545bd3b799761f55d6` |
| [Daphnis and Chloe](/book/poem-andrew-marvell-daphnis-and-chloe/1/) | 1681 | wikisource-1681 | 108 | 605 | `d9938979ea904c734de0b672d23ee8f36ea60a6873c4f8db52981fb3dd365aa9` |
| [Dignissimo suo Amico Doctori Wittie](/book/poem-andrew-marvell-dignissimo-suo-amico-doctori-wittie/1/) | 1651 | wikisource-1681 | 18 | 115 | `8abedd80e8674cd6d5d62a834ff234a1ef804584e2a6d2d27c22ac3cf70c9c14` |
| [Edmundi Trotii Epitaphium](/book/poem-andrew-marvell-edmundi-trottii-epitaphium/1/) | 1681 | wikisource-1681 | 39 | 170 | `3836bf18d53786a68b4c7908dc850d9ebd5d8f13d8a926bde623665c80b135fb` |
| [Epigramma in Duos Montes Amosclivum et Bilboreum](/book/poem-andrew-marvell-epigramma-in-duos-montes-amosclivum-et-bilboreum/1/) | 1681 | wikisource-1681 | 24 | 141 | `62d75dfc347a2b80f03c03d2cde557af7f5b14d7ec30df32c5d366377eb60deb` |
| [Eyes and Tears](/book/poem-andrew-marvell-eyes-and-tears/1/) | 1681 | wikisource-1681 | 61 | 393 | `4764bb6479aa112b23dcf389fc4468bfdc7e2f6ee0556786787af85d55a448cb` |
| [Fleckno, an English Priest at Rome](/book/poem-andrew-marvell-fleckno-an-english-priest-at-rome/1/) | 1681 | wikisource-1681 | 170 | 1305 | `2b2697af2f0a3aa5216b38301b96588ce7d7c36a465660220d956dfcc9a7a60c` |
| [Hortus](/book/poem-andrew-marvell-hortus/1/) | 1681 | wikisource-1681 | 59 | 374 | `49c992edeefcc41054d116837c701d8095ce4db0bbe4b769aa47d4c65737a043` |
| [In Effigiem Oliveri Cromwell](/book/poem-andrew-marvell-in-effigiem-oliveri-cromwell/1/) | 1681 | wikisource-1681 | 12 | 68 | `392e182278d58470f1314a2a84e6cc86a04df662d8c84b5b416b403fb5bc507f` |
| [In Legationem Domini Oliveri St. John ad Provincias Foederatas](/book/poem-andrew-marvell-in-legationem-domini-oliveri-st-john-ad-provincias-foederatas/1/) | 1681 | wikisource-1681 | 16 | 101 | `0965c3fae62dc744e2f961f680506940c3455cf8d7644f2623d8337eb0195660` |
| [In the French Translation of Lucan, by Monsieur de Brebeuf](/book/poem-andrew-marvell-in-the-french-translation-of-lucan-by-monsieur-de-brebeuf/1/) | 1681 | wikisource-1681 | 8 | 52 | `f6b4cb63ad0266e41b4e98a65e9a20a66f16e33c1fca6d377083b6404b1ada37` |
| [Inscribenda Luparae](/book/poem-andrew-marvell-inscribenda-luparae/1/) | 1681 | wikisource-1681 | 17 | 76 | `1f93f8f1de11858ad1f13579e849dffb1128c399a97d104c9b1820879b931083` |
| [Johannis Trottii Epitaphium](/book/poem-andrew-marvell-johannis-trottii-epitaphium/1/) | 1681 | wikisource-1681 | 30 | 147 | `8b9e9e8ce3e3ad309494a6ebb95b9a83a47b55516c16193a80d196953cab81a7` |
| [Mourning](/book/poem-andrew-marvell-mourning/1/) | 1681 | wikisource-1681 | 36 | 226 | `5aa8cebc7ef2100ebcf98f64df3029e9685278d4426d2d8b545eb4d24a784b04` |
| [Music's Empire](/book/poem-andrew-marvell-musics-empire/1/) | 1681 | wikisource-1681 | 24 | 173 | `b99d1ed108c42628a05821e2ffd1a58e0fee6768188a709dad28b48645f3fd81` |
| [On a Drop of Dew](/book/poem-andrew-marvell-on-a-drop-of-dew/1/) | 1681 | wikisource-1681 | 40 | 244 | `0b56e4539ec2608993f4548529ea32a4047e8fd9321a035782177e8c35f47d2d` |
| [On the Victory Obtained by Blake](/book/poem-andrew-marvell-on-the-victory-obtained-by-blake/1/) | 1674 | wikisource-1681 | 168 | 1397 | `8d92dba4a872796cf368d01c1152cf211497b969e627da2a08f1a72d7f43843f` |
| [On Mr. Milton's Paradise Lost](/book/poem-andrew-marvell-on-mr-miltons-paradise-lost/1/) | 1674 | wikisource-1681 | 54 | 414 | `d86c19c94b3571ec08717996bc7b6189ccd5dd3f399ffd84ea82d6cede651a7e` |
| [Ros](/book/poem-andrew-marvell-ros/1/) | 1681 | wikisource-1681 | 46 | 272 | `3e595122e03fc9468a286b6e80a50cafade0853adf0fdb3977e2fb0b5ee05006` |
| [Seneca's Tragedy of Thyestes, Chorus 2](/book/poem-andrew-marvell-senecas-tragedy-of-thyestes-chorus-2/1/) | 1681 | wikisource-1681 | 17 | 88 | `23783a74c25d5830fc63ea192feb0a23070154ea8ac85ca7a9ca9dc2b74b1626` |
| [The Character of Holland](/book/poem-andrew-marvell-the-character-of-holland/1/) | 1681 | wikisource-1681 | 152 | 1140 | `c61becbc73c446362d095939dcf2f89cb400c29c37e65f9df275bfca0b12581c` |
| [The Coronet](/book/poem-andrew-marvell-the-coronet/1/) | 1681 | wikisource-1681 | 26 | 187 | `af579e04a1486820a396776d5723ff74322142c1db1f591612037addc628d084` |
| [The Definition of Love](/book/poem-andrew-marvell-the-definition-of-love/1/) | 1681 | wikisource-1681 | 32 | 190 | `fe74fe6eac9f2b216891327c3591cca818763a276f5294b7cd8cb177ab450d02` |
| [The Fair Singer](/book/poem-andrew-marvell-the-fair-singer/1/) | 1681 | wikisource-1681 | 18 | 139 | `d2bbdd9fa129a22f1cde454193409cd2ad900c2d6cc4ceec1135f929de135626` |
| [The First Anniversary of the Government under His Highness the Lord Protector](/book/poem-andrew-marvell-the-first-anniversary-of-the-government-under-his-highness-the-lord-protector/1/) | 1655 | wikisource-1681 | 402 | 3122 | `cf4a80825fa304d42bd7dd65fd79642baf5608269389193deda36fd421e32a0c` |
| [The Gallery](/book/poem-andrew-marvell-the-gallery/1/) | 1681 | wikisource-1681 | 56 | 338 | `58af2621d38582fce77e0e80b79fb37098705a9584199693bc4a1ebc991f98f5` |
| [The Garden](/book/poem-andrew-marvell-the-garden/1/) | 1681 | wikisource-1681 | 72 | 447 | `3cef892402fc9d023da99c2c9d3b95a2d08ea1a636c20b1e53afe9158fefd264` |
| [The Match](/book/poem-andrew-marvell-the-match/1/) | 1681 | wikisource-1681 | 40 | 214 | `91d6591c716e79bcedb24a9ddd430dc4e59bfc9d06d009582740e9b4b85889c7` |
| [The Mower's Song](/book/poem-andrew-marvell-the-mowers-song/1/) | 1681 | wikisource-1681 | 30 | 216 | `e9bc707e4bf0b75883a91c738503bedc51fbdc096b92b8cbefd186be1bd224fb` |
| [The Mower against Gardens](/book/poem-andrew-marvell-the-mower-against-gardens/1/) | 1681 | wikisource-1681 | 40 | 282 | `da04636c60b89641a4f79bb3c2f5b065f087b01feb2b28c7ba1b68a9d7c761fd` |
| [The Mower to the Glow-Worms](/book/poem-andrew-marvell-the-mower-to-the-glow-worms/1/) | 1681 | wikisource-1681 | 16 | 95 | `4b84222a9002be6fa246ff5d763db37df05d607ef299340697b01806caa2be34` |
| [The Nymph Complaining for the Death of Her Faun](/book/poem-andrew-marvell-the-nymph-complaining-for-the-death-of-her-faun/1/) | 1681 | wikisource-1681 | 122 | 819 | `dab6d8c33df5cd8ee7d922fee4d053068466ab0283e779f22a243ace3bf2a5d3` |
| [The Picture of Little T.C. in a Prospect of Flowers](/book/poem-andrew-marvell-the-picture-of-little-tc-in-a-prospect-of-flowers/1/) | 1681 | wikisource-1681 | 40 | 254 | `05331ace8aca51745036de20bd5f7809fef36c39024f477da0db109fe8df21da` |
| [The Unfortunate Lover](/book/poem-andrew-marvell-the-unfortunate-lover/1/) | 1681 | wikisource-1681 | 64 | 403 | `738ae8678c6530c448008b9bc1672d7974d1f47a03f238117ac9451710c6a346` |
| [To a Gentleman](/book/poem-andrew-marvell-to-a-gentleman/1/) | 1681 | wikisource-1681 | 46 | 276 | `7694c07a991c0eed41000223056f0f2bcae34714f8cb40d5817a46202407d459` |
| [To His Coy Mistress](/book/to-his-coy-mistress/1/) | 1681 | poets-org-modernized | 46 | 301 | `9e208977ef0be2064b260f8ceb50ae68d372d2050a145994f6c5120ab48116a8` |
| [To His Worthy Friend Doctor Witty upon His Translation of the Popular Errors](/book/poem-andrew-marvell-to-his-worthy-friend-doctor-witty-upon-his-translation-of-the-popular-errors/1/) | 1651 | wikisource-1681 | 40 | 308 | `f39ed281ba5b698db9107dcff835075ab98167e9de197ec80b288030c8b0aca8` |
| [Tom May's Death](/book/poem-andrew-marvell-tom-mays-death/1/) | 1681 | wikisource-1681 | 100 | 744 | `b3382208a97a4702291cda60fbc51a4c1d9fe7a7acee0777e897db11d3d2963c` |
| [Two Songs at the Marriage of the Lord Fauconberg and the Lady Mary Cromwell](/book/poem-andrew-marvell-two-songs-at-the-marriage-of-the-lord-fauconberg-and-the-lady-mary-cromwell/1/) | 1681 | wikisource-1681 | 136 | 676 | `3ed2d22feb976ccaaa82a1b0c6f079b22f6d1ff135f16f86705f721b2a23c429` |
| [Upon an Eunuch; A Poet. Fragment](/book/poem-andrew-marvell-upon-an-eunuch-a-poet-fragment/1/) | 1681 | wikisource-1681 | 5 | 31 | `57922eb29b3a038f82ece704199a4c103987469cc701e33bf08ff1a8208f2a77` |
| [Upon Appleton House, to My Lord Fairfax](/book/poem-andrew-marvell-upon-appleton-house-to-my-lord-fairfax/1/) | 1681 | wikisource-1681 | 776 | 4840 | `0402a2f9123d8b7264335370ff673fb4a98a18f97279042b1b4eabdc536bbdf0` |
| [Upon the Hill and Grove at Bill-borow](/book/poem-andrew-marvell-upon-the-hill-and-grove-at-bill-borow/1/) | 1681 | wikisource-1681 | 80 | 499 | `57c19a3e3c89fd27815cccae0d808e9b436fabc84aff33cb9f8e6fbf28bce6a2` |
| [Young Love](/book/poem-andrew-marvell-young-love/1/) | 1681 | wikisource-1681 | 32 | 182 | `4f7cffcc5791e5ce7eeb2bde5a87680da30b530e2b5885e1c9e782b6b61d3af3` |
| [Last Instructions to a Painter](/book/poem-andrew-marvell-last-instructions-to-a-painter/1/) | 1689 | eebo-tcp-1689 | 948 | 7339 | `6af3525d33c90ddb13d04e9c2767e02ac77f12f0baf6de9a81d5282c280d6089` |
| [Nostradamus's Prophecy](/book/poem-andrew-marvell-nostradamus-prophecy/1/) | 1689 | eebo-tcp-1689 | 50 | 397 | `0fc3be93f1e699faef2f2e8abaa8fdfb50bef871b747f09b513c8248c232a42e` |
| [To His Noble Friend, Mr. Richard Lovelace, Upon His Poems](/book/poem-andrew-marvell-to-his-noble-friend-mr-richard-lovelace-upon-his-poems/1/) | 1649 | gutenberg-lucasta-1864 | 51 | 376 | `24ff50e728eff91905601c7b9c3adb06ec1d12b18d6c514109478f36f6c9450c` |
| [To Christina, Queen of Sweden](/book/poem-andrew-marvell-to-christina-queen-of-sweden/1/) | 1694 | eebo-tcp-1694 | 8 | 62 | `e5a7ab82887215d80bd1871475478fa1e6207814e9d8ec99f175fd59a83477bb` |
| [Upon the Death of the Lord Hastings](/book/poem-andrew-marvell-upon-the-death-of-the-lord-hastings/1/) | 1649 | eebo-tcp-1649 | 60 | 455 | `412fb63794e9cc396f0a6cca80f11deb5585a7c53dbdfa462400af62c4b488d4` |
| [The Loyal Scot](/book/poem-andrew-marvell-the-loyal-scot/1/) | 1694 | eebo-tcp-1694 | 144 | 1106 | `faf20112cd44856302e40c5cf278815ef786e6fbc1ac418ca81b05a252427502` |
| [In eandem Reginae Sueciae transmissam](/book/poem-andrew-marvell-in-eandem-reginae-sueciae-transmissam/1/) | 1681 | eebo-tcp-1681 | 8 | 48 | `9fe3f95c74d54b89b4f8d13f21c6caa7c1e8ddde9d37e2925ee8faf695fcea99` |
| [Ad Regem Carolum, Parodia](/book/poem-andrew-marvell-ad-regem-carolum-parodia/1/) | 1637 | aitken-1898 | 52 | 211 | `a29f16b269ab410f64552d6af11db0ae3872fcfbdd0e34427509c013a42cc954` |
| [To King Charles I (Greek epigram)](/book/poem-andrew-marvell-to-king-charles-i-greek-epigram/1/) | 1637 | lowell-1857 | 10 | 58 | `1069d0d0fe1a990e1433b9c81238f52385b9bd60521054dc199404494edd366a` |

## Verification

- Every work in the source pack is hash-checked before writing.
- `node scripts/onboard-marvell-catalogue.mjs --apply` writes the corpus, `books.json`, catalogue, metadata and these reports, then verifies the imported hashes.
- `node scripts/onboard-marvell-catalogue.mjs --verify` re-verifies the source pack, corpus, catalogue, dates, `books.json`, and the generated reader pages (text, line and stanza counts).
- `npm test`, `node scripts/audit-release.mjs`, `node scripts/build-reader.mjs --check` and a real-browser pass are the release gates.

The machine-readable plan, raw list, checklist and per-work provenance are in [`marvell-catalogue-onboarding.json`](marvell-catalogue-onboarding.json); the source texts are in [`marvell-catalogue-source.json`](marvell-catalogue-source.json).
