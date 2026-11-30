/* Guard worker: an edited copy never gets to decrypt.
   Re-hashes the protected files against integrity.json periodically and on startup.
   A mismatch clears the unlock and stamps notis_tamper, which the popup shows. */
importScripts('config.js');
const C = () => self.NOTIS_CONFIG || {};

async function guard() {
  const cfg = C();
  const files = cfg.PROTECTED || [];
  if (!files.length) return;
  let manifest;
  try {
    const res = await fetch('https://raw.githubusercontent.com/' + cfg.repo + '/' + (cfg.branch || 'main') + '/integrity.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    manifest = await res.json();
  } catch (e) { return; }
  const want = manifest.files || {};
  for (const path of files) {
    if (!want[path]) {
      await chrome.storage.local.set({ notis_tamper: 'Build manifest is missing ' + path + '. Re-download your copy.' });
      await chrome.storage.local.remove('notis_unlock');
      return;
    }
    const res = await fetch(chrome.runtime.getURL(path), { cache: 'no-store' });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const got = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (got !== want[path]) {
      await chrome.storage.local.set({ notis_tamper: path + ' was modified. Re-download your copy; unlock refused.' });
      await chrome.storage.local.remove('notis_unlock');
      return;
    }
  }
  await chrome.storage.local.remove('notis_tamper');
}

async function expire() {
  const { notis_unlock } = await chrome.storage.local.get('notis_unlock');
  if (notis_unlock && notis_unlock.until <= Date.now()) await chrome.storage.local.remove('notis_unlock');
}

chrome.runtime.onStartup.addListener(() => { guard(); expire(); });
chrome.runtime.onInstalled.addListener(() => { guard(); expire(); });
setInterval(() => { guard(); expire(); }, C().checkEveryMs || 300000);
guard();
