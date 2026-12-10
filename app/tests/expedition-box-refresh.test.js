const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const monsters = fs.readFileSync(path.join(__dirname, '../client/monsters.js'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '../client/story.js'), 'utf8');

function tracker(tagName, type, inside = true, accepted = true) {
  const handlers = {};
  const active = {
    tagName, type,
    matches(selector) { return tagName.toLowerCase() === selector; }
  };
  const box = {
    innerHTML: 'old',
    contains: el => inside && el === active,
    addEventListener: (name, fn) => { if (!handlers[name]) handlers[name] = fn; }
  };
  const builds = [];
  const context = vm.createContext({
    $: () => box,
    document: { activeElement: active, addEventListener() {} },
    localStorage: { getItem: () => null },
    state: { campaign: {} },
    catalog: { monsters: [], maps: [] },
    Expedition: require('../client/expedition.js'),
    viewMap: () => 'room',
    confirm: () => accepted,
    send: message => builds.push(message.monster)
  });
  vm.runInContext(monsters.slice(monsters.indexOf('function buildEncounter(')), context);
  vm.runInContext(source + '\nclueRows = [];', context);
  return { box, handlers, builds, render: () => vm.runInContext('renderTracker()', context) };
}

test('tracker refreshes with a focused button or a control outside the tracker', async () => {
  for (const [tag, type, inside] of [['BUTTON'], ['INPUT', 'text', false]]) {
    const t = tracker(tag, type, inside);
    await t.render();
    assert.match(t.box.innerHTML, /Campaign tracker/);
  }
});

test('tracker preserves focus on editable controls inside the tracker', async () => {
  for (const [tag, type] of [['INPUT', 'text'], ['INPUT', 'number'], ['INPUT'], ['INPUT', 'range'], ['INPUT', 'checkbox'], ['SELECT'], ['TEXTAREA']]) {
    const t = tracker(tag, type);
    await t.render();
    assert.equal(t.box.innerHTML, 'old');
  }
});

test('encounter build button disables immediately and ignores a duplicate click', () => {
  const t = tracker('BUTTON');
  const target = { dataset: { build: 'Witch' }, disabled: false };
  t.handlers.click({ target });
  assert.equal(target.disabled, true);
  t.handlers.click({ target });
  assert.deepEqual([...t.builds], ['Witch']);
});

test('cancelled encounter build re-enables the button without sending', () => {
  const t = tracker('BUTTON', undefined, true, false);
  const target = { dataset: { build: 'Witch' }, disabled: false };
  t.handlers.click({ target });
  assert.equal(target.disabled, false);
  assert.equal(t.builds.length, 0);
});

test('campaign tracker stacks in the scene panel while built-sheet counters keep their columns', () => {
  const html = fs.readFileSync(path.join(__dirname, '../client/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../client/style.css'), 'utf8');
  assert.match(html, /<aside id="scene"[^>]*>[\s\S]*?<section id="tracker"><\/section>/);
  assert.match(source, /<div class="trk">\s*<div class="clock-box"( data-feature="campaignClock")?>/);
  assert.match(css, /#tracker \.trk\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
  assert.match(css, /#tracker \.clock-box\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/);
  assert.match(css, /\.clock-set select\s*\{[^}]*max-width:\s*100%;/);
  assert.match(css, /#shTrack \.trk\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto auto auto;/);
  assert.match(css, /#shTrack \.trk\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\) auto auto;/);
  assert.doesNotMatch(css, /(?:^|[}\n])\s*\.trk\s*\{/);
});
