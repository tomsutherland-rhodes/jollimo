/* ==========================================================================
   TRIP PACK TEMPLATE
   ==========================================================================
   Copy this folder to trips/<your-slug>/ , rename the slug below, then import it in
   trips/index.ts.

   This template is deliberately minimal: it renders a complete, working site
   with nothing but the required fields. Add the optional blocks as you need
   them. Every section that has no data simply disappears.

   Delete anything you do not want. Nothing here is mandatory except the
   required fields listed below.

   Required:  slug, name, year, startMonth, startDay, days[]
   ========================================================================== */

import type { TripPack } from "@/lib/planner/types";

export default {

  /* ------------------------------------------------------------- identity */
  slug: 'my-trip',                 // must match the folder name and the registry
  name: 'My Trip',                 // shown in the nav, titles and footer
  friendName: 'friend',            // who the planner is for
  tagline: '',                     // one line, used by the trip switcher

  /* -------------------------------------------------------------- who can see it */
  // Everyone listed here can read AND change this trip: there is no read-only tier.
  //
  // Access is an email match against the signed-in account, so nobody has to be invited. They sign
  // in with the address written here and the trip is theirs — the same way a login gets attached to
  // a name by address. A pack that names nobody is visible to nobody, which is deliberate: the
  // emergency block below is somebody's real phone numbers.
  people: [
    { email: 'you@example.com', name: 'Tom' }
    // A co-traveller, who gets the same rights you do:
    // { email: 'someone@example.com', name: 'Someone' }
  ],


  /* ---------------------------------------------------------------- dates */
  year: 2026,                      // Y — "Y+1 dates" start here
  startMonth: 1,                   // 1 = January ... 12 = December
  startDay: 1,
  // dayCount: 5,                  // optional; defaults to days.length

  /* ---------------------------------------------------------------- party */
  friends: 1,                      // N
  you: 1,                          // N+1 people travel in total. 0 for all-friends.

  /* --------------------------------------------------------------- travel */
  fromCity: '',
  toCity: '',
  currency: { code: 'EUR', symbol: '\u20ac', name: 'euros' },

  /* ------------------------------------------------------- where you sleep */
  // Optional. Also powers the group-size table on the Budget page, and lets a
  // travel day count as time in the city you arrive in.
  stays: [
    // { city: 'Somewhere', place: 'Hotel Name', nights: 3, checkIn: 'Day 1', checkOut: 'Day 4' }
  ],

  /* ---------------------------------------------------------------- money */
  budget: {
    targetPerPerson: 0,            // 0 or omitted hides the target/verdict UI
    flightsPerPerson: 0,
    bufferPerDay: 0,               // per-person daily padding for the small stuff
    // Categories drive the donut, the legend, the daily table columns and the
    // day-by-day chart. `source` says where the money comes from:
    //   flights -> budget.flightsPerPerson        (a one-off, not per day)
    //   lodging -> the sum of day.lodging.cost    (per day)
    //   buffer  -> budget.bufferPerDay            (per day)
    //   items   -> itinerary items matching the id (default)
    categories: [
      { id: 'stay',      label: 'Accommodation', color: '#17756b', source: 'lodging' },
      { id: 'food',      label: 'Food & drink',  color: '#d9a441' },
      { id: 'activity',  label: 'Activities',    color: '#e2603f' },
      { id: 'transport', label: 'Transport',     color: '#5b7fa6' },
      { id: 'buffer',    label: 'Buffer',        color: '#8ea1b1', source: 'buffer' }
    ]
  },

  /* ---------------------------------------------------------------- extra */
  // Optional key/value band on the overview page. Weather is only an example.
  weather: [
    // { label: 'Daytime', value: '18\u201322\u00b0C' }
  ],

  emergency: {
    localEmergency: '112',
    friendPhone: '',
    youPhone: '',
    insurance: '',
    embassy: ''
  },

  /* ===================================================================== */
  /*  THE DAYS — the only required content                                 */
  /* ===================================================================== */
  /*  All costs are PER PERSON unless they say basis: 'once', which means   */
  /*  the figure is the whole price and gets divided between the party — a  */
  /*  room, a taxi, a guide. No basis means 'each', which is what a figure  */
  /*  meant before the option existed; the app's editor proposes 'once' for */
  /*  a new room, because that is usually what a room is.                   */
  /*  item.kind drives the timeline dot:                                    */
  /*      activity | food | transport | rest                                */
  /*  item.cat (optional) overrides which budget category it lands in.      */
  /* ===================================================================== */

  days: [
    {
      city: 'Somewhere',
      title: 'Arrive',
      tags: ['Arrival'],
      lodging: { place: 'Hotel Name', cost: 0 },
      note: 'Optional tip shown under the day header.',
      items: [
        { time: '10:00', label: 'Do the thing', detail: 'Where, and why it is worth it.', cost: 0, kind: 'activity' }
      ]
    }
    // ,{ city: 'Somewhere', title: 'Second day', items: [ ... ] }
  ],

  /* ===================================================================== */
  /*  CHECKLISTS — optional                                                */
  /* ===================================================================== */

  packing: [
    // {
    //   category: 'Documents',
    //   items: [
    //     { text: 'Passport', owner: 'all' }   // all | you | friend | shared
    //   ]
    // }
  ],

  bookings: [
    // { what: 'Flights', when: 'Booked', done: true, cost: 0, note: '...' }
  ],

  /* ===================================================================== */
  /*  LINKS — optional                                                     */
  /* ===================================================================== */

  links: [
    // {
    //   label: 'Transport',
    //   blurb: 'One line about this group.',
    //   items: [
    //     { title: 'Operator', url: 'https://example.com', note: 'Why it matters.' }
    //   ]
    // }
  ],

  /* ===================================================================== */
  /*  COPY — optional overrides                                            */
  /* ===================================================================== */
  /*  Every string below has a generic default in engine/engine.js. Override  */
  /*  only what you want to say differently. Tokens available:                */
  /*    {name} {friend} {days} {nights} {people} {from} {to} {range}          */
  /*    {symbol} {currencyName} {buffer} {target} {categories}                */

  copy: {
    // overview: {
    //   eyebrow: 'A trip for {friend}',
    //   lede: '{days} days in one place. Costs are per person.',
    //   weatherTitle: 'When you are going',
    //   weatherNote: '',
    //   summaryTitle: 'The shape of the trip',
    //   highlights: [ { k: 'Book first', v: 'Trains' } ],
    //   rules: { title: 'Three rules', items: [ { strong: 'Go early.', text: ' Everything is quieter.' } ] }
    // },
    // itinerary: { title: 'Day by day', lede: 'Times are suggestions.', note: '' },
    // budget:    { /* see the defaults in engine/engine.js */ },
    // packing:   { /* bookingsTitle, listTitle, tips, beforeYouGo */ },
    // links:     { /* sleepingTitle, emergencyTitle, offlineTitle, offlineItems */ }
  },

  footer: {
    author: '',                    // blank -> "Built for {friend}"
    lastUpdated: ''
  }

} satisfies TripPack;
