const $ = id => document.getElementById(id);
const stateEl = $('state');
const metaEl = $('meta');
const listEl = $('list');

function say(text, cls) { stateEl.textContent = text; stateEl.className = cls || ''; }
function left(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
}

async function refresh() {
  const saved = await new Promise(r => chrome.storage.local.get('notis_login', v => r(v.notis_login || '')));
  if (saved && !$('login').value) $('login').value = saved;
  const a = await NotisGate.accessState();
  if (a.unlocked) {
    $('load').disabled = false;
    say('Unlocked until ' + new Date(a.until).toLocaleTimeString() + ' (' + left(a.until - Date.now()) + ' left).', 'good');
  } else {
    $('load').disabled = true;
    say('Locked. Unlock checks your payment and gives one hour.');
  }
  const u = await new Promise(r => chrome.storage.local.get('notis_tamper', v => r(v.notis_tamper || '')));
  if (u) say(u, 'bad');
}

$('unlock').addEventListener('click', async () => {
  const login = $('login').value.trim();
  if (!login) { say('Enter your GitHub username first.', 'bad'); return; }
  $('unlock').disabled = true;
  say('Checking payment and build integrity...');
  try {
    await new Promise(r => chrome.storage.local.set({ notis_login: login }, r));
    const res = await NotisGate.unlock(login);
    say('Paid through ' + res.paidUntil + '. Unlocked for one hour.', 'good');
    $('load').disabled = false;
    await loadNotis();
  } catch (e) {
    say(e.message || String(e), 'bad');
  }
  $('unlock').disabled = false;
});

async function loadNotis() {
  say('Fetching latest locked file...');
  try {
    const r = await NotisGate.latest();
    const when = r.stamp ? new Date(r.stamp.replace(/-/g, ':')).toLocaleString() : 'unknown time';
    metaEl.textContent = 'File ' + r.file + ' | scraped ' + when + ' | ' + (r.payload.count || 0) + ' notifications';
    listEl.innerHTML = '';
    const calls = r.payload.warCalls || [];
    if (!calls.length) {
      listEl.innerHTML = '<p class="muted">No war calls in this scrape.</p>';
    }
    for (const c of calls.slice(0, 25)) {
      const div = document.createElement('div');
      div.className = 'item';
      div.textContent = c.text.slice(0, 320);
      const a = document.createElement('a');
      a.href = c.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ' open';
      div.appendChild(a);
      listEl.appendChild(div);
    }
    say('Updated from the publisher at ' + (r.payload.scrapedAt || 'unknown') + '.', 'good');
    $('load').disabled = false;
  } catch (e) {
    say('Could not load: ' + (e.message || e), 'bad');
  }
}

$('load').addEventListener('click', loadNotis);
$('update').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('updater.html') });
  window.close();
});
refresh();
setInterval(refresh, 30000);
