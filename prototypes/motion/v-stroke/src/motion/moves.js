// One function per state. This one only stands in, to test the cost and the plumbing: the pieces go outwards and turn a little, the lowest first.
export const moves = {
  boutique: ({ i, x, y, round }, k) => { const q = Math.max(0, k) ** (1 + 1.2 * (1 - Math.abs(round) / Math.PI)); return [0.17 * x * q, 0.17 * y * q, 0.16 * Math.sin(i * 12.9898) * q]; },
};
