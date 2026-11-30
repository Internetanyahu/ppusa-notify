/* Drop-in updater config for the buyer build. `files` are the paths inside the
   installed extension folder; `basePath` is where that folder sits in the repo.
   The updater only ever writes files from this repo, so it cannot be used to
   inject anything the publisher did not commit. */
self.UPDATER_CONFIG = {
  repo: 'Internetanyahu/ppusa-notify',
  branch: 'main',
  basePath: 'buyer',
  expectedName: 'PPUSA War Call Notifier',
  label: 'War call notifier',
  files: [
    'manifest.json',
    'background.js',
    'gate.js',
    'popup.html',
    'popup.js',
    'config.js',
    'icon128.png',
    'updater.html',
    'updater.js',
    'updater-page.js',
    'updater-config.js'
  ]
};
