type Pen = CanvasRenderingContext2D;

export function line(
  c: Pen,
  x: number,
  y: number,
  u: number,
  v: number,
  width = 0.011,
  color = '#27323d88',
) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}

export function joint(c: Pen, x: number, y: number, u: number, v: number, width = 0.012) {
  line(c, x, y, u, v, width, '#3038457f');
  line(c, x + 0.013, y + 0.013, u + 0.013, v + 0.013, width * 0.78, '#e1e2e762');
  c.setLineDash([0.017, 0.068]);
  line(c, x + 0.036, y + 0.036, u + 0.036, v + 0.036, 0.018, '#1926308a');
  c.setLineDash([]);
}

export function hatch(c: Pen, x: number, y: number, w: number, h: number, r = 0.068) {
  c.beginPath();
  c.roundRect(x - w / 2, y - h / 2, w, h, r);
  c.fillStyle = '#d5d7d620';
  c.fill();
  c.strokeStyle = '#2a3036ab';
  c.lineWidth = 0.019;
  c.stroke();
  c.beginPath();
  c.roundRect(x - w / 2 + 0.037, y - h / 2 + 0.04, w - 0.074, h - 0.08, r * 0.8);
  c.lineWidth = 0.012;
  c.strokeStyle = '#e6edf18f';
  c.stroke();
}

export function stains(c: Pen, seed: number, w: number, h: number, count: number) {
  const next = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const x = next() * w,
      y = (next() - 0.5) * h;
    const r = 0.04 + 0.34 * next(),
      extent = r * (0.52 + next() * 5.5);
    c.save();
    c.translate(x, y);
    c.scale(extent, r);
    const stain = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    stain.addColorStop(0, next() > 0.39 ? '#392f2610' : '#e9e3d613');
    stain.addColorStop(1, '#68625d00');
    c.fillStyle = stain;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
}
