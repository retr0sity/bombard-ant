// Tests for the web version. Run with: node --test tests/site.test.js
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '../script.js'), 'utf8');

const inputs = { popSize: 50, mutation: 2, crossover: 80, radius: 10, bombCount: 3, nestCount: 12 };

// Runs script.js without a browser, and hands out its inner functions
function open(values = {}) {
  const brush = new Proxy({}, { get: () => () => {}, set: () => true });
  const elements = {};
  const element = (id) => (elements[id] ??= { value: String({ ...inputs, ...values }[id] ?? ''), textContent: '', addEventListener() {}, getContext: () => brush });
  const window = {};
  const end = source.lastIndexOf('});');
  assert.ok(end > 0);
  const inner = `window.inner = { Point, Chromosome, crossover, stepGeneration, get nests() { return nests; }, get current() { return currentNests; }, get population() { return population; }, get best() { return bestFitness; } };`;
  vm.runInNewContext(source.slice(0, end) + inner + source.slice(end), {
    window, console, setTimeout: () => 0, clearTimeout() {},
    document: { getElementById: element, addEventListener: (_, start) => start() },
  });
  // The page puts its own defaults in the sliders when it opens
  for (const [id, value] of Object.entries(values)) element(id).value = String(value);
  window.resetSimulation();
  return { ...window, inner: window.inner, text: (id) => String(element(id).textContent) };
}

test('starts with the settings of the Python version', () => {
  const page = open();
  assert.equal(page.inner.population.length, 50);
  assert.equal(page.inner.population[0].bombs.length, 3);
  assert.equal(page.text('totalAnts'), '6,947');
});

test('evolving keeps the population size and never loses the best solution', () => {
  const page = open({ popSize: 31 });
  let best = 0;
  for (let i = 0; i < 40; i++) {
    page.inner.stepGeneration();
    assert.equal(page.inner.population.length, 31);
    assert.ok(page.inner.best >= best);
    best = page.inner.best;
  }
  assert.equal(page.text('generation'), '40');
});

test('children do not share bombs with their parents', () => {
  const { inner } = open({ mutation: 50 });
  const parent = () => new inner.Chromosome([1, 2, 3].map(() => new inner.Point(-1, -1)));
  const parents = [parent(), parent()];
  for (let i = 0; i < 50; i++) inner.crossover(...parents);
  assert.ok(parents.every((p) => p.bombs.every((b) => b.x === -1 && b.y === -1)));
});

test('a direct hit kills the whole nest, and further away fewer ants die', () => {
  const { inner } = open();
  const nest = inner.nests[3];
  const kills = [0, 7, 8, 9, 10].map((distance) => new inner.Chromosome([new inner.Point(nest.x - distance, nest.y)]).fitness);
  assert.equal(kills[0], nest.amount_of_ants);
  for (let i = 2; i < kills.length; i++) assert.ok(kills[i] < kills[i - 1] && kills[i] > 0);
});

test('"Number of Nests" also counts for the kills', () => {
  const { inner } = open({ nestCount: 1 });
  const hidden = inner.nests[3];
  assert.equal(inner.current.length, 1);
  assert.equal(new inner.Chromosome([new inner.Point(hidden.x + 5, hidden.y)]).fitness, 0);
});

test('no mutation really means none, and no crossover neither', () => {
  const { inner } = open({ mutation: 0, crossover: 0 });
  const parents = [1, 2].map((n) => new inner.Chromosome([1, 2, 3].map(() => new inner.Point(n, n))));
  for (let i = 0; i < 200; i++)
    inner.crossover(...parents).forEach((child, n) => assert.ok(child.bombs.every((b) => b.x === n + 1 && b.y === n + 1)));
});

test('a change of the bombs starts a new run, so the result fits what is on the map', () => {
  const page = open();
  page.inner.stepGeneration();
  page.updateValue('radius', 30);
  assert.equal(page.text('generation'), '0');
  assert.equal(page.text('radiusValue'), '30');
});
