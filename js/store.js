/* Pure data logic, no DOM. Works in the browser (window.StockStore) and Node (tests). */
(function (root) {
  'use strict';
  var SKU_RE = /^[A-Za-z0-9._-]{3,32}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function ValidationError(message, field) {
    var e = new Error(message); e.name = 'ValidationError'; e.field = field || null; return e;
  }
  function uid(prefix) {
    return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }
  function clean(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 120); }
  function int(v, field, min, max) {
    var n = Number(v);
    if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) throw ValidationError(field + ' must be a whole number from ' + min + ' to ' + max, field);
    return n;
  }
  function money(v, field) {
    var n = Number(v);
    if (v === '' || v == null || !isFinite(n) || n < 0 || n > 1e7) throw ValidationError(field + ' must be a number from 0 to 10,000,000', field);
    return Math.round(n * 100) / 100;
  }

  function ean13Valid(code) {
    if (!/^\d{13}$/.test(code)) return false;
    var s = 0; for (var i = 0; i < 12; i++) s += Number(code[i]) * (i % 2 ? 3 : 1);
    return (10 - (s % 10)) % 10 === Number(code[12]);
  }
  function ean13Complete(code12) {
    var s = 0; for (var i = 0; i < 12; i++) s += Number(code12[i]) * (i % 2 ? 3 : 1);
    return code12 + ((10 - (s % 10)) % 10);
  }

  function emptyState() { return { v: 1, products: [], employees: [], assignments: [], movements: [] }; }

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  function validateProduct(state, input, selfId) {
    var sku = clean(input.sku, 32).toUpperCase();
    if (!SKU_RE.test(sku)) throw ValidationError('SKU needs 3 to 32 letters, digits, dot, dash or underscore', 'sku');
    var barcode = clean(input.barcode, 32);
    if (barcode && !/^[A-Za-z0-9._-]{3,32}$/.test(barcode)) throw ValidationError('Barcode needs 3 to 32 letters or digits', 'barcode');
    var name = clean(input.name, 80);
    if (name.length < 2) throw ValidationError('Name needs at least 2 characters', 'name');
    state.products.forEach(function (p) {
      if (p.id === selfId) return;
      if (p.sku === sku) throw ValidationError('SKU ' + sku + ' is already used', 'sku');
      if (barcode && (p.barcode === barcode || p.sku === barcode)) throw ValidationError('Barcode already used by ' + p.name, 'barcode');
      if (barcode && barcode === sku) return;
    });
    return {
      sku: sku, barcode: barcode, name: name,
      category: clean(input.category, 40) || 'General',
      location: clean(input.location, 40),
      qty: int(input.qty, 'Quantity', 0, 1000000),
      min: int(input.min, 'Minimum stock', 0, 1000000),
      price: money(input.price, 'Price')
    };
  }

  function addMovement(state, productId, type, delta, note, extra) {
    var m = { id: uid('m'), productId: productId, type: type, delta: delta, note: clean(note, 140), ts: new Date().toISOString() };
    if (extra) for (var k in extra) m[k] = extra[k];
    state.movements.unshift(m);
    if (state.movements.length > 2000) state.movements.length = 2000;
    return m;
  }

  function createProduct(state, input) {
    var d = validateProduct(state, input, null);
    d.id = uid('p'); d.createdAt = new Date().toISOString();
    state.products.push(d);
    if (d.qty > 0) addMovement(state, d.id, 'in', d.qty, 'Initial stock');
    return d;
  }
  function updateProduct(state, id, input) {
    var p = find(state.products, id); if (!p) throw ValidationError('Product not found');
    var d = validateProduct(state, input, id);
    var diff = d.qty - p.qty;
    Object.assign(p, d);
    if (diff !== 0) addMovement(state, id, 'adjust', diff, 'Edited in product form');
    return p;
  }
  function deleteProduct(state, id) {
    var p = find(state.products, id); if (!p) throw ValidationError('Product not found');
    var open = state.assignments.filter(function (a) { return a.productId === id && !a.returnedAt; });
    if (open.length) throw ValidationError('Cannot delete: ' + open.length + ' unit group(s) still assigned to employees. Return them first.');
    state.products = state.products.filter(function (x) { return x.id !== id; });
    state.assignments = state.assignments.filter(function (a) { return a.productId !== id; });
    state.movements = state.movements.filter(function (m) { return m.productId !== id; });
  }

  function moveStock(state, id, type, amount, note) {
    var p = find(state.products, id); if (!p) throw ValidationError('Product not found');
    var n = int(amount, 'Amount', 1, 1000000);
    if (type === 'in') p.qty += n;
    else if (type === 'out') {
      if (n > p.qty) throw ValidationError('Only ' + p.qty + ' in stock', 'Amount');
      p.qty -= n;
    } else throw ValidationError('Unknown movement type');
    return addMovement(state, id, type, type === 'in' ? n : -n, note || (type === 'in' ? 'Stock in' : 'Stock out'));
  }

  function validateEmployee(state, input, selfId) {
    var name = clean(input.name, 60);
    if (name.length < 2) throw ValidationError('Name needs at least 2 characters', 'name');
    var email = clean(input.email, 80);
    if (email && !EMAIL_RE.test(email)) throw ValidationError('Email looks invalid', 'email');
    var badge = clean(input.badge, 20).toUpperCase();
    if (badge && !/^[A-Z0-9-]{2,20}$/.test(badge)) throw ValidationError('Badge ID: 2 to 20 letters, digits or dash', 'badge');
    state.employees.forEach(function (e) {
      if (e.id !== selfId && badge && e.badge === badge) throw ValidationError('Badge ' + badge + ' is already used', 'badge');
    });
    return { name: name, role: clean(input.role, 40), email: email, badge: badge, department: clean(input.department, 40) };
  }
  function createEmployee(state, input) {
    var d = validateEmployee(state, input, null); d.id = uid('e'); state.employees.push(d); return d;
  }
  function updateEmployee(state, id, input) {
    var e = find(state.employees, id); if (!e) throw ValidationError('Employee not found');
    Object.assign(e, validateEmployee(state, input, id)); return e;
  }
  function deleteEmployee(state, id) {
    var open = state.assignments.filter(function (a) { return a.employeeId === id && !a.returnedAt; });
    if (open.length) throw ValidationError('Cannot delete: this employee still holds ' + open.length + ' assignment(s). Return them first.');
    state.employees = state.employees.filter(function (e) { return e.id !== id; });
    state.assignments = state.assignments.filter(function (a) { return a.employeeId !== id; });
  }

  function assign(state, input) {
    var p = find(state.products, input.productId); if (!p) throw ValidationError('Choose a product', 'product');
    var e = find(state.employees, input.employeeId); if (!e) throw ValidationError('Choose an employee', 'employee');
    var n = int(input.qty, 'Quantity', 1, 1000000);
    if (n > p.qty) throw ValidationError('Only ' + p.qty + ' of ' + p.name + ' in stock', 'Quantity');
    p.qty -= n;
    var a = { id: uid('a'), productId: p.id, employeeId: e.id, qty: n, note: clean(input.note, 140), date: new Date().toISOString(), returnedAt: null };
    state.assignments.unshift(a);
    addMovement(state, p.id, 'assign', -n, 'Assigned to ' + e.name, { employeeId: e.id });
    return a;
  }
  function returnAssignment(state, id) {
    var a = find(state.assignments, id); if (!a) throw ValidationError('Assignment not found');
    if (a.returnedAt) throw ValidationError('Already returned');
    var p = find(state.products, a.productId);
    if (p) { p.qty += a.qty; var e = find(state.employees, a.employeeId); addMovement(state, p.id, 'return', a.qty, 'Returned by ' + (e ? e.name : 'employee'), { employeeId: a.employeeId }); }
    a.returnedAt = new Date().toISOString();
    return a;
  }

  function lookup(state, code) {
    var c = clean(code, 64).toUpperCase(); if (!c) return null;
    for (var i = 0; i < state.products.length; i++) {
      var p = state.products[i];
      if (p.sku === c || (p.barcode && p.barcode.toUpperCase() === c)) return p;
    }
    return null;
  }
  function stats(state) {
    var units = 0, value = 0, low = 0, out = 0;
    state.products.forEach(function (p) {
      units += p.qty; value += p.qty * p.price;
      if (p.qty === 0) out++; else if (p.qty <= p.min) low++;
    });
    var assigned = state.assignments.filter(function (a) { return !a.returnedAt; }).reduce(function (s, a) { return s + a.qty; }, 0);
    return { products: state.products.length, units: units, value: Math.round(value * 100) / 100, low: low, out: out, employees: state.employees.length, assigned: assigned };
  }
  function status(p) { return p.qty === 0 ? 'out' : p.qty <= p.min ? 'low' : 'ok'; }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(state) {
    var rows = [['sku', 'barcode', 'name', 'category', 'location', 'qty', 'min', 'price']];
    state.products.forEach(function (p) { rows.push([p.sku, p.barcode, p.name, p.category, p.location, p.qty, p.min, p.price]); });
    return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n');
  }
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false, i = 0;
    text = String(text).replace(/^\uFEFF/, '');
    for (; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
  }
  function importCSV(state, text) {
    var rows = parseCSV(text);
    if (rows.length < 2) throw ValidationError('CSV needs a header row and at least one product');
    if (rows.length > 5001) throw ValidationError('CSV is limited to 5000 rows');
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    ['sku', 'name', 'qty'].forEach(function (k) { if (head.indexOf(k) < 0) throw ValidationError('CSV is missing the "' + k + '" column'); });
    var added = 0, errors = [];
    rows.slice(1).forEach(function (r, i) {
      var o = {}; head.forEach(function (h, j) { o[h] = (r[j] == null ? '' : r[j]).replace(/^'(?=[=+\-@])/, ''); });
      if (o.min === undefined || o.min === '') o.min = 0;
      if (o.price === undefined || o.price === '') o.price = 0;
      try { createProduct(state, o); added++; } catch (e) { if (e.name === 'ValidationError') errors.push('Row ' + (i + 2) + ': ' + e.message); else throw e; }
    });
    return { added: added, errors: errors };
  }
  function normalize(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.products)) throw ValidationError('Not a valid backup file');
    var s = emptyState(); var tmp = emptyState();
    data.products.forEach(function (p) { var d = validateProduct(tmp, p, null); d.id = clean(p.id, 30) || uid('p'); d.createdAt = clean(p.createdAt, 40) || new Date().toISOString(); tmp.products.push(d); });
    s.products = tmp.products;
    (data.employees || []).forEach(function (e) { var d = validateEmployee(s, e, null); d.id = clean(e.id, 30) || uid('e'); s.employees.push(d); });
    (data.assignments || []).forEach(function (a) {
      if (find(s.products, a.productId) && find(s.employees, a.employeeId)) s.assignments.push({ id: clean(a.id, 30) || uid('a'), productId: a.productId, employeeId: a.employeeId, qty: int(a.qty, 'Quantity', 1, 1e6), note: clean(a.note, 140), date: clean(a.date, 40), returnedAt: a.returnedAt ? clean(a.returnedAt, 40) : null });
    });
    (data.movements || []).slice(0, 2000).forEach(function (m) {
      if (find(s.products, m.productId)) s.movements.push({ id: clean(m.id, 30) || uid('m'), productId: m.productId, type: clean(m.type, 10), delta: Number(m.delta) || 0, note: clean(m.note, 140), ts: clean(m.ts, 40), employeeId: m.employeeId ? clean(m.employeeId, 30) : undefined });
    });
    return s;
  }

  function seed() {
    var s = emptyState();
    [
      ['TS-1001', '5901234123457', 'Thermal label roll 100x150', 'Packaging', 'A1-03', 120, 40, 6.5],
      ['TS-1002', '4006381333931', 'Barcode scanner, USB', 'Hardware', 'B2-01', 14, 5, 59],
      ['TS-1003', '', 'Pallet wrap, 500mm', 'Packaging', 'A2-07', 6, 10, 12.9],
      ['TS-1004', '', 'Safety gloves (pair)', 'Safety', 'C1-02', 85, 30, 3.2],
      ['TS-1005', '', 'Hi-vis vest, L', 'Safety', 'C1-04', 0, 8, 7.8],
      ['TS-1006', '', 'Label printer ribbon', 'Hardware', 'B1-09', 22, 6, 14.5],
      ['TS-1007', '', 'Cable ties 300mm (100)', 'Supplies', 'D3-05', 48, 20, 4.1],
      ['TS-1008', '', 'Box cutter', 'Supplies', 'D3-01', 9, 10, 2.9]
    ].forEach(function (r) { createProduct(s, { sku: r[0], barcode: r[1], name: r[2], category: r[3], location: r[4], qty: r[5], min: r[6], price: r[7] }); });
    var emps = [['Amina Idrissi', 'Warehouse lead', 'Operations', 'EMP-001', 'amina@example.com'], ['Youssef Benali', 'Picker', 'Operations', 'EMP-002', 'youssef@example.com'], ['Sara El Fassi', 'Shipping clerk', 'Logistics', 'EMP-003', 'sara@example.com']];
    emps.forEach(function (e) { createEmployee(s, { name: e[0], role: e[1], department: e[2], badge: e[3], email: e[4] }); });
    assign(s, { productId: s.products[3].id, employeeId: s.employees[1].id, qty: 4, note: 'Starter kit' });
    assign(s, { productId: s.products[1].id, employeeId: s.employees[0].id, qty: 1, note: 'Receiving desk' });
    return s;
  }

  root.StockStore = {
    ValidationError: ValidationError, emptyState: emptyState, seed: seed, find: find,
    createProduct: createProduct, updateProduct: updateProduct, deleteProduct: deleteProduct, moveStock: moveStock,
    createEmployee: createEmployee, updateEmployee: updateEmployee, deleteEmployee: deleteEmployee,
    assign: assign, returnAssignment: returnAssignment, lookup: lookup, stats: stats, status: status,
    toCSV: toCSV, parseCSV: parseCSV, importCSV: importCSV, normalize: normalize,
    ean13Valid: ean13Valid, ean13Complete: ean13Complete
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StockStore;
})(typeof window !== 'undefined' ? window : globalThis);
