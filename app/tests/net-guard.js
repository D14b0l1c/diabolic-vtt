"use strict";
// Loaded into a test server (node --require, through NODE_OPTIONS) by connectivity.test.js. Not a test file itself.
// It makes the server's machine look like one with no internet: every outgoing connection to an address that is not this
// machine, and every name lookup for a name that is not "localhost", fails at once (ENETUNREACH / ENOTFOUND), and is written,
// one line each, to the file named by NET_GUARD_LOG. Connections to this machine (the tests' own requests are incoming, and
// the server listens on 127.0.0.1) are untouched. server.js is not changed.
const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns");

const LOG = process.env.NET_GUARD_LOG;
const local = host => host === undefined || host === "localhost" || host === "::1" || /^127\./.test(host) || host === "0.0.0.0" || host === "::";
const note = what => { if (LOG) fs.appendFileSync(LOG, what + "\n"); };

if (LOG) {
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    // net.connect passes its arguments on already read, as an array [options, callback]
    const first = Array.isArray(args[0]) ? args[0][0] : args[0];
    const o = first && typeof first === "object" ? first : { port: first, host: typeof args[1] === "string" ? args[1] : undefined };
    if (o.path === undefined && !local(o.host)) {
      note("connect " + o.host + ":" + o.port);
      const e = Object.assign(new Error("connect ENETUNREACH " + o.host + " (no network in this test)"), { code: "ENETUNREACH" });
      process.nextTick(() => this.destroy(e));
      return this;
    }
    return connect.apply(this, args);
  };
  const refuse = (name, cb) => { note("lookup " + name); process.nextTick(() => cb(Object.assign(new Error("getaddrinfo ENOTFOUND " + name), { code: "ENOTFOUND" }))); };
  const lookup = dns.lookup;
  dns.lookup = function (name, options, cb) {
    if (typeof options === "function") cb = options;
    if (!local(name)) return refuse(name, cb);
    return lookup.apply(this, arguments);
  };
  const plookup = dns.promises.lookup;
  dns.promises.lookup = function (name, ...rest) {
    if (!local(name)) { note("lookup " + name); return Promise.reject(Object.assign(new Error("getaddrinfo ENOTFOUND " + name), { code: "ENOTFOUND" })); }
    return plookup.call(this, name, ...rest);
  };
  // the built-in fetch has its own connection code, not net.Socket.prototype.connect: refuse it the same way
  if (typeof globalThis.fetch === "function") {
    const realFetch = globalThis.fetch;
    globalThis.fetch = function (input, init) {
      let host = "";
      try { host = new URL(typeof input === "string" || input instanceof URL ? String(input) : input.url).hostname.replace(/^\[|\]$/g, ""); } catch {}
      if (!local(host)) { note("fetch " + host); return Promise.reject(Object.assign(new TypeError("fetch failed (no network in this test)"), { cause: { code: "ENETUNREACH" } })); }
      return realFetch.call(this, input, init);
    };
  }
}
