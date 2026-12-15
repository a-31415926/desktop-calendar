import { motionLevels, type Sky } from '../../weather/sky.ts';
import type { Motion } from '../../hooks/calender/appearance.ts';

type Color = number[];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const tone = (a: Color, b: Color, k: number) => a.map((c, i) => Math.round(mix(c, b[i], clamp(k))));
const rgb = (c: Color, a = 1) => 'rgba(' + c.join(',') + ',' + clamp(a) + ')';

// Positions and phases are shared across all dates. Changing the forecast
// controls density and velocity without re-seeding the rain or rewinding time.
let seed = 41;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const drops = Array.from({ length: 156 }, () => ({
  x: random(),
  y: random(),
  v: 0.68 + random() * 0.7,
  z: random(),
}));
const buildings = Array.from({ length: 3 }, (_, layer) =>
  Array.from({ length: 44 }, (_, i) => ({
    x: i * 8.6 + random() * 3,
    w: 6 + random() * 11,
    h: 6 + random() * (16 + layer * 7),
    light: random(),
  })),
);
// Broad, rounded silhouettes with a sunlit rim. Wrap only outside the canvas.
function cloudBank(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number,
  top: Color, base: Color, alpha: number) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  const g = ctx.createLinearGradient(0,-26,0,9);
  g.addColorStop(0,rgb(top,alpha));
  g.addColorStop(1,rgb(base,alpha));
  ctx.fillStyle=g;
  ctx.beginPath();
  ctx.moveTo(-39,8);
  ctx.bezierCurveTo(-60,7,-54,-13,-34,-11);
  ctx.bezierCurveTo(-31,-23,-19,-22,-13,-19);
  ctx.bezierCurveTo(-4,-37,23,-28,23,-13);
  ctx.bezierCurveTo(36,-19,42,-10,43,-5);
  ctx.bezierCurveTo(56,-4,55,8,42,8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function cityRenderer(ctx: CanvasRenderingContext2D) {
  const W = 372,
    H = 240,
    shore = 186;
  let elapsed = 0,
    fall = 0,
    drift = 0,
    stormTime = 0;

  function glow(x: number, y: number, rx: number, ry: number, c: Color, alpha: number) {
    if (alpha < 0.003) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgb(c, alpha));
    g.addColorStop(0.48, rgb(c, alpha * 0.66));
    g.addColorStop(1, rgb(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function poly(points: number[][]) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }
  function disk(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function skyline(s: Sky, ink: Color, light: Color, night: number) {
    buildings.forEach((towers, layer) => {
      const y = shore - 10 + layer * 5;
      const base = rgb(ink, (0.14 + 0.11 * layer) * (1 - s.fog * 0.76));
      towers.forEach(({ x, h, w, light: l }) => {
        const tall = h * (0.5 + 0.55 * Math.exp(-Math.pow((x - 207) / 115, 2)));
        ctx.fillStyle = base;
        ctx.fillRect(x, y - tall, w, tall);
        if (l > 0.52) ctx.fillRect(x + 2, y - tall - 3, w * 0.46, 3);
        if (night > 0.1 && l > 0.36) {
          ctx.fillStyle = rgb([255, 216, 142], night * (0.32 + l * 0.58) * (1 - s.fog * 0.62));
          for (let i = 4; i < tall; i += 6) ctx.fillRect(x + 1.2 + (i % 4), y - i, 1.9, 1.1);
        }
      });
      if (layer === 1 && s.shanghai > 0.01) {
        ctx.save();
        ctx.globalAlpha *= s.shanghai * (1 - s.fog * 0.55);
        ctx.translate(198, y);
        ctx.fillStyle = rgb(ink, 0.8);
        poly([
          [-4, 0],
          [-1.8, -40],
          [0, -71],
          [1.7, -40],
          [4, 0],
        ]);
        poly([
          [-12, 0],
          [-3, -24],
          [4, -24],
          [-8, 0],
        ]);
        poly([
          [12, 0],
          [3, -24],
          [-4, -24],
          [8, 0],
        ]);
        disk(0, -22, 7.4, rgb(ink, 0.84));
        disk(0, -43, 4.4, rgb(ink, 0.82));
        disk(0, -55, 2, rgb(ink, 0.75));
        disk(0, -69, 1.3, rgb([255, 161, 108], night * 0.95));
        ctx.fillStyle = rgb(light, 0.38);
        ctx.fillRect(-6, -23, 12, 1);
        ctx.fillStyle = rgb(ink, 0.7);
        poly([
          [26, 0],
          [28, -58],
          [37, -63],
          [42, -55],
          [39, 0],
        ]);
        ctx.fillStyle = rgb(light, 0.39);
        poly([
          [28, -58],
          [37, -62],
          [32, 0],
        ]);
        ctx.fillStyle = rgb(ink, 0.75);
        ctx.fillRect(46, -48, 12, 48);
        ctx.fillStyle = rgb(light, 0.83);
        poly([
          [48, -45],
          [56, -45],
          [54, -39],
          [50, -39],
        ]);
        ctx.restore();
      }
      const mist = 0.5 + 0.44 * Math.sin(drift * 0.14 + layer);
      glow(60 + mist * 178, y - 7 - layer * 9, 266, 18 + layer * 5, light, 0.1 + s.fog * 0.6);
    });
    const water = ctx.createLinearGradient(0, shore, 0, H);
    water.addColorStop(0, rgb(ink, 0.26));
    water.addColorStop(0.58, rgb(ink, 0));
    ctx.fillStyle = water;
    ctx.fillRect(0, shore, W, 40);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = rgb(light, 0.52 - i * 0.026);
      ctx.fillRect(
        155 + 69 * Math.sin(i * 17 + drift * 0.22),
        shore + 1 + i * 1.12,
        7 + (i % 5) * 6,
        0.88,
      );
    }
  }
  return (s: Sky, dt: number, dark: boolean, mode: Motion) => {
    const { density, speed } = motionLevels[mode];
    elapsed += dt * speed;
    drift += dt * speed * (0.65 + s.wind * 1.6 + s.squall * 3);
    fall += dt * speed * s.fallSpeed;
    stormTime = s.storm > 0.1 ? stormTime + dt : 0;
    ctx.clearRect(0, 0, W, H);
    if (!s.city) return;
    const night = s.night,
      wet = clamp(s.rain / 18);
    const paper = dark ? [22, 34, 48] : [248, 251, 254];
    const base = tone([109, 191, 255], [103, 129, 171], clamp(s.cloud * 0.7 + wet * 0.75 + s.fog));
    const air = tone(base, [26, 48, 91], dark ? 0.57 + night * 0.43 : night * 0.83);
    const ink = tone([43, 77, 120], [124, 169, 220], dark ? 1 : night * 0.58);
    const light = tone([255, 255, 255], [147, 185, 226], night * 0.77 + (dark ? 0.32 : 0));
    ctx.save();
    ctx.globalAlpha = s.city;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(air, 0.56));
    g.addColorStop(0.53, rgb(air, 0.76));
    g.addColorStop(0.8, rgb(air, 0.24));
    g.addColorStop(1, rgb(air, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (s.sun > 0.01) {
      const golden = [255, 242, 190];
      const pulse = Math.sin(elapsed*1.8);
      glow(218, 79, 57+7*pulse, 52+7*pulse, golden, s.sun * (1 - night) * (0.72+0.21*pulse));
      if (night<1) {
        ctx.save();
        ctx.translate(218,79);
        ctx.rotate(elapsed*0.18);
        ctx.strokeStyle=rgb([255,248,212],s.sun*(1-night)*0.93);
        ctx.lineWidth=2;
        ctx.lineCap='round';
        for(let i=0;i<12;i++){
          ctx.rotate(Math.PI/6);
          ctx.beginPath();ctx.moveTo(0,24);ctx.lineTo(0,30+2*pulse);ctx.stroke();
        }
        ctx.restore();
      }
      disk(218, 79, 20, rgb(golden, s.sun * (1 - night) * 0.37));
      disk(218, 79, 15.4, rgb([255, 252, 234], s.sun));
      if (night > 0.01) {
        disk(224, 74, 14.4, rgb(air, night * s.sun));
        for (let i = 0; i < 18; i++)
          disk(
            142 + drops[i].x * 112,
            34 + drops[i].y * 78,
            0.63,
            rgb(light, night * s.sun * (0.72 + 0.26 * Math.sin(elapsed * 0.63 + i))),
          );
      }
    }
    // Alternating cloud sizes keep the skyline visible as the two layers drift.
    if (s.cloud > 0.06) {
      const strength = clamp((s.cloud - 0.06) * 1.65);
      for (let layer=0; layer<2; layer++) {
        const shade = 0.13 + wet * 0.28 + s.storm * 0.13;
        const top = tone(light, ink, layer ? shade * 0.4 : shade);
        const bottom = tone(air, ink, layer ? shade : shade + 0.20);
        const speed = layer ? 22 : 12;
        for (let i=0; i<4; i++) {
          const x = ((i*120 + (layer ? 295 : 212) + drift*speed) % 480) - 80;
          const y = (layer ? 94 : 56) + (i%2)*11 + 3*Math.sin(elapsed*0.68+i);
          const size = (layer ? 1.13 : 0.77) + (i%2)*0.16;
          cloudBank(ctx,x,y,size,top,bottom,strength * (layer ? 0.98 : 0.70));
        }
      }
    }
    if (s.fog > 0.01) {
      for (let i=0; i<4; i++) glow(190+52*Math.sin(drift*0.54+i),99+i*22,130,19,light,0.65*s.fog);
    }
    if (s.storm > 0.01) {
      const phase = stormTime % 9.7;
      const lit =
        mode === 'gentle' || mode === 'static' ? 0 : clamp(1 - Math.abs(phase - 1.32) / 0.27);
      glow(209, 106, 63, 49, [202, 221, 255], lit * s.storm * 0.72);
      ctx.save();
      ctx.translate(219, 71);
      ctx.shadowBlur = 6 + lit * 8;
      ctx.shadowColor = 'rgba(45,62,116,.65)';
      ctx.fillStyle = rgb([255, 242, 162], s.storm * 0.99);
      poly([
        [3, 0],
        [-11, 22],
        [-2, 21],
        [-10, 40],
        [12, 14],
        [3, 15],
        [12, 0],
      ]);
      ctx.restore();
    }
    skyline(s, ink, light, night);
    ctx.lineCap = 'round';
    drops.forEach(({ x, y, z, v }, i) => {
      const a = clamp((s.rain * density - i) / 5),
        snow = clamp((s.snow * density - i) / 4);
      if (!a && !snow) return;
      const py = 46 + ((y + fall * v) % 1) * (shore - 43);
      const slope = 0.085 + s.wind * 0.21 + s.squall * 0.48 + Math.sin(drift * 0.8) * 0.036;
      const px = 133 + x * 154 - (py - 104) * slope;
      const mask = clamp((py - 32) / 30) * clamp((shore + 4 - py) / 25) * clamp((px - 143) / 42);
      if (a) {
        const length = (12 + s.rain * 0.094) * (0.71 + z * 0.78);
        ctx.strokeStyle = rgb(
          z < 0.32 ? light : dark || night > 0.5 ? [156, 213, 255] : [27, 86, 148],
          a * mask * (0.44 + 0.44 * z),
        );
        ctx.lineWidth = 1.05 + z * 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - length * slope, py + length);
        ctx.stroke();
      }
      if (snow) {
        const ox = px + Math.sin(elapsed * 0.8 + i) * 9;
        disk(ox, py, 1.2 + z * 1.9, rgb([103, 155, 198], snow * mask * 0.48));
        disk(ox, py, 1 + z * 1.75, rgb([255, 255, 255], snow * mask));
      }
    });
    if (s.rain > 60) {
      for (let i = 0; i < 6; i++) {
        const phase = (elapsed * 0.82 + drops[i].y) % 1;
        ctx.strokeStyle = rgb(light, clamp((s.rain - 60) / 42) * (1 - phase) * 0.85);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(
          146 + drops[i].x * 105,
          shore + 3 + i * 2,
          1 + phase * 10,
          0.6 + phase * 1.65,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }
    if (s.squall > 0.01) {
      ctx.strokeStyle = rgb(light, 0.7 * s.squall);
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 7; i++) {
        const x = 324 - ((i * 0.19 + drift * 0.25) % 1) * 210,
          y = 90 + i * 11;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - 30, y + 5, x - 54, y + 18);
        ctx.stroke();
      }
    }
    // The text side and month grid are quiet. No scene overlays the UI.
    const veil = ctx.createLinearGradient(0, 0, 265, 0);
    veil.addColorStop(0, rgb(paper, 0.92));
    veil.addColorStop(0.54, rgb(paper, 0.95));
    veil.addColorStop(0.74, rgb(paper, 0));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, 265, H);
    glow(75, 114, 112, 54, paper, 0.38);
    const blend = ctx.createLinearGradient(250, 0, W, 0);
    blend.addColorStop(0, rgb(paper, 0));
    blend.addColorStop(0.48, rgb(paper, 0.85));
    blend.addColorStop(1, rgb(paper, 1));
    ctx.fillStyle = blend;
    ctx.fillRect(230, 0, W, H);
    ctx.restore();
  };
}
