/* Gate: paid.json check, one-hour unlock, self-integrity check, decrypt.
   Payments are read from the publisher's repo (paid.json), so no server is needed.
   The unlock is cached in chrome.storage for unlockMs after a successful paid check. */
(function () {
  'use strict';
  const C = () => self.NOTIS_CONFIG || {};
  const RAW = () => 'https://raw.githubusercontent.com/' + C().repo + '/' + (C().branch || 'main') + '/';
  const now = () => Date.now();

  const get = k => new Promise(r => chrome.storage.local.get(k, v => r(v[k])));
  const set = (k, v) => new Promise(r => chrome.storage.local.set({ [k]: v }, r));
  const sha256hex = async bytes => {
    const d = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
  };

  async function fetchJson(path) {
    const res = await fetch(RAW() + path + '?t=' + now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Cannot read ' + path + ' (HTTP ' + res.status + ').');
    return res.json();
  }

  /* Every installed file must match integrity.json, otherwise the copy was edited. */
  async function integrity() {
    let expected;
    try { expected = await fetchJson('integrity.json'); }
    catch (e) { return { ok: false, reason: 'Integrity manifest unavailable: ' + e.message }; }
    const files = expected.files || {};
    for (const path of C().PROTECTED || []) {
      const want = files[path];
      if (!want) return { ok: false, reason: 'Integrity manifest is missing ' + path + '. Re-download your copy.' };
      try {
        const res = await fetch(chrome.runtime.getURL(path), { cache: 'no-store' });
        const bytes = new Uint8Array(await res.arrayBuffer());
        const got = await sha256hex(bytes);
        if (got !== want) return { ok: false, reason: path + ' does not match the publisher build. Re-download your copy.' };
      } catch (e) {
        return { ok: false, reason: 'Could not read ' + path + ': ' + e.message };
      }
    }
    return { ok: true, version: expected.version || null };
  }

  async function entitlement(login) {
    const id = String(login || '').trim().toLowerCase();
    if (!id) return { paid: false, reason: 'Enter your GitHub username.' };
    const paid = await fetchJson('paid.json');
    const row = (paid.buyers || {})[id] || (paid.buyers || {})[login];
    if (!row) return { paid: false, reason: 'No payment on record for ' + id + '.' };
    const until = Date.parse(row.paidUntil || 0);
    if (!Number.isFinite(until) || until < now()) return { paid: false, reason: 'Your access ran out on ' + (row.paidUntil || '?') + '.' };
    return { paid: true, until: row.paidUntil, note: row.note || '' };
  }

  /* A paid check buys unlockMs of local access; the popup never re-locks mid-hour. */
  async function unlock(login) {
    const i = await integrity();
    if (!i.ok) throw new Error(i.reason);
    const e = await entitlement(login);
    if (!e.paid) throw new Error(e.reason);
    const until = now() + (C().unlockMs || 3600000);
    await set('notis_unlock', { login: String(login).toLowerCase(), until, paidUntil: e.until, note: e.note });
    return { until, paidUntil: e.until };
  }

  async function accessState() {
    const u = await get('notis_unlock');
    if (u && u.until > now()) return { unlocked: true, until: u.until, login: u.login };
    return { unlocked: false };
  }

  async function decryptBytes(bytes) {
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const ct = bytes.slice(28);
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(C().passphrase), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(plain);
  }

  /* Fetch index.json + the latest locked file, decrypt it, return payload + file name. */
  async function latest() {
    const idx = await fetchJson('index.json');
    if (!idx.latest) throw new Error('The publisher has not posted any notifications yet.');
    const res = await fetch(RAW() + idx.latest + '?t=' + now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Locked file missing (HTTP ' + res.status + ').');
    const bytes = new Uint8Array(await res.arrayBuffer());
    const payload = JSON.parse(await decryptBytes(bytes));
    const stamp = /notis_([0-9TZ\-]+)\.enc/.exec(idx.latest);
    return { file: idx.latest, stamp: stamp ? stamp[1] : null, index: idx, payload };
  }

  self.NotisGate = { integrity, entitlement, unlock, accessState, latest, decryptBytes, fetchJson, sha256hex };
})();
