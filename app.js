(() => {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const KEY = 'schedtracker.v1';
  const SYM = { done: '✓', missed: '✗', na: '–' };

  const $ = id => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const weekStartOf = d => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return addDays(x, -x.getDay()); // Sunday
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- data ----------
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.schedules) && d.schedules.length) return d;
    } catch (e) {}
    const s = { id: uid(), name: 'My Week', tasks: [], marks: {} };
    return { activeId: s.id, schedules: [s] };
  }
  let db = load();
  let weekStart = weekStartOf(new Date());
  let sheetCell = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
    publishWidget();
  }
  function active() {
    return db.schedules.find(s => s.id === db.activeId) || db.schedules[0];
  }
  // marks[weekKey][taskId] = [7 values: 'done' | 'missed' | 'na' | null]
  function marksFor(s, taskId, wk) {
    s.marks[wk] ??= {};
    s.marks[wk][taskId] ??= Array(7).fill(null);
    return s.marks[wk][taskId];
  }

  // ---------- rendering ----------
  function render() {
    const s = active();
    const wk = keyOf(weekStart);
    const end = addDays(weekStart, 6);
    const fmt = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    $('weekLabel').textContent = `${fmt(weekStart)} – ${fmt(end)} ${end.getFullYear()}`;
    $('schedTitle').textContent = s.name;
    $('chips').innerHTML = db.schedules.map(x =>
      `<button class="chip ${x.id === s.id ? 'on' : ''}" data-id="${x.id}">${esc(x.name)}</button>`).join('');
    $('deleteSched').disabled = db.schedules.length < 2;
    renderGrid(s, wk);
    $('empty').hidden = s.tasks.length > 0;
    $('empty').textContent = 'No tasks yet. Add one below.';
  }

  function renderGrid(s, wk) {
    const today = keyOf(new Date());
    let h = '<thead><tr><th class="tcol">Task</th>';
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      h += `<th><span>${DAYS[i]}</span><b class="${keyOf(d) === today ? 'today' : ''}">${d.getDate()}</b></th>`;
    }
    h += '<th>%</th></tr></thead><tbody>';

    for (const t of s.tasks) {
      const m = marksFor(s, t.id, wk);
      const done = m.filter(v => v === 'done').length;
      const missed = m.filter(v => v === 'missed').length;
      const pct = done + missed ? Math.round(done / (done + missed) * 100) + '%' : '–';
      h += `<tr><th class="tcol"><span class="tname">${esc(t.name)}</span>` +
           `<button class="del" data-del="${t.id}" aria-label="Delete task">×</button></th>`;
      for (let i = 0; i < 7; i++) {
        const v = m[i];
        const isToday = keyOf(addDays(weekStart, i)) === today;
        h += `<td class="${isToday ? 'today' : ''}"><button class="cell ${v || ''}" data-task="${t.id}" data-day="${i}"` +
             ` aria-label="${esc(t.name)}, ${DAYS[i]}">${v ? SYM[v] : '·'}</button></td>`;
      }
      h += `<td class="pct">${pct}</td></tr>`;
    }
    h += '</tbody>';
    $('grid').innerHTML = h;
  }

  // ---------- sheet (mark a day) ----------
  function openSheet(taskId, day) {
    const s = active();
    const t = s.tasks.find(x => x.id === taskId);
    if (!t) return;
    sheetCell = { taskId, day };
    const d = addDays(weekStart, day);
    $('sheetTitle').textContent = `${t.name} · ${DAYS[day]} ${d.getDate()}`;
    $('sheet').hidden = false;
    $('backdrop').hidden = false;
  }
  function closeSheet() {
    $('sheet').hidden = true;
    if ($('modal').hidden) $('backdrop').hidden = true;
    sheetCell = null;
  }
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('[data-state]');
    if (!b || !sheetCell) return;
    const s = active();
    const m = marksFor(s, sheetCell.taskId, keyOf(weekStart));
    m[sheetCell.day] = b.dataset.state || null;
    navigator.vibrate?.(12);
    closeSheet();
    save();
    render();
  });

  $('grid').addEventListener('click', async e => {
    const cell = e.target.closest('.cell');
    if (cell) { openSheet(cell.dataset.task, +cell.dataset.day); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const s = active();
      const t = s.tasks.find(x => x.id === del.dataset.del);
      if (!t) return;
      const ok = await dialog({ msg: `Delete “${t.name}” and all its marks?`, okText: 'Delete', danger: true });
      if (!ok) return;
      s.tasks = s.tasks.filter(x => x.id !== t.id);
      for (const wk in s.marks) delete s.marks[wk][t.id];
      save();
      render();
    }
  });

  // ---------- add task ----------
  $('addTask').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('taskName').value.trim();
    if (!name) return;
    active().tasks.push({ id: uid(), name });
    $('taskName').value = '';
    save();
    render();
  });

  // ---------- week navigation ----------
  $('prevWeek').onclick = () => { weekStart = addDays(weekStart, -7); render(); };
  $('nextWeek').onclick = () => { weekStart = addDays(weekStart, 7); render(); };
  $('thisWeek').onclick = () => { weekStart = weekStartOf(new Date()); render(); };

  // ---------- schedules ----------
  $('chips').addEventListener('click', e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    db.activeId = c.dataset.id;
    save();
    render();
  });
  $('newSched').onclick = async () => {
    const name = await dialog({ msg: 'Name for the new schedule', input: true, value: 'New schedule', okText: 'Create' });
    if (!name) return;
    const s = { id: uid(), name, tasks: [], marks: {} };
    db.schedules.push(s);
    db.activeId = s.id;
    save();
    render();
  };
  $('renameSched').onclick = async () => {
    const s = active();
    const name = await dialog({ msg: 'Rename schedule', input: true, value: s.name, okText: 'Save' });
    if (!name) return;
    s.name = name;
    save();
    render();
  };
  $('deleteSched').onclick = async () => {
    const s = active();
    if (db.schedules.length < 2) return;
    const ok = await dialog({ msg: `Delete “${s.name}” and all its marks?`, okText: 'Delete', danger: true });
    if (!ok) return;
    db.schedules = db.schedules.filter(x => x.id !== s.id);
    db.activeId = db.schedules[0].id;
    save();
    render();
  };

  // ---------- in-app dialog (works in Android WebView, unlike prompt/confirm) ----------
  function dialog({ msg, input = false, value = '', okText = 'OK', danger = false }) {
    return new Promise(resolve => {
      const inp = $('modalInput');
      const ok = $('modalOk');
      const cancel = $('modalCancel');
      $('modalMsg').textContent = msg;
      inp.hidden = !input;
      inp.value = value;
      ok.textContent = okText;
      ok.className = danger ? 'pill danger' : 'pill';
      $('modal').hidden = false;
      $('backdrop').hidden = false;
      if (input) setTimeout(() => inp.focus(), 60);

      const close = v => {
        $('modal').hidden = true;
        $('backdrop').hidden = true;
        resolve(v);
      };
      ok.onclick = () => close(input ? (inp.value.trim() || null) : true);
      cancel.onclick = () => close(null);
      inp.onkeydown = e => { if (e.key === 'Enter') ok.click(); };
    });
  }

  $('backdrop').onclick = () => {
    if (!$('modal').hidden) $('modalCancel').click();
    closeSheet();
  };

  // ---------- widget bridge (Android) ----------
  function publishWidget() {
    if (!window.AndroidBridge) return;
    try {
      const s = active();
      const today = new Date();
      const dayIdx = today.getDay();
      const wk = keyOf(weekStartOf(today));
      const items = s.tasks.map(t => ({ name: t.name, state: marksFor(s, t.id, wk)[dayIdx] || '' }));
      const payload = {
        schedule: s.name,
        dateKey: keyOf(today),
        dayLabel: today.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
        items: items.slice(0, 8),
        done: items.filter(i => i.state === 'done').length,
        total: items.filter(i => i.state !== 'na').length
      };
      AndroidBridge.publishWidget(JSON.stringify(payload));
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { publishWidget(); render(); } });

  // ---------- offline (PWA, when served over https/localhost) ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') &&
      location.hostname !== 'appassets.androidplatform.net') {
    navigator.serviceWorker.register('sw.js');
  }

  render();
  publishWidget();
})();
