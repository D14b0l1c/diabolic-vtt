#!/usr/bin/env node
// Backs up a whole installation, checks and tries out such a backup, and puts it back. docs/backup-and-restore.md has the commands for
// Docker, in plain words. What it does, and what it can be asked, is in app/storage/installation-backup.js: the server's image has that
// file, because the server makes such a backup by itself before it moves its games into the database.
//
//   node tools/installation_backup.js backup --data <data folder> --to <folder for the sets> [--keep <number>]
//   node tools/installation_backup.js verify --set <set>
//   node tools/installation_backup.js drill --set <set>
//   node tools/installation_backup.js restore --set <set> --to <new or empty folder>
"use strict";
module.exports = require("../app/storage/installation-backup.js");
if (require.main === module) module.exports.main(process.argv.slice(2)).then(code => { process.exitCode = code; });
