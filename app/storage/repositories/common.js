"use strict";
// What the modules of this folder share.

// leaves out what is not given: what a value must be is checked by the database's own list of operations
const given = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
// a long list in several requests, each a transaction of its own
async function inParts(list, size, ask) { for (let i = 0; i < list.length; i += size) await ask(list.slice(i, i + size)); }
// every page of a list that is ordered by path
async function* pages(ask, size = 1000) {
  for (let after; ;) {
    const page = await ask({ after, limit: size });
    yield* page;
    if (page.length < size) return;
    after = page.at(-1).path;
  }
}

module.exports = { given, inParts, pages };
