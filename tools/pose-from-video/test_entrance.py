import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from entrance import middle, smooth


def flown(late=0.0, pace=1.0, start=0.0, wrong=()):
    """A run at 12.5 frames a second: 26 points on a bent way, one of them swinging. `wrong`: frames where that point is misread."""
    frames = []
    for k in range(60):
        s = (0.08 * k - 1.5 - late) / pace
        points = [[2 * s + 0.01 * i, np.sin(2 * s) + 0.05 * i, 0.0, 0.9] for i in range(26)]
        points[9][2] = float(np.sin(5 * s))
        if k in wrong:
            points[9] = [9.0, 9.0, 9.0, 0.9]
        frames.append({'t': start + 0.08 * k, 'points': points})
    return frames, {'t0': start + 1.5, 'from': start + 0.9, 'to': start + 3.0}


class MiddleTest(unittest.TestCase):
    def test_runs_that_start_late_and_go_faster_lie_over_one_another(self):
        runs = [flown(), flown(0.1, 1.05, 10), flown(-0.1, 0.95, 20, wrong=range(20, 30)), flown(0.04, 1.0, 30)]
        grid, body, kept = middle([r for _, r in runs], [f for frames, _ in runs for f in frames])
        self.assertTrue(all(k['off'] < 0.03 and not k['left_out'] for k in kept), kept)
        self.assertLess(np.abs(smooth(body)[:, 9]).max(), 5)  # the misread hand was outvoted

    def test_another_way_in_is_left_out(self):
        runs = [flown(), flown(0.05, 1.0, 10), flown(0, 1.0, 20)]
        for f in runs[2][0]:
            f['points'] = [[p[0], p[1], p[2] + 1.0, p[3]] for p in f['points']]
        kept = middle([r for _, r in runs], [f for frames, _ in runs for f in frames])[2]
        self.assertEqual([k['left_out'] for k in kept], [False, False, True])


if __name__ == '__main__':
    unittest.main()
