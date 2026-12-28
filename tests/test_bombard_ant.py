"""Tests for bombard-ant.py. Run with: python -m unittest discover tests"""
import contextlib
import importlib.util
import io
import pathlib
import random
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parent.parent / "bombard-ant.py"


def load():
    """The script runs the whole simulation when it is loaded; keep what it prints."""
    random.seed(1)
    spec = importlib.util.spec_from_file_location("bombard_ant", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    printed = io.StringIO()
    with contextlib.redirect_stdout(printed):
        spec.loader.exec_module(module)
    return module, printed.getvalue()


ant, output = load()


class Simulation(unittest.TestCase):
    def test_runs_to_the_end(self):
        self.assertIn(f"Generation: {ant.MAX_GENERATIONS - 1},", output)
        self.assertIn("Bomb 3:", output)

    def test_records_every_generation(self):
        self.assertEqual(len(ant.best_fitness_list), ant.MAX_GENERATIONS)
        self.assertGreater(max(ant.best_fitness_list), 0)

    def test_population_keeps_its_size(self):
        self.assertEqual(len(ant.population), ant.POPULATION_SIZE)


class Fitness(unittest.TestCase):
    def bombs(self, *places):
        return ant.Chromosome([ant.Point(x, y, 0) for x, y in places])

    def test_far_away_bombs_kill_nothing(self):
        self.assertEqual(self.bombs((50, 100), (50, 100), (50, 100)).fitness, 0)

    def test_never_kills_more_ants_than_there_are(self):
        nest = ant.nests[0]
        near = (nest.x + 1, nest.y)
        self.assertLessEqual(self.bombs(near, near, near).fitness, sum(n.amount_of_ants for n in ant.nests))

    def test_the_same_nest_is_not_counted_twice(self):
        nest = ant.nests[3]  # no other nest within reach
        near = (nest.x + 5, nest.y)
        self.assertLessEqual(self.bombs(near, near, near).fitness, nest.amount_of_ants)

    def test_a_direct_hit_kills_the_whole_nest(self):
        nest = ant.nests[3]
        self.assertEqual(self.bombs((nest.x, nest.y), (50, 100), (50, 100)).fitness, nest.amount_of_ants)

    def test_nearer_bombs_kill_more(self):
        nest = ant.nests[3]
        kills = [self.bombs((nest.x - d, nest.y), (50, 100), (50, 100)).fitness for d in (7, 8, 9, 10)]
        self.assertEqual(kills, sorted(kills, reverse=True))
        self.assertLess(kills[3], kills[0])
        self.assertGreater(kills[3], 0)


class Evolution(unittest.TestCase):
    def test_roulette_gives_a_valid_index(self):
        total = sum(c.fitness for c in ant.population)
        for _ in range(200):
            self.assertIn(ant.rouletteWheelSelection(ant.population, total), range(ant.POPULATION_SIZE))

    def test_children_have_three_bombs(self):
        for child in ant.crossover(ant.population[0], ant.population[1]):
            self.assertEqual(len(child.bombs), 3)

    def test_children_do_not_change_their_parents(self):
        parents = [ant.Chromosome([ant.Point(-1, -1, 0) for _ in range(3)]) for _ in range(2)]
        rates = ant.CROSSOVER_RATE, ant.MUTATION_RATE
        ant.CROSSOVER_RATE = ant.MUTATION_RATE = 1.1
        try:
            ant.crossover(*parents)
        finally:
            ant.CROSSOVER_RATE, ant.MUTATION_RATE = rates
        self.assertEqual({(b.x, b.y) for p in parents for b in p.bombs}, {(-1, -1)})


if __name__ == "__main__":
    unittest.main()
