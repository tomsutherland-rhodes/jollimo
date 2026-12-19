// Published Reading Boost game definitions.
// Keep this registry in step with games/<book>/poem-content.js: game-session
// validation uses the expected stage count and the unit-scoped weekly key.
export const GAME_REGISTRY = Object.freeze({
  "midsummer-whole-play": {
    "id": "midsummer-whole-play",
    "book": "midsummer",
    "title": "A Midsummer Night's Dream",
    "unit": "midsummer::whole-play",
    "scenes": 9,
    "stages": 23,
    "version": 1
  },
  "the-waste-land-reading-boost": {
    "id": "the-waste-land-reading-boost",
    "book": "the-waste-land",
    "title": "The Waste Land",
    "unit": "the-waste-land::reading-boost",
    "scenes": 5,
    "stages": 4,
    "version": 1
  },
  "prufrock-and-other-observations-reading-boost": {
    "id": "prufrock-and-other-observations-reading-boost",
    "book": "prufrock-and-other-observations",
    "title": "Prufrock and Other Observations",
    "unit": "prufrock-and-other-observations::reading-boost",
    "scenes": 12,
    "stages": 4,
    "version": 1
  },
  "sonnets-from-the-portuguese-reading-boost": {
    "id": "sonnets-from-the-portuguese-reading-boost",
    "book": "sonnets-from-the-portuguese",
    "title": "Sonnets from the Portuguese",
    "unit": "sonnets-from-the-portuguese::reading-boost",
    "scenes": 46,
    "stages": 4,
    "version": 1
  },
  "gitanjali-reading-boost": {
    "id": "gitanjali-reading-boost",
    "book": "gitanjali",
    "title": "Gitanjali",
    "unit": "gitanjali::reading-boost",
    "scenes": 3,
    "stages": 4,
    "version": 1
  },
  "golden-threshold-reading-boost": {
    "id": "golden-threshold-reading-boost",
    "book": "golden-threshold",
    "title": "The Golden Threshold",
    "unit": "golden-threshold::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "harlem-shadows-reading-boost": {
    "id": "harlem-shadows-reading-boost",
    "book": "harlem-shadows",
    "title": "Harlem Shadows",
    "unit": "harlem-shadows::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "riders-to-the-sea-reading-boost": {
    "id": "riders-to-the-sea-reading-boost",
    "book": "riders-to-the-sea",
    "title": "Riders to the Sea",
    "unit": "riders-to-the-sea::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "importance-of-being-earnest-reading-boost": {
    "id": "importance-of-being-earnest-reading-boost",
    "book": "importance-of-being-earnest",
    "title": "The Importance of Being Earnest",
    "unit": "importance-of-being-earnest::reading-boost",
    "scenes": 4,
    "stages": 4,
    "version": 1
  },
  "twelfth-night-reading-boost": {
    "id": "twelfth-night-reading-boost",
    "book": "twelfth-night",
    "title": "Twelfth Night",
    "unit": "twelfth-night::reading-boost",
    "scenes": 18,
    "stages": 4,
    "version": 1
  },
  "venture-smith-narrative-reading-boost": {
    "id": "venture-smith-narrative-reading-boost",
    "book": "venture-smith-narrative",
    "title": "A Narrative of the Life and Adventures of Venture, a Native of Africa",
    "unit": "venture-smith-narrative::reading-boost",
    "scenes": 3,
    "stages": 4,
    "version": 1
  },
  "dhlomo-african-tragedy-reading-boost": {
    "id": "dhlomo-african-tragedy-reading-boost",
    "book": "dhlomo-african-tragedy",
    "title": "An African Tragedy",
    "unit": "dhlomo-african-tragedy::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "schreiner-dream-life-reading-boost": {
    "id": "schreiner-dream-life-reading-boost",
    "book": "schreiner-dream-life",
    "title": "Dream Life and Real Life: A Little African Story",
    "unit": "schreiner-dream-life::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "flint-and-feather-reading-boost": {
    "id": "flint-and-feather-reading-boost",
    "book": "flint-and-feather",
    "title": "Flint and Feather",
    "unit": "flint-and-feather::reading-boost",
    "scenes": 5,
    "stages": 4,
    "version": 1
  },
  "constab-ballads-reading-boost": {
    "id": "constab-ballads-reading-boost",
    "book": "constab-ballads",
    "title": "Constab Ballads",
    "unit": "constab-ballads::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "madman-his-parables-and-poems-reading-boost": {
    "id": "madman-his-parables-and-poems-reading-boost",
    "book": "madman-his-parables-and-poems",
    "title": "The Madman: His Parables and Poems",
    "unit": "madman-his-parables-and-poems::reading-boost",
    "scenes": 2,
    "stages": 4,
    "version": 1
  },
  "wheatley-poems-reading-boost": {
    "id": "wheatley-poems-reading-boost",
    "book": "wheatley-poems",
    "title": "Poems on Various Subjects, Religious and Moral",
    "unit": "wheatley-poems::reading-boost",
    "scenes": 1,
    "stages": 4,
    "version": 1
  },
  "paradise-lost-reading-boost": {
    "id": "paradise-lost-reading-boost",
    "book": "paradise-lost",
    "title": "Paradise Lost",
    "unit": "paradise-lost::reading-boost",
    "scenes": 14,
    "stages": 4,
    "version": 1
  },
  "spoon-river-anthology-reading-boost": {
    "id": "spoon-river-anthology-reading-boost",
    "book": "spoon-river-anthology",
    "title": "Spoon River Anthology",
    "unit": "spoon-river-anthology::reading-boost",
    "scenes": 247,
    "stages": 4,
    "version": 1
  }
});

export function gameFor(gameId) {
  return GAME_REGISTRY[String(gameId || "")] || null;
}
