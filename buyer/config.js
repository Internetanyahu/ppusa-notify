/* Buyer build config. Set the repo and passphrase when you issue a copy.
   PROTECTED is what the integrity check hashes on every unlock; integrity.json in
   the repo must list the same paths with their sha256. */
self.NOTIS_CONFIG = {
  repo: 'Internetanyahu/ppusa-notify',
  branch: 'main',
  passphrase: 'REPLACE_WITH_PUBLISHER_PASSPHRASE',
  unlockMs: 60 * 60 * 1000,
  checkEveryMs: 5 * 60 * 1000,
  PROTECTED: ['manifest.json', 'background.js', 'gate.js', 'popup.html', 'popup.js', 'config.js', 'updater.html', 'updater.js', 'updater-page.js', 'updater-config.js']
};
