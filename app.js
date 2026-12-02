/* TFH & LifeHub Asset Manager — all data stays in this browser (localStorage). */
(() => {
  'use strict';

  const STORAGE_KEY = 'homeAssetManager.v1';
  const DEFAULT_NAME = 'TFH & LifeHub';
  const DEFAULT_ROOMS = ['Sanctuary / Worship hall', 'Stage', 'Sound & media booth', 'Fellowship hall',
    'Classroom 1', 'Classroom 2', 'Classroom 3', 'Library', 'Science / Art room', 'Kids\' room', 'Youth room',
    'Prayer room', 'Office', 'Kitchen', 'Restrooms', 'Storage', 'Parking & grounds', 'Other'];
  const DEFAULT_CATEGORIES = ['Sound & AV', 'Musical instruments', 'Chairs & tables', 'Furniture',
    'Computers & tablets', 'Office equipment', 'Books & curriculum', 'Bibles & study materials',
    'School & science supplies', 'Art supplies', 'Kids\' ministry', 'Communion supplies', 'Kitchen',
    'Outreach & events', 'Sports & playground', 'Cleaning & maintenance', 'Building & electrical', 'Other'];
  const OWNERS = ['TFH', 'LifeHub', 'Shared'];
  const OWNER_LABELS = { TFH: 'TFH (church)', LifeHub: 'LifeHub (homeschool)', Shared: 'Shared' };
  // Defaults from the first version, used to migrate untouched settings.
  const OLD_NAME = "Father's House";
  const OLD_ROOMS = ['Living room', 'Kitchen', 'Dining room', 'Master bedroom', 'Bedroom 2',
    'Bathroom', 'Pooja room', 'Garage', 'Garden / Outdoor', 'Store room', 'Study', 'Other'];
  const OLD_CATEGORIES = ['Appliance', 'Electronics', 'Furniture', 'Kitchenware', 'Vehicle',
    'Tools', 'Jewellery / Valuables', 'Documents', 'Plumbing / Electrical', 'Decor', 'Other'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const daysUntil = (d) => d ? Math.ceil((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null;

  // ---------- State ----------
  let state = load();
  let sort = { key: 'name', dir: 1 };
  let editingAssetId = null;
  let editingMaintId = null;
  let pendingPhoto; // undefined = unchanged, null = removed, string = new data URL

  function defaults() {
    return {
      settings: { houseName: DEFAULT_NAME, currency: '₹', warnDays: 60,
        rooms: DEFAULT_ROOMS.slice(), categories: DEFAULT_CATEGORIES.slice() },
      assets: [],
      maintenance: [],
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults();
      const data = JSON.parse(raw);
      return migrate(data);
    } catch (e) {
      console.error(e);
      return defaults();
    }
  }

  function migrate(data) {
    const d = defaults();
    const settings = { ...d.settings, ...data.settings };
    const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
    if (settings.houseName === OLD_NAME) settings.houseName = DEFAULT_NAME;
    if (same(settings.rooms, OLD_ROOMS)) settings.rooms = DEFAULT_ROOMS.slice();
    if (same(settings.categories, OLD_CATEGORIES)) settings.categories = DEFAULT_CATEGORIES.slice();
    return { settings, assets: data.assets || [], maintenance: data.maintenance || [] };
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      alert('Could not save — browser storage is full. Try removing some photos, or download a backup.');
      throw e;
    }
  }

  const money = (n) => state.settings.currency +
    num(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const assetById = (id) => state.assets.find((a) => a.id === id);
  const qty = (a) => Math.max(1, num(a.quantity) || 1);
  const active = (a) => a.status !== 'Sold / disposed';

  // ---------- Navigation ----------
  function showView(name) {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === name));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
    render();
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

  // ---------- Rendering ----------
  function render() {
    $('#houseName').textContent = state.settings.houseName;
    document.title = state.settings.houseName + ' — Assets';
    fillSelect($('#filterRoom'), state.settings.rooms, 'All rooms', true);
    fillSelect($('#filterCategory'), state.settings.categories, 'All categories', true);
    fillOwnerSelect($('#filterOwner'), 'All owners', true);
    fillAssetSelect($('#maintFilterAsset'), 'All assets', true);
    renderDashboard();
    renderAssets();
    renderMaintenance();
    renderSettings();
  }

  function fillSelect(sel, items, placeholder, keep) {
    const cur = sel.value;
    sel.innerHTML = (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') +
      items.map((i) => `<option>${esc(i)}</option>`).join('');
    if (keep && items.includes(cur)) sel.value = cur;
  }

  function fillOwnerSelect(sel, placeholder, keep) {
    const cur = sel.value;
    sel.innerHTML = `<option value="">${esc(placeholder)}</option>` +
      OWNERS.map((o) => `<option value="${o}">${esc(OWNER_LABELS[o])}</option>`).join('');
    if (keep && OWNERS.includes(cur)) sel.value = cur;
  }

  function ownerBadge(o) {
    if (!o) return '<span class="sub">—</span>';
    return `<span class="badge owner-${esc(o.toLowerCase())}">${esc(o)}</span>`;
  }

  function fillAssetSelect(sel, placeholder, keep) {
    const cur = sel.value;
    const list = state.assets.slice().sort((a, b) => a.name.localeCompare(b.name));
    sel.innerHTML = (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') +
      list.map((a) => `<option value="${a.id}">${esc(a.name)}${a.room ? ' — ' + esc(a.room) : ''}</option>`).join('');
    if (keep && list.some((a) => a.id === cur)) sel.value = cur;
  }

  function computeAlerts() {
    const alerts = [];
    const warn = num(state.settings.warnDays) || 60;
    state.assets.filter(active).forEach((a) => {
      const d = daysUntil(a.warrantyExpiry);
      if (d !== null && d >= 0 && d <= warn)
        alerts.push({ cls: 'warn', sortKey: d, text: `Warranty for <b>${esc(a.name)}</b> expires in ${d} day${d === 1 ? '' : 's'}`, sub: a.warrantyExpiry, id: a.id });
      if (a.status === 'Needs repair')
        alerts.push({ cls: 'bad', sortKey: -1, text: `<b>${esc(a.name)}</b> needs repair`, sub: a.room || '', id: a.id });
      if (a.status === 'Lent out')
        alerts.push({ cls: 'warn', sortKey: 999, text: `<b>${esc(a.name)}</b> is lent out`, sub: a.notes ? a.notes.slice(0, 80) : '', id: a.id });
    });
    // Next service due: only the latest record per asset counts
    const latest = {};
    state.maintenance.forEach((m) => {
      if (!latest[m.assetId] || m.date > latest[m.assetId].date) latest[m.assetId] = m;
    });
    Object.values(latest).forEach((m) => {
      const a = assetById(m.assetId);
      if (!a || !active(a) || !m.nextDue) return;
      const d = daysUntil(m.nextDue);
      if (d < 0) alerts.push({ cls: 'bad', sortKey: d, text: `Service for <b>${esc(a.name)}</b> overdue by ${-d} day${d === -1 ? '' : 's'}`, sub: m.nextDue, id: a.id });
      else if (d <= 30) alerts.push({ cls: 'warn', sortKey: d, text: `Service for <b>${esc(a.name)}</b> due in ${d} day${d === 1 ? '' : 's'}`, sub: m.nextDue, id: a.id });
    });
    return alerts.sort((x, y) => x.sortKey - y.sortKey);
  }

  function renderDashboard() {
    const act = state.assets.filter(active);
    $('#statCount').textContent = act.reduce((s, a) => s + qty(a), 0);
    $('#statCost').textContent = money(act.reduce((s, a) => s + num(a.purchasePrice) * qty(a), 0));
    $('#statValue').textContent = money(act.reduce((s, a) => s + num(a.currentValue || a.purchasePrice) * qty(a), 0));
    $('#statMaint').textContent = money(state.maintenance.reduce((s, m) => s + num(m.cost), 0));

    const alerts = computeAlerts();
    $('#alerts').innerHTML = alerts.length
      ? alerts.map((a) => `<li class="${a.cls}" data-asset="${a.id}" style="cursor:pointer">${a.text}<div class="sub">${esc(a.sub)}</div></li>`).join('')
      : '<li class="sub">All good — nothing needs attention.</li>';

    renderBars($('#byOwner'), groupValue(act, 'owner', 'Not set'));
    renderBars($('#byRoom'), groupValue(act, 'room'));
    renderBars($('#byCategory'), groupValue(act, 'category'));

    const recent = state.maintenance.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    $('#recentMaint').innerHTML = recent.length
      ? recent.map((m) => `<li>${esc(m.description)} — <b>${esc(assetById(m.assetId)?.name || '(deleted asset)')}</b><div class="sub">${esc(m.date)}${m.cost ? ' · ' + money(m.cost) : ''}${m.by ? ' · ' + esc(m.by) : ''}</div></li>`).join('')
      : '<li class="sub">No maintenance logged yet.</li>';
  }

  function groupValue(list, key, blank = 'Unassigned') {
    const g = {};
    list.forEach((a) => {
      const k = a[key] || blank;
      g[k] = (g[k] || 0) + num(a.currentValue || a.purchasePrice) * qty(a);
    });
    return Object.entries(g).sort((a, b) => b[1] - a[1]);
  }

  function renderBars(el, rows) {
    if (!rows.length) { el.innerHTML = '<p class="sub">No data yet.</p>'; return; }
    const max = Math.max(...rows.map((r) => r[1]), 1);
    el.innerHTML = rows.map(([name, v]) => `
      <div class="row"><span class="name" title="${esc(name)}">${esc(name)}</span>
        <div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div>
        <span>${money(v)}</span></div>`).join('');
  }

  function filteredAssets() {
    const q = $('#search').value.trim().toLowerCase();
    const room = $('#filterRoom').value, cat = $('#filterCategory').value, st = $('#filterStatus').value;
    const owner = $('#filterOwner').value;
    return state.assets.filter((a) => {
      if (room && a.room !== room) return false;
      if (cat && a.category !== cat) return false;
      if (st && a.status !== st) return false;
      if (owner && a.owner !== owner) return false;
      if (q) {
        const hay = [a.name, a.brand, a.model, a.serial, a.notes, a.vendor, a.room, a.category, a.owner, a.donor].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const k = sort.key;
      let x = a[k], y = b[k];
      if (k === 'purchasePrice' || k === 'currentValue') { x = num(x); y = num(y); return (x - y) * sort.dir; }
      return String(x || '').localeCompare(String(y || '')) * sort.dir;
    });
  }

  function badge(status) {
    const cls = { 'Needs repair': 'repair', 'Sold / disposed': 'disposed', 'Lent out': 'lent' }[status] || '';
    return `<span class="badge ${cls}">${esc(status || 'In use')}</span>`;
  }

  function warrantyCell(d) {
    if (!d) return '<span class="sub">—</span>';
    const n = daysUntil(d);
    const cls = n < 0 ? 'expired' : n <= num(state.settings.warnDays) ? 'soon' : '';
    return `<span class="${cls}">${esc(d)}${n < 0 ? ' (expired)' : ''}</span>`;
  }

  function renderAssets() {
    const list = filteredAssets();
    $('#assetTable tbody').innerHTML = list.map((a) => `
      <tr data-id="${a.id}">
        <td>${a.photo ? `<img class="thumb" src="${a.photo}" alt="">` : ''}${esc(a.name)}${qty(a) > 1 ? ` <span class="sub">×${qty(a)}</span>` : ''}
          ${a.brand ? `<div class="sub">${esc(a.brand)} ${esc(a.model || '')}</div>` : ''}</td>
        <td>${ownerBadge(a.owner)}</td>
        <td>${esc(a.room)}</td>
        <td>${esc(a.category)}</td>
        <td>${badge(a.status)}</td>
        <td class="num">${a.purchasePrice ? money(a.purchasePrice) : ''}</td>
        <td class="num">${a.currentValue ? money(a.currentValue) : ''}</td>
        <td>${warrantyCell(a.warrantyExpiry)}</td>
        <td><button class="link" data-maint="${a.id}" title="Log maintenance">🔧</button></td>
      </tr>`).join('');
    $('#emptyAssets').style.display = list.length ? 'none' : 'block';
    $('#emptyAssets').innerHTML = state.assets.length
      ? 'No assets match your filters.'
      : 'No assets yet. Click <b>+ Add asset</b> to get started.';
    $$('#assetTable th[data-sort]').forEach((th) => {
      th.textContent = th.textContent.replace(/ [▲▼]$/, '');
      if (th.dataset.sort === sort.key) th.textContent += sort.dir > 0 ? ' ▲' : ' ▼';
    });
  }

  function renderMaintenance() {
    const f = $('#maintFilterAsset').value;
    const list = state.maintenance.filter((m) => !f || m.assetId === f)
      .sort((a, b) => b.date.localeCompare(a.date));
    $('#maintTable tbody').innerHTML = list.map((m) => {
      const d = daysUntil(m.nextDue);
      const cls = m.nextDue ? (d < 0 ? 'expired' : d <= 30 ? 'soon' : '') : '';
      return `<tr data-id="${m.id}">
        <td>${esc(m.date)}</td>
        <td>${esc(assetById(m.assetId)?.name || '(deleted asset)')}</td>
        <td class="wrap">${esc(m.description)}</td>
        <td>${esc(m.by)}</td>
        <td class="num">${m.cost ? money(m.cost) : ''}</td>
        <td class="${cls}">${esc(m.nextDue || '')}</td>
        <td></td></tr>`;
    }).join('');
    $('#emptyMaint').style.display = list.length ? 'none' : 'block';
  }

  function renderSettings() {
    const s = state.settings;
    $('#setHouse').value = s.houseName;
    $('#setCurrency').value = s.currency;
    $('#setWarnDays').value = s.warnDays;
    $('#setRooms').value = s.rooms.join('\n');
    $('#setCategories').value = s.categories.join('\n');
  }

  // ---------- Asset dialog ----------
  const assetDialog = $('#assetDialog');
  const assetForm = $('#assetForm');

  function openAsset(id) {
    editingAssetId = id || null;
    pendingPhoto = undefined;
    const a = id ? assetById(id) : { status: 'In use', quantity: 1 };
    const rooms = state.settings.rooms.slice(), cats = state.settings.categories.slice();
    if (a.room && !rooms.includes(a.room)) rooms.push(a.room);
    if (a.category && !cats.includes(a.category)) cats.push(a.category);
    fillSelect(assetForm.room, rooms, '— choose —');
    fillSelect(assetForm.category, cats, '— choose —');
    assetForm.reset();
    ['name', 'owner', 'donor', 'room', 'category', 'brand', 'model', 'serial', 'quantity', 'purchaseDate', 'vendor',
      'purchasePrice', 'currentValue', 'warrantyExpiry', 'status', 'notes'].forEach((k) => {
      if (a[k] !== undefined) assetForm[k].value = a[k];
    });
    showPhoto(a.photo);
    $('#assetDialogTitle').textContent = id ? 'Edit asset' : 'Add asset';
    $('#deleteAssetBtn').style.display = id ? '' : 'none';
    assetDialog.showModal();
  }

  function showPhoto(src) {
    $('#photoPreview').innerHTML = src
      ? `<img src="${src}" alt="Asset photo"><br><button type="button" class="link" id="removePhoto">Remove photo</button>` : '';
    const btn = $('#removePhoto');
    if (btn) btn.onclick = () => { pendingPhoto = null; showPhoto(null); assetForm.photo.value = ''; };
  }

  // Resize photos so they fit comfortably in browser storage.
  function resizeImage(file, maxDim = 800, quality = 0.75) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  assetForm.photo.addEventListener('change', async () => {
    const f = assetForm.photo.files[0];
    if (!f) return;
    try { pendingPhoto = await resizeImage(f); showPhoto(pendingPhoto); }
    catch { alert('Could not read that image.'); }
  });

  assetForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(assetForm);
    const data = {};
    for (const [k, v] of fd.entries()) if (k !== 'photo') data[k] = typeof v === 'string' ? v.trim() : v;
    if (!data.name) return;
    if (editingAssetId) {
      const a = assetById(editingAssetId);
      Object.assign(a, data, { updatedAt: new Date().toISOString() });
      if (pendingPhoto !== undefined) a.photo = pendingPhoto;
    } else {
      state.assets.push({ id: uid(), ...data, photo: pendingPhoto || null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }
    save();
    assetDialog.close();
    render();
  });

  $('#cancelAsset').onclick = () => assetDialog.close();
  $('#deleteAssetBtn').onclick = () => {
    const a = assetById(editingAssetId);
    const nm = state.maintenance.filter((m) => m.assetId === a.id).length;
    if (!confirm(`Delete "${a.name}"${nm ? ` and its ${nm} maintenance record(s)` : ''}? This cannot be undone.`)) return;
    state.assets = state.assets.filter((x) => x.id !== a.id);
    state.maintenance = state.maintenance.filter((m) => m.assetId !== a.id);
    save();
    assetDialog.close();
    render();
  };

  // ---------- Maintenance dialog ----------
  const maintDialog = $('#maintDialog');
  const maintForm = $('#maintForm');

  function openMaint(id, assetId) {
    if (!state.assets.length) { alert('Add an asset first.'); return; }
    editingMaintId = id || null;
    const m = id ? state.maintenance.find((x) => x.id === id) : { date: today(), assetId: assetId || $('#maintFilterAsset').value };
    fillAssetSelect(maintForm.assetId, '— choose —');
    maintForm.reset();
    ['assetId', 'date', 'cost', 'description', 'by', 'nextDue', 'notes'].forEach((k) => {
      if (m[k] !== undefined) maintForm[k].value = m[k];
    });
    $('#maintDialogTitle').textContent = id ? 'Edit maintenance' : 'Log maintenance';
    $('#deleteMaintBtn').style.display = id ? '' : 'none';
    maintDialog.showModal();
  }

  maintForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries([...new FormData(maintForm).entries()].map(([k, v]) => [k, v.trim()]));
    if (editingMaintId) Object.assign(state.maintenance.find((x) => x.id === editingMaintId), data);
    else state.maintenance.push({ id: uid(), ...data });
    // Logging a repair on a "Needs repair" item: offer to mark it fixed.
    const a = assetById(data.assetId);
    if (!editingMaintId && a && a.status === 'Needs repair' && confirm(`Mark "${a.name}" as "In use" again?`)) a.status = 'In use';
    save();
    maintDialog.close();
    render();
  });
  $('#cancelMaint').onclick = () => maintDialog.close();
  $('#deleteMaintBtn').onclick = () => {
    if (!confirm('Delete this maintenance record?')) return;
    state.maintenance = state.maintenance.filter((x) => x.id !== editingMaintId);
    save();
    maintDialog.close();
    render();
  };

  // ---------- Events ----------
  $('#addAssetBtn').onclick = () => openAsset();
  $('#addMaintBtn').onclick = () => openMaint();
  ['#search', '#filterOwner', '#filterRoom', '#filterCategory', '#filterStatus'].forEach((s) =>
    $(s).addEventListener('input', renderAssets));
  $('#maintFilterAsset').addEventListener('change', renderMaintenance);

  $('#assetTable tbody').addEventListener('click', (e) => {
    const mb = e.target.closest('[data-maint]');
    if (mb) { openMaint(null, mb.dataset.maint); return; }
    const tr = e.target.closest('tr[data-id]');
    if (tr) openAsset(tr.dataset.id);
  });
  $('#maintTable tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openMaint(tr.dataset.id);
  });
  $('#alerts').addEventListener('click', (e) => {
    const li = e.target.closest('[data-asset]');
    if (li && assetById(li.dataset.asset)) openAsset(li.dataset.asset);
  });
  $$('#assetTable th[data-sort]').forEach((th) => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    sort = { key: k, dir: sort.key === k ? -sort.dir : 1 };
    renderAssets();
  }));

  // ---------- Settings ----------
  const lines = (t) => [...new Set(t.split('\n').map((s) => s.trim()).filter(Boolean))];
  $('#saveSettings').onclick = () => {
    state.settings.houseName = $('#setHouse').value.trim() || DEFAULT_NAME;
    state.settings.currency = $('#setCurrency').value.trim() || '₹';
    state.settings.warnDays = Math.max(1, num($('#setWarnDays').value) || 60);
    state.settings.rooms = lines($('#setRooms').value);
    state.settings.categories = lines($('#setCategories').value);
    save();
    render();
    alert('Settings saved.');
  };

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  $('#exportJson').onclick = () =>
    download(`home-assets-backup-${today()}.json`, JSON.stringify({ app: 'home-asset-manager', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2), 'application/json');

  $('#exportCsv').onclick = () => {
    const cols = ['name', 'owner', 'donor', 'room', 'category', 'brand', 'model', 'serial', 'quantity', 'purchaseDate', 'vendor',
      'purchasePrice', 'currentValue', 'warrantyExpiry', 'status', 'notes'];
    const q = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@]/.test(s)) s = "'" + s; // avoid spreadsheet formula injection
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = [cols.join(','), ...state.assets.map((a) => cols.map((c) => q(a[c])).join(','))].join('\r\n');
    download(`home-assets-${today()}.csv`, '﻿' + csv, 'text/csv');
  };

  $('#importJson').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.assets)) throw new Error('No assets found in file');
      if (!confirm(`Restore ${data.assets.length} assets and ${(data.maintenance || []).length} maintenance records? This REPLACES the current data.`)) return;
      state = migrate(data);
      save();
      render();
      alert('Backup restored.');
    } catch (err) {
      alert('Could not read backup: ' + err.message);
    }
  });

  $('#clearAll').onclick = () => {
    if (!confirm('Delete ALL assets and maintenance records? Download a backup first if unsure.')) return;
    if (prompt('Type DELETE to confirm') !== 'DELETE') return;
    state = { ...defaults(), settings: state.settings };
    save();
    render();
  };

  $('#printReport').onclick = () => {
    const act = state.assets.filter(active).sort((a, b) => (a.room || '').localeCompare(b.room || '') || a.name.localeCompare(b.name));
    const total = act.reduce((s, a) => s + num(a.currentValue || a.purchasePrice) * qty(a), 0);
    $('#printArea').innerHTML = `
      <h1>${esc(state.settings.houseName)} — Asset Inventory</h1>
      <p>Generated ${new Date().toLocaleDateString()} · ${act.length} items · Estimated total value ${money(total)}${OWNERS.map((o) => {
        const v = act.filter((a) => a.owner === o).reduce((s, a) => s + num(a.currentValue || a.purchasePrice) * qty(a), 0);
        return v ? ` · ${esc(o)} ${money(v)}` : '';
      }).join('')}</p>
      <table border="1" cellspacing="0">
        <thead><tr><th>Photo</th><th>Item</th><th>Belongs to</th><th>Room</th><th>Category</th><th>Brand / Model</th><th>Serial</th><th>Qty</th><th>Purchased</th><th>Cost</th><th>Value</th><th>Warranty</th></tr></thead>
        <tbody>${act.map((a) => `<tr>
          <td>${a.photo ? `<img src="${a.photo}">` : ''}</td><td>${esc(a.name)}</td><td>${esc(a.owner)}</td><td>${esc(a.room)}</td><td>${esc(a.category)}</td>
          <td>${esc([a.brand, a.model].filter(Boolean).join(' '))}</td><td>${esc(a.serial)}</td><td>${qty(a)}</td>
          <td>${esc(a.purchaseDate)}</td><td>${a.purchasePrice ? money(a.purchasePrice) : ''}</td>
          <td>${a.currentValue ? money(a.currentValue) : ''}</td><td>${esc(a.warrantyExpiry)}</td></tr>`).join('')}</tbody>
      </table>`;
    window.print();
  };

  $('#loadSample').onclick = () => {
    if (state.assets.length && !confirm('Add sample items to your existing data?')) return;
    const d = (offset) => { const x = new Date(); x.setDate(x.getDate() + offset); return x.toISOString().slice(0, 10); };
    const s = [
      { name: 'Sound mixer', owner: 'TFH', room: 'Sound & media booth', category: 'Sound & AV', brand: 'Behringer', model: 'X32', serial: 'X32-88412', purchaseDate: d(-900), purchasePrice: 180000, currentValue: 140000, warrantyExpiry: d(40), status: 'In use' },
      { name: 'Projector', owner: 'Shared', room: 'Fellowship hall', category: 'Sound & AV', brand: 'Epson', model: 'EB-X51', purchaseDate: d(-500), purchasePrice: 45000, currentValue: 35000, warrantyExpiry: d(500), status: 'In use', notes: 'Used for Sunday service and weekday classes' },
      { name: 'Keyboard', owner: 'TFH', room: 'Stage', category: 'Musical instruments', brand: 'Yamaha', model: 'PSR-E473', purchasePrice: 28000, currentValue: 22000, status: 'In use', donor: 'Donated by a church family' },
      { name: 'Folding chairs', owner: 'Shared', room: 'Storage', category: 'Chairs & tables', purchasePrice: 1200, currentValue: 900, quantity: 80, status: 'In use' },
      { name: 'Student laptops', owner: 'LifeHub', room: 'Classroom 1', category: 'Computers & tablets', brand: 'Lenovo', model: 'IdeaPad', purchaseDate: d(-300), purchasePrice: 35000, currentValue: 28000, quantity: 6, status: 'In use' },
      { name: 'Microscope kit', owner: 'LifeHub', room: 'Science / Art room', category: 'School & science supplies', purchasePrice: 8000, currentValue: 6000, status: 'Lent out', notes: 'Borrowed by a family for a home project' },
      { name: 'Water dispenser', owner: 'Shared', room: 'Kitchen', category: 'Kitchen', brand: 'Blue Star', purchaseDate: d(-700), purchasePrice: 15000, currentValue: 8000, status: 'Needs repair' },
    ].map((a) => ({ id: uid(), quantity: 1, ...a, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
    state.assets.push(...s);
    state.maintenance.push(
      { id: uid(), assetId: s[1].id, date: d(-170), description: 'Lamp & filter cleaning', by: 'AV volunteer', cost: 800, nextDue: d(10) },
      { id: uid(), assetId: s[6].id, date: d(-400), description: 'Filter replacement', by: 'Service technician', cost: 1800, nextDue: d(-35) },
    );
    save();
    render();
  };

  render();
})();
