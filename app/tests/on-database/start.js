"use strict";
// Starts a server on the data folder that a test prepared, playing from the database. hook.js puts this file in the place of server.js:
//   node [options] start.js <server.js>
// The files that are there are imported and the database is put in use, once; a folder that has its database already is played on as it is.
const path = require("node:path");
const { noted } = require("../../storage/legacy/games-in-database.js");
const { intoDatabase } = require("./folder.js");

const server = path.resolve(process.argv[2]), data = path.resolve(process.env.DATA_DIR);
(noted(data) ? Promise.resolve() : intoDatabase(data)).then(() => {
  process.argv.splice(1, 1);
  process.env.EXPERIMENTAL_DATABASE = "1";
  if (process.env.ON_DATABASE_TABLES === "1") process.env.EXPERIMENTAL_DATABASE_TABLES = "1";
  require(server);
}, e => { console.error("The test's files could not be put into a database: " + (e.stack || e)); process.exit(1); });
