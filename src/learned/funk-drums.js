/*
 * How human drummers play funk, soul and breakbeats. Written by tools/learn/drum-grooves.js: do not edit by hand.
 * Learned from the Groove MIDI Dataset by Google LLC (Gillick et al., 2019), CC BY 4.0:
 * https://magenta.tensorflow.org/datasets/groove
 *
 * Lists of 16 go by the 16ths of a bar. rates: how often a voice hits there. hold: the chance that a step does what the
 * groove does instead of being played anew. velocities and spreads: the usual velocity, and how far from it the velocity of
 * a bar may be, as a share of it.
 */

export const FUNK_DRUMS = {
  'rates': {
    'kick': [
      0.846, 0.024, 0.306, 0.331, 0.202, 0.193, 0.113, 0.285, 0.468, 0.091, 0.472, 0.237, 0.189, 0.113, 0.154, 0.093
    ],
    'snare': [
      0.081, 0.049, 0.095, 0.093, 0.664, 0.084, 0.148, 0.088, 0.075, 0.164, 0.115, 0.114, 0.591, 0.145, 0.231, 0.087
    ],
    'ghost': [
      0.161, 0.331, 0.144, 0.066, 0.166, 0.248, 0.184, 0.487, 0.188, 0.429, 0.131, 0.161, 0.141, 0.217, 0.163, 0.427
    ],
    'hat': [
      0.643, 0.203, 0.585, 0.258, 0.652, 0.184, 0.722, 0.361, 0.719, 0.204, 0.509, 0.209, 0.513, 0.151, 0.508, 0.203
    ],
    'openHat': [
      0.065, 0.003, 0.14, 0.029, 0.042, 0.017, 0.048, 0.022, 0.034, 0.007, 0.243, 0.034, 0.119, 0.02, 0.15, 0.035
    ]
  },
  'hold': { 'kick': 0.851, 'snare': 0.843, 'ghost': 0.748, 'hat': 0.828, 'openHat': 0.702 },
  'velocities': {
    'kick': [1, 0.568, 0.791, 0.68, 0.767, 0.818, 0.762, 0.699, 0.834, 0.731, 0.907, 0.691, 0.988, 0.729, 0.674, 0.487],
    'snare': [
      0.87, 0.829, 0.893, 0.886, 0.884, 0.854, 0.901, 0.837, 0.917, 0.861, 0.91, 0.874, 0.896, 0.879, 0.902, 0.834
    ],
    'ghost': [
      0.232, 0.275, 0.233, 0.313, 0.394, 0.282, 0.294, 0.311, 0.284, 0.301, 0.257, 0.309, 0.357, 0.317, 0.301, 0.317
    ],
    'hat': [0.832, 0.533, 0.723, 0.546, 1, 0.505, 0.703, 0.525, 0.728, 0.639, 0.802, 0.482, 0.938, 0.531, 0.789, 0.489],
    'openHat': [
      0.867, 0.489, 0.935, 0.57, 0.944, 0.815, 0.912, 0.696, 0.949, 0.653, 0.966, 0.744, 0.917, 0.781, 1, 0.768
    ]
  },
  'spreads': { 'kick': 0.308, 'snare': 0.154, 'ghost': 0.539, 'hat': 0.504, 'openHat': 0.22 }
};
