// Run: node helpai/app/logic.test.js
const assert = require('assert');
const L = require('./logic.js');
const ids = (l) => l.map((r) => r.id);
const test = (name, fn) => { fn(L.seed()); console.log('ok  ' + name); };
const errand = (s, d) => {
  const r = L.submit(s, { personId: 'david', type: 'grocery', details: 'Milk', place: 'Main supermarket', deliverTo: 'Town centre', ...d }, 'test');
  assert.deepStrictEqual(L.review(s, r.id, {}), []);
  return r;
};
const ride = (s, d) => {
  const r = L.submit(s, { personId: 'david', type: 'ride', details: 'Clinic', pickup: 'Town centre', destination: 'Community clinic', when: s.now + 3 * L.DAY, ...d }, 'test');
  assert.deepStrictEqual(L.review(s, r.id, {}), []);
  return r;
};

test('sample data is stable under its own rules', (s) => {
  const before = JSON.stringify(s.requests); L.reroute(s);
  assert.strictEqual(JSON.stringify(s.requests), before);
  assert.deepStrictEqual(ids(L.boards(s, 'samir').trusted), [2, 10]);
  assert.deepStrictEqual(ids(L.boards(s, 'nour').community), [7]);
  assert.strictEqual(s.requests.filter(L.isActive).length, 8);
  assert.strictEqual(L.commitment(L.request(s, 10)).total, 80);
});
test('nothing is matched before the coordinator reviews it', (s) => {
  L.submit(s, { personId: 'david', type: 'grocery', details: 'Milk', deliverTo: 'Town centre' }, 'test');
  assert.deepStrictEqual(ids(L.boards(s, 'samir').trusted), [2, 10]);
});
test('volunteers are excluded unless the older adult allows them', (s) => {
  const r = errand(s);
  assert.strictEqual(L.assess(s, r, L.helper(s, 'nour')).eligible, false);
  L.person(s, 'david').volunteers = true;
  assert.strictEqual(L.assess(s, r, L.helper(s, 'nour')).eligible, false, 'changes apply to new requests only');
  const r2 = errand(s);
  assert.strictEqual(L.assess(s, r2, L.helper(s, 'nour')).via, 'community');
  L.helper(s, 'nour').scope = 'trusted';
  assert.strictEqual(L.assess(s, r2, L.helper(s, 'nour')).eligible, false);
});
test('nearby helper: only nearby helpers see the errand', (s) => {
  const r = errand(s);
  assert.strictEqual(r.pool, 'nearby');
  L.helper(s, 'maya').schedule = {};
  assert(L.canSee(s, 'samir', r)); assert(!L.canSee(s, 'maya', r));
});
test('urgent and nobody nearby goes to the coordinator', (s) => {
  L.helper(s, 'samir').destination = ''; L.helper(s, 'maya').schedule = {};
  assert.strictEqual(errand(s, { urgent: true }).status, 'alternatives');
});
test('not urgent and nobody nearby opens to all eligible helpers', (s) => {
  L.helper(s, 'samir').destination = ''; L.helper(s, 'maya').schedule = {};
  const r = errand(s);
  assert.strictEqual(r.pool, 'general'); assert(L.canSee(s, 'maya', r));
});
test('errand moves to alternatives at 48 hours, not before', (s) => {
  const r = errand(s); L.advance(s, 47); assert.strictEqual(r.status, 'finding');
  L.advance(s, 1); assert.strictEqual(r.status, 'alternatives');
});
test('ride moves to a taxi check 12 hours before', (s) => {
  const r = ride(s); L.advance(s, 59); assert.strictEqual(r.status, 'finding');
  L.advance(s, 1); assert.strictEqual(r.status, 'alternatives');
});
test('no taxi is suggested when the older adult does not allow it', (s) => {
  L.person(s, 'david').taxi = false; L.helper(s, 'samir').available = false;
  assert.strictEqual(ride(s).status, 'unavailable');
});
test('accepting removes the task from other boards, once', (s) => {
  const r = errand(s); assert(L.canSee(s, 'maya', r)); assert(L.accept(s, r.id, 'samir'));
  assert(!L.canSee(s, 'maya', r)); assert(!L.accept(s, r.id, 'maya')); assert.strictEqual(r.helperId, 'samir');
});
test('a private decline is not written to the activity log', (s) => {
  const r = errand(s), n = s.activity.length; L.decline(s, r.id, 'samir');
  assert(!L.canSee(s, 'samir', r)); assert.strictEqual(s.activity.length, n);
});
test('a paid arrangement needs approval; declining keeps the request open', (s) => {
  L.decide(s, 4, false); assert.strictEqual(L.request(s, 4).status, 'alternatives');
  L.propose(s, 4, { provider: 'X', cost: 10, time: 'Mon' }); L.decide(s, 4, true); assert.strictEqual(L.request(s, 4).status, 'external');
});
test('medication and ride details must be confirmed first', (s) => {
  assert.strictEqual(L.review(s, 1, {}).length, 1);
  assert.deepStrictEqual(L.review(s, 1, { collectionChecked: true }), []);
  const r = L.submit(s, { personId: 'david', type: 'ride', details: 'Clinic', pickup: 'Town centre' }, 'test');
  assert.strictEqual(L.review(s, r.id, {}).length, 2);
});
test('two overlapping rides cannot go to the same helper', (s) => {
  L.accept(s, 10, 'samir'); const r = ride(s, { when: L.request(s, 10).when + 30 * 60e3 });
  assert.strictEqual(L.assess(s, r, L.helper(s, 'samir')).capable, false);
});
test('new volunteers are not matched before the coordinator’s first contact', (s) => {
  const h = L.addHelper(s, { name: 'New', registered: true, scope: 'both', destination: 'Town centre' });
  assert.strictEqual(L.boards(s, h.id).community.length, 0); h.ready = true; assert.strictEqual(L.boards(s, h.id).community.length, 1);
});
