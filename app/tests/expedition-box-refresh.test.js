const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../client/story.js'), 'utf8');

function tracker(tagName, type, inside = true) {
  const handlers = {};
  const active = {
    tagName, type,
    matches(selector) {
      return selector.split(',').some(part => {
        const s = part.trim();
        if (s === 'select' || s === 'textarea') return tagName.toLowerCase() === s;
        if (tagName !== 'INPUT') return false;
        if (s === 'input:not([type])') return type === undefined;
        return s === 'input[type="' + type + '"]';
      });
    }
  };
  const box = {
    innerHTML: 'old',
    contains: el => inside && el === active,
    addEventListener: (name, fn) => { handlers[name] = fn; }
  };
  const builds = [];
  const context = vm.createContext({
    $: () => box,
    document: { activeElement: active, addEventListener() {} },
    localStorage: { getItem: () => null },
    state: { campaign: {} },
    catalog: { monsters: [] },
    buildEncounter: name => builds.push(name)
  });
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
  for (const [tag, type] of [['INPUT', 'text'], ['INPUT', 'number'], ['INPUT'], ['SELECT'], ['TEXTAREA']]) {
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
  assert.deepEqual(t.builds, ['Witch']);
});
