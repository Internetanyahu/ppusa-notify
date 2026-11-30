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
