/* Opens the drop-in updater page (updater.html) from the panel's Updates button. */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.pub === 'open-updater') {
    chrome.tabs.create({ url: chrome.runtime.getURL('updater.html') });
    if (reply) reply({ ok: true });
  }
});

chrome.action.onClicked.addListener(async tab => {
  if (!tab || tab.id == null) return;
  try { await chrome.tabs.sendMessage(tab.id, { pub: 'show' }); }
  catch (e) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['publish.js'] });
      setTimeout(() => chrome.tabs.sendMessage(tab.id, { pub: 'show' }).catch(() => {}), 300);
    } catch (err) { console.warn('Notis Publisher: open /notifications on powerplayusa.net first.'); }
  }
});
