// The API docs page (/api/docs): reads the server's OpenAPI description (/api/openapi.json) and shows its routes and its
// action types as tables, and the file's long introduction after them (the page's own few lines come first).
// Nothing is fetched from anywhere else; every text from the file is set as text, never as HTML.
"use strict";
(function () {
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, v);
    for (const k of kids) if (k !== undefined && k !== null) e.append(k instanceof Node ? k : String(k));
    return e;
  };
  // `code` spans and **bold** in a line of the description, the rest as text
  const rich = text => {
    const frag = document.createDocumentFragment();
    String(text || "").split(/(`[^`]*`|\*\*[^*]+\*\*)/).forEach(part => {
      if (/^`[^`]*`$/.test(part)) frag.append(el("code", null, part.slice(1, -1)));
      else if (/^\*\*[^*]+\*\*$/.test(part)) frag.append(el("strong", null, part.slice(2, -2)));
      else if (part) frag.append(part);
    });
    return frag;
  };
  const paras = text => String(text || "").split(/\n\s*\n/).filter(Boolean).map(t => el("p", null, rich(t)));

  let spec = null;
  const resolve = s => {
    for (let i = 0; s && s.$ref && i < 10; i++) s = s.$ref.split("/").slice(1).reduce((o, k) => (o ? o[k] : undefined), spec);
    return s || {};
  };
  // allOf parts and the schema's own keywords as one schema (the own ones win, property by property)
  const merge = (base, over) => {
    base = resolve(base); over = over || {};
    const out = { ...base, ...over };
    if (base.properties || over.properties) {
      out.properties = { ...(base.properties || {}) };
      for (const [k, v] of Object.entries(over.properties || {})) out.properties[k] = out.properties[k] ? merge(out.properties[k], v) : v;
    }
    out.required = [...new Set([...(base.required || []), ...(over.required || [])])];
    return out;
  };
  const flatten = schema => {
    const s = resolve(schema);
    if (!s.allOf) return s;
    const { allOf, ...own } = s;
    return merge(allOf.reduce((acc, part) => merge(acc, flatten(part)), {}), own);
  };
  // a short, readable form of a schema
  const brief = (schema, depth = 0) => {
    const s = flatten(schema);
    if (s.const !== undefined) return JSON.stringify(s.const);
    if (s.enum) return s.enum.map(v => JSON.stringify(v)).join(" | ");
    if (s.oneOf) return s.oneOf.map(x => brief(x, depth + 1)).join("  or  ");
    if (s.type === "array") return (s.items ? brief(s.items, depth + 1) : "any") + "[]";
    if (s.properties && depth < 2) {
      const req = new Set(s.required || []);
      return "{ " + Object.entries(s.properties).map(([k, v]) => k + (req.has(k) ? "" : "?") + ": " + brief(v, depth + 1)).join(", ") + " }";
    }
    if (Array.isArray(s.type)) return s.type.join(" | ");
    return s.type || (s.format === "binary" ? "binary" : "any");
  };
  const authOf = op => {
    const sec = op.security || spec.security || [];
    const dm = sec.some(r => r && Object.keys(r).includes("dmConnection")), open = !sec.length || sec.some(r => r && !Object.keys(r).length);
    return dm && !open ? ["DM connection", "auth dm"] : dm ? ["none (DM: more)", "auth"] : ["none", "auth"];
  };
  const searchable = (...parts) => parts.join(" ").toLowerCase();

  function operation(method, path, op) {
    const [auth, authClass] = authOf(op);
    const body = el("div", { class: "body" });
    if (op.description) body.append(...paras(op.description));
    const params = op.parameters || [];
    if (params.length) {
      body.append(el("h3", null, "Parameters"));
      const t = el("table", null, el("tr", null, el("th", null, "Name"), el("th", null, "In"), el("th", null, "Type"), el("th", null, "Description")));
      for (const p0 of params) { const p = resolve(p0); t.append(el("tr", null, el("td", null, el("code", null, p.name + (p.required ? "" : "?"))), el("td", null, p.in), el("td", null, el("code", null, brief(p.schema))), el("td", null, rich(p.description)))); }
      body.append(t);
    }
    if (op.requestBody) {
      const rb = resolve(op.requestBody);
      body.append(el("h3", null, "Request body"));
      if (rb.description) body.append(el("p", null, rich(rb.description)));
      for (const [type, media] of Object.entries(rb.content || {})) {
        const s = resolve(media.schema);
        if (s.discriminator) body.append(el("p", null, el("code", null, type), " one of the action types, by ", el("code", null, s.discriminator.propertyName), ": see ", el("a", { href: "#action-types" }, "Actions"), "."));
        else body.append(el("p", null, el("code", null, type), " ", el("code", null, brief(media.schema))));
      }
    }
    body.append(el("h3", null, "Responses"));
    const t = el("table", null, el("tr", null, el("th", null, "Status"), el("th", null, "Description"), el("th", null, "Body")));
    for (const [status, r0] of Object.entries(op.responses || {})) {
      const r = resolve(r0), bodies = Object.entries(r.content || {}).map(([type, m]) => type + (m.schema ? ": " + brief(m.schema) : ""));
      t.append(el("tr", null, el("td", null, el("code", null, status)), el("td", null, rich(r.description)), el("td", null, bodies.length ? el("code", null, bodies.join("; ")) : "-")));
    }
    body.append(t);
    const d = el("details", { class: "op", "data-search": searchable(method, path, op.summary, op.description, auth) },
      el("summary", null, el("span", { class: "method " + method }, method.toUpperCase()), el("span", { class: "path" }, path),
        el("span", { class: "summary" }, op.summary || ""), el("span", { class: authClass }, auth)),
      body);
    return d;
  }

  function routes() {
    const box = $("routes"), byTag = new Map((spec.tags || []).map(t => [t.name, []]));
    for (const [path, item] of Object.entries(spec.paths || {}))
      for (const method of ["get", "post", "put", "patch", "delete"]) {
        const op = item[method];
        if (!op) continue;
        const tag = (op.tags && op.tags[0]) || "Other";
        if (!byTag.has(tag)) byTag.set(tag, []);
        byTag.get(tag).push(operation(method, path, op));
      }
    for (const [tag, ops] of byTag) if (ops.length) box.append(el("section", { class: "group" }, el("h2", null, tag), ...ops));
  }

  function actions() {
    const box = $("actions"), action = resolve({ $ref: "#/components/schemas/Action" });
    const list = (action.oneOf || []).map(resolve);
    if (!list.length) return;
    box.append(el("h2", { id: "action-types" }, "Actions (POST /api/action)"));
    if (action.description) box.append(...paras(action.description));
    const t = el("table", null, el("tr", null, el("th", null, "type"), el("th", null, "Who"), el("th", null, "Fields"), el("th", null, "What it does")));
    for (const s of list) {
      const type = s.properties && s.properties.type ? s.properties.type.const : s.title, req = new Set(s.required || []);
      const fields = Object.entries(s.properties || {}).filter(([k]) => k !== "type").map(([k, v]) => k + (req.has(k) ? "" : "?") + ": " + brief(v, 1));
      const what = el("td");
      String(s.description || "").split(/\n\s*\n/).forEach((line, i) => { if (i) what.append(el("br")); what.append(rich(line)); });
      t.append(el("tr", { class: "act", "data-search": searchable(type, s["x-who"], s.description, fields.join(" ")) },
        el("td", null, el("code", null, type)), el("td", null, s["x-who"] || ""), el("td", null, fields.length ? el("code", null, fields.join(", ")) : "-"), what));
    }
    box.append(t);
  }

  // The file's introduction (versioned names, errors, protected mode, versions) is long: it comes last, under its own heading.
  function notes() {
    const text = spec.info && spec.info.description;
    if (text) $("actions").append(el("h2", { id: "more" }, "More about the API"), ...paras(text));
  }

  function filter() {
    const words = $("filter").value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const e of document.querySelectorAll("[data-search]")) e.classList.toggle("hidden", !words.every(w => e.getAttribute("data-search").includes(w)));
    for (const g of document.querySelectorAll("section.group")) g.classList.toggle("hidden", !g.querySelector(".op:not(.hidden)"));
  }

  fetch("/api/openapi.json", { cache: "no-cache" })
    .then(r => { if (!r.ok) throw new Error("The server answered " + r.status + "."); return r.json(); })
    .then(json => {
      spec = json;
      document.title = (spec.info && spec.info.title) || document.title;
      const base = typeof location !== "undefined" && location.origin;
      $("status").textContent = "OpenAPI " + spec.openapi + ", API version " + ((spec.info && spec.info.version) || "?") + "." + (base ? " Base address: " + base : "");
      routes();
      actions();
      notes();
      $("filter").addEventListener("input", filter);
    })
    .catch(e => { $("status").textContent = "The API description could not be read: " + e.message; });
})();
