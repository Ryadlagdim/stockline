const test = require('node:test'); const assert = require('node:assert');
const S = require('../js/store.js');
const mk = () => S.emptyState();
const P = (o) => Object.assign({ sku: 'abc-1', name: 'Widget', qty: 10, min: 2, price: 5 }, o);
test('create product validates and uppercases sku', () => {
  const s = mk(); const p = S.createProduct(s, P());
  assert.equal(p.sku, 'ABC-1'); assert.equal(s.movements.length, 1);
  assert.throws(() => S.createProduct(s, P()), /already used/);
  assert.throws(() => S.createProduct(s, P({ sku: 'a b' })), /SKU/);
  assert.throws(() => S.createProduct(s, P({ sku: 'x-2', qty: -1 })), /Quantity/);
  assert.throws(() => S.createProduct(s, P({ sku: 'x-3', price: 'abc' })), /Price/);
  assert.throws(() => S.createProduct(s, P({ sku: 'x-4', name: '' })), /Name/);
});
test('update logs adjust, delete blocked when assigned', () => {
  const s = mk(); const p = S.createProduct(s, P()); const e = S.createEmployee(s, { name: 'Ann' });
  S.updateProduct(s, p.id, P({ qty: 12 })); assert.equal(s.movements[0].delta, 2);
  S.assign(s, { productId: p.id, employeeId: e.id, qty: 3 });
  assert.equal(p.qty, 9);
  assert.throws(() => S.deleteProduct(s, p.id), /assigned/);
  assert.throws(() => S.deleteEmployee(s, e.id), /holds/);
  S.returnAssignment(s, s.assignments[0].id); assert.equal(p.qty, 12);
  assert.throws(() => S.returnAssignment(s, s.assignments[0].id), /Already/);
  S.deleteEmployee(s, e.id); S.deleteProduct(s, p.id); assert.equal(s.products.length, 0);
});
test('stock out cannot go negative; assign cannot exceed stock', () => {
  const s = mk(); const p = S.createProduct(s, P()); const e = S.createEmployee(s, { name: 'Bob' });
  assert.throws(() => S.moveStock(s, p.id, 'out', 11), /Only 10/);
  S.moveStock(s, p.id, 'out', 4); assert.equal(p.qty, 6);
  assert.throws(() => S.assign(s, { productId: p.id, employeeId: e.id, qty: 7 }), /Only 6/);
  assert.throws(() => S.moveStock(s, p.id, 'in', 1.5), /whole number/);
});
test('employee validation', () => {
  const s = mk();
  assert.throws(() => S.createEmployee(s, { name: 'A' }), /Name/);
  assert.throws(() => S.createEmployee(s, { name: 'Ann', email: 'nope' }), /Email/);
  S.createEmployee(s, { name: 'Ann', badge: 'e-1' });
  assert.throws(() => S.createEmployee(s, { name: 'Bob', badge: 'E-1' }), /already used/);
});
test('lookup by sku or barcode, case-insensitive', () => {
  const s = mk(); const p = S.createProduct(s, P({ barcode: '5901234123457' }));
  assert.equal(S.lookup(s, 'abc-1'), p); assert.equal(S.lookup(s, '5901234123457'), p); assert.equal(S.lookup(s, 'zzz'), null);
});
test('ean13 check digit', () => {
  assert.ok(S.ean13Valid('5901234123457')); assert.ok(!S.ean13Valid('5901234123458'));
  assert.equal(S.ean13Complete('590123412345'), '5901234123457');
});
test('csv export neutralises formulas and round-trips', () => {
  const s = mk(); S.createProduct(s, P({ name: '=HYPERLINK("x")', sku: 'f-1' })); S.createProduct(s, P({ name: 'Has, comma "q"', sku: 'f-2' }));
  const csv = S.toCSV(s); assert.ok(csv.includes("'=HYPERLINK"));
  const t = mk(); const r = S.importCSV(t, csv); assert.equal(r.added, 2); assert.equal(t.products[1].name, 'Has, comma "q"');
  assert.equal(t.products[0].name, '=HYPERLINK("x")');
});
test('csv import reports bad rows, rejects missing columns', () => {
  const s = mk();
  assert.throws(() => S.importCSV(s, 'sku,name\nA-1,x'), /qty/);
  const r = S.importCSV(s, 'sku,name,qty\nOK-1,Good,3\nbad sku,Bad,1\nOK-2,Neg,-5'); assert.equal(r.added, 1); assert.equal(r.errors.length, 2);
});
test('normalize rejects junk and sanitises', () => {
  assert.throws(() => S.normalize({}), /valid backup/);
  const s = S.seed(); const n = S.normalize(JSON.parse(JSON.stringify(s)));
  assert.equal(n.products.length, s.products.length); assert.equal(n.assignments.length, 2);
});
test('stats and status', () => {
  const s = S.seed(); const st = S.stats(s);
  assert.equal(st.products, 8); assert.equal(st.out, 1); assert.ok(st.low >= 2); assert.equal(st.assigned, 5);
});
