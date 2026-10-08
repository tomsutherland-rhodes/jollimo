/* ==========================================================================
   TRIP PACK — Lisbon & Porto
   ==========================================================================
   A trip pack is the ONLY thing you write to add a trip. It contains no
   presentation logic: the engine decides how to render it.

   Required:  slug, name, year, startMonth, startDay, days, days[]
   Everything else is optional and degrades gracefully if omitted.

   Copy strings support tokens: {name} {friend} {days} {nights} {people}
   {from} {to} {range} {symbol} {buffer} {categories}
   ========================================================================== */

import type { TripPack } from "@/lib/planner/types";

export default {

  slug: 'lisbon-porto',

  /* ------------------------------------------------------------- identity */
  name: 'Lisbon & Porto',
  friendName: 'Mara',
  tagline: 'Ten days, three bases, one river valley.',

  /* -------------------------------------------------------------- who can see it */
  // Everyone listed here can read AND change this trip: there is no read-only tier.
  //
  // Access is an email match against the signed-in account, so nobody has to be invited. They sign
  // in with the address written here and the trip is theirs — the same way a login gets attached to
  // a name by address. A pack that names nobody is visible to nobody, which is deliberate: the
  // emergency block below is somebody's real phone numbers.
  people: [
    { email: 'tom.sutherland.rhodes@gmail.com', name: 'Tom' }
    // A co-traveller, who gets the same rights you do:
    // { email: 'someone@example.com', name: 'Someone' }
  ],


  /* ---------------------------------------------------------------- dates */
  year: 2026,          // Y — "Y+1 dates" start here
  startMonth: 4,       // 1 = January
  startDay: 3,
  // dayCount is OPTIONAL. The trip length is normally derived from days.length,
  // so the header numbers can never disagree with the itinerary. Set it only to
  // deliberately show fewer days than the array contains.
  // dayCount: 5,

  /* ---------------------------------------------------------------- party */
  friends: 3,          // N
  you: 1,              // N+1 people travel in total (0 for an all-friends trip)

  /* --------------------------------------------------------------- travel */
  fromCity: 'Dublin',
  toCity: 'Lisbon',
  currency: { code: 'EUR', symbol: '\u20ac', name: 'euros' },

  stays: [
    { city: 'Lisbon', place: 'Alfama River Rooms',            nights: 4, checkIn: 'Day 1', checkOut: 'Day 5' },
    { city: 'Porto',  place: 'Ribeira Loft Apartments',       nights: 4, checkIn: 'Day 5', checkOut: 'Day 9' },
    { city: 'Lisbon', place: 'Airport Hotel (final night)',   nights: 1, checkIn: 'Day 9', checkOut: 'Day 10' }
  ],

  /* ---------------------------------------------------------------- money */
  budget: {
    targetPerPerson: 2200,
    flightsPerPerson: 210,
    bufferPerDay: 12,
    // source tells the engine where a category's money comes from:
    //   flights  -> budget.flightsPerPerson
    //   lodging  -> the sum of day.lodging.cost
    //   buffer   -> budget.bufferPerDay x days
    //   items    -> itinerary items whose `cat` (or `kind`) matches the id
    categories: [
      { id: 'flights',   label: 'Flights',       color: '#12212e', source: 'flights' },
      { id: 'stay',      label: 'Accommodation', color: '#17756b', source: 'lodging' },
      { id: 'food',      label: 'Food & drink',  color: '#d9a441' },
      { id: 'activity',  label: 'Activities',    color: '#e2603f' },
      { id: 'transport', label: 'Transport',     color: '#5b7fa6' },
      { id: 'buffer',    label: 'Buffer',        color: '#8ea1b1', source: 'buffer' }
    ]
  },

  /* ---------------------------------------------------------------- photo */
  // Optional. Shown as a small band on the overview. Omit for no band.
  weather: [
    { label: 'April daytime',  value: '18\u201322\u00b0C' },
    { label: 'April nights',   value: '11\u201314\u00b0C' },
    { label: 'Rain days / mo', value: '\u2248 8' },
    { label: 'Sunset',         value: '\u2248 20:10' }
  ],

  /* ----------------------------------------------------- emergency + admin */
  emergency: {
    localEmergency: '112',
    friendPhone: '+353 8x xxx xxxx',
    youPhone: '+353 8x xxx xxxx',
    insurance: 'Policy number goes here',
    embassy: 'Irish Embassy, Lisbon \u2014 +351 21 330 8200'
  },

  /* ===================================================================== */
  /*  THE DAYS                                                             */
  /* ===================================================================== */
  /*  All costs are PER PERSON unless they say basis: 'once', which means   */
  /*  the figure is the whole price and gets divided between the party.     */
  /*  These lodging figures are one person's share of the room, so they say */
  /*  basis: 'each' — which is also what a missing basis means. Write the   */
  /*  room's real price and say 'once' instead, and the division is done    */
  /*  for you.                                                              */
  /*  item.kind drives the timeline dot: activity | food | transport | rest  */
  /*  item.cat (optional) overrides which budget category it lands in.      */
  /* ===================================================================== */

  days: [

    /* ================================================== LISBON — DAYS 1-4 */
    {
      city: 'Lisbon',
      title: 'Land, drop bags, breathe',
      tags: ['Arrival', 'Slow start'],
      lodging: { place: 'Alfama River Rooms', cost: 45, basis: 'each' },
      note: 'Nothing ambitious today on purpose. Jet lag plus over-scheduling is how trips get ruined on day one.',
      items: [
        { time: '11:20', label: 'Land at Humberto Delgado Airport', detail: 'Terminal 1. Passport control has been running ~25 min lately.', cost: 0, kind: 'transport' },
        { time: '12:15', label: 'Metro to Baixa-Chiado', detail: 'Buy a Viva Viagem card at the machine (\u20ac0.50 for the card, then load \u20ac10 in credit). Single ride \u20ac1.80.', cost: 12, kind: 'transport' },
        { time: '13:00', label: 'Check in and dump the bags', detail: 'If the room is not ready yet, the front desk holds luggage for free.', cost: 0, kind: 'rest' },
        { time: '14:00', label: 'Late lunch in Alfama', detail: 'Grilled sardines and a cold beer at one of the tiny tascas off Rua de S\u00e3o Pedro.', cost: 16, kind: 'food' },
        { time: '16:00', label: 'Wander Alfama with no map', detail: 'Steep, tangled, and the best introduction to the city. Miradouro de Santa Luzia for the view over the river.', cost: 0, kind: 'activity' },
        { time: '19:00', label: 'Sunset at Miradouro da Senhora do Monte', detail: 'Highest viewpoint in the city. Get there 30 min before sunset for a spot at the wall.', cost: 0, kind: 'activity' },
        { time: '20:30', label: 'Welcome dinner with fado', detail: 'Booked at a small house in Alfama \u2014 dinner plus a 40-minute fado set. Cash is easier here.', cost: 42, kind: 'food' }
      ]
    },
    {
      city: 'Lisbon',
      title: 'Bel\u00e9m and the river',
      tags: ['Museums', 'Pastries'],
      lodging: { place: 'Alfama River Rooms', cost: 45, basis: 'each' },
      note: 'Buy the Past\u00e9is de Bel\u00e9m at the counter inside and eat them standing up \u2014 the sit-down queue is 40 minutes longer.',
      items: [
        { time: '08:30', label: 'Tram 28 east to Bel\u00e9m', detail: 'Or the 15E from Pra\u00e7a da Figueira \u2014 faster and far less crowded than the 28.', cost: 2, kind: 'transport' },
        { time: '09:15', label: 'Jer\u00f3nimos Monastery', detail: 'Opens 10:00, but the cloister queue builds by 09:30. Combined ticket with the tower below.', cost: 12, kind: 'activity' },
        { time: '11:00', label: 'Past\u00e9is de Bel\u00e9m', detail: 'The original 1837 shop. Two custard tarts and a coffee.', cost: 6, kind: 'food' },
        { time: '12:00', label: 'Monument to the Discoveries + Bel\u00e9m Tower', detail: 'Both are a 15-minute walk along the water. The tower is small inside and the stairs are tight.', cost: 8, kind: 'activity' },
        { time: '14:00', label: 'Lunch at the Time Out riverside', detail: 'Or grab a sandwich and eat in the Jardim da Torre de Bel\u00e9m.', cost: 14, kind: 'food' },
        { time: '15:30', label: 'MAAT museum', detail: 'The low white building on the water. Rooftop is free to walk even if you skip the exhibits.', cost: 9, kind: 'activity' },
        { time: '19:30', label: 'Dinner in Cais do Sodr\u00e9', detail: 'Time Out Market is convenient; the side streets behind it are better and cheaper.', cost: 26, kind: 'food' }
      ]
    },
    {
      city: 'Sintra',
      title: 'Palaces in the hills',
      tags: ['Day trip', 'Big walking day'],
      lodging: { place: 'Alfama River Rooms', cost: 45, basis: 'each' },
      note: 'Book Pena Palace and Quinta da Regaleira online the week before \u2014 timed entry sells out in April. Trains run every 30 min from Rossio.',
      items: [
        { time: '07:40', label: 'Train from Rossio to Sintra', detail: '\u20ac4.80 return, 40 minutes, and it fills up \u2014 be on the platform early for a seat.', cost: 5, kind: 'transport' },
        { time: '09:00', label: 'Bus 434 up to Pena Palace', detail: 'The walk up is 45 min of steep switchbacks. The bus is \u20ac2.60 and worth it on the way up.', cost: 3, kind: 'transport' },
        { time: '09:30', label: 'Pena Palace', detail: 'Pre-booked 10:00 entry. The terrace is the photo; the interior tour is skippable if you are running behind.', cost: 20, kind: 'activity' },
        { time: '12:30', label: 'Lunch in Sintra old town', detail: 'Travesseiros (almond pastry) at Piriquita are the local thing. Sit-down lunch is pricey \u2014 grab and go.', cost: 15, kind: 'food' },
        { time: '14:00', label: 'Quinta da Regaleira', detail: 'The initiation well, the tunnels, the grottoes. Allow two hours and wear shoes with grip \u2014 the paths are wet.', cost: 15, kind: 'activity' },
        { time: '17:00', label: 'Cabo da Roca', detail: 'Westernmost point of mainland Europe. 30 min by bus 403 from Sintra. Windy and cold even in April \u2014 bring the jacket.', cost: 4, kind: 'activity' },
        { time: '20:30', label: 'Back in Lisbon, easy dinner', detail: 'You will be wrecked. Pizza or a bifana near the apartment.', cost: 18, kind: 'food' }
      ]
    },
    {
      city: 'Lisbon',
      title: 'South bank and the good seafood',
      tags: ['Food day', 'Ferry'],
      lodging: { place: 'Alfama River Rooms', cost: 45, basis: 'each' },
      note: 'This is the day the group will talk about afterwards. Say yes to whatever whole fish the waiter recommends.',
      items: [
        { time: '09:30', label: 'Slow morning, coffee at A Brasileira', detail: 'Nothing scheduled before 09:30 and that is deliberate.', cost: 4, kind: 'food' },
        { time: '10:30', label: 'Ferry to Cacilhas', detail: '\u20ac1.30 each way with the Viva Viagem card, 10 minutes across the river. Stand at the back for the skyline.', cost: 3, kind: 'transport' },
        { time: '11:00', label: 'Walk the Cacilhas waterfront', detail: 'Quiet, working-class, and the view back at Lisbon is the best in the city.', cost: 0, kind: 'activity' },
        { time: '13:00', label: 'Seafood lunch at Cacilhas', detail: 'The reason for this trip. Grilled fish by weight, bread, olives, vinho verde. Split the bill across the table.', cost: 38, kind: 'food' },
        { time: '16:00', label: 'Ferry back, siesta', detail: 'A nap is a legitimate afternoon activity on day four.', cost: 2, kind: 'transport' },
        { time: '18:30', label: 'Pra\u00e7a do Com\u00e9rcio and the riverfront', detail: 'Walk the arcades to the Time Out Market building and out to the pier.', cost: 0, kind: 'activity' },
        { time: '20:00', label: 'Dinner in Bairro Alto', detail: 'Book ahead. Afterwards the bars open up and the streets get loud \u2014 in the best way.', cost: 30, kind: 'food' }
      ]
    },

    /* =================================================== PORTO — DAYS 5-10 */
    {
      city: 'Lisbon \u2192 Porto',
      title: 'Travel north',
      tags: ['Travel day'],
      lodging: { place: 'Ribeira Loft Apartments', cost: 41, basis: 'each' },
      note: 'Train tickets on CP open 60 days out and the cheap fares vanish quickly \u2014 book them before anything else on this trip.',
      items: [
        { time: '08:30', label: 'Breakfast and pack', detail: 'Checkout is 11:00. Leave the bags at reception and go for a last walk.', cost: 7, kind: 'food' },
        { time: '10:00', label: 'Time Out Market for snacks for the train', detail: 'Cheese, presunto, fruit, a bottle of water.', cost: 11, kind: 'food' },
        { time: '12:00', label: 'Check out, metro to Oriente', detail: 'Oriente station is 20 min on the red line from Baixa-Chiado.', cost: 2, kind: 'transport' },
        { time: '13:39', label: 'Alfa Pendular to Porto\u2013Campanh\u00e3', detail: '2h 50m, booked in advance. Sit on the left for river views near Coimbra.', cost: 32, kind: 'transport' },
        { time: '16:45', label: 'Check in, Ribeira', detail: 'Metro or a 20-minute walk down to the river. The lofts are up a steep lane \u2014 pack light.', cost: 0, kind: 'rest' },
        { time: '18:30', label: 'Golden hour on the Lu\u00eds I Bridge', detail: 'Walk the upper deck across to Gaia and back. One of the great city walks.', cost: 0, kind: 'activity' },
        { time: '20:30', label: 'Dinner on the Ribeira waterfront', detail: 'Tourist-adjacent and you pay for the view, but the first night in a new city is not the night to hunt.', cost: 28, kind: 'food' }
      ]
    },
    {
      city: 'Porto',
      title: 'The old town and the river',
      tags: ['Walking', 'Views'],
      lodging: { place: 'Ribeira Loft Apartments', cost: 41, basis: 'each' },
      note: 'Buy a Livraria Lello ticket online \u2014 it includes a book credit and it is the only way to skip the street queue.',
      items: [
        { time: '09:00', label: 'S\u00e3o Bento Station azulejos', detail: 'Twenty thousand tiles in the entrance hall. Go early \u2014 by 10:00 it is a scrum of tour groups.', cost: 0, kind: 'activity' },
        { time: '09:45', label: 'Livraria Lello', detail: 'The famous staircase. Pre-booked timed entry, roughly 30 minutes inside.', cost: 8, kind: 'activity' },
        { time: '11:00', label: 'Cl\u00e9rigos Tower', detail: '240 steps, no lift, best view in Porto. Narrow at the top \u2014 one at a time coming down.', cost: 6, kind: 'activity' },
        { time: '13:00', label: 'Lunch at the Bolh\u00e3o Market', detail: 'The renovated market has proper stalls upstairs. Francesinha or grilled octopus.', cost: 17, kind: 'food' },
        { time: '15:00', label: 'Ribeira and the riverbank', detail: 'Walk the quay, watch the rabelo boats, sit in the sun. Free and the whole point of Porto.', cost: 0, kind: 'activity' },
        { time: '17:00', label: 'Six Bridges river cruise', detail: '50 minutes, leaves from Ribeira. Cheaper if you book the 17:00 instead of the sunset slot.', cost: 18, kind: 'activity' },
        { time: '20:30', label: 'Dinner in Cedofeita', detail: 'Away from the river the prices drop by a third and the food is better.', cost: 30, kind: 'food' }
      ]
    },
    {
      city: 'Douro Valley',
      title: 'Vineyards and the river road',
      tags: ['Day trip', 'Wine'],
      lodging: { place: 'Ribeira Loft Apartments', cost: 41, basis: 'each' },
      note: 'No driving after the tastings \u2014 the tour handles transport, and this is the one day not to try to do it cheaply yourself.',
      items: [
        { time: '08:15', label: 'Pickup from Ribeira', detail: 'Small-group van, eight people max. Confirm the meeting point the night before.', cost: 0, kind: 'transport' },
        { time: '10:00', label: 'Quinta tasting in Sabrosa', detail: 'Tour the lagares and the barrel room, then six wines including a tawny flight.', cost: 95, kind: 'activity' },
        { time: '12:30', label: 'Lunch at the quinta', detail: 'Included in the tour \u2014 roast lamb, garden vegetables, and the quinta table wine.', cost: 0, kind: 'food' },
        { time: '14:30', label: 'Pinh\u00e3o and the tile station', detail: 'The station\'s azulejo panels tell the story of the grape harvest. Ten minutes, worth the stop.', cost: 0, kind: 'activity' },
        { time: '15:30', label: 'Second quinta, port tasting', detail: 'This is the one with the vintage ports. Buy a bottle here rather than at the airport.', cost: 30, kind: 'activity' },
        { time: '17:30', label: 'River viewpoint on the N222', detail: 'The famous stretch of road along the Douro. The van stops for photos.', cost: 0, kind: 'activity' },
        { time: '20:00', label: 'Back in Porto, light dinner', detail: 'Cheese, bread, and an early night after a day of wine.', cost: 20, kind: 'food' }
      ]
    },
    {
      city: 'Porto',
      title: 'Cellars, coast, and one last long dinner',
      tags: ['Port wine', 'Coast'],
      lodging: { place: 'Ribeira Loft Apartments', cost: 41, basis: 'each' },
      note: 'Book the cellar tour a few days ahead. The last dinner is the one worth reserving properly \u2014 do it before you leave home.',
      items: [
        { time: '09:30', label: 'Slow breakfast, no alarm', detail: 'The last full day. Do not overfill it.', cost: 8, kind: 'food' },
        { time: '11:00', label: 'Cross to Gaia, Port cellar tour', detail: 'Booked at one of the big lodges: barrels, history, and a three-port tasting at the end.', cost: 22, kind: 'activity' },
        { time: '13:00', label: 'Lunch in Afurada', detail: 'The fishing village across the mouth of the river. Fresh grilled fish, half the price of Ribeira.', cost: 19, kind: 'food' },
        { time: '15:30', label: 'Foz do Douro and the Atlantic', detail: 'Where the Douro meets the sea. Walk the promenade to the Felgueiras lighthouse.', cost: 0, kind: 'activity' },
        { time: '17:00', label: 'Serralves Museum and gardens', detail: 'Art deco villa, contemporary museum, and a huge park. The gardens are the highlight.', cost: 20, kind: 'activity' },
        { time: '19:30', label: 'Sunset back on the Ribeira', detail: 'Last look at the bridge with a glass of something cold.', cost: 7, kind: 'food' },
        { time: '21:00', label: 'Final dinner', detail: 'Reserved in advance. Francesinha for anyone who has not tried it yet, then the good stuff.', cost: 45, kind: 'food' }
      ]
    },
    {
      city: 'Porto',
      title: 'Slow last day in Porto',
      tags: ['No alarms', 'Last dinner'],
      lodging: { place: 'Ribeira Loft Apartments', cost: 41, basis: 'each' },
      note: 'The only day with nothing booked before 11:00. If the weather turns, swap the afternoon for the Foz promenade and a long lunch instead.',
      items: [
        { time: '09:30', label: 'Coffee and a pastry, no plan', detail: 'A confeitaria in Ribeira. Sit outside even if it is cold \u2014 that is what the heaters are for.', cost: 7, kind: 'food' },
        { time: '11:00', label: 'Port cellar tour in Gaia', detail: 'Cross the bridge and go down into the lodges. Booked in advance; ends with a tasting flight of three ports.', cost: 24, kind: 'activity' },
        { time: '13:30', label: 'Seafood lunch in Matosinhos', detail: 'Twenty minutes on the metro and the best grilled fish in the region. Order the catch of the day by weight and share it.', cost: 38, kind: 'food' },
        { time: '15:30', label: 'Walk the Matosinhos seafront to Foz', detail: 'Flat, breezy, and the Atlantic the whole way. About 50 minutes at an easy pace.', cost: 0, kind: 'activity' },
        { time: '17:00', label: 'Back to Ribeira, repack for tomorrow', detail: 'Start sorting the bag now rather than at 07:00. Port bottles go in the checked luggage.', cost: 0, kind: 'rest' },
        { time: '19:30', label: 'Golden hour from the upper bridge deck', detail: 'Last look at the river from up high. It does not get old.', cost: 0, kind: 'activity' },
        { time: '21:00', label: 'Final dinner in Porto', detail: 'Reserved weeks ago. Order properly, take your time, and get the good bottle.', cost: 50, kind: 'food' }
      ]
    },
    {
      city: 'Porto \u2192 Lisbon',
      title: 'The last morning, then home',
      tags: ['Departure'],
      lodging: { place: 'Airport Hotel (final night)', cost: 30, basis: 'each' },
      note: 'Nothing on this day is optional, so the plan is deliberately thin. The train to Lisbon is the one hard deadline.',
      items: [
        { time: '08:00', label: 'Breakfast at the apartment', detail: 'Finish whatever is left in the fridge. The airport is expensive for a sad sandwich.', cost: 6, kind: 'food' },
        { time: '09:15', label: 'Last walk down to the river', detail: 'Ten minutes from the door. Say goodbye to the bridge properly.', cost: 0, kind: 'activity' },
        { time: '10:00', label: 'Check out', detail: 'Confirm the baggage arrangements for the overnight stay before you leave.', cost: 0, kind: 'rest' },
        { time: '11:00', label: 'Metro to Porto\u2013Campanh\u00e3', detail: 'Allow more time than you think \u2014 the metro runs every 15 minutes.', cost: 2, kind: 'transport' },
        { time: '12:39', label: 'Alfa Pendular to Lisbon Oriente', detail: 'Booked in advance. About three hours; sleep on it.', cost: 32, kind: 'transport' },
        { time: '16:00', label: 'Airport hotel check-in', detail: 'Some airlines let you drop bags the night before. Ask at the desk.', cost: 0, kind: 'rest' },
        { time: '18:30', label: 'Dinner near the airport', detail: 'Nothing special tonight. Save it for home.', cost: 20, kind: 'food' },
        { time: '20:30', label: 'Repack, check the flight, set two alarms', detail: 'Confirm the terminal and the check-in time. Passport, charger, printed bookings.', cost: 0, kind: 'rest' }
      ]
    }
  ],

  /* ===================================================================== */
  /*  CHECKLISTS                                                           */
  /* ===================================================================== */
  /*  owner: "all" | "you" | "friend" | "shared"                            */

  packing: [
    {
      category: 'Documents & money',
      items: [
        { text: 'Passport (check it expires 6+ months after return)', owner: 'all' },
        { text: 'Printouts of the flight and train bookings', owner: 'you' },
        { text: 'European Health Insurance Card', owner: 'all' },
        { text: 'Travel insurance policy number', owner: 'you' },
        { text: 'Two bank cards, kept in different bags', owner: 'all' },
        { text: 'Some cash in euros \u2014 small tascas and market stalls are cash-first', owner: 'all' },
        { text: 'Driving licence (photo ID backup)', owner: 'all' },
        { text: 'Photocopy of the passport, stored separately', owner: 'shared' }
      ]
    },
    {
      category: 'Clothes',
      items: [
        { text: 'Light rain shell \u2014 April does 8 wet days a month', owner: 'all' },
        { text: 'Comfortable shoes already broken in', owner: 'all' },
        { text: 'Shoes with grip for the Sintra and Regaleira paths', owner: 'all' },
        { text: 'One smart-ish outfit for the fado dinner', owner: 'all' },
        { text: 'Layers \u2014 20\u00b0C at 15:00, 11\u00b0C at 23:00', owner: 'all' },
        { text: 'Swimsuit (the hotel has a small pool)', owner: 'all' },
        { text: 'Sunhat and sunglasses', owner: 'all' },
        { text: 'Socks and underwear for 10 days', owner: 'all' }
      ]
    },
    {
      category: 'Toiletries & health',
      items: [
        { text: 'Sunscreen SPF 30+', owner: 'shared' },
        { text: 'Painkillers \u2014 the Cl\u00e9rigos Tower has 240 steps', owner: 'shared' },
        { text: 'Blister plasters', owner: 'shared' },
        { text: 'Motion sickness tablets for the Douro road', owner: 'friend' },
        { text: 'Prescription medication in original packaging', owner: 'all' },
        { text: 'Liquids in a clear 1-litre bag for the cabin', owner: 'all' }
      ]
    },
    {
      category: 'Tech',
      items: [
        { text: 'EU plug adapter (Portugal uses type C/F, 230 V)', owner: 'all' },
        { text: 'Power bank', owner: 'all' },
        { text: 'Charging cables \u2014 one spare', owner: 'all' },
        { text: 'Headphones for the train', owner: 'all' },
        { text: 'Camera plus a spare memory card', owner: 'friend' },
        { text: 'Offline maps of Lisbon and Porto downloaded', owner: 'all' }
      ]
    },
    {
      category: 'Trip-specific',
      items: [
        { text: 'Reusable water bottle \u2014 tap water is drinkable everywhere here', owner: 'all' },
        { text: 'Foldable tote for market and wine purchases', owner: 'shared' },
        { text: 'Bubble wrap or a wine sleeve for the port bottles', owner: 'shared' },
        { text: 'Small padlock for the hostel locker', owner: 'shared' },
        { text: 'Playing cards for the train', owner: 'friend' },
        { text: 'A paperback for the 2h 50m Alfa Pendular', owner: 'all' }
      ]
    }
  ],

  bookings: [
    { what: 'Flights \u2014 return, into Lisbon and out of Lisbon', when: 'Booked', done: true, cost: 210,
      note: 'Flying into LIS and out of LIS with the final night at the airport hotel. An open-jaw into Porto would save the day-10 train but cost more.' },
    { what: 'Accommodation \u2014 Lisbon, 4 nights', when: 'Booked', done: true, cost: 180,
      note: 'Alfama River Rooms. \u20ac180 per night for the whole apartment, split across the group.' },
    { what: 'Accommodation \u2014 Porto, 4 nights', when: 'Booked', done: true, cost: 165,
      note: 'Ribeira Loft Apartments. Free cancellation until 7 days before.' },
    { what: 'Accommodation \u2014 airport hotel, final night', when: 'Booked', done: true, cost: 120,
      note: 'Booked mainly so the last morning is calm rather than a 04:00 taxi.' },
    { what: 'Train \u2014 Lisbon to Porto, Alfa Pendular', when: '60 days before departure', done: false, cost: 32,
      note: 'CP opens sales 60 days out. The \u20ac32 fare is the promo tier and it sells out first \u2014 this is the single most time-sensitive booking on the trip.' },
    { what: 'Train \u2014 Porto to Lisbon, Alfa Pendular', when: '60 days before departure', done: false, cost: 32,
      note: 'Same release date. Book both legs in one sitting.' },
    { what: 'Pena Palace \u2014 timed entry', when: '3 weeks before', done: false, cost: 20,
      note: 'April slots for the palace interior sell out. The park-only ticket is cheaper but skips the terraces.' },
    { what: 'Quinta da Regaleira \u2014 timed entry', when: '3 weeks before', done: false, cost: 15,
      note: 'Same day as Pena. Leave at least 90 minutes between the two.' },
    { what: 'Douro Valley small-group tour', when: '3 weeks before', done: false, cost: 125,
      note: 'Pickup from Ribeira, two quintas, lunch included. Eight-person vans fill up fastest on Fridays and Saturdays.' },
    { what: 'Fado dinner \u2014 first night', when: '2 weeks before', done: false, cost: 42,
      note: 'Small houses seat 30\u201340 people and Friday and Saturday go first.' },
    { what: 'Final dinner in Porto', when: '2 weeks before', done: false, cost: 45,
      note: 'The one meal worth booking properly. Ask for a table away from the door.' },
    { what: 'Travel insurance', when: 'Booked', done: true, cost: 24,
      note: 'Covers the trains and the tour deposits. Check the policy actually covers trip interruption.' }
  ],

  /* ===================================================================== */
  /*  LINKS                                                                */
  /* ===================================================================== */

  links: [
    {
      label: 'Transport',
      blurb: 'Trains are the one part of this trip with a real deadline.',
      items: [
        { title: 'CP \u2014 Comboios de Portugal', url: 'https://www.cp.pt/passageiros/en',
          note: 'Lisbon\u2013Porto Alfa Pendular. Sales open 60 days before travel and the cheapest fares sell out first.' },
        { title: 'Rome2Rio', url: 'https://www.rome2rio.com/',
          note: 'Sensible for working out how to get between two points when the plan changes on the day.' },
        { title: 'Lisbon Metro', url: 'https://www.metrolisboa.pt/en/',
          note: 'Buy a Viva Viagem card at any machine \u2014 reusable, and cheaper than single paper tickets.' },
        { title: 'Andante / STCP (Porto)', url: 'https://www.stcp.pt/en/',
          note: 'Porto metro, buses and the historic trams. The Andante card covers all of them.' }
      ]
    },
    {
      label: 'Booked',
      blurb: 'Confirmations and check-in. Keep the reference numbers offline too.',
      items: [
        { title: 'Flight check-in', url: 'https://www.google.com/travel/flights',
          note: 'Opens 24\u201348 hours before departure. Add the booking reference to your phone wallet.' },
        { title: 'Alfama River Rooms', url: '',
          note: 'Lisbon, 4 nights. Replace this with the booking confirmation link.' },
        { title: 'Ribeira Loft Apartments', url: '',
          note: 'Porto, 4 nights. Free cancellation up to 7 days before arrival.' }
      ]
    },
    {
      label: 'Do',
      blurb: 'The three tickets worth buying before you fly.',
      items: [
        { title: 'Parques de Sintra \u2014 Pena Palace', url: 'https://www.parquesdesintra.pt/en/',
          note: 'Timed entry for the palace and park. Book the palace-plus-park ticket, not park-only.' },
        { title: 'Quinta da Regaleira', url: 'https://www.regaleira.pt/en/',
          note: 'Same site family. The initiation well is the thing everyone photographs.' },
        { title: 'Douro Valley tours', url: 'https://www.getyourguide.com/porto-l151/douro-valley-tours-tc47/',
          note: 'Compare small-group tours with hotel pickup. Friday and Saturday fill first.' },
        { title: 'Time Out Market Lisboa', url: 'https://www.timeoutmarket.com/lisboa/en/',
          note: 'Not a booking \u2014 useful for opening hours and which stalls are worth the queue.' }
      ]
    },
    {
      label: 'Eat',
      blurb: 'Worth knowing about even if you book nothing.',
      items: [
        { title: 'Past\u00e9is de Bel\u00e9m', url: 'https://pasteisdebelem.pt/en/',
          note: 'The 1837 original. Buy at the counter inside and skip the sit-down queue.' },
        { title: 'Cacilhas seafood', url: 'https://www.google.com/maps/search/seafood+Cacilhas+Almada',
          note: 'The row of grills along the Cacilhas waterfront. Pick whichever has the most locals in it.' },
        { title: 'Bolh\u00e3o Market', url: 'https://www.mercadobolhao.pt/en/',
          note: 'Renovated Porto market. Good for lunch and for buying cheese and presunto for the train.' }
      ]
    },
    {
      label: 'Practical',
      blurb: 'Set these up before you leave home, not in the airport.',
      items: [
        { title: 'Google Maps \u2014 offline areas', url: 'https://support.google.com/maps/answer/6291838',
          note: 'Download Lisbon, Porto and the Douro in advance. Mobile data abroad is the usual surprise bill.' },
        { title: 'EU entry and Schengen rules', url: 'https://travel-europe.europa.eu/',
          note: 'Check whether your passport needs ETIAS or extra validity for the dates you are travelling.' },
        { title: 'Irish Embassy in Lisbon', url: 'https://www.ireland.ie/en/portugal/lisbon/',
          note: 'Contact details and consular hours. Update this if you are not travelling on an Irish passport.' },
        { title: 'Met \u00c9ireann / IPMA', url: 'https://www.ipma.pt/en/',
          note: 'Portuguese weather service. Worth checking three days out for the Sintra and Douro days.' }
      ]
    }
  ],

  /* ===================================================================== */
  /*  COPY OVERRIDES                                                       */
  /* ===================================================================== */
  /*  Every string here has a generic default in engine/engine.js. Override  */
  /*  only what you want to say differently.                                */

  copy: {
    overview: {
      eyebrow: 'A trip for {friend}',
      lede: '{days} days, three cities, one river valley. Everything below is planned, priced, and ' +
            'written down so nobody has to make a decision at 23:00 in an unfamiliar street. ' +
            'Costs are per person.',
      weatherTitle: 'When you are going',
      weatherNote: 'Shoulder season: fewer crowds than summer, cheaper rooms, and a jacket is ' +
                   'genuinely needed after dark.',
      summaryTitle: 'The plan in one breath',
      highlights: [
        { k: 'Book first',   v: 'Trains, 60 days out' },
        { k: 'Book next',    v: 'Palace tickets, 3 weeks out' },
        { k: 'Hardest day',  v: 'Sintra \u2014 20,000 steps' },
        { k: 'Best meal',    v: 'Seafood at Cacilhas' }
      ],
      rules: {
        title: 'Three rules for this trip',
        items: [
          { strong: 'Book the trains first.', text: ' They open 60 days out and the cheap fares go in days, not weeks.' },
          { strong: 'Nothing before 09:30.', text: ' This plan has two big walking days and a wine day. The rest is deliberately loose.' },
          { strong: 'Eat where the locals eat.', text: ' Every meal marked in the plan is somewhere you could also skip \u2014 the price is a guide, not a commitment.' }
        ]
      }
    },

    route: {
      title: 'The route',
      desc: 'Where you sleep, and for how long. Three bases and one valley.'
    },
    cost: {
      title: 'What it costs',
      desc: 'Per person, split across everything.'
    },
    peek: {
      title: 'The first three days',
      desc: 'A taster. The full plan has every stop, time and price.',
      count: 3
    },

    itinerary: {
      lede: 'Times are suggestions, not a timetable \u2014 the only fixed points are the trains.',
      note: '<strong>The only fixed points are the two trains.</strong> Everything else here is a ' +
            'suggestion with a time attached so the day has a shape. Skip what you do not fancy \u2014 ' +
            'the plan will not collapse.'
    },

    budget: {
      splitTitle: 'Where it goes',
      splitDesc: 'per person',
      perCategoryTitle: 'Against an even split',
      perCategoryDesc: 'The target split evenly across the {categories} categories. Bars past the line ' +
                       'mean that category is eating more than its share \u2014 which is fine, as long as ' +
                       'the total holds.',
      perCategoryTargetLabel: 'target',
      dayChartTitle: 'Day by day',
      dayChartDesc: 'Each bar is one day, stacked by category. Tall bars are travel days and the wine tour.',
      tableTitle: 'The numbers to the cent',
      tableDesc: 'Per person. The buffer column is {buffer} a day for water, tips and small surprises.',
      scalingTitle: 'What it costs if the group changes size',
      scalingDesc: 'Rooms are priced per night, not per head \u2014 so this is the one number that moves.',
      scalingBody: 'Rooms are priced per night, not per head, so the per-person cost falls as the group ' +
                   'grows. This is what the same trip costs at different group sizes, holding the plan ' +
                   'and the rooms fixed:',
      note: '<strong>How to read these numbers.</strong> They are estimates built from real 2026 prices, ' +
            'rounded up slightly, and they assume the plan is followed roughly. Every figure on this site ' +
            'is per person and in {currencyName}. Accommodation is shown as your share of the whole room, ' +
            'already divided by the group size.'
    },

    packing: {
      bookingsTitle: 'Book it or lose it',
      bookingsDesc: 'Ordered by how quickly the thing you want disappears.',
      listTitle: 'Packing',
      listDesc: 'Everything for ten days across three bases and a wine valley.',
      tips: {
        title: 'Pack light, seriously',
        body: 'Two cities means one repack, and the Porto apartment is up a steep lane. A 40-litre ' +
              'carry-on plus a small day bag is plenty for ten days in April.',
        items: [
          { k: 'Bag',       v: '40 L carry-on + day bag' },
          { k: 'Laundry',   v: 'Self-service in Porto, ~EUR 8' },
          { k: 'Liquids',   v: '100 ml, clear 1 L bag' },
          { k: 'Plugs',     v: 'Portugal uses type C/F, 230 V' }
        ]
      },
      beforeYouGo: {
        title: 'Before you leave the house',
        items: [
          { k: 'Offline maps', v: 'Lisbon, Porto, Douro' },
          { k: 'Bank',         v: 'Tell them you are travelling' },
          { k: 'Roaming',      v: 'Check the EU data allowance' },
          { k: 'Copies',       v: 'Passport photo, stored separately' },
          { k: 'Home',         v: 'Timers, plants, bins' }
        ]
      }
    },

    links: {
      sleepingTitle: 'Where you are sleeping',
      sleepingDesc: 'Three beds, nine nights, one repack.',
      emergencyTitle: 'If something goes wrong',
      offlineTitle: 'Offline copies',
      offlineBody: 'Assume you will have no signal at the worst possible moment. Before you fly, save ' +
                   'these to your phone as screenshots or PDFs:',
      offlineItems: [
        { k: 'This page',           v: 'Print it' },
        { k: 'Itinerary',           v: 'Print or save as PDF' },
        { k: 'Flight + train refs', v: 'Screenshot' },
        { k: 'Insurance policy',    v: 'Saved offline' },
        { k: 'Passport page',       v: 'Photo in camera roll' }
      ]
    }
  },

  /* --------------------------------------------------------------- footer */
  footer: {
    author: '',                    // blank -> "Built for {friend}"
    lastUpdated: 'February 2026'
  }

} satisfies TripPack;
