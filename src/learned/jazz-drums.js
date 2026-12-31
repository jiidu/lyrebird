/*
 * What a jazz drummer plays on each beat, as learned by tools/learn/jazz-drums.js. Do not edit by hand.
 * beats: for each beat of the bar, by what the part did on the beat before it, the likelihood of a hit on the beat, on the
 * triplet after it (mid), on its swung second eighth (off), and of their combinations; 'any' is for the rest. accents: the strength of a place on
 * each beat next to the average of the part. strengths: how much single hits differ from that, any of them as likely.
 * timing: where a place falls, as a share of the beat, and how much single hits differ from that.
 * Learned from the Groove MIDI Dataset by Google LLC, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/):
 * Jon Gillick, Adam Roberts, Jesse Engel, Douglas Eck and David Bamman, "Learning to Groove with Inverse Sequence
 * Transformations", ICML 2019. The recordings were turned into the averages below.
 */

// prettier-ignore
export const JAZZ_DRUMMING = {
  ride: {
    beats: [
      {"none":{"none":23,"on":25,"mid":1,"on+mid":6,"on+off":35,"on+mid+off":9},"on":{"none":21,"on":58,"off":3,"on+off":15,"on+mid+off":2},"off":{"none":50,"on":36,"off":4,"on+off":9},"on+off":{"none":6,"on":81,"mid":1,"on+off":10,"on+mid+off":2},"any":{"none":13,"on":63,"mid":1,"off":1,"on+mid":2,"on+off":16,"on+mid+off":4}},
      {"none":{"none":17,"on":44,"off":2,"on+off":37},"on":{"none":3,"on":26,"off":1,"on+mid":1,"on+off":69},"off":{"none":15,"on":46,"off":4,"on+off":4,"mid+off":32},"on+off":{"none":3,"on":32,"mid":1,"off":3,"on+off":50,"on+mid+off":11},"any":{"none":5,"on":28,"mid":1,"off":2,"on+mid":1,"on+off":59,"mid+off":2,"on+mid+off":3}},
      {"none":{"none":72,"on":27,"off":1},"on":{"none":12,"on":71,"off":2,"on+off":14},"off":{"none":24,"on":69,"off":7},"on+off":{"none":5,"on":80,"off":3,"on+off":10,"on+mid+off":2},"any":{"none":12,"on":69,"off":3,"on+mid":1,"on+off":11,"mid+off":1,"on+mid+off":2}},
      {"none":{"none":43,"on":25,"off":11,"on+off":21},"on":{"none":10,"on":19,"off":1,"on+off":68},"off":{"none":41,"on":37,"mid":2,"off":2,"on+off":18},"on+off":{"none":12,"on":25,"off":5,"on+off":47,"on+mid+off":12},"any":{"none":15,"on":20,"off":3,"on+mid":1,"on+off":57,"on+mid+off":3}}
    ],
    accents: {"on":[0.993,1.176,0.968,1.191],"mid":[0.827,1.053,0.813,0.885],"off":[0.894,0.873,0.918,0.816]},
    strengths: [0.692,0.867,0.974,1.113,1.345],
    timing: {"on":{"at":0,"loose":[-0.054,-0.02,0.001,0.021,0.052]},"mid":{"at":0.333,"loose":[-0.11,-0.057,0,0.046,0.101]},"off":{"at":0.686,"loose":[-0.073,-0.029,-0.002,0.021,0.068]}}
  },
  hatFoot: {
    beats: [
      {"none":{"none":57,"on":12,"mid":3,"off":29},"on":{"none":87,"on":5,"mid":2,"off":7},"mid":{"none":46,"off":54},"off":{"none":41,"on":7,"mid":7,"off":45},"on+mid":{"none":40,"on":40,"mid":20},"on+off":{"none":82,"mid":6,"off":12},"any":{"none":76,"on":7,"mid":2,"off":15}},
      {"none":{"none":10,"on":87,"off":2},"on":{"none":26,"on":63,"mid":2,"off":8},"mid":{"none":85,"on":11,"mid":4},"off":{"none":92,"mid":1,"off":7},"on+mid":{"mid":67,"off":33},"any":{"none":25,"on":71,"mid":1,"off":4}},
      {"none":{"none":51,"on":8,"mid":3,"off":37},"on":{"none":81,"on":8,"mid":1,"off":10},"off":{"none":38,"mid":2,"off":60},"on+mid":{"none":37,"on":37,"mid":13,"off":13},"on+off":{"none":65,"mid":10,"off":26},"any":{"none":71,"on":8,"mid":2,"off":19}},
      {"none":{"none":14,"on":85,"off":1},"on":{"none":20,"on":79,"mid":1,"off":1},"mid":{"none":84,"on":12,"mid":4},"off":{"none":89,"mid":5,"off":6},"on+mid":{"on":33,"mid":67},"any":{"none":30,"on":67,"mid":1,"off":2}}
    ],
    accents: {"on":[0.632,1.057,0.603,1.049],"mid":[1.079,0.992,1.012,0.704],"off":[1.045,0.901,1.026,0.819]},
    strengths: [0.576,0.94,1.041,1.172,1.502],
    timing: {"on":{"at":-0.043,"loose":[-0.055,-0.024,-0.005,0.017,0.052]},"mid":{"at":0.414,"loose":[-0.111,-0.003,0.02,0.043,0.101]},"off":{"at":0.715,"loose":[-0.096,-0.046,-0.009,0.055,0.129]}}
  },
  snare: {
    beats: [
      {"none":{"none":80,"on":2,"mid":2,"off":13,"on+off":1,"mid+off":3},"on":{"none":47,"on":4,"mid":9,"off":32,"on+off":5,"mid+off":3,"on+mid+off":1},"mid":{"none":46,"on":2,"mid":16,"off":15,"on+mid":1,"on+off":8,"mid+off":11},"off":{"none":35,"on":14,"mid":6,"off":33,"on+mid":1,"on+off":3,"mid+off":7,"on+mid+off":1},"on+mid":{"none":33,"mid":5,"off":12,"on+mid":12,"on+off":15,"mid+off":17,"on+mid+off":5},"on+off":{"none":28,"on":9,"mid":31,"off":27,"mid+off":5},"mid+off":{"none":9,"on":2,"mid":38,"off":19,"mid+off":31},"on+mid+off":{"none":20,"on":5,"mid":10,"off":61,"mid+off":5},"any":{"none":62,"on":4,"mid":7,"off":19,"on+off":2,"mid+off":5}},
      {"none":{"none":72,"on":7,"mid":3,"off":15,"on+off":2},"on":{"none":57,"on":8,"mid":5,"off":17,"on+mid":4,"on+off":10},"mid":{"none":27,"on":24,"mid":26,"off":11,"on+mid":5,"on+off":5,"mid+off":2,"on+mid+off":1},"off":{"none":30,"on":23,"mid":11,"off":22,"on+off":11,"mid+off":3},"on+off":{"none":9,"on":15,"mid":34,"off":12,"on+off":29},"mid+off":{"none":11,"on":9,"mid":49,"off":13,"on+mid":2,"on+off":2,"mid+off":13,"on+mid+off":1},"any":{"none":56,"on":11,"mid":9,"off":16,"on+mid":1,"on+off":5,"mid+off":1}},
      {"none":{"none":76,"on":2,"mid":6,"off":13,"on+mid":1,"on+off":1,"mid+off":2},"on":{"none":65,"on":4,"mid":1,"off":17,"on+mid":4,"on+off":4,"mid+off":4},"mid":{"none":25,"on":4,"mid":41,"off":7,"on+mid":9,"on+off":10,"mid+off":3,"on+mid+off":1},"off":{"none":38,"on":17,"mid":11,"off":19,"on+off":8,"mid+off":6,"on+mid+off":1},"on+mid":{"none":39,"mid":17,"off":17,"on+mid":28},"on+off":{"none":16,"mid":29,"off":25,"on+off":19,"mid+off":10},"mid+off":{"none":7,"mid":4,"off":70,"on+mid":7,"mid+off":7,"on+mid+off":4},"any":{"none":59,"on":5,"mid":11,"off":15,"on+mid":2,"on+off":4,"mid+off":3}},
      {"none":{"none":81,"on":1,"mid":1,"off":13,"on+off":2,"mid+off":1,"on+mid+off":1},"on":{"none":38,"on":18,"mid":1,"off":25,"on+mid":6,"on+off":11},"mid":{"none":37,"on":10,"mid":11,"off":11,"on+mid":5,"on+off":21,"mid+off":4,"on+mid+off":3},"off":{"none":42,"on":16,"mid":4,"off":23,"on+mid":1,"on+off":10,"mid+off":3,"on+mid+off":1},"on+mid":{"none":35,"on":7,"mid":10,"off":10,"on+mid":29,"on+off":5,"mid+off":2,"on+mid+off":2},"on+off":{"none":11,"mid":11,"off":54,"on+mid":11,"on+off":12,"on+mid+off":1},"mid+off":{"none":10,"on":2,"mid":55,"off":7,"on+off":3,"mid+off":24},"any":{"none":62,"on":6,"mid":5,"off":16,"on+mid":2,"on+off":6,"mid+off":2,"on+mid+off":1}}
    ],
    accents: {"on":[0.898,0.991,1.012,1.116],"mid":[0.769,0.823,1.056,0.977],"off":[0.949,1.16,1.112,0.999]},
    strengths: [0.376,0.695,0.893,1.148,1.86],
    timing: {"on":{"at":-0.019,"loose":[-0.069,-0.034,-0.004,0.023,0.078]},"mid":{"at":0.351,"loose":[-0.086,-0.042,-0.011,0.028,0.106]},"off":{"at":0.671,"loose":[-0.077,-0.036,-0.005,0.027,0.085]}}
  },
  kick: {
    beats: [
      {"none":{"none":79,"on":19,"off":2},"on":{"none":35,"on":60,"mid":1,"off":4},"mid":{"none":37,"on":57,"off":6},"off":{"none":54,"on":33,"mid":2,"off":11},"on+off":{"none":87,"off":12},"any":{"none":71,"on":24,"mid":1,"off":4}},
      {"none":{"none":88,"on":3,"off":8},"on":{"none":60,"on":26,"mid":3,"off":11},"off":{"none":35,"on":12,"mid":9,"off":43},"any":{"none":79,"on":9,"mid":1,"off":10}},
      {"none":{"none":94,"on":3,"off":3},"on":{"none":33,"on":66,"mid":1},"mid":{"none":95,"mid":5},"off":{"none":42,"on":2,"mid":2,"off":54},"on+off":{"none":38,"mid":13,"off":50},"any":{"none":83,"on":9,"off":8}},
      {"none":{"none":87,"on":3,"mid":1,"off":9},"on":{"none":45,"on":52,"mid":1,"off":3},"off":{"none":33,"on":24,"mid":5,"off":38},"any":{"none":79,"on":9,"mid":1,"off":11}}
    ],
    accents: {"on":[1.064,1.01,0.77,0.981],"mid":[0.562,1.126,0.944,0.992],"off":[0.954,1.077,0.688,1.065]},
    strengths: [0.729,0.896,1.008,1.15,1.426],
    timing: {"on":{"at":-0.013,"loose":[-0.058,-0.026,-0.004,0.019,0.053]},"mid":{"at":0.364,"loose":[-0.132,-0.042,0.001,0.048,0.104]},"off":{"at":0.687,"loose":[-0.063,-0.034,-0.004,0.021,0.065]}}
  }
};
