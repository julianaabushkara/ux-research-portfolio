/* HelpAI prototype — coordination rules and sample data.
   Implements the revised workflow (report section 4.4.3). No DOM code here,
   so the rules can be tested in Node: node helpai/app/logic.test.js */
(function (root) {
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const ERRAND_WINDOW = 48 * HOUR; // proposed, not evaluated
  const RIDE_CUTOFF = 12 * HOUR;   // proposed, not evaluated
  const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();

  const TYPES = {
    ride: 'Ride',
    grocery: 'Grocery shopping',
    medication: 'Medication collection',
    other: 'Other errand'
  };
  const STATUS = {
    review: 'Needs review',
    finding: 'Finding a helper',
    alternatives: 'Alternatives needed',
    approval: 'Awaiting older adult approval',
    assigned: 'Helper assigned',
    external: 'External service arranged',
    completed: 'Completed',
    unavailable: 'Unavailable',
    cancelled: 'Cancelled'
  };
  const CLOSED = ['completed', 'unavailable', 'cancelled'];
  const isActive = (r) => !CLOSED.includes(r.status);

  /* Fictional neighbourhood. x/y drive the illustrative map and travel estimates. */
  const PLACES = [
    { name: 'Town centre', area: 'Town centre', kind: 'area', x: 46, y: 54 },
    { name: 'North neighbourhood', area: 'North neighbourhood', kind: 'area', x: 58, y: 17 },
    { name: 'West neighbourhood', area: 'West neighbourhood', kind: 'area', x: 14, y: 40 },
    { name: 'Main supermarket', area: 'Town centre', kind: 'grocery', x: 60, y: 68 },
    { name: 'Local supermarket', area: 'Town centre', kind: 'grocery', x: 33, y: 70 },
    { name: 'Local bakery', area: 'Town centre', kind: 'grocery', x: 40, y: 38 },
    { name: 'Neighbourhood pharmacy', area: 'Town centre', kind: 'medication', x: 74, y: 48 },
    { name: 'Community clinic', area: 'North neighbourhood', kind: 'clinic', x: 84, y: 26 }
  ];
  const ALIASES = { pharmacy: 'Neighbourhood pharmacy', supermarket: 'Main supermarket', bakery: 'Local bakery', clinic: 'Community clinic' };
  const norm = (s) => String(s || '').trim().toLowerCase();
  const findPlace = (name) => {
    const n = norm(name);
    if (!n) return null;
    return PLACES.find((p) => norm(p.name) === n) || PLACES.find((p) => p.name === ALIASES[n]) || null;
  };
  const near = (a, b) => {
    if (!norm(a) || !norm(b)) return false;
    const p = findPlace(a), q = findPlace(b);
    return p && q ? p.area === q.area : norm(a) === norm(b);
  };
  const SPEED = { car: 0.425, transit: 0.7, walk: 1.6 };
  /* Rough minutes between two known places, or null when either is free text. */
  const travelMinutes = (from, to, mode = 'car') => {
    const p = findPlace(from), q = findPlace(to);
    if (!p || !q) return null;
    if (p === q) return 0;
    return Math.max(5, Math.round(Math.hypot(p.x - q.x, p.y - q.y) * SPEED[mode] / 5) * 5);
  };
  const commitment = (r) => {
    const out = travelMinutes(r.pickup, r.destination, r.mode);
    if (out == null) return null;
    const wait = r.returnTrip ? Number(r.wait) || 0 : 0;
    const back = r.returnTrip ? out : 0;
    return { out, wait, back, total: out + wait + back };
  };

  const person = (s, id) => s.people.find((p) => p.id === id);
  const helper = (s, id) => s.helpers.find((h) => h.id === id);
  const request = (s, id) => s.requests.find((r) => r.id === Number(id));
  const log = (s, text) => { s.activity.unshift({ at: s.now, text }); };

  /* Changed preferences apply to new requests, so each request keeps a copy. */
  const prefsOf = (p) => ({ trusted: p.trusted.filter((t) => t.on).map((t) => t.id), volunteers: p.volunteers, taxi: p.taxi });

  /* Step 1. Who may help? Both sides must agree, before any other matching. */
  function eligibility(s, r, h) {
    const p = person(s, r.personId);
    if (!h.ready) return { ok: false, why: 'Waiting for the coordinator’s first contact' };
    if (r.prefs.trusted.includes(h.id)) return { ok: true, via: 'trusted', why: 'In ' + p.name + '’s trusted network' };
    if (!h.registered) return { ok: false, why: 'Not in ' + p.name + '’s trusted network' };
    if (!r.prefs.volunteers) return { ok: false, why: p.name + ' chose trusted people only' };
    if (h.scope !== 'both') return { ok: false, why: 'Helps their own trusted network only' };
    return { ok: true, via: 'community', why: p.name + ' allows registered volunteers' };
  }

  /* Where the errand can be done. */
  function errandPlaces(r) {
    if (r.place) return [r.place];
    const kind = PLACES.filter((p) => p.kind === r.type).map((p) => p.name);
    return kind.length ? kind : [r.deliverTo];
  }

  /* Planned stops within the remaining window. Hidden fields are never consulted. */
  function helperStops(s, h, until) {
    const stops = [];
    if (h.shareLocation && h.area) stops.push(h.area);
    if (h.destination) stops.push(h.destination);
    for (let t = s.now; t <= until; t += DAY) {
      const day = new Date(t).getDay();
      (h.schedule[day] || []).forEach((x) => { if (x.place) stops.push(x.place); });
    }
    return stops;
  }

  function busyAt(s, h, r) {
    const start = r.when, len = Math.max(30, (commitment(r) || { total: 60 }).total) * 60e3, end = start + len;
    const d = new Date(start);
    const plan = (h.schedule[d.getDay()] || []).some((x) => {
      if (!x.time) return false;
      const [hh, mm] = x.time.split(':').map(Number);
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm).getTime();
      return t < end && t + HOUR > start && !near(x.place, r.destination);
    });
    const ride = s.requests.some((o) => {
      if (o.id === r.id || o.type !== 'ride' || o.status !== 'assigned' || o.helperId !== h.id) return false;
      const oEnd = o.when + Math.max(30, (commitment(o) || { total: 60 }).total) * 60e3;
      return o.when < end && oEnd > start;
    });
    return plan || ride;
  }

  const errandDeadline = (r) => (r.reviewedAt == null ? null : r.reviewedAt + ERRAND_WINDOW);

  /* Assess one helper. `declined` is kept apart so no screen has to name who declined. */
  function assess(s, r, h) {
    const e = eligibility(s, r, h);
    const out = { helper: h, eligible: e.ok, via: e.via, capable: false, near: false, declined: false, why: e.why };
    if (!e.ok) return out;
    if (!h.available) return { ...out, why: 'Not currently available' };
    if (!h.tasks.includes(r.type)) return { ...out, why: 'Has not chosen this type of task' };
    if (r.type === 'ride' && busyAt(s, h, r)) return { ...out, why: 'Busy at the time of the ride' };
    if (r.declined.includes(h.id)) return { ...out, declined: true, why: 'Not available for this request' };
    out.capable = true;
    if (r.type === 'ride') { out.near = true; out.why = 'Available at the time of the ride'; return out; }
    const stops = helperStops(s, h, errandDeadline(r) || s.now + ERRAND_WINDOW);
    out.near = errandPlaces(r).some((p) => stops.some((x) => near(x, p)));
    out.why = out.near ? 'Already going near the shop or service' : 'Can help, but not known to be nearby';
    return out;
  }
  const assessAll = (s, r) => s.helpers.map((h) => assess(s, r, h));

  function toAlternatives(s, r, reason) {
    const p = person(s, r.personId);
    r.pool = null;
    if (r.type === 'ride' && !r.prefs.taxi) {
      r.status = 'unavailable';
      r.reason = reason + ' ' + p.name + ' prefers not to use taxis.';
      log(s, `Request #${r.id}: no assistance available.`);
    } else {
      r.status = 'alternatives';
      r.reason = reason;
      log(s, `Request #${r.id} referred for ${r.type === 'ride' ? 'alternative transportation' : 'local delivery options'}.`);
    }
  }

  /* Step 2. Route a reviewed request, and re-route it each time something changes. */
  function route(s, r) {
    const all = assessAll(s, r);
    if (r.type === 'ride') {
      if (r.when - s.now <= RIDE_CUTOFF) return toAlternatives(s, r, 'No helper accepted by 12 hours before the ride.');
      if (!all.some((a) => a.capable)) return toAlternatives(s, r, 'No suitable helper is available at the time of the ride.');
      r.pool = 'ride';
    } else {
      if (s.now >= errandDeadline(r)) return toAlternatives(s, r, 'No helper accepted within 48 hours.');
      const nearby = all.some((a) => a.near);
      if (!nearby && r.urgent) return toAlternatives(s, r, 'The errand is urgent and no suitable helper is nearby.');
      r.pool = nearby ? 'nearby' : 'general';
    }
    r.status = 'finding';
    r.reason = '';
  }

  /* Requests a helper may see right now, split by board. */
  function boards(s, helperId) {
    const h = helper(s, helperId), out = { trusted: [], community: [] };
    s.requests.filter((r) => r.status === 'finding').forEach((r) => {
      const a = assess(s, r, h);
      if (a.capable && (r.pool !== 'nearby' || a.near)) out[a.via].push(r);
    });
    return out;
  }
  const canSee = (s, helperId, r) => Object.values(boards(s, helperId)).some((l) => l.includes(r));

  const reroute = (s) => s.requests.filter((r) => r.status === 'finding').forEach((r) => route(s, r));

  /* Responses are checked every hour, as in the flowchart. */
  function advance(s, hours) {
    for (let i = 0; i < hours; i++) {
      s.now += HOUR;
      reroute(s);
      s.requests.forEach((r) => {
        if (r.type === 'ride' && r.when && r.when <= s.now && ['alternatives', 'approval'].includes(r.status)) {
          r.status = 'unavailable';
          r.reason = 'No arrangement was confirmed before the time of the ride.';
          log(s, `Request #${r.id}: no assistance available.`);
        }
      });
    }
  }

  function submit(s, data, source) {
    const id = Math.max(0, ...s.requests.map((r) => r.id)) + 1;
    const r = {
      id, status: 'review', receivedAt: s.now, reviewedAt: null, declined: [], helperId: null, alt: null, pool: null, reason: '', notes: '',
      place: '', deliverTo: '', urgent: false, pickup: '', destination: '', when: null, wait: 0, returnTrip: false, mode: 'car', prefs: prefsOf(person(s, data.personId)), ...data, source
    };
    s.requests.push(r);
    log(s, `Request #${id} received from ${person(s, r.personId).name}.`);
    return r;
  }

  /* What must be settled before a request can go to matching. */
  function missing(s, r) {
    const m = [];
    if (!norm(r.details)) m.push('Describe what is needed.');
    if (r.type === 'ride') {
      if (!norm(r.pickup)) m.push('Confirm the pickup location.');
      if (!norm(r.destination)) m.push('Confirm the destination.');
      if (!r.when) m.push('Confirm the pickup date and time.');
      else if (r.when <= s.now) m.push('Choose a pickup time in the future.');
    } else if (!norm(r.deliverTo)) m.push('Confirm where to deliver.');
    if (r.type === 'medication' && !r.collectionChecked) m.push('Confirm the pharmacy’s collection requirements.');
    return m;
  }

  /* Things the coordinator should look at. Simple text rules, not an AI model. */
  function flags(r) {
    const t = norm(r.details), f = [];
    if (/\d[\d\s-]{6,}\d/.test(t)) f.push('The details contain a long number. Remove any ID, prescription or payment information.');
    if (r.type !== 'medication' && /\b(medicine|medication|prescription|pharmacy|pills?)\b/.test(t)) f.push('The details mention medication. Check that the request type is right.');
    if (r.type !== 'ride' && /\b(ride|drive me|take me|appointment|lift to)\b/.test(t)) f.push('The details mention travel. The older adult may need a ride.');
    if (r.type !== 'ride' && !r.urgent && /\b(today|urgent|urgently|right away|as soon as)\b/.test(t)) f.push('The details sound time-sensitive, but the request is not marked urgent.');
    if (r.type === 'ride' && !r.returnTrip && /\b(back|return|afterwards|home after)\b/.test(t)) f.push('The details mention coming back. Check whether a return journey is needed.');
    return f;
  }

  function review(s, id, data) {
    const r = request(s, id);
    if (r.status !== 'review') return ['This request has already been reviewed.'];
    Object.assign(r, data);
    const m = missing(s, r);
    if (m.length) return m;
    r.reviewedAt = s.now;
    log(s, `Request #${r.id} reviewed by Rina.`);
    route(s, r);
    return [];
  }

  function accept(s, id, helperId) {
    const r = request(s, id);
    if (r.status !== 'finding' || !canSee(s, helperId, r)) return false;
    Object.assign(r, { status: 'assigned', helperId, pool: null });
    log(s, `Request #${id} assigned to ${helper(s, helperId).name}.`);
    reroute(s);
    return true;
  }
  function decline(s, id, helperId) {
    const r = request(s, id);
    if (r.status !== 'finding' || r.declined.includes(helperId)) return;
    r.declined.push(helperId); // never logged and never shown to the older adult
    route(s, r);
  }
  function complete(s, id) {
    const r = request(s, id);
    if (!['assigned', 'external'].includes(r.status)) return;
    r.status = 'completed';
    log(s, `Request #${id} marked completed.`);
  }
  function propose(s, id, alt) {
    const r = request(s, id);
    if (r.status !== 'alternatives') return;
    r.alt = alt;
    r.status = 'approval';
    log(s, `Request #${id} awaiting cost approval.`);
  }
  function decide(s, id, yes, by) {
    const r = request(s, id);
    if (r.status !== 'approval') return;
    r.status = yes ? 'external' : 'alternatives';
    if (!yes) { r.reason = 'The proposed arrangement was declined. The request is still open.'; r.alt = null; }
    log(s, `Request #${id}: arrangement ${yes ? 'approved' : 'declined'} by ${person(s, r.personId).name}${by === 'coordinator' ? ' (recorded by Rina)' : ''}.`);
  }
  function noOption(s, id) {
    const r = request(s, id);
    if (r.status !== 'alternatives') return;
    r.status = 'unavailable';
    r.reason = 'The coordinator could not find a suitable option.';
    log(s, `Request #${id}: no suitable option found.`);
  }
  function cancel(s, id) {
    const r = request(s, id);
    if (!isActive(r)) return;
    r.status = 'cancelled';
    r.pool = null;
    log(s, `Request #${id} cancelled by ${person(s, r.personId).name}.`);
  }

  function addHelper(s, data) {
    const h = {
      id: 'h' + (s.helpers.length + 1), name: '', phone: '', email: '', registered: false, ready: false, available: true, scope: 'trusted',
      shareLocation: false, area: '', destination: '', schedule: {}, tasks: Object.keys(TYPES), notes: [], ...data
    };
    s.helpers.push(h);
    return h;
  }

  function seed() {
    const s = {
      version: 1, now: at(6, 10),
      people: [
        { id: 'david', name: 'David', area: 'Town centre', phone: '050-555-0101', volunteers: false, taxi: true,
          trusted: [{ id: 'maya', rel: 'Daughter', on: true }, { id: 'samir', rel: 'Cousin', on: true }],
          shops: 'Main supermarket, local bakery', pharmacy: 'Neighbourhood pharmacy',
          care: 'Prefers phone contact for complicated requests. Confirm paid services before arranging.' },
        { id: 'amal', name: 'Amal', area: 'North neighbourhood', phone: '050-555-0102', volunteers: true, taxi: true,
          trusted: [], shops: '', pharmacy: 'Neighbourhood pharmacy', care: 'Please speak slowly on the phone.' },
        { id: 'miriam', name: 'Miriam', area: 'West neighbourhood', phone: '050-555-0103', volunteers: true, taxi: false,
          trusted: [{ id: 'leila', rel: 'Neighbour', on: true }], shops: 'Local supermarket', pharmacy: '', care: 'Prefers in-app messages.' }
      ],
      helpers: [], requests: [], activity: [],
      inbox: [
        { id: 1, personId: 'amal', channel: 'Phone call', at: at(6, 9), text: 'Would like help arranging an upcoming appointment.', open: true },
        { id: 2, personId: 'miriam', channel: 'In-app message', at: at(6, 9), text: 'Please contact me about a shopping request.', open: true }
      ]
    };
    const H = (d) => addHelper(s, { ready: true, ...d });
    H({ id: 'samir', name: 'Samir', registered: true, scope: 'both', phone: '050-555-0111', destination: 'Town centre', tasks: ['ride', 'grocery'] });
    H({ id: 'maya', name: 'Maya', phone: '050-555-0112', tasks: ['grocery', 'medication', 'other'], schedule: { 1: [{ place: 'Main supermarket', time: '17:00' }] } });
    H({ id: 'nour', name: 'Nour', registered: true, scope: 'both', phone: '050-555-0113', shareLocation: true, area: 'Neighbourhood pharmacy', destination: 'Neighbourhood pharmacy', tasks: ['ride', 'grocery', 'medication'] });
    H({ id: 'leila', name: 'Leila', registered: true, scope: 'both', phone: '050-555-0114', available: false, tasks: ['ride', 'other'] });
    H({ id: 'lina', name: 'Lina Haddad', registered: true, scope: 'both', phone: '050-555-0115', email: 'lina@example.com', available: false, tasks: ['grocery', 'other'] });

    const R = (d) => s.requests.push({
      reviewedAt: d.status === 'review' ? null : at(6, 9), declined: [], helperId: null, alt: null, pool: null, reason: '', notes: '', place: '', deliverTo: '',
      urgent: false, pickup: '', destination: '', when: null, wait: 0, returnTrip: false, mode: 'car', source: 'Self-service request', prefs: prefsOf(person(s, d.personId)), ...d
    });
    R({ id: 1, personId: 'david', type: 'medication', details: 'Collect a prepared prescription', place: 'Neighbourhood pharmacy', deliverTo: 'Town centre', urgent: true, status: 'review', receivedAt: at(6, 9) });
    R({ id: 2, personId: 'david', type: 'grocery', details: 'Milk, bread and fresh fruit', place: 'Local supermarket', deliverTo: 'Town centre', status: 'finding', pool: 'nearby', receivedAt: at(5, 23) });
    R({ id: 3, personId: 'amal', type: 'ride', details: 'Transport to a scheduled appointment', pickup: 'North neighbourhood', destination: 'Community clinic', when: at(7, 15), status: 'alternatives', reason: 'No suitable helper is available at the time of the ride.', receivedAt: at(5, 14), source: 'Human coordinator' });
    R({ id: 4, personId: 'david', type: 'other', details: 'Collect household essentials', deliverTo: 'Town centre', status: 'approval', alt: { provider: 'Local delivery service', cost: 25, time: 'Sun 6 Dec, 15:00' }, receivedAt: at(5, 9), reviewedAt: at(4, 9), source: 'Human coordinator' });
    R({ id: 5, personId: 'amal', type: 'grocery', details: 'Weekly groceries', place: 'Main supermarket', deliverTo: 'North neighbourhood', status: 'assigned', helperId: 'samir', receivedAt: at(5, 11) });
    R({ id: 6, personId: 'miriam', type: 'medication', details: 'Collect prepared medication', place: 'Neighbourhood pharmacy', deliverTo: 'West neighbourhood', status: 'completed', helperId: 'nour', receivedAt: at(3, 10), reviewedAt: at(3, 11), collectionChecked: true });
    R({ id: 7, personId: 'miriam', type: 'grocery', details: 'Vegetables, rice and olive oil', deliverTo: 'West neighbourhood', status: 'finding', pool: 'nearby', receivedAt: at(5, 18) });
    R({ id: 8, personId: 'miriam', type: 'other', details: 'Collect a parcel', deliverTo: 'West neighbourhood', status: 'external', alt: { provider: 'Local delivery service', cost: 20, time: 'Mon 7 Dec, 11:00' }, receivedAt: at(3, 9), reviewedAt: at(3, 10), source: 'Human coordinator' });
    R({ id: 9, personId: 'david', type: 'grocery', details: 'Fresh bread', place: 'Local bakery', deliverTo: 'Town centre', status: 'cancelled', receivedAt: at(2, 9), reviewedAt: at(2, 10) });
    R({ id: 10, personId: 'david', type: 'ride', details: 'Take me to a scheduled appointment and bring me home afterwards.', pickup: 'Town centre', destination: 'Community clinic', when: at(8, 9), wait: 40, returnTrip: true, status: 'finding', pool: 'ride', receivedAt: at(3, 12), reviewedAt: at(3, 13) });
    s.activity = [
      { at: at(6, 9), text: 'Request #5 assigned to Samir.' },
      { at: at(6, 9), text: 'Request #4 awaiting cost approval.' },
      { at: at(6, 9), text: 'Request #3 referred for alternative transportation.' },
      { at: at(6, 9), text: 'Request #1 flagged for medication collection review.' }
    ];
    return s;
  }

  const api = { HOUR, DAY, TYPES, STATUS, PLACES, isActive, findPlace, near, travelMinutes, commitment, person, helper, request, log, prefsOf,
    assess, assessAll, errandDeadline, RIDE_CUTOFF, route, reroute, boards, canSee, advance, submit, missing, flags, review, accept, decline,
    complete, propose, decide, noOption, cancel, addHelper, seed };
  if (typeof module !== 'undefined') module.exports = api; else root.HelpAI = api;
})(this);
