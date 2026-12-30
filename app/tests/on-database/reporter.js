"use strict";
// (Why a request failed is one cause deeper than its error.)
// One line of JSON for each finished test, for run.js: { name, ok, ms, error, skip, todo }. The name of a test in a test has both, with " > ".
module.exports = async function* (events) {
  const at = [];
  for await (const { type, data } of events) {
    if (type === "test:start") { at.length = data.nesting; at[data.nesting] = data.name; }
    if (type !== "test:pass" && type !== "test:fail") continue;
    const { details, nesting } = data, failure = details.error?.failureType;
    if (failure === "subtestsFailed") continue; // told by the one that failed
    yield JSON.stringify({ name: [...at.slice(0, nesting), data.name].join(" > "), ok: type === "test:pass", ms: Math.round(details.duration_ms), ...(details.error && { error: [details.error.cause?.message || details.error.message, details.error.cause?.cause?.message].filter(Boolean).join(": ").slice(0, 1500) }),
      ...(data.skip !== undefined && { skip: true }), ...(data.todo !== undefined && { todo: true }) }) + "\n";
  }
};
