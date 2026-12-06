// Canvas particles for hits: sparks, twinkling stars, shock rings and falling confetti.
// The loop only runs while particles are alive.
export const GOLDS = ['#fff3a8', '#ffd54a', '#ffb21c', '#ffffff'];
export const RAINBOW = ['#ff4d6d', '#ffb21c', '#fff35c', '#3ee07c', '#3ec7ff', '#8a6bff', '#ff6bd6'];

export function createFx(canvas) {
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parts = [];
  let width = 0, height = 0, frame = 0, previous = 0;
  const any = list => list[Math.floor(Math.random() * list.length)];

  function resize() {
    const box = canvas.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
    width = box.width; height = box.height;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  function drawStar(p, size) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? size * .25 : size; const a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function step(now) {
    const dt = Math.min(.033, (now - previous) / 1000 || .016); previous = now;
    ctx.clearRect(0, 0, width, height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += dt;
      if (p.age >= p.life) { parts.splice(i, 1); continue; }
      const k = p.age / p.life;
      if (p.type === 'ring') {
        const eased = 1 - (1 - k) ** 3;
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * .85;
        ctx.strokeStyle = p.color; ctx.lineWidth = 1 + p.weight * (1 - k);
        ctx.beginPath(); ctx.arc(p.x, p.y, 6 + (p.radius - 6) * eased, 0, Math.PI * 2); ctx.stroke();
        continue;
      }
      p.vy += p.gravity * dt; p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.spin += p.turn * dt;
      ctx.fillStyle = p.color;
      if (p.type === 'spark') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k * k;
        const r = p.size * (1 - k * .5);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha *= .25; ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'star') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.sin(Math.min(1, k * 1.15) * Math.PI);
        drawStar(p, p.size);
      } else {
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = k > .82 ? (1 - k) * 5.5 : 1;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin); ctx.scale(1, Math.cos(p.age * p.flip));
        ctx.fillRect(-p.size, -p.size * .5, p.size * 2, p.size); ctx.restore();
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    frame = parts.length ? requestAnimationFrame(step) : 0;
  }
  const run = () => { if (!frame) { previous = performance.now(); frame = requestAnimationFrame(step); } };

  resize();
  addEventListener('resize', resize);
  return {
    resize,
    burst(x, y, { count = 24, colors = ['#fff'], speed = 420, life = .8, size = 3, gravity = 680, type = 'spark' } = {}) {
      if (calm) count = Math.ceil(count / 4);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2, v = speed * (.3 + Math.random() * .8);
        parts.push({ type, x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * .15, gravity, drag: .984,
          size: size * (.6 + Math.random() * .9), color: any(colors), age: 0, life: life * (.6 + Math.random() * .7),
          spin: Math.random() * 6, turn: (Math.random() - .5) * 10, flip: 6 + Math.random() * 10 });
      }
      run();
    },
    ring(x, y, color = '#fff', radius = 160, weight = 10) { parts.push({ type: 'ring', x, y, color, radius, weight, age: 0, life: .55 }); run(); },
    rain(colors, count = 90, type = 'confetti') {
      if (calm) count = Math.ceil(count / 4);
      for (let i = 0; i < count; i++) parts.push({ type, x: Math.random() * width, y: -20 - Math.random() * height * .5,
        vx: (Math.random() - .5) * 120, vy: 180 + Math.random() * 260, gravity: 240, drag: .995, size: type === 'star' ? 5 + Math.random() * 6 : 3 + Math.random() * 4,
        color: any(colors), age: 0, life: 2.2 + Math.random() * 1.4, spin: Math.random() * 6, turn: (Math.random() - .5) * 9, flip: 5 + Math.random() * 9 });
      run();
    },
    clear() { parts.length = 0; },
  };
}
