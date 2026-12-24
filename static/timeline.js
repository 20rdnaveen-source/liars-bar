/* Timing of the "Liar!" reveal, in seconds from the moment someone calls. Shared by the 3D scene, the sound and the overlay. */
window.RevealTL = function (n) {
  n = Math.max(1, n | 0);
  const flipStart = 1.6, gap = 1.7, dur = 1.3, flipsEnd = flipStart + (n - 1) * gap + dur;
  const verdict = flipsEnd + .5, gun = verdict + 2.4, spin = gun + 1.0, fire = gun + 4.5, end = fire + 3.6;
  return {flipStart, gap, dur, verdict, gun, spin, fire, end};
};
