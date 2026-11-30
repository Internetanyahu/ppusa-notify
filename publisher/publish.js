/* Publisher panel. Run on /notifications.
   Reads the page you are already signed into, flags war calls, encrypts the payload
   with AES-GCM (passphrase from settings) and commits:
     locked/notis_<UTC timestamp>.enc   - the payload, filename carries the time
     index.json                        - latest filename + history
     paid.json                         - who is paid until when (editable here)
   The buyer extension polls paid.json, so payment unlocks the latest file for an hour. */
(function () {
  'use strict';
  if (window.__notisPub) return;
  window.__notisPub = true;
  const DEFAULTS = { repo: 'Internetanyahu/ppusa-notify', branch: 'main', token: '', passphrase: '' };
  const WAR = /\b(war|war\s*call|declare[sd]?\s+war|attack(ed|ing)?|invasion|invade|mobiliz|alliance|defend|conflict|strike[sd]?)\b/i;

  const getS = () => new Promise(r => chrome.storage.local.get('notisPub', v => r(Object.assign({}, DEFAULTS, v.notisPub || {}))));
  const setS = s => new Promise(r => chrome.storage.local.set({ notisPub: s }, r));

  async function api(path, opts) {
    const s = await getS();
    if (!s.token) throw new Error('No GitHub token set.');
    const res = await fetch('https://api.github.com' + path, Object.assign({}, opts, {
      headers: Object.assign({
        Authorization: 'Bearer ' + s.token,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }, (opts && opts.headers) || {})
    }));
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    if (!res.ok) throw new Error('GitHub: ' + ((json && json.message) || res.status));
    return json;
  }
  async function putFile(path, contentBase64, message) {
    const s = await getS();
    let sha = null;
    try {
      const cur = await api('/repos/' + s.repo + '/contents/' + encodeURI(path) + '?ref=' + encodeURIComponent(s.branch));
      if (cur && cur.sha) sha = cur.sha;
    } catch (e) { /* new file */ }
    const body = { message, content: contentBase64, branch: s.branch };
    if (sha) body.sha = sha;
    return api('/repos/' + s.repo + '/contents/' + encodeURI(path), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
  }
  const bytesToB64 = bytes => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const b64 = text => bytesToB64(new TextEncoder().encode(text));

  async function encrypt(text, passphrase) {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const material = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
    );
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
    const out = new Uint8Array(16 + 12 + ct.byteLength);
    out.set(salt, 0); out.set(iv, 16); out.set(new Uint8Array(ct), 28);
    return bytesToB64(out);
  }

  function scrape() {
    const main = document.querySelector('main') || document.body;
    const items = [];
    const seen = new Set();
    for (const a of main.querySelectorAll('a[href]')) {
      const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 8) continue;
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const card = a.closest('li, .card, .list-group-item, tr') || a;
      const full = (card.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 600);
      items.push({ text: full, href: new URL(a.getAttribute('href'), location.href).href, war: WAR.test(full) });
    }
    const warCalls = items.filter(i => i.war);
    return { scrapedAt: new Date().toISOString(), source: location.href, count: items.length, warCalls, items };
  }

  /* ---------- panel ---------- */
  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    Object.assign(n, attrs || {});
    if (text != null) n.textContent = text;
    return n;
  }
  let panel;
  async function show() {
    const s = await getS();
    if (!panel) {
      panel = el('div', {
        style: 'position:fixed;top:16px;right:16px;width:340px;z-index:2147483000;background:#0f172a;color:#e2e8f0;' +
          'border:1px solid #334155;border-radius:10px;padding:12px;font:12px/1.5 -apple-system,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5)'
      });
      document.documentElement.appendChild(panel);
    }
    panel.innerHTML = '';
    panel.append(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px' },
      el('div', { style: 'font-weight:700;color:#7dd3fc' }, 'Notis publisher'),
      el('button', {
        style: 'background:#334155;border:0;color:#fff;border-radius:5px;padding:4px 8px;cursor:pointer;font-weight:700',
        title: 'Compare this folder with the latest GitHub commit and install the difference',
        onclick: () => { try { chrome.runtime.sendMessage({ pub: 'open-updater' }); } catch (e) { } }
      }, 'Updates')));
    const fields = [
      ['repo', 'Repo (owner/name)'],
      ['token', 'GitHub token'],
      ['passphrase', 'Encryption passphrase']
    ];
    const inputs = {};
    for (const [key, label] of fields) {
      panel.append(el('div', { style: 'color:#94a3b8;margin-top:6px' }, label));
      const inp = el('input', { style: 'width:100%;background:#0b1222;border:1px solid #334155;border-radius:5px;color:#e2e8f0;padding:5px 7px' });
      inp.type = key === 'repo' ? 'text' : 'password';
      inp.value = s[key] || '';
      inp.addEventListener('change', async () => { const cur = await getS(); cur[key] = inp.value.trim(); await setS(cur); });
      inputs[key] = inp;
      panel.append(inp);
    }
    const out = el('div', { style: 'margin-top:10px;color:#94a3b8;white-space:pre-wrap' }, 'Ready.');
    const btn = el('button', { style: 'margin-top:10px;background:#1d4ed8;border:0;color:#fff;border-radius:5px;padding:7px 11px;font-weight:700;cursor:pointer' }, 'Publish notis');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const cur = await getS();
        if (!cur.token || !cur.repo || !cur.passphrase) throw new Error('Fill repo, token and passphrase first.');
        const payload = scrape();
        out.textContent = 'Scraped ' + payload.count + ' items, war calls: ' + payload.warCalls.length + '. Encrypting...';
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const name = 'locked/notis_' + stamp + '.enc';
        await putFile(name, await encrypt(JSON.stringify(payload), cur.passphrase), 'Publish notifications ' + stamp);
        let index = { files: [] };
        try {
          const cur2 = await api('/repos/' + cur.repo + '/contents/index.json?ref=' + encodeURIComponent(cur.branch));
          index = JSON.parse(atob(cur2.content.replace(/\n/g, '')));
        } catch (e) {}
        index.files = (index.files || []).concat([name]).slice(-200);
        index.latest = name;
        index.updatedAt = new Date().toISOString();
        index.warCalls = payload.warCalls.length;
        await putFile('index.json', b64(JSON.stringify(index, null, 2) + '\n'), 'Update index');
        let paid = { buyers: {} };
        try {
          const cur3 = await api('/repos/' + cur.repo + '/contents/paid.json?ref=' + encodeURIComponent(cur.branch));
          paid = JSON.parse(atob(cur3.content.replace(/\n/g, '')));
        } catch (e) {}
        paid.updatedAt = new Date().toISOString();
        await putFile('paid.json', b64(JSON.stringify(paid, null, 2) + '\n'), 'Touch paid list');
        out.textContent = 'Published ' + name + ' (' + payload.warCalls.length + ' war calls). Buyers unlock for 1 hour after paying.';
      } catch (e) {
        out.textContent = 'Failed: ' + (e.message || e);
      }
      btn.disabled = false;
    });
    panel.append(btn, out);
    const close = el('button', { style: 'float:right;background:none;border:0;color:#94a3b8;cursor:pointer;margin-top:-22px' }, 'x');
    close.addEventListener('click', () => { panel.style.display = 'none'; });
    panel.append(close);
  }

  chrome.runtime.onMessage.addListener(msg => { if (msg && msg.pub === 'show') show(); });
  show();
})();
