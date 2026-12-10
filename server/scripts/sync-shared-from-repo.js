'use strict';

/** Copy repo-root shared/ into server/shared/ for Railway (API root = server/). */
const fs = require('fs');
const path = require('path');

const repoShared = path.resolve(__dirname, '../../shared');
const serverShared = path.resolve(__dirname, '../shared');

if (!fs.existsSync(repoShared)) {
  process.exit(0);
}

fs.mkdirSync(serverShared, { recursive: true });
for (const name of ['constants.json', 'shootDays.js']) {
  const from = path.join(repoShared, name);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, path.join(serverShared, name));
  }
}