import { NYC_BOUNDS, pointInPolygons, project, unproject } from './geo.js';

export const HVI_COLORS = {
  1: '#2fb9a3',
  2: '#e2c35a',
  3: '#f08a3a',
  4: '#e24b2e',
  5: '#c21655',
};

export const HVI_LABELS = {
  1: 'Lowest risk',
  2: 'Lower risk',
  3: 'Medium risk',
  4: 'High risk',
  5: 'Highest risk',
};

export function hviColor(hvi, alpha = 1) {
  const hex = HVI_COLORS[hvi] || '#3a2a28';
  if (alpha >= 1) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function pathPolygons(ctx, polygons, width, height) {
  ctx.beginPath();
  for (const rings of polygons || []) {
    for (const ring of rings) {
      if (!ring.length) continue;
      const [x0, y0] = project(ring[0][0], ring[0][1], width, height);
      ctx.moveTo(x0, y0);
      for (let i = 1; i < ring.length; i += 1) {
        const [x, y] = project(ring[i][0], ring[i][1], width, height);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
  }
}

export function hitNta(ntas, x, y, width, height) {
  const { lon, lat } = unproject(x, y, width, height);
  for (let i = ntas.length - 1; i >= 0; i -= 1) {
    const nta = ntas[i];
    if (pointInPolygons(lon, lat, nta.polygons)) return nta;
  }
  return null;
}

export function createMap(canvas, { ntas, onHover, onSelect }) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let hoverId = null;
  let selectedId = null;
  let pulse = 0;
  let origin = null;
  let reduced = false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const glow = 0.5 + 0.5 * Math.sin(pulse);

    for (const nta of ntas) {
      const selected = nta.id === selectedId;
      const hover = nta.id === hoverId;
      pathPolygons(ctx, nta.polygons, width, height);
      if (nta.hvi == null) {
        ctx.fillStyle = 'rgba(46, 62, 48, 0.55)';
      } else {
        const alpha = selected ? 0.95 : hover ? 0.88 : 0.72;
        ctx.fillStyle = hviColor(nta.hvi, alpha);
      }
      ctx.fill();
      ctx.lineWidth = selected ? 2.4 : hover ? 1.4 : 0.45;
      ctx.strokeStyle = selected
        ? `rgba(255,245,230,${0.75 + 0.25 * glow})`
        : hover
          ? 'rgba(255,236,214,0.8)'
          : 'rgba(20,8,6,0.45)';
      ctx.stroke();
    }

    if (origin) {
      const [x, y] = project(origin.lon, origin.lat, width, height);
      ctx.beginPath();
      ctx.arc(x, y, 7 + glow * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(122, 212, 255, 0.2)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#7ad4ff';
      ctx.strokeStyle = '#fff8f0';
      ctx.lineWidth = 1.8;
      ctx.fill();
      ctx.stroke();
    }
  }

  let raf = 0;
  function tick() {
    if (!reduced) pulse += 0.05;
    draw();
    raf = requestAnimationFrame(tick);
  }

  function eventXY(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  canvas.addEventListener('pointermove', (event) => {
    const { x, y } = eventXY(event);
    const nta = hitNta(ntas, x, y, width, height);
    const id = nta?.id || null;
    if (id !== hoverId) {
      hoverId = id;
      onHover?.(nta, event);
    } else if (nta) {
      onHover?.(nta, event);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    hoverId = null;
    onHover?.(null);
  });

  canvas.addEventListener('click', (event) => {
    const { x, y } = eventXY(event);
    const nta = hitNta(ntas, x, y, width, height);
    if (nta && nta.hvi != null) onSelect?.(nta);
  });

  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion = () => {
    reduced = media.matches;
  };
  syncMotion();
  media.addEventListener?.('change', syncMotion);

  window.addEventListener('resize', resize);
  resize();
  raf = requestAnimationFrame(tick);

  return {
    resize,
    setSelected(id) {
      selectedId = id;
    },
    setOrigin(point) {
      origin = point;
    },
    setPlaces(_dots) {},
    stop() {
      cancelAnimationFrame(raf);
    },
  };
}

export { NYC_BOUNDS };
