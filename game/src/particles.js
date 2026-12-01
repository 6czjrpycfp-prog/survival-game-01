// EMBERWOOD — particles.js
// Sparks, embers, leaves, snow, damage numbers: the feedback that makes a hit
// or a pickup read instantly.

/** Spawn a burst of particles at (x, y). */
export function burst(list, x, y, opts = {}) {
  const n = opts.n ?? 10;
  const colors = opts.colors ?? ['#ffd34d', '#ff8a2a', '#e2481f'];
  const speed = opts.speed ?? 120;
  const size = opts.size ?? 3;
  const life = opts.life ?? 0.6;
  const up = opts.up ?? 0;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    list.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - up,
      life: life * (0.6 + Math.random() * 0.6),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.8),
      color: colors[Math.floor(Math.random() * colors.length)],
      grav: opts.grav ?? 220,
      kind: opts.kind ?? 'spark',
    });
  }
}

/** A floating text label (damage, "+3 Wood", ...). */
export function floater(list, x, y, text, color = '#f2e6c8') {
  list.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

/** Advance particles and floaters; drop the dead ones. */
export function updateParticles(list, floaters, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
}
