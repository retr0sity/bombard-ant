// script.js
// Port of bombard-ant.py algorithm to JavaScript

// Wait for the DOM to be fully loaded
document.addEventListener('DOMContentLoaded', function() {
  
  // Canvas & UI
  const canvas = document.getElementById('canvas');
  if (!canvas) {
    console.error('Canvas element not found!');
    return;
  }
  
  const ctx = canvas.getContext('2d');
  canvas.width = 800;
  canvas.height = 800; // square like the map, or else a blast looks larger than it is
  const chart = document.getElementById('chart');
  const pen = chart.getContext('2d');

  // UI elements - with null checks
  const popSizeInput = document.getElementById('popSize');
  const mutationInput = document.getElementById('mutation');
  const crossoverInput = document.getElementById('crossover');
  const radiusInput = document.getElementById('radius');
  const bombCountInput = document.getElementById('bombCount');
  const nestCountInput = document.getElementById('nestCount');
  const generationLabel = document.getElementById('generation');
  const bestFitnessLabel = document.getElementById('bestFitness');
  const totalAntsLabel = document.getElementById('totalAnts');
  const killRateLabel = document.getElementById('killRate');
  const startButton = document.getElementById('startButton');

  // Default constants - MATCHING PYTHON SCRIPT
  const DEFAULT_POPULATION_SIZE = 50;
  const DEFAULT_MAX_GENERATIONS = 100;
  const DEFAULT_CROSSOVER_RATE = 0.8;    // 80% in Python
  const DEFAULT_MUTATION_RATE = 0.02;    // 2% in Python
  const DEFAULT_BOMB_RADIUS = 10.0;      // 10.0 in Python
  const DEFAULT_BOMB_COUNT = 3;          // 3 bombs in Python

  // Grid dimensions
  const GRID_W = 100;
  const GRID_H = 100;

  // Utility functions
  function scaleX(x) {
    return (x / GRID_W) * canvas.width;
  }
  
  function scaleY(y) {
    return (y / GRID_H) * canvas.height;
  }

  // --- Data structures ---
  class Point {
    constructor(x, y, amount_of_ants = 0) {
      this.x = x;
      this.y = y;
      this.amount_of_ants = amount_of_ants;
    }
  }

  class Chromosome {
    constructor(bombs) {
      this.bombs = bombs.map(b => new Point(b.x, b.y));
      this.fitness = 0;
      this.calculateFitness();
    }

    calculateDistance(p1, p2) {
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    calculateKills(ants, distance) {
      // The largest distance between any two nests on the map
      let dmax = 0;
      for (let i = 0; i < nests.length; i++) {
        for (let j = i + 1; j < nests.length; j++) {
          const d = this.calculateDistance(nests[i], nests[j]);
          if (d > dmax) dmax = d;
        }
      }
      // The nearer the bomb, the more ants die. The small number avoids dividing by zero on a direct hit
      return ants * dmax / (20.0 * distance + 0.00001);
    }

    calculateFitness() {
      let total_kills = 0.0;
      const remaining_ants = currentNests.map(n => n.amount_of_ants);
      const radius = getBombRadius();

      for (const bomb of this.bombs) {
        for (let i = 0; i < currentNests.length; i++) {
          const nest = currentNests[i];
          const distance = this.calculateDistance(nest, bomb);
          
          if (distance <= radius && remaining_ants[i] > 0) {
            const kills = this.calculateKills(remaining_ants[i], distance);
            
            if (kills >= remaining_ants[i]) {
              total_kills += remaining_ants[i];
              remaining_ants[i] = 0;
            } else {
              total_kills += kills;
              remaining_ants[i] -= kills;
            }
          }
        }
      }
      this.fitness = total_kills;
      this.remaining = remaining_ants;
      return total_kills;
    }
  }

  // --- Nests configuration ---
  let nests = [
    new Point(25, 65, 100),
    new Point(23, 8, 200),
    new Point(7, 13, 327),
    new Point(95, 53, 440),
    new Point(3, 3, 450),
    new Point(54, 56, 639),
    new Point(67, 78, 650),
    new Point(32, 4, 678),
    new Point(24, 76, 750),
    new Point(66, 89, 801),
    new Point(84, 4, 945),
    new Point(34, 23, 967)
  ];

  // Simulation state
  let POPULATION_SIZE = DEFAULT_POPULATION_SIZE;
  let MAX_GENERATIONS = DEFAULT_MAX_GENERATIONS;
  let BOMBS_PER_CHROMOSOME = DEFAULT_BOMB_COUNT;

  let population = [];
  let generation = 0;
  let running = false;
  let bestSolution = null;
  let bestFitness = 0;
  let history = []; // for the chart: [best so far, average] of every generation
  let simTimer = null;

  // Configuration getters. Zero is a valid choice too
  function setting(input, standard) {
    const value = parseInt(input.value);
    return Number.isNaN(value) ? standard : value;
  }

  function getPopulationSize() {
    return setting(popSizeInput, DEFAULT_POPULATION_SIZE);
  }

  function getMutationRate() {
    return setting(mutationInput, DEFAULT_MUTATION_RATE * 100) / 100;
  }

  function getCrossoverRate() {
    return setting(crossoverInput, DEFAULT_CROSSOVER_RATE * 100) / 100;
  }

  function getBombRadius() {
    return setting(radiusInput, DEFAULT_BOMB_RADIUS);
  }

  function getBombCount() {
    return setting(bombCountInput, DEFAULT_BOMB_COUNT);
  }

  function getNestCount() {
    return setting(nestCountInput, nests.length);
  }

  // Update UI elements to match Python defaults
  const DEFAULTS = {
    popSize: DEFAULT_POPULATION_SIZE,
    mutation: DEFAULT_MUTATION_RATE * 100,
    crossover: DEFAULT_CROSSOVER_RATE * 100,
    radius: DEFAULT_BOMB_RADIUS,
    bombCount: DEFAULT_BOMB_COUNT,
    nestCount: nests.length,
  };

  function setSliders(values) {
    for (const [id, value] of Object.entries({ ...DEFAULTS, ...values })) {
      document.getElementById(id).value = value;
      showValue(id, value);
    }
  }

  // Update nests based on nest count
  function updateNests() {
    const nestCount = getNestCount();
    // Use first 'nestCount' nests
    currentNests = nests.slice(0, nestCount);
    return currentNests;
  }

  let currentNests = [];

  // --- Genetic Algorithm Functions ---
  function initializePopulation() {
    population = [];
    POPULATION_SIZE = getPopulationSize();
    BOMBS_PER_CHROMOSOME = getBombCount();
    currentNests = updateNests();
    
    for (let i = 0; i < POPULATION_SIZE; i++) {
      const bombs = [];
      for (let b = 0; b < BOMBS_PER_CHROMOSOME; b++) {
        bombs.push(new Point(
          Math.random() * GRID_W,
          Math.random() * GRID_H
        ));
      }
      population.push(new Chromosome(bombs));
    }
    
    bestSolution = findBestSolution();
    bestFitness = bestSolution ? bestSolution.fitness : 0;
    history = [[bestFitness, averageFitness()]];
  }

  function mutate(chromosome) {
    const mutRate = getMutationRate();
    for (let i = 0; i < chromosome.bombs.length; i++) {
      if (Math.random() < mutRate) {
        chromosome.bombs[i].x = Math.random() * GRID_W;
        chromosome.bombs[i].y = Math.random() * GRID_H;
      }
    }
    chromosome.calculateFitness();
  }

  function crossover(parent1, parent2) {
    const cxRate = getCrossoverRate();
    let child1_bombs = [];
    let child2_bombs = [];
    
    if (Math.random() < cxRate) {
      const crossover_point = Math.floor(Math.random() * parent1.bombs.length);
      for (let i = 0; i < parent1.bombs.length; i++) {
        if (i <= crossover_point) {
          child1_bombs.push(new Point(parent1.bombs[i].x, parent1.bombs[i].y));
          child2_bombs.push(new Point(parent2.bombs[i].x, parent2.bombs[i].y));
        } else {
          child1_bombs.push(new Point(parent2.bombs[i].x, parent2.bombs[i].y));
          child2_bombs.push(new Point(parent1.bombs[i].x, parent1.bombs[i].y));
        }
      }
    } else {
      child1_bombs = parent1.bombs.map(b => new Point(b.x, b.y));
      child2_bombs = parent2.bombs.map(b => new Point(b.x, b.y));
    }
    
    const child1 = new Chromosome(child1_bombs);
    const child2 = new Chromosome(child2_bombs);
    mutate(child1);
    mutate(child2);
    return [child1, child2];
  }

  function rouletteWheelSelection(total_fitness) {
    if (total_fitness <= 0) {
      return Math.floor(Math.random() * population.length);
    }
    let slice = Math.random() * total_fitness;
    let fitness_so_far = 0;
    for (let i = 0; i < population.length; i++) {
      fitness_so_far += population[i].fitness;
      if (fitness_so_far >= slice) return i;
    }
    return population.length - 1;
  }

  function evolveOnce() {
    const total_fitness = population.reduce((sum, chrom) => sum + chrom.fitness, 0);
    const new_population = [];
    
    for (let i = 0; i < POPULATION_SIZE; i += 2) {
      const p1_idx = rouletteWheelSelection(total_fitness);
      const p2_idx = rouletteWheelSelection(total_fitness);
      const [child1, child2] = crossover(population[p1_idx], population[p2_idx]);
      new_population.push(child1);
      if (new_population.length < POPULATION_SIZE) {
        new_population.push(child2);
      }
    }
    
    // Ensure we have exactly POPULATION_SIZE individuals
    while (new_population.length > POPULATION_SIZE) {
      new_population.pop();
    }
    
    population = new_population;
  }

  function findBestSolution() {
    if (!population.length) return null;
    let best = population[0];
    for (let i = 1; i < population.length; i++) {
      if (population[i].fitness > best.fitness) {
        best = population[i];
      }
    }
    return best;
  }

  function averageFitness() {
    return population.reduce((sum, plan) => sum + plan.fitness, 0) / population.length;
  }

  // --- Drawing Functions ---
  const darkMode = window.matchMedia?.('(prefers-color-scheme: dark)');
  darkMode?.addEventListener('change', () => draw());

  function colors() {
    return darkMode?.matches
      ? { ground: '#2f1c18', ant: '#f1d9c8', hit: '#6b4a40', bomb: '#ff6b52', blast: 'rgba(255, 107, 82, .16)', plan: '#6cc3d6', line: '#472d28' }
      : { ground: '#dcc5b4', ant: '#2a1512', hit: '#b99a89', bomb: '#d63a26', blast: 'rgba(214, 58, 38, .17)', plan: '#22697a', line: '#d6c3bd' };
  }

  function dot(x, y, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    const color = colors();
    ctx.fillStyle = color.ground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // The reach of the bombs, behind everything else
    const reach = (getBombRadius() / GRID_W) * canvas.width;
    for (const bomb of bestSolution.bombs) {
      dot(scaleX(bomb.x), scaleY(bomb.y), reach, color.blast);
      ctx.strokeStyle = color.bomb;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // One dot for every ten ants, in a spiral like the seeds of a sunflower. The ants that were hit are pale
    currentNests.forEach((nest, n) => {
      const ants = Math.round(nest.amount_of_ants / 10);
      const alive = Math.round(bestSolution.remaining[n] / 10);
      for (let i = 0; i < ants; i++) {
        const distance = 2.9 * Math.sqrt(i + 0.5);
        const angle = i * 2.39996;
        dot(scaleX(nest.x) + Math.cos(angle) * distance, scaleY(nest.y) + Math.sin(angle) * distance, 1.9, i < alive ? color.ant : color.hit);
      }
    });

    // The bombs of the whole generation
    ctx.globalAlpha = 0.6;
    for (const plan of population) for (const bomb of plan.bombs) dot(scaleX(bomb.x), scaleY(bomb.y), 3, color.plan);
    ctx.globalAlpha = 1;

    for (const bomb of bestSolution.bombs) dot(scaleX(bomb.x), scaleY(bomb.y), 8, color.bomb);

    drawChart(color);
    updateStatsOnPage();
  }

  // The scale ends at the first multiple of 20% above the best plan
  function drawChart(color) {
    const total = currentNests.reduce((sum, nest) => sum + nest.amount_of_ants, 0);
    const top = Math.min(1, Math.ceil((bestFitness / total) * 5 + 0.2) / 5);
    const left = 58, right = chart.width - 8, bottom = chart.height - 12, height = bottom - 18;
    const x = (i) => left + (i / MAX_GENERATIONS) * (right - left);
    const y = (ants) => bottom - (ants / total / top) * height;
    pen.clearRect(0, 0, chart.width, chart.height);
    pen.font = '20px Bricolage, sans-serif';
    pen.textAlign = 'right';
    pen.textBaseline = 'middle';
    pen.fillStyle = pen.strokeStyle = color.line;
    pen.lineWidth = 2;
    for (const part of [0, 0.5, 1]) {
      pen.beginPath();
      pen.moveTo(left, bottom - part * height);
      pen.lineTo(right, bottom - part * height);
      pen.stroke();
    }
    pen.fillStyle = color.ant;
    for (const part of [0, 0.5, 1]) pen.fillText(Math.round(part * top * 100) + '%', left - 8, bottom - part * height);
    [[1, color.plan], [0, color.bomb]].forEach(([which, line]) => {
      pen.strokeStyle = line;
      pen.lineWidth = 4;
      pen.beginPath();
      history.forEach((values, i) => (i ? pen.lineTo(x(i), y(values[which])) : pen.moveTo(x(i), y(values[which]))));
      pen.stroke();
    });
  }

  function updateStatsOnPage() {
    const totalAnts = currentNests.reduce((sum, nest) => sum + nest.amount_of_ants, 0);
    generationLabel.textContent = generation;
    bestFitnessLabel.textContent = Math.round(bestFitness).toLocaleString('en');
    totalAntsLabel.textContent = totalAnts.toLocaleString('en');
    
    const killRate = totalAnts > 0 ? ((bestFitness / totalAnts) * 100) : 0;
    killRateLabel.textContent = Math.round(killRate) + '%';
  }

  // --- Simulation Control ---
  function resetSimulation() {
    stopSimulation();
    generation = 0;
    startButton.textContent = 'Start';
    bestFitness = 0;
    bestSolution = null;
    initializePopulation();
    draw();
  }

  function stepGeneration() {
    // Find best in current population
    const currentBest = findBestSolution();
    if (currentBest && currentBest.fitness > bestFitness) {
      bestFitness = currentBest.fitness;
      bestSolution = new Chromosome(currentBest.bombs.map(b => new Point(b.x, b.y)));
    }

    // Evolve to next generation
    evolveOnce();
    generation++;

    // Check for new best after evolution
    const newBest = findBestSolution();
    if (newBest && newBest.fitness > bestFitness) {
      bestFitness = newBest.fitness;
      bestSolution = new Chromosome(newBest.bombs.map(b => new Point(b.x, b.y)));
    }

    history.push([bestFitness, averageFitness()]);
    draw();
  }

  function startSimulation() {
    if (running) return;
    if (generation >= MAX_GENERATIONS) resetSimulation();
    running = true;
    startButton.textContent = 'Pause';
    
    function loop() {
      if (!running) return;
      stepGeneration();
      if (generation >= MAX_GENERATIONS) {
        stopSimulation();
        startButton.textContent = 'Run again';
      } else {
        simTimer = setTimeout(loop, 90);
      }
    }
    loop();
  }

  function stopSimulation() {
    running = false;
    startButton.textContent = 'Go on';
    if (simTimer) {
      clearTimeout(simTimer);
      simTimer = null;
    }
  }

  function toggleSimulation() {
    if (running) stopSimulation();
    else startSimulation();
  }

  function oneGeneration() {
    if (running) stopSimulation();
    if (generation < MAX_GENERATIONS) stepGeneration();
    startButton.textContent = generation < MAX_GENERATIONS ? 'Go on' : 'Run again';
  }

  // A run with some settings changed, and the others as in the beginning
  function tryOut(values) {
    setSliders(values);
    resetSimulation();
    canvas.scrollIntoView({ block: 'center' });
    startSimulation();
  }

  // --- UI Update Functions ---
  function showValue(id, value) {
    document.getElementById(id + 'Value').textContent = value + (id === 'mutation' || id === 'crossover' ? '%' : '');
  }

  // Mutation and crossover count from the next generation on. Anything else needs a new run
  function updateValue(id, value) {
    showValue(id, value);
    if (id === 'mutation' || id === 'crossover') return;
    const wasRunning = running;
    resetSimulation();
    if (wasRunning) startSimulation();
  }

  // --- Global Function Bindings ---
  Object.assign(window, { startSimulation, stopSimulation, resetSimulation, toggleSimulation, oneGeneration, tryOut, updateValue });

  setSliders({});
  resetSimulation();

});