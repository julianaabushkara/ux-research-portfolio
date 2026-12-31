/* HelpAI prototype — interface. Rules live in logic.js; data stays in this browser. */
{
  const L = HelpAI, KEY = 'helpai-prototype-v1';
  const $ = (q, el = document) => el.querySelector(q);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- State ----------
  let store = null;
  try { store = localStorage; } catch { /* storage blocked: the prototype still works for this visit */ }
  const load = () => { try { const s = JSON.parse(store.getItem(KEY)); if (s && s.version === 1) return s; } catch { /* start fresh */ } return L.seed(); };
  let S = load();
  const fresh = () => ({ person: 'david', helper: 'samir', board: 'trusted', filter: 'all', who: '', from: '', to: '', sort: 'new' });
  let ui = fresh(), draft = null, errors = [], pick = null;
  const save = () => { try { store.setItem(KEY, JSON.stringify(S)); } catch { /* not saved */ } };

  // ---------- Formatting ----------
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const p2 = (n) => String(n).padStart(2, '0');
  const when = (t) => { const d = new Date(t); return `${D[d.getDay()]} ${d.getDate()} ${M[d.getMonth()]}, ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const isoDate = (t) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const isoTime = (t) => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const parse = (date, time) => { if (!date || !time) return null; const [y, m, d] = date.split('-').map(Number), [h, n] = time.split(':').map(Number); return new Date(y, m - 1, d, h, n).getTime(); };
  const mins = (n) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}` : `${n} min`);
  const place = (r) => (r.type === 'ride' ? r.destination || 'Destination to confirm' : r.place || (r.type === 'other' ? r.deliverTo : 'Any suitable ' + (r.type === 'medication' ? 'pharmacy' : 'shop')));
  const timing = (r) => (r.type === 'ride' ? (r.when ? 'Ride at ' + when(r.when) : 'Time to confirm') : r.urgent ? 'Urgent' : 'Non-urgent');

  // ---------- Shared pieces ----------
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    phone: svg('<path d="M5 4h4l2 5-2.5 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'),
    form: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>'),
    sliders: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    pin: svg('<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    home: svg('<path d="m3 11 9-7 9 7M6 9.500V20h12V9.5"/>'),
    heart: svg('<path d="M12 20 4.5 12.500a4.7 4.7 0 0 1 6.7-6.700l.8.8.8-.8a4.7 4.7 0 0 1 6.7 6.700z"/>'),
    cal: svg('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>')
  };
  const HOUSES = '<svg viewBox="0 0 130 80" fill="none" stroke="#2f7d62" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8 72h114"/><path fill="#f7fbf2" d="M20 72V42l22-18 22 18v30z"/><path fill="#cfe7d8" d="M36 72V56h12v16"/><path fill="#f7fbf2" d="M68 72V50l18-14 18 14v22z"/><path fill="#cfe7d8" d="M81 72V60h10v12"/><path fill="#8fd0ae" d="M86 26 78 18a5 5 0 0 1 8-6 5 5 0 0 1 8 6z"/><path d="M12 22v8M8 26h8M116 24v8M112 28h8"/></svg>';
  const RINA = '<svg class="rina" viewBox="0 0 96 96" role="img" aria-label="Illustration of Rina, the coordinator"><clipPath id="rc"><circle cx="48" cy="48" r="46"/></clipPath><g clip-path="url(#rc)"><rect width="96" height="96" fill="#d5ebdd"/><path d="M24 72c-4-34 4-54 24-54s28 20 24 54z" fill="#3b2a24"/><path d="M18 96c2-18 14-24 30-24s28 6 30 24z" fill="#17634a"/><path d="M40 60h16v14a8 8 0 0 1-16 0z" fill="#c98b68"/><ellipse cx="48" cy="47" rx="15" ry="18" fill="#dba47f"/><path d="M32 44c2-14 12-18 17-18s14 5 15 18c-8-2-14-6-18-11-3 5-8 9-14 11z" fill="#3b2a24"/><path d="M42 54c3 4 9 4 12 0" stroke="#7b3b2c" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="42" cy="46" r="1.8"/><circle cx="54" cy="46" r="1.8"/></g></svg>';
  const banner = (role, title, sub) => `<div class="banner"><div><p class="role">${role}</p><h1 tabindex="-1">${esc(title)}</h1><p>${esc(sub)}</p></div>${HOUSES}</div>`;
  const tag = (st) => `<span class="tag ${st}">${L.STATUS[st]}</span>`;
  const back = (href) => `<a class="btn red" href="${href}">Back</a>`;
  const field = (id, label, control, hint = '') => `<div class="field"><label for="${id}">${label}</label>${control}${hint ? `<small id="${id}-h">${hint}</small>` : ''}</div>`;
  const input = (id, v = '', attrs = '') => `<input id="${id}" name="${id}" value="${esc(v)}" ${attrs}>`;
  const opts = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const select = (id, list, v, attrs = '') => `<select id="${id}" name="${id}" ${attrs}>${opts(list, v)}</select>`;
  const check = (id, on, label, hint = '', attrs = '') => `<label class="check"><input type="checkbox" id="${id}" name="${id}"${on ? ' checked' : ''} ${attrs}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  const errorBox = () => (errors.length ? `<div class="errors" role="alert" tabindex="-1" id="errors"><b>Please check the following</b><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '');
  const need = (small) => `<section class="card help">${RINA}<h2>Need a hand?</h2><p class="${small ? 'small' : ''}">Rina, your assistance coordinator, can help you by phone or message.</p><button type="button" class="btn wide" data-act="contact">${I.phone}Contact coordinator</button><small>Not an emergency service.</small></section>`;
  const gone = (href) => `<div class="card narrow"><h1 tabindex="-1">This request is not available</h1><p>It may have been assigned, cancelled or completed.</p><div>${back(href)}</div></div>`;
  const ridePlan = (r) => {
    const c = L.commitment(r);
    if (!c) return '';
    return `<div class="box"><b>Ride plan</b><span>Pickup: ${esc(r.pickup)}</span><span>Destination: ${esc(r.destination)}</span><span>Outbound: ${c.out} min${r.returnTrip ? ` · At destination: ${c.wait} min · Return: ${c.back} min` : ' · One way'}</span><b>Total estimated commitment: ${mins(c.total)}</b></div>`;
  };
  const altBox = (r) => `<div class="box"><b>${esc(r.alt.provider)}</b><span>Estimated cost: ₪${esc(r.alt.cost)}</span><span>Time: ${esc(r.alt.time)}</span></div>`;

  // ---------- Older adult ----------
  const olderNote = (r) => ({
    review: 'A coordinator will check your request details.',
    finding: 'We are looking for someone who can help.',
    alternatives: 'Your coordinator is looking for another way to help. You do not need to do anything.',
    approval: 'Waiting for your approval. Nothing is arranged until you agree.',
    assigned: `${r.helperId ? esc(L.helper(S, r.helperId).name) : 'Someone'} will help you with this.`,
    external: 'This is arranged. The cost and time are shown above.',
    completed: 'This is done.',
    unavailable: 'We could not arrange this one. This happens sometimes and is not because of you. Rina can help you plan what to do next.',
    cancelled: 'You cancelled this request.'
  }[r.status]);

  const olderCard = (r) => `<article class="item" aria-labelledby="r${r.id}">
    <div class="ends"><h3 id="r${r.id}">${L.TYPES[r.type]} <small>#${r.id}</small></h3>${L.isActive(r) ? `<button type="button" class="btn quiet" data-act="manage" data-id="${r.id}">Manage request<span class="sr"> #${r.id}</span></button>` : ''}</div>
    ${tag(r.status)}<p>${esc(r.details)}</p><small>${esc(place(r))} · ${esc(timing(r))}</small>
    ${r.type === 'ride' ? ridePlan(r) : `<small><b>Deliver to:</b> ${esc(r.deliverTo)}</small>`}
    ${r.alt && ['approval', 'external'].includes(r.status) ? altBox(r) : ''}<p>${olderNote(r)}</p>
    ${r.status === 'approval' ? `<hr><div class="ends"><button type="button" class="btn" data-act="approve" data-id="${r.id}">Approve arrangement</button><button type="button" class="btn red" data-act="declineAlt" data-id="${r.id}">Decline arrangement</button></div>` : ''}
    ${r.status === 'unavailable' ? `<div><button type="button" class="btn" data-act="contact">${I.phone}Contact coordinator</button></div>` : ''}</article>`;

  function olderHome() {
    const p = L.person(S, ui.person), mine = S.requests.filter((r) => r.personId === p.id).sort((a, b) => b.id - a.id);
    const open = mine.filter(L.isActive), closed = mine.filter((r) => !L.isActive(r));
    return banner('Older adult · Home', 'How can we help you today?', 'Choose how you would like to request assistance. You are always in control.') + `
    <div class="row" style="margin-bottom:16px"><label for="account">My account</label><select id="account" data-change="person" style="width:auto">${opts(S.people.map((x) => [x.id, x.name]), p.id)}</select></div>
    <div class="cols"><div class="stack">
      <section class="card"><h2>Request assistance</h2><a class="link-row" href="#older-new">${I.form}<span><b>Send a request myself</b><small>Fill in a simple request form.</small></span></a></section>
      <section class="card"><h2>My requests</h2>${open.map(olderCard).join('') || '<p>You have no open requests.</p>'}
      ${closed.length ? `<details><summary>Earlier requests (${closed.length})</summary><div class="in">${closed.map(olderCard).join('')}</div></details>` : ''}</section>
    </div><div class="stack">${need()}
      <section class="card"><h2>My preferences</h2><ul><li>${p.volunteers ? 'Trusted people and registered volunteers' : 'Trusted people only'}</li><li>Taxi alternatives ${p.taxi ? 'allowed' : 'not allowed'}</li></ul><p class="small">Choose who may help you, your favourite shops and pharmacies, and transportation options.</p><a class="link-row" href="#older-preferences">${I.sliders}<span><b>Manage my preferences</b></span></a></section>
    </div></div>`;
  }

  const newDraft = (personId, mode) => {
    const p = L.person(S, personId);
    return { mode, personId, type: 'grocery', details: '', place: '', deliverTo: p.area, urgent: false, pickup: p.area, destination: '', timing: mode === 'older' ? 'unsure' : 'set', date: '', time: '', travel: 'car', returnTrip: false, wait: 30, notes: '', collectionChecked: false, open: false };
  };
  const EG = { ride: 'e.g. I need a ride to a doctor’s appointment.', grocery: 'e.g. Milk, bread and eggs', medication: 'e.g. Please collect my prepared medication.', other: 'e.g. Please collect a parcel for me.' };

  function routeFields(d) {
    const c = L.commitment({ pickup: d.pickup, destination: d.destination, mode: d.travel, returnTrip: d.returnTrip, wait: d.wait });
    return `<h3>Location and route planning</h3><p class="small">Use the pickup and destination above, or select both on the map.</p>
      ${field('travel', 'Travel mode', select('travel', [['car', 'Car / taxi'], ['transit', 'Public transport'], ['walk', 'Walking']], d.travel))}
      <button type="button" class="link-row" data-act="map" data-for="route">${I.pin}<span><b>Choose pickup and destination on map</b><small>Place two pins on the map</small></span></button>
      ${check('returnTrip', d.returnTrip, 'I need a return journey', 'The helper waits and brings you home.')}
      ${d.returnTrip ? field('wait', 'Expected time at the destination', select('wait', [15, 30, 40, 60, 90, 120].map((n) => [n, mins(n)]), d.wait)) : ''}
      <div class="box" id="estimate">${c ? `<b>Estimated commitment: ${mins(c.total)}</b><span>${d.returnTrip ? `${c.out} min each way · ${c.wait} min at the destination` : 'One way'}</span>` : '<span>Choose two places from the map to see a time estimate.</span>'}</div>`;
  }

  function requestFields(d) {
    const co = d.mode !== 'older', t = d.type;
    let h = field('type', 'What do you need?', select('type', Object.entries(L.TYPES), t)) +
      field('details', 'Details', `<textarea id="details" name="details" placeholder="${EG[t]}">${esc(d.details)}</textarea>`);
    if (t === 'ride') {
      h += field('pickup', 'Pickup location', input('pickup', d.pickup, 'autocomplete="off" list="places"')) + field('destination', 'Destination', input('destination', d.destination, 'placeholder="Appointment or destination address" autocomplete="off" list="places"'));
      if (!co) h += field('timing', 'When is the ride needed?', select('timing', [['unsure', 'Not sure — ask the coordinator'], ['set', 'I know the date and time']], d.timing));
      if (co || d.timing === 'set') h += `<div class="two">${field('date', 'Pickup date', input('date', d.date, `type="date" min="${isoDate(S.now)}"`))}${field('time', 'Pickup time', input('time', d.time, 'type="time"'))}</div>`;
      h += co ? '<small>Confirm the pickup time with the older adult. Matching closes 12 hours before the ride.</small>' : '<p class="bubble">Not sure about the address or timing? Send your request anyway. Your coordinator can call to confirm the details.</p>';
      h += co ? `<div class="item" style="background:#fff">${routeFields(d)}</div>` : `<details id="more"${d.open ? ' open' : ''}><summary>Additional ride details (optional)</summary><div class="in">${routeFields(d)}</div></details>`;
    } else {
      if (t !== 'other') h += field('place', t === 'medication' ? 'Preferred pharmacy (optional)' : 'Preferred shop or service provider (optional)', input('place', d.place, 'placeholder="Leave blank to let the helper choose" autocomplete="off" list="places"'),
        t === 'medication' ? 'If the medication must be collected from a particular pharmacy, specify it here. The coordinator checks collection requirements.' : 'You can choose any suitable local shop, or let your helper decide.');
      h += field('deliverTo', 'Deliver to', input('deliverTo', d.deliverTo, 'autocomplete="off" list="places"'));
      h += `<div class="${co ? '' : 'two'}">${co ? '' : `<button type="button" class="btn quiet" data-act="here">${I.home}Use my saved area</button>`}<button type="button" class="btn quiet${co ? ' wide' : ''}" data-act="map" data-for="deliverTo">${I.pin}Choose location on map</button></div>
      <small>Your location is shared with the coordinator and with eligible helpers, according to your preferences.</small>` + check('urgent', d.urgent, 'This errand is urgent', 'For time-sensitive everyday needs, not medical emergencies.');
    }
    return h + `<datalist id="places">${L.PLACES.map((p) => `<option value="${p.name}">`).join('')}</datalist><small>Do not include ID numbers, prescriptions or payment information.</small>`;
  }

  function olderNew() {
    if (!draft || draft.mode !== 'older') draft = newDraft(ui.person, 'older');
    return banner('Older adult · New request', 'Tell us what you need', 'Tell us what you need and where you need assistance.') + `<div class="cols"><section class="card"><form data-form="request" novalidate><div class="form-bg">
      <div class="row"><span class="avatar" aria-hidden="true">H</span><span><b>Assistance requests</b><br><small>Guided form · human support available</small></span></div>
      <p class="bubble">Hello! What would you like help with?</p>${errorBox()}${requestFields(draft)}
      <div class="ends"><button class="btn">Submit my request</button>${back('#older')}</div></div></form></section>${need(true)}</div>`;
  }

  function olderPrefs() {
    const p = L.person(S, ui.person);
    return banner('Older adult · Preferences', 'Your choices matter', 'Change your preferences whenever you like. They apply to new requests.') + `<form class="card narrow" data-form="prefs">
      <h2>Who may help you?</h2><p class="muted">Only people in your trusted network are shown by name here. Registered volunteers sign up separately and are never listed individually on this screen.</p>
      ${p.trusted.map((t) => { const h = L.helper(S, t.id); return check('t-' + t.id, t.on, esc(h.name), esc(t.rel) + (h.ready ? '' : ' · Rina will contact them first')); }).join('') || '<p>You have not added anyone yet.</p>'}
      <fieldset class="item"><legend class="sr">Add a trusted person</legend><h3>Add a trusted person</h3>${errorBox()}
        <div class="two">${field('n-name', 'Name', input('n-name', '', 'placeholder="e.g. Lina" autocomplete="off"'))}${field('n-rel', 'Relationship', input('n-rel', '', 'placeholder="e.g. Neighbour" autocomplete="off"'))}</div>
        ${field('n-phone', 'Phone number', input('n-phone', '', 'type="tel" placeholder="e.g. 050-555-0100" autocomplete="off"'), 'The coordinator uses this number to contact the person about joining your trusted network. It is not shared on task boards.')}
        <div><button type="button" class="btn" data-act="addPerson">Add person</button></div></fieldset>
      ${check('volunteers', p.volunteers, 'Allow registered volunteers if needed', 'Volunteers register themselves. HelpAI may use the volunteer pool only if you allow it.')}
      <hr><h2>Preferred places</h2>${field('shops', 'Favourite grocery and everyday shopping places', `<textarea id="shops" name="shops">${esc(p.shops)}</textarea>`)}${field('pharmacy', 'Preferred pharmacy or medication pickup places', `<textarea id="pharmacy" name="pharmacy">${esc(p.pharmacy)}</textarea>`)}
      <hr><h2>Transportation alternatives</h2>${check('taxi', p.taxi, 'Allow the coordinator to suggest a taxi', 'You will still approve the actual cost and timing before any arrangement.')}
      <div class="ends"><button class="btn">Save my preferences</button>${back('#older')}</div></form>`;
  }

  // ---------- Helper ----------
  const relation = (h) => { const t = S.people.map((p) => p.trusted.find((x) => x.id === h.id)).find(Boolean); return t ? t.rel : h.registered ? 'Registered volunteer' : 'Helper'; };
  const inNetwork = (h) => S.people.some((p) => p.trusted.some((t) => t.id === h.id && t.on));

  function helperHome() {
    const h = L.helper(S, ui.helper), b = L.boards(S, h.id), mine = S.requests.filter((r) => r.helperId === h.id).sort((a, c) => L.isActive(c) - L.isActive(a) || c.id - a.id);
    const n = (l) => `${l.length} available request${l.length === 1 ? '' : 's'}`;
    const places = [['', 'Not shared'], ...L.PLACES.map((p) => [p.name, p.name])];
    return banner('Helper · Task pool', 'Help when it suits you', 'Choose requests that fit your schedule. Declining is always okay.') + `<div class="cols even"><div class="stack">
      <section class="card">${field('hp', 'My helper profile', `<select id="hp" data-change="helper">${opts(S.helpers.map((x) => [x.id, `${x.name} — ${relation(x)}`]), h.id)}</select>`)}
        ${h.ready ? '' : '<div class="box warn">Rina will contact you before your first request appears here.</div>'}
        <div><a class="btn quiet" href="#helper-register">Register as a community volunteer</a></div><hr><h2>My task boards</h2>
        <button type="button" class="link-row" data-act="board" data-b="trusted">${I.home}<span><b>My trusted network</b><small>${n(b.trusted)}</small></span></button>
        <button type="button" class="link-row" data-act="board" data-b="community">${I.heart}<span><b>Community volunteer board</b><small>${n(b.community)}</small></span></button></section>
      <section class="card"><h2>My accepted requests</h2>${mine.map((r) => `<article class="item"><div class="ends"><h3>${L.TYPES[r.type]} <small>#${r.id}</small></h3>${tag(r.status)}</div><b>${esc(L.person(S, r.personId).name)}</b><p>${esc(r.details)}</p><small>${esc(place(r))}${r.type === 'ride' ? ' · ' + when(r.when) : ''}</small><div class="ends"><a class="btn quiet" href="#helper-task-${r.id}">View task details</a>${r.status === 'assigned' ? `<button type="button" class="btn" data-act="complete" data-id="${r.id}">Mark completed</button>` : ''}</div></article>`).join('') || '<p>You have not accepted any requests.</p>'}</section>
    </div><div class="stack"><form class="card" data-form="availability"><h2>My availability</h2>${check('available', h.available, 'I am available to help', 'You can change this whenever you need.')}
      <fieldset class="item"><legend class="sr">Who would you like to help?</legend><h3>Who would you like to help?</h3>${inNetwork(h) ? `
        <label class="check"><input type="radio" name="scope" value="trusted"${h.scope === 'trusted' ? ' checked' : ''}><span>My trusted network only<small>People who have added you.</small></span></label>
        <label class="check"><input type="radio" name="scope" value="both"${h.scope === 'both' ? ' checked' : ''}${h.registered ? '' : ' disabled'}><span>My network and the community<small>${h.registered ? 'Also older adults who allow community volunteers.' : 'Register as a community volunteer first.'}</small></span></label>` :
        check('community', h.scope === 'both', 'Participate in the community volunteer board', 'You can opt out at any time.')}</fieldset>
      ${check('shareLocation', h.shareLocation, 'Share my location for matching', 'Optional. Used only to find suitable requests.')}
      ${field('area', 'Current area', select('area', places, h.area), 'Used only while location sharing is on.')}
      ${field('dest', 'Today’s planned destination (optional)', select('dest', places, h.destination))}
      <a class="link-row" href="#helper-schedule">${I.cal}<span><b>My planned schedule</b><small>Add places and times for each day.</small></span></a>
      <fieldset><legend>Tasks I can help with</legend>${Object.entries(L.TYPES).map(([k, t]) => check('task-' + k, h.tasks.includes(k), t)).join('')}</fieldset><div><button class="btn">Save availability</button></div></form>
      <section class="card"><h2>Your privacy</h2><p class="small">Your location and schedule are used for matching only. The older adult does not see your movements or who declined a request.</p></section></div></div>`;
  }

  function helperBoards() {
    const h = L.helper(S, ui.helper), b = L.boards(S, h.id), list = b[ui.board];
    const empty = ui.board === 'community' && h.scope !== 'both' ? 'You have chosen to help your trusted network only.' : 'Nothing matches your availability right now. Thank you for checking.';
    return banner('Helper · Task boards', 'Available requests', 'Choose a task that suits your time and abilities.') + `<section class="card"><div class="pills">${[['trusted', 'My trusted network'], ['community', 'Community volunteer board']].map(([k, t]) => `<button type="button" data-act="board" data-b="${k}" aria-pressed="${ui.board === k}">${t} (${b[k].length})</button>`).join('')}</div>
      ${list.map((r) => { const c = r.type === 'ride' && L.commitment(r); return `<article class="item"><div class="ends"><h3>${L.TYPES[r.type]} <small>#${r.id}</small></h3><span class="tag yes">Available</span></div><b>${esc(L.person(S, r.personId).name)}</b><p>${esc(place(r))} · ${r.type === 'ride' ? when(r.when) : `Due ${when(L.errandDeadline(r))}${r.urgent ? ' · Urgent' : ''}`}</p><small>${c ? mins(c.total) + ' · ' : ''}Open the task to accept or decline privately.</small><div><a class="btn" href="#helper-task-${r.id}">View task details</a></div></article>`; }).join('') || `<p>${empty}</p>`}</section>
      <p style="margin-top:20px;text-align:end">${back('#helper')}</p>`;
  }

  function helperTask(id) {
    const r = L.request(S, id);
    if (!r) return gone('#helper');
    const mine = r.helperId === ui.helper, open = L.canSee(S, ui.helper, r);
    if (!mine && !open) return gone('#helper-boards');
    const T = (k, v, c = '') => `<div class="${c}"><dt>${k}</dt><dd>${v}</dd></div>`;
    return banner(`Helper · Task #${r.id}`, L.TYPES[r.type], 'Review the details and decide whether the request fits your availability.') + `<section class="card narrow"><div class="ends"><h2>Task details</h2>${tag(r.status)}</div>
      <dl class="tiles">${T('Requested by', esc(L.person(S, r.personId).name))}${T('Assistance coordinator', 'Rina')}${T('Service', L.TYPES[r.type])}${T(r.type === 'ride' ? 'Pickup time' : 'Required by', when(r.type === 'ride' ? r.when : L.errandDeadline(r)))}</dl>
      <h3>What assistance is needed?</h3><p>${esc(r.details)}</p>
      ${r.type === 'ride' ? ridePlan(r) || `<dl class="tiles">${T('Pickup', esc(r.pickup))}${T('Destination', esc(r.destination))}</dl>` : `<dl class="tiles">${r.type === 'other' ? '' : T('Preferred service provider', esc(r.place || 'You can choose'), 'full')}${T('Deliver to', esc(r.deliverTo), 'full')}</dl>`}
      <small>Only task-relevant information is shown. Personal records and coordinator notes remain private.</small><hr>
      ${open ? `<div class="ends"><button type="button" class="btn" data-act="accept" data-id="${r.id}">Accept request</button><button type="button" class="btn red" data-act="decline" data-id="${r.id}">Decline privately</button></div>` : r.status === 'assigned' ? `<div class="ends"><button type="button" class="btn" data-act="complete" data-id="${r.id}">Mark completed</button></div>` : ''}</section>
      <p class="narrow" style="margin-top:20px;text-align:end">${back(open ? '#helper-boards' : '#helper')}</p>`;
  }

  function helperSchedule() {
    const h = L.helper(S, ui.helper), today = new Date(S.now).getDay();
    return banner('Helper · Weekly schedule', 'My planned schedule', 'Optional. Add places you already plan to visit. Older adults never see this.') + `<section class="card narrow">
      ${DAYS.map((_, i) => (today + i) % 7).map((d) => `<div class="day"><h2>${DAYS[d]}</h2>${(h.schedule[d] || []).map((x, i) => `<div class="plan">${field(`p-${d}-${i}`, 'Place', `<select id="p-${d}-${i}" data-change="plan" data-d="${d}" data-i="${i}" data-k="place">${opts([['', 'Choose a place'], ...L.PLACES.map((p) => [p.name, p.name])], x.place)}</select>`)}${field(`q-${d}-${i}`, 'Time (optional)', `<input type="time" id="q-${d}-${i}" value="${esc(x.time)}" data-change="plan" data-d="${d}" data-i="${i}" data-k="time">`)}<button type="button" class="btn quiet" data-act="delPlan" data-d="${d}" data-i="${i}" aria-label="Remove this ${DAYS[d]} plan">Remove</button></div>`).join('')}<div><button type="button" class="btn quiet" id="add-${d}" data-act="addPlan" data-d="${d}">Add a place on ${DAYS[d]}</button></div></div>`).join('')}
      <div class="ends"><small>Changes are saved as you make them.</small>${back('#helper')}</div></section>`;
  }

  function helperRegister() {
    return banner('Helper · Registration', 'Join as a volunteer', 'Join the community board and choose when you want to help.') + `<form class="card narrow" data-form="register" novalidate><h2>Your contact details</h2><p class="muted">The assistance coordinator may contact you to discuss your registration or coordinate a request. This is a prototype, so please use made-up details.</p>${errorBox()}
      <div class="two">${field('first', 'First name', input('first', '', 'autocomplete="off"'))}${field('last', 'Last name', input('last', '', 'autocomplete="off"'))}</div>
      ${field('tel', 'Phone number', input('tel', '', 'type="tel" placeholder="e.g. 050-555-0100" autocomplete="off"'))}${field('email', 'Email address (optional)', input('email', '', 'type="email" placeholder="name@example.com" autocomplete="off"'))}
      <div class="box">Your phone number and email are available to the coordinator and are not displayed on task boards.</div>
      ${check('want', false, 'I want to volunteer for older adults who allow community assistance.', 'Participation is voluntary. You can change your preferences at any time.')}${check('agree', false, 'I agree that the coordinator may contact me about my registration and assistance requests.')}
      <div class="ends"><button class="btn">Register</button>${back('#helper')}</div></form>`;
  }

  // ---------- Coordinator ----------
  const NEXT = { review: ['Review request', 'review'], finding: ['View matching', 'matching'], alternatives: ['Find alternative', 'alternative'], approval: ['View approval', 'approval'] };
  const nextLink = (r) => { const [t, p] = NEXT[r.status] || ['View request', 'view']; return `<a class="btn${['review', 'alternatives'].includes(r.status) ? '' : ' quiet'}" href="#coordinator-${p}-${r.id}" aria-label="${t} #${r.id}">${t}</a>`; };

  function coordHome() {
    const count = (st) => S.requests.filter((r) => r.status === st).length, act = S.requests.filter(L.isActive).length;
    const list = S.requests.filter((r) => (ui.filter === 'all' || (ui.filter === 'active' ? L.isActive(r) : r.status === ui.filter)) && (!ui.who || r.personId === ui.who) && (!ui.from || isoDate(r.receivedAt) >= ui.from) && (!ui.to || isoDate(r.receivedAt) <= ui.to))
      .sort((a, b) => (ui.sort === 'new' ? b.receivedAt - a.receivedAt : a.receivedAt - b.receivedAt));
    const inbox = S.inbox.filter((m) => m.open);
    const st = (k, t, n) => `<button type="button" data-act="filter" data-f="${k}" data-jump="1">${t}<b>${n}</b></button>`;
    return banner('Coordinator · Workspace', 'Assistance coordination', 'Monitor requests, review details and coordinate the next step.') + `
    <div class="stats">${st('active', 'Active requests', act)}${st('review', 'Waiting for review', count('review'))}${st('alternatives', 'Alternatives needed', count('alternatives'))}${st('approval', 'Awaiting approval', count('approval'))}</div>
    <div class="stack"><section class="card" id="overview"><div class="ends"><div><h2>Request overview</h2><small>Track each request from intake to completion.</small></div><a class="btn" href="#coordinator-intake">New request</a></div>
      <div class="pills" role="group" aria-label="Filter by status">${[['all', 'All requests'], ['active', 'Active'], ...Object.entries({ ...L.STATUS, approval: 'Awaiting approval' })].map(([k, t]) => `<button type="button" data-act="filter" data-f="${k}" aria-pressed="${ui.filter === k}">${t}</button>`).join('')}</div>
      <div class="filters">${field('f-who', 'Older adult', `<select id="f-who" data-change="f" data-k="who">${opts([['', 'Everyone'], ...S.people.map((p) => [p.id, p.name])], ui.who)}</select>`)}${field('f-from', 'Received from', `<input type="date" id="f-from" value="${ui.from}" data-change="f" data-k="from">`)}${field('f-to', 'Received to', `<input type="date" id="f-to" value="${ui.to}" data-change="f" data-k="to">`)}${field('f-sort', 'Sort by', `<select id="f-sort" data-change="f" data-k="sort">${opts([['new', 'Newest first'], ['old', 'Oldest first']], ui.sort)}</select>`)}<button type="button" class="btn quiet" data-act="clear">Clear filters</button></div>
      <small aria-live="polite">${list.length} of ${S.requests.length} requests</small>
      ${list.length ? `<table><thead><tr><th>Older adult / request</th><th>Received</th><th>Location and timing</th><th>Current state</th><th>Next action</th></tr></thead><tbody>${list.map((r) => `<tr><td><b>${esc(L.person(S, r.personId).name)}</b><small>#${r.id} · ${L.TYPES[r.type]}</small><small>${esc(r.details)}</small></td><td>${when(r.receivedAt)}</td><td>${esc(place(r))}<small>${esc(timing(r))}</small></td><td>${tag(r.status)}<small>${esc(r.source)}</small></td><td>${nextLink(r)}</td></tr>`).join('')}</tbody></table>` : '<p>No requests match these filters.</p>'}</section>
    <div class="cols even"><section class="card"><div class="ends"><h2>Contact inbox</h2><span class="tag finding">${inbox.length} waiting</span></div>${inbox.map((m) => { const p = L.person(S, m.personId); return `<article class="item"><div class="row"><span class="avatar" aria-hidden="true">${esc(p.name[0])}</span><span><b>${esc(p.name)}</b><br><small>${esc(m.channel)} · ${when(m.at)}</small></span></div><p>${esc(m.text)}</p><div><button type="button" class="btn" data-act="collect" data-id="${m.id}">Collect request details</button></div></article>`; }).join('') || '<p>No one is waiting for a reply.</p>'}</section>
      <section class="card"><h2>Older adults</h2>${S.people.map((p) => { const n = S.requests.filter((r) => r.personId === p.id && L.isActive(r)).length; return `<div class="ends"><span><b>${esc(p.name)}</b><br><small>${esc(p.area)} · ${n} active request${n === 1 ? '' : 's'}</small></span><button type="button" class="btn quiet" data-act="newFor" data-p="${p.id}" aria-label="New request for ${esc(p.name)}">New request</button></div>`; }).join('<hr>')}</section></div>
    <section class="card"><div class="ends"><div><h2>Volunteer contacts</h2><small>Find registered volunteers and record contact follow-ups.</small></div><a class="btn" href="#coordinator-volunteers">View volunteer contacts</a></div></section>
    <section class="card"><h2>Recent activity</h2><ul class="plain log">${S.activity.slice(0, 8).map((a) => `<li><small>${when(a.at)}</small>${esc(a.text)}</li>`).join('')}</ul></section></div>`;
  }

  const profile = (p) => `<section class="card"><div class="row"><span class="avatar" aria-hidden="true">${esc(p.name[0])}</span><span><b>${esc(p.name)}</b><br><small>Older adult</small></span></div><hr>
    <dl>${[['Contact number', p.phone], ['Home / area', p.area], ['Trusted network', p.trusted.filter((t) => t.on).map((t) => L.helper(S, t.id).name).join(', ') || 'No one added'], ['Community assistance', p.volunteers ? 'Registered volunteers allowed' : 'Trusted people only'], ['Taxi alternative', p.taxi ? 'Allowed with approval' : 'Not allowed'], ['Preferred places', [p.shops, p.pharmacy].filter(Boolean).join(' · ') || 'None saved'], ['Care preferences', p.care]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><hr><h3>Contact ${esc(p.name)}</h3>
    <button type="button" class="btn wide" data-act="reach" data-how="Call" data-p="${p.id}">${I.phone}Call</button><button type="button" class="btn wide" data-act="reach" data-how="Message" data-p="${p.id}">${I.mail}Message</button></section>`;

  function coordForm(id) {
    const r = id && L.request(S, id);
    if (id && (!r || r.status !== 'review')) return gone('#coordinator');
    const mode = r ? 'review' + r.id : 'intake';
    if (!draft || draft.mode !== mode) {
      draft = newDraft(r ? r.personId : ui.person, mode);
      if (r) Object.assign(draft, { type: r.type, details: r.details, place: r.place, deliverTo: r.deliverTo || draft.deliverTo, urgent: r.urgent, pickup: r.pickup || draft.pickup, destination: r.destination, date: r.when ? isoDate(r.when) : '', time: r.when ? isoTime(r.when) : '', travel: r.mode, returnTrip: r.returnTrip, wait: r.wait || 30, notes: r.notes });
    }
    const p = L.person(S, draft.personId), f = L.flags(draft);
    return banner(r ? `Coordinator · Review #${r.id}` : 'Coordinator · Intake', r ? 'Review the request details' : 'Collect the request details', r ? 'Check the details with the older adult before HelpAI looks for a helper.' : 'Record the older adult’s needs, preferences and any relevant instructions.') + `<div class="cols"><section class="card"><form data-form="request" novalidate><div class="form-bg">${errorBox()}
      ${r ? `<div class="box${f.length ? ' warn' : ''}"><b>HelpAI checks</b>${f.length ? f.map((x) => `<span>${x}</span>`).join('') : '<span>Nothing unusual found in the text. Please still read it yourself.</span>'}</div>` : field('personId', 'Older adult', select('personId', S.people.map((x) => [x.id, `${x.name} · ${x.area}`]), draft.personId))}
      ${requestFields(draft)}
      ${draft.type === 'medication' ? check('collectionChecked', draft.collectionChecked, 'I confirmed the collection requirements with the pharmacy', 'Including who is authorised to collect.') : ''}
      ${field('notes', 'Coordinator notes', `<textarea id="notes" name="notes" placeholder="Accessibility needs, contact instructions or other relevant details">${esc(draft.notes)}</textarea>`, 'Private. Helpers never see these notes.')}
      <div class="ends"><button class="btn">${r ? 'Approve and start matching' : 'Submit request'}</button>${back('#coordinator')}</div></div></form></section>${profile(p)}</div>`;
  }

  function coordMatching(id) {
    const r = L.request(S, id);
    if (!r || r.status !== 'finding') return gone('#coordinator');
    const p = L.person(S, r.personId), all = L.assessAll(S, r), seen = all.filter((a) => a.capable && (r.pool !== 'nearby' || a.near)), dl = r.type === 'ride' ? r.when - L.RIDE_CUTOFF : L.errandDeadline(r);
    const pool = { ride: 'At least one suitable helper is available at the time of the ride, so it is on the task board.', nearby: 'A suitable helper is already going near the shop or service, so only nearby helpers see it.', general: 'No suitable helper is nearby and the errand is not urgent, so all eligible helpers see it.' }[r.pool];
    return banner(`Coordinator · Matching #${r.id}`, 'How this request is matched', `${p.name} · ${L.TYPES[r.type]} · ${place(r)}`) + `<div class="cols even"><section class="card"><h2>What HelpAI did</h2><ol class="steps">
      <li><b>Read ${esc(p.name)}’s preferences</b><br>${r.prefs.volunteers ? 'Trusted people and registered volunteers may help.' : 'Only trusted people may help.'}</li>
      <li><b>Found who is eligible</b><br>${all.filter((a) => a.eligible).length} of ${all.length} helpers.</li>
      <li><b>Checked tasks, availability and plans</b><br>${all.filter((a) => a.capable).length} can help with this now.</li>
      <li><b>Chose who sees it</b><br>${pool}</li>
      <li><b>Checks for responses every hour</b><br>If no one accepts by ${when(dl)}, it comes back to you to look for ${r.type === 'ride' ? (r.prefs.taxi ? 'a taxi' : 'another solution') : 'a local delivery option'}.</li></ol></section>
      <section class="card"><h2>Helpers</h2>${all.map((a) => `<div class="ends"><span><b>${esc(a.helper.name)}</b><br><small>${esc(a.why)}</small></span><span class="tag ${seen.includes(a) ? 'yes' : 'no'}">${seen.includes(a) ? 'Can see it' : 'Not shown'}</span></div>`).join('<hr>')}</section></div>
      <p style="margin-top:20px;text-align:end">${back('#coordinator')}</p>`;
  }

  function coordAlternative(id) {
    const r = L.request(S, id);
    if (!r || r.status !== 'alternatives') return gone('#coordinator');
    const ride = r.type === 'ride';
    return banner('Coordinator · External services', ride ? 'Check taxi availability' : 'Check delivery options', 'Record the available option and ask the older adult to approve it.') + `<div class="cols"><form class="card" data-form="alternative" data-id="${r.id}" novalidate><h2>${L.TYPES[r.type]} #${r.id}</h2><p>${esc(place(r))} · ${esc(r.details)}</p><div class="box">${esc(r.reason)}</div>${errorBox()}
      ${field('provider', 'Service provider', input('provider', ride ? 'Local taxi service' : r.place || 'Local delivery service'))}${field('cost', 'Estimated total cost (₪)', input('cost', '', 'type="number" min="0" step="1" inputmode="numeric"'))}${field('ptime', 'Proposed time', input('ptime', ride ? when(r.when) : '', 'placeholder="e.g. Today, 15:00"'))}
      <div class="box">The older adult must approve the proposed cost and time before any arrangement.</div>
      <div class="ends"><button class="btn">Send for approval</button>${back('#coordinator')}</div><hr><div class="ends"><small>Nothing suitable? Let the older adult know kindly, and offer to talk.</small><button type="button" class="btn red" data-act="noOption" data-id="${r.id}">No suitable option</button></div></form>${profile(L.person(S, r.personId))}</div>`;
  }

  function coordView(id, approval) {
    const r = L.request(S, id);
    if (!r || (approval && r.status !== 'approval')) return gone('#coordinator');
    const p = L.person(S, r.personId);
    const rows = [['Details', r.details], ['Location', place(r)], ['Timing', timing(r)], ['Received', `${when(r.receivedAt)} · ${r.source}`], r.helperId && ['Helper', L.helper(S, r.helperId).name], r.notes && ['Coordinator notes', r.notes], r.reason && ['Note', r.reason]].filter(Boolean);
    return banner(`Coordinator · Request #${r.id}`, approval ? 'Proposed arrangement' : L.TYPES[r.type], approval ? `${p.name} makes this decision. Record it here only if they told you.` : `Requested by ${p.name}.`) + `<div class="cols"><section class="card"><div class="ends"><h2>${L.TYPES[r.type]} #${r.id}</h2>${tag(r.status)}</div>${r.alt ? altBox(r) : ''}<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${approval ? `<hr><h3>Record ${esc(p.name)}’s decision</h3><div class="ends"><button type="button" class="btn" data-act="approve" data-by="coordinator" data-id="${r.id}">${esc(p.name)} approved</button><button type="button" class="btn red" data-act="declineAlt" data-by="coordinator" data-id="${r.id}">${esc(p.name)} declined</button></div>` : ''}
      ${r.status === 'external' ? `<div><button type="button" class="btn" data-act="complete" data-id="${r.id}">Mark completed</button></div>` : ''}<hr><div class="ends"><span></span>${back('#coordinator')}</div></section>${profile(p)}</div>`;
  }

  function coordVolunteers() {
    return banner('Coordinator · Volunteer contacts', 'Volunteer contacts', 'Contact volunteers to discuss registration and coordinate assistance.') + `<section class="card"><h2>Volunteers and trusted contacts</h2>${S.helpers.map((h) => `<article class="item"><div class="ends"><h3>${esc(h.name)}</h3><span class="tag ${!h.ready ? 'review' : h.available ? 'yes' : 'no'}">${!h.ready ? 'Waiting for first contact' : h.available ? 'Available' : 'Not currently available'}</span></div><small>${esc(relation(h))}</small>
      <dl class="tiles"><div><dt>Phone number</dt><dd>${esc(h.phone || 'Not provided')}</dd></div><div><dt>Email address</dt><dd>${esc(h.email || 'Not provided')}</dd></div></dl>${h.notes.map((n) => `<p class="small">${when(n.at)}: ${esc(n.text)}</p>`).join('')}<div><button type="button" class="btn${h.ready ? ' quiet' : ''}" data-act="note" data-h="${h.id}">Call / record contact note</button></div></article>`).join('')}</section><p style="margin-top:20px;text-align:end">${back('#coordinator')}</p>`;
  }

  const about = () => banner('About', 'About this workspace', 'An interactive version of the HelpAI design proposal.') + `<div class="card narrow"><h2>What this is</h2><p>HelpAI is a proposed service design from an academic research project by Juliana Abu Shakra at the University of Haifa. This prototype makes the proposed screens and coordination rules clickable. It is not a running service, and it has not been evaluated with users.</p>
      <h2>What is real here</h2><ul><li>The matching steps follow the revised workflow: preferences first, then ability, availability and planned destinations.</li><li>Matching uses fixed rules written in code. There is no AI model behind it.</li><li>People, places, times and prices are made up. Calls, messages, taxis and deliveries are simulated.</li><li>Everything you enter stays in this browser. Use “Reset sample data” to clear it.</li></ul>
      <h2>What is still open</h2><ul><li>The 48-hour errand window and 12-hour ride limit are proposals that need evaluation.</li><li>Identity checks and background checks would be essential before any real use.</li><li>There is no defined procedure yet for a helper who accepts a task and cannot finish it.</li><li>Who pays in advance, and who is responsible for a wrong purchase, is not settled.</li></ul><p><a class="btn" href="../index.html">Read the research</a></p></div>`;

  // ---------- Dialogs ----------
  const dlg = $('#dialog');
  const show = (html) => { dlg.innerHTML = `<div>${html}</div>`; if (!dlg.open) dlg.showModal(); };
  const closeBtn = (t = 'Close') => `<button type="button" class="btn quiet" data-act="close">${t}</button>`;
  function manage(id) {
    const r = L.request(S, id);
    show(`<h2 id="dlg-title">Manage request #${r.id}</h2><p class="row"><b>${L.TYPES[r.type]}</b>${tag(r.status)}</p><p>${esc(r.details)}</p>${r.status === 'approval' ? '<div class="box">Declining a proposed arrangement does not cancel your request. You can ask the coordinator to find another option.</div>' : ''}<div><button type="button" class="btn" data-act="close" autofocus>Return to my request</button></div><hr><h3>Withdraw the entire request</h3><p>Only choose this if you no longer need assistance with this task.</p><div><button type="button" class="btn red" data-act="cancel" data-id="${r.id}">Cancel this request</button></div>`);
  }
  const contact = () => show(`<h2 id="dlg-title">Contact Rina</h2><p>How would you like Rina to get back to you?</p><form data-form="contact"><fieldset><legend class="sr">Contact method</legend><label class="check"><input type="radio" name="channel" value="Phone call" checked><span>Call me back<small>On the number saved in your profile</small></span></label><label class="check"><input type="radio" name="channel" value="In-app message"><span>Send me a message</span></label></fieldset>${field('ctext', 'What is it about? (optional)', '<textarea id="ctext" name="ctext" placeholder="You can leave this empty"></textarea>')}<div class="ends"><button class="btn">Ask Rina to contact me</button>${closeBtn('Go back')}</div></form><small>Not an emergency service. In an emergency, call your local emergency number.</small>`);
  function noteDialog(id) {
    const h = L.helper(S, id);
    show(`<h2 id="dlg-title">Contact ${esc(h.name)}</h2><p><b>${esc(h.phone || 'No phone number')}</b></p><form data-form="note" data-h="${h.id}">${field('ntext', 'Contact note', '<textarea id="ntext" name="ntext" required></textarea>')}${h.ready ? '' : check('nready', false, 'Ready to take part', 'Requests can reach this person only after this is ticked.')}<div class="ends"><button class="btn">Save note</button>${closeBtn('Go back')}</div></form>`);
  }
  function mapDialog(refocus) {
    const two = pick.for === 'route', chosen = two ? [pick.pickup, pick.destination] : [pick.deliverTo];
    const pins = L.PLACES.map((p) => { const i = chosen.indexOf(p.name); return `<g><circle cx="${p.x * 5}" cy="${p.y * 3.4}" r="${i < 0 ? 6 : 11}" fill="${i < 0 ? '#fff' : i ? '#b23330' : '#17634a'}" stroke="#17634a" stroke-width="2.5"/>${i < 0 ? '' : `<text x="${p.x * 5}" y="${p.y * 3.4 + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">${two ? 'AB'[i] : '✓'}</text>`}<text x="${p.x * 5}" y="${p.y * 3.4 + 25}" text-anchor="middle" font-size="12.5" font-weight="600" fill="#172b24" stroke="#fff" stroke-width="3" paint-order="stroke">${p.name}</text></g>`; }).join('');
    show(`<h2 id="dlg-title">${two ? 'Choose pickup and destination' : 'Choose a location'}</h2><p class="small">A simplified sample neighbourhood, not a real map.${two ? ` Now choosing: <b>${pick.step === 'pickup' ? 'A, pickup' : 'B, destination'}</b>` : ''}</p>
      <div class="map"><svg viewBox="0 0 500 300" aria-hidden="true"><path d="M0 235c120-30 220 20 500-30v95H0z" fill="#d9e8cf"/><path d="M70 136 230 184 290 58M230 184l190-96M230 184l70 47M230 184l-65 54M230 184l-30-55M230 184l140-21" stroke="#fff" stroke-width="11" stroke-linecap="round" fill="none"/>${pins}</svg></div>
      ${two ? `<div class="pills"><button type="button" data-act="step" data-s="pickup" aria-pressed="${pick.step === 'pickup'}">A: ${esc(pick.pickup || 'Pickup')}</button><button type="button" data-act="step" data-s="destination" aria-pressed="${pick.step === 'destination'}">B: ${esc(pick.destination || 'Destination')}</button></div>` : ''}
      <div class="places">${L.PLACES.map((p) => `<button type="button" id="pl-${p.name.replace(/\s/g, '')}" data-act="pin" data-n="${p.name}" aria-pressed="${chosen.includes(p.name)}">${p.name}</button>`).join('')}</div><div class="ends"><button type="button" class="btn" data-act="usePins">Use ${two ? 'these places' : 'this location'}</button>${closeBtn('Go back')}</div>`);
    if (refocus) $('#' + refocus, dlg)?.focus();
  }

  // ---------- Rendering ----------
  let toastTimer;
  const toast = (t) => { clearTimeout(toastTimer); $('#toast').textContent = t; toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 6000); };
  function view() {
    const [role, page, id] = location.hash.slice(1).split('-');
    if (role === 'about') return ['', about()];
    if (role === 'helper') return [role, { boards: helperBoards, task: () => helperTask(id), schedule: helperSchedule, register: helperRegister }[page]?.() ?? helperHome()];
    if (role === 'coordinator') return [role, { intake: () => coordForm(), review: () => coordForm(id), matching: () => coordMatching(id), alternative: () => coordAlternative(id), approval: () => coordView(id, true), view: () => coordView(id), volunteers: coordVolunteers }[page]?.() ?? coordHome()];
    return ['older', { new: olderNew, preferences: olderPrefs }[page]?.() ?? olderHome()];
  }
  function render(focusId) {
    const [role, html] = view();
    const keep = focusId || document.activeElement?.id;
    $('#main').innerHTML = html;
    document.querySelectorAll('[data-role]').forEach((a) => (a.dataset.role === role ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    $('#clock').textContent = when(S.now);
    document.title = `${$('#main h1').textContent} · HelpAI prototype`;
    if (keep) document.getElementById(keep)?.focus({ preventScroll: !focusId });
  }
  const commit = (msg) => { save(); render(); if (msg) toast(msg); };
  const go = (hash) => { if (location.hash === hash) onRoute(); else location.hash = hash; };
  const fail = (list) => { errors = list; render('errors'); };
  function onRoute() { errors = []; draft = null; if (dlg.open) dlg.close(); render(); scrollTo(0, 0); $('#main h1')?.focus({ preventScroll: true }); }

  // Keep the draft in step with the form, so switching request type loses nothing.
  function sync(el) {
    if (!draft || !el.name || !(el.name in draft)) return false;
    draft[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    return true;
  }
  document.addEventListener('input', (e) => { if (e.target.closest('[data-form=request]')) sync(e.target); });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'more' && draft) draft.open = e.target.open; }, true);
  document.addEventListener('change', (e) => {
    const el = e.target, k = el.dataset.change;
    if (el.closest('[data-form=request]')) {
      sync(el);
      if (el.name === 'personId') { const p = L.person(S, el.value); draft.deliverTo = draft.pickup = p.area; }
      if (['type', 'timing', 'returnTrip', 'travel', 'wait', 'personId', 'pickup', 'destination'].includes(el.name)) {
        // Redraw after the browser has moved focus, so a click on another control still lands.
        if (el.matches('input:not([type=checkbox])')) { const box = $('#estimate'); if (box) { const t = document.createElement('div'); t.innerHTML = routeFields(draft); box.innerHTML = $('#estimate', t).innerHTML; } } else render(el.id);
      }
      return;
    }
    if (k === 'person') { ui.person = el.value; render(el.id); }
    if (k === 'helper') { ui.helper = el.value; render(el.id); }
    if (k === 'f') { ui[el.dataset.k] = el.value; render(el.id); }
    if (k === 'plan') { L.helper(S, ui.helper).schedule[el.dataset.d][el.dataset.i][el.dataset.k] = el.value; L.reroute(S); save(); toast('Schedule saved.'); }
  });

  const act = {
    skip() { $('#main').focus(); },
    larger() { const on = document.documentElement.classList.toggle('larger'); $('#larger').setAttribute('aria-pressed', on); try { store.setItem(KEY + '-larger', on ? '1' : ''); } catch { /* not saved */ } },
    advance(d) { const before = S.requests.map((r) => r.status); L.advance(S, Number(d.h)); const n = S.requests.filter((r, i) => r.status !== before[i]).length; commit(`It is now ${when(S.now)}. ${n ? `${n} request${n === 1 ? '' : 's'} moved to a new stage.` : 'No request changed stage.'}`); },
    reset() { S = L.seed(); ui = fresh(); save(); go('#older'); toast('Sample data restored.'); },
    close() { dlg.close(); },
    contact, manage: (d) => manage(d.id), note: (d) => noteDialog(d.h),
    cancel(d) { L.cancel(S, d.id); dlg.close(); commit('Your request was cancelled.'); },
    approve(d) { L.decide(S, d.id, true, d.by); save(); if (d.by) go('#coordinator'); else render(); toast('Arrangement approved.'); },
    declineAlt(d) { L.decide(S, d.id, false, d.by); save(); if (d.by) go('#coordinator'); else render(); toast('Arrangement declined. The request is still open.'); },
    here() { draft.deliverTo = L.person(S, draft.personId).area; render('deliverTo'); },
    map(d) { pick = { for: d.for, step: draft.pickup ? 'destination' : 'pickup', pickup: draft.pickup, destination: draft.destination, deliverTo: draft.deliverTo }; mapDialog(); },
    step(d) { pick.step = d.s; mapDialog(); },
    pin(d, el) { if (pick.for === 'route') { pick[pick.step] = d.n; } else pick.deliverTo = d.n; mapDialog(el.id); },
    usePins() { if (pick.for === 'route') Object.assign(draft, { pickup: pick.pickup, destination: pick.destination }); else draft.deliverTo = pick.deliverTo; dlg.close(); render(pick.for === 'route' ? 'destination' : 'deliverTo'); },
    addPerson() {
      const v = (id) => $('#' + id).value.trim(), name = v('n-name'), rel = v('n-rel'), phone = v('n-phone'), e = [];
      if (!name) e.push('Enter the person’s name.');
      if (!rel) e.push('Enter how you know them.');
      if (phone.replace(/\D/g, '').length < 7) e.push('Enter a phone number.');
      savePrefs($('[data-form=prefs]'));
      if (e.length) { fail(e); ['n-name', 'n-rel', 'n-phone'].forEach((id, i) => { $('#' + id).value = [name, rel, phone][i]; }); return; }
      const h = L.addHelper(S, { name, phone });
      L.person(S, ui.person).trusted.push({ id: h.id, rel, on: true });
      L.log(S, `${L.person(S, ui.person).name} added ${name} as a trusted contact.`);
      errors = []; commit(`${name} was added. Rina will contact them first.`);
    },
    board(d) { ui.board = d.b; if (location.hash === '#helper-boards') { render(); $(`[data-b=${d.b}]`)?.focus(); } else go('#helper-boards'); },
    accept(d) { const ok = L.accept(S, d.id, ui.helper); save(); go('#helper'); toast(ok ? 'Thank you. The request is yours.' : 'Someone else has already accepted this request.'); },
    decline(d) { L.decline(S, d.id, ui.helper); save(); go('#helper-boards'); toast('Declined privately. The older adult is not told who declined.'); },
    complete(d) { L.complete(S, d.id); commit('Marked as completed.'); },
    addPlan(d) { const s = L.helper(S, ui.helper).schedule; (s[d.d] ||= []).push({ place: '', time: '' }); save(); render(`p-${d.d}-${s[d.d].length - 1}`); },
    delPlan(d) { L.helper(S, ui.helper).schedule[d.d].splice(d.i, 1); L.reroute(S); save(); render('add-' + d.d); toast('Plan removed.'); },
    filter(d) { ui.filter = d.f; render(); if (d.jump) $('#overview').scrollIntoView(); $(`.pills [data-f=${d.f}]`)?.focus({ preventScroll: true }); },
    clear() { Object.assign(ui, { filter: 'all', who: '', from: '', to: '', sort: 'new' }); render('f-who'); },
    collect(d) { const m = S.inbox.find((x) => x.id === Number(d.id)); ui.person = m.personId; ui.inbox = m.id; go('#coordinator-intake'); },
    newFor(d) { ui.person = d.p; ui.inbox = null; go('#coordinator-intake'); },
    reach(d) { const p = L.person(S, d.p); L.log(S, `Rina contacted ${p.name} (${d.how.toLowerCase()}).`); save(); toast(`${d.how} to ${p.name} simulated and recorded.`); },
    noOption(d) { L.noOption(S, d.id); save(); go('#coordinator'); toast('Recorded. The older adult sees a supportive message.'); }
  };
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el) return; if (el.tagName === 'A') e.preventDefault(); act[el.dataset.act](el.dataset, el); });

  function savePrefs(f) {
    const p = L.person(S, ui.person);
    p.trusted.forEach((t) => { t.on = f.elements['t-' + t.id].checked; });
    Object.assign(p, { volunteers: f.volunteers.checked, taxi: f.taxi.checked, shops: f.shops.value.trim(), pharmacy: f.pharmacy.value.trim() });
    save();
  }
  const forms = {
    request() {
      const d = draft, ride = d.type === 'ride', older = d.mode === 'older';
      const data = { type: d.type, details: d.details.trim(), urgent: !ride && d.urgent, place: ride || d.type === 'other' ? '' : d.place.trim(), deliverTo: ride ? '' : d.deliverTo.trim(), pickup: ride ? d.pickup.trim() : '', destination: ride ? d.destination.trim() : '',
        when: ride && (!older || d.timing === 'set') ? parse(d.date, d.time) : null, returnTrip: ride && d.returnTrip, wait: ride && d.returnTrip ? Number(d.wait) : 0, mode: d.travel, notes: d.notes.trim(), collectionChecked: d.collectionChecked };
      if (older) {
        // An older adult may leave ride details open; the coordinator settles them.
        const e = [];
        if (!data.details) e.push('Tell us briefly what you need.');
        if (!ride && !data.deliverTo) e.push('Tell us where to deliver.');
        if (ride && d.timing === 'set' && !data.when) e.push('Choose a date and time, or select “Not sure — ask the coordinator”.');
        if (data.when && data.when <= S.now) e.push('Choose a time in the future.');
        if (e.length) return fail(e);
        L.submit(S, { personId: d.personId, ...data }, 'Self-service request');
        save(); go('#older'); toast('Thank you. Rina will check your request.');
        return;
      }
      const m = L.missing(S, data);
      if (m.length) return fail(m);
      let id = Number(d.mode.replace('review', ''));
      if (d.mode === 'intake') {
        id = L.submit(S, { personId: d.personId, ...data }, 'Human coordinator').id;
        const box = S.inbox.find((x) => x.id === ui.inbox && x.personId === d.personId); if (box) box.open = false; ui.inbox = null;
      }
      const e = L.review(S, id, data);
      if (e.length) return fail(e);
      const r = L.request(S, id);
      save(); go(r.status === 'finding' ? `#coordinator-matching-${id}` : r.status === 'alternatives' ? `#coordinator-alternative-${id}` : `#coordinator-view-${id}`);
      toast(r.status === 'finding' ? 'Reviewed. HelpAI is looking for a helper.' : r.reason);
    },
    prefs(f) { savePrefs(f); go('#older'); toast('Your preferences are saved. They apply to new requests.'); },
    availability(f) {
      const h = L.helper(S, ui.helper), scope = f.elements.scope?.value ?? (f.community.checked ? 'both' : 'trusted');
      Object.assign(h, { available: f.available.checked, scope, shareLocation: f.shareLocation.checked, area: f.area.value, destination: f.dest.value, tasks: Object.keys(L.TYPES).filter((k) => f.elements['task-' + k].checked) });
      L.reroute(S); commit('Your availability is saved.');
    },
    register(f) {
      const v = (k) => f.elements[k].value.trim(), e = [];
      if (!v('first') || !v('last')) e.push('Enter your first and last name.');
      if (v('tel').replace(/\D/g, '').length < 7) e.push('Enter a phone number.');
      if (v('email') && !f.email.checkValidity()) e.push('Check the email address.');
      if (!f.want.checked || !f.agree.checked) e.push('Tick both boxes to register.');
      if (e.length) { const keep = ['first', 'last', 'tel', 'email'].map((k) => [k, f.elements[k].value]), c = ['want', 'agree'].map((k) => [k, f.elements[k].checked]); fail(e); keep.forEach(([k, x]) => { $('#' + k).value = x; }); c.forEach(([k, x]) => { $('#' + k).checked = x; }); return; }
      const h = L.addHelper(S, { name: `${v('first')} ${v('last')}`, phone: v('tel'), email: v('email'), registered: true, scope: 'both' });
      L.log(S, `${h.name} registered as a volunteer.`); ui.helper = h.id; save(); go('#helper'); toast('Thank you for registering. Rina will contact you.');
    },
    alternative(f) {
      const provider = f.provider.value.trim(), cost = f.cost.value, time = f.ptime.value.trim(), e = [];
      if (!provider) e.push('Enter the service provider.');
      if (cost === '' || !(Number(cost) >= 0)) e.push('Enter the estimated cost.');
      if (!time) e.push('Enter the proposed time.');
      if (e.length) { fail(e); $('#provider').value = provider; $('#cost').value = cost; $('#ptime').value = time; return; }
      L.propose(S, f.dataset.id, { provider, cost: Number(cost), time }); save(); go('#coordinator'); toast('Sent to the older adult for approval.');
    },
    contact(f) {
      S.inbox.push({ id: Math.max(0, ...S.inbox.map((m) => m.id)) + 1, personId: ui.person, channel: f.channel.value, at: S.now, text: f.ctext.value.trim() || 'Would like to talk.', open: true });
      save(); dlg.close(); toast('Rina has your message and will contact you.');
    },
    note(f) {
      const h = L.helper(S, f.dataset.h), text = f.ntext.value.trim();
      if (!text) { f.ntext.focus(); return; }
      h.notes.push({ at: S.now, text });
      if (f.nready?.checked) h.ready = true;
      L.log(S, `Contact note recorded for ${h.name}.`); L.reroute(S); dlg.close(); commit('Contact note saved.');
    }
  };
  document.addEventListener('submit', (e) => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); forms[f.dataset.form](f); });

  addEventListener('hashchange', () => { if (location.hash !== '#main') onRoute(); });
  try { if (store.getItem(KEY + '-larger')) act.larger(); } catch { /* default size */ }
  render();
}
