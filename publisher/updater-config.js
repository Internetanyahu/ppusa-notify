/* Drop-in updater config for the publisher build. */
self.UPDATER_CONFIG = {
  repo: 'Internetanyahu/ppusa-notify',
  branch: 'main',
  basePath: 'publisher',
  expectedName: 'PPUSA Notis Publisher',
  label: 'Notis publisher',
  files: [
    'manifest.json',
    'background.js',
    'publish.js',
    'icon128.png',
    'updater.html',
    'updater.js',
    'updater-page.js',
    'updater-config.js'
  ]
};
