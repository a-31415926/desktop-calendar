import { motionLevels, type Sky } from '../../weather/sky.ts';
import type { Motion } from '../../hooks/calender/appearance.ts';

type Color = number[];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const tone = (a: Color, b: Color, k: number) => a.map((c, i) => Math.round(mix(c, b[i], clamp(k))));
const rgb = (c: Color, a = 1) => 'rgba(' + c.join(',') + ',' + clamp(a) + ')';
/** Deterministic per-coordinate noise for window lights (no extra RNG draws). */
const sparkle = (x: number, y: number) => {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

// The scene is drawn once over the whole 776 × 596 popup in logical pixels.
// Weather sits behind the translucent left column; the calendar column is frosted.
const W = 776;
const H = 596;
/** Weather column spans x 10…262. Silhouettes fade out between 228 and 258. */
const COLUMN_LEFT = 10;
const COLUMN_WIDTH = 252;
const FADE_FROM = 228;
const FADE_TO = 258;
const BASE = 338;
/**
 * V14.34：地标不再放在左栏中下部（会被降水/低温卡片挡住），
 * 而是缩小后移到温度数字右侧的开阔天空（x≈108–256，y≈70–190），
 * 底部在地平线雾带里柔和收尾，下方卡片背后保持干净。
 */
const LANDMARK_BASE_Y = 190;
const LANDMARK_RIGHT = 257;
const LANDMARK_SHANGHAI = { scale: 0.56, anchorRight: 258 };
const LANDMARK_SHANGQIU = { scale: 0.62, anchorRight: 256 };
const LANDMARK_TOWN = { scale: 0.58, anchorRight: 258 };
/** 地平线柔雾从 156 开始，到 194 完全盖住地标底座 */
const LANDMARK_MIST_TOP = 156;
const LANDMARK_MIST_SOLID = 194;
/** V14.33：左栏雨雪在小时区上方纵向渐隐，避免划过折线、降水概率与日出日落。 */
const RAIN_FADE_START = 260;
const RAIN_FADE_END = 304;
const colFade = (cx: number) => (cx <= FADE_FROM ? 1 : clamp((FADE_TO - cx) / (FADE_TO - FADE_FROM)));

// Positions and phases are shared across all dates. Changing the forecast
// controls density and velocity without re-seeding the rain or rewinding time.
let seed = 41;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const drops = Array.from({ length: 304 }, () => ({
  // 略偏向左栏：日历侧有磨砂遮挡，左栏的雨丝要更容易辨认
  x: Math.pow(random(), 1.35),
  y: random(),
  v: 0.68 + random() * 0.7,
  z: random(),
}));
const stars = Array.from({ length: 30 }, () => ({
  x: random(),
  y: random(),
  r: 0.45 + random() * 0.75,
  p: random() * Math.PI * 2,
}));
// Low-rise rows shared by the generic town silhouette and the far Shanghai band.
const smallRow = Array.from({ length: 30 }, (_, i) => ({
  x: 12 + i * 8.4 + random() * 3,
  w: 6 + random() * 6.5,
  h: 9 + random() * 22,
}));
const townRow = Array.from({ length: 18 }, (_, i) => ({
  x: 12 + i * 13.8 + random() * 3.4,
  w: 10 + random() * 6,
  h: 18 + random() * 26,
  pitched: random() > 0.42,
  light: random(),
}));
const townTrees = Array.from({ length: 8 }, (_, i) => ({
  x: 26 + i * 32 + random() * 8,
  r: 7 + random() * 5,
}));

// V14.33: soft feathered cloud puffs (radial gradients, no hard outline) so the sky
// sits behind the glass instead of looking like flat cut-outs. Wrap only outside the canvas.
function cloudPuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  top: Color,
  base: Color,
  alpha: number,
) {
  if (alpha < 0.004) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, -0.28, 0.05, 0, 0, 1);
  g.addColorStop(0, rgb(top, alpha));
  g.addColorStop(0.59, rgb(tone(top, base, 0.44), alpha * 0.78));
  g.addColorStop(0.83, rgb(base, alpha * 0.27));
  g.addColorStop(1, rgb(base, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function cloudBank(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  top: Color,
  base: Color,
  alpha: number,
) {
  if (alpha < 0.004) return;
  const puffs = [
    [-44, 3, 42, 19, 0.62],
    [-16, -7, 38, 24, 0.86],
    [16, -11, 41, 26, 0.96],
    [46, 1, 44, 20, 0.64],
    [2, 5, 68, 18, 0.5],
  ];
  for (const [dx, dy, rx, ry, k] of puffs) {
    cloudPuff(ctx, x + dx * scale, y + dy * scale, rx * scale, ry * scale, top, base, alpha * k);
  }
}

export function cityRenderer(ctx: CanvasRenderingContext2D) {
  let elapsed = 0;
  let fall = 0;
  let drift = 0;
  let stormTime = 0;

  function glow(x: number, y: number, rx: number, ry: number, c: Color, alpha: number) {
    if (alpha < 0.004) return;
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
  function box(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  /** Curved Chinese eave roof: concave slopes with upturned corner tips. */
  function eaveRoof(cx: number, yRidge: number, ridgeHalf: number, eaveHalf: number, yEave: number) {
    const sweep = (eaveHalf - ridgeHalf) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx - ridgeHalf, yRidge);
    ctx.lineTo(cx + ridgeHalf, yRidge);
    ctx.quadraticCurveTo(cx + ridgeHalf + sweep, yEave - 3, cx + eaveHalf, yEave - 7);
    ctx.quadraticCurveTo(cx + eaveHalf - 5, yEave + 1, cx + eaveHalf - 12, yEave + 1);
    ctx.lineTo(cx - eaveHalf + 12, yEave + 1);
    ctx.quadraticCurveTo(cx - eaveHalf + 5, yEave + 1, cx - eaveHalf, yEave - 7);
    ctx.quadraticCurveTo(cx - ridgeHalf - sweep, yEave - 3, cx - ridgeHalf, yRidge);
    ctx.closePath();
    ctx.fill();
  }

  /** Scattered warm-white window lights for a building face. */
  function windows(x: number, y: number, w: number, h: number, night: number, strength: number) {
    if (night < 0.08) return;
    for (let yy = y + 5; yy < y + h - 4; yy += 7) {
      for (let xx = x + 3; xx < x + w - 2; xx += 5) {
        const n = sparkle(xx, yy);
        if (n > 0.5) box(xx, yy, 1.7, 1.2, rgb([255, 228, 182], night * strength * (0.5 + n * 0.55)));
      }
    }
  }

  /* ---------------- 上海：统一比例的陆家嘴天际线（静安大宁 / 宝山宝安公路共用） ---------------- */
  function skylineShanghai(alpha: number, ink: Color, night: number, fog: number) {
    const a = alpha * (1 - fog * 0.24);
    // Far low-rise band, faded at the column's right edge.
    for (const b of smallRow) {
      const cx = b.x + b.w / 2;
      box(b.x, 320 - b.h, b.w, b.h + 18, rgb(ink, 0.1 * a * colFade(cx)));
    }
    // Mid-rise neighbours both sides of the landmarks.
    const mids = [
      [18, 13, 44], [34, 10, 58], [48, 17, 38], [68, 11, 52], [82, 15, 41],
      [100, 9, 34], [113, 8, 28], [232, 10, 30], [245, 8, 20],
    ];
    for (const [x, w, h] of mids) {
      const cx = x + w / 2;
      const k = a * colFade(cx);
      box(x, BASE - h, w, h, rgb(ink, 0.32 * k));
      if (h > 45) box(x + w * 0.45, BASE - h - 5, 1.3, 5, rgb(ink, 0.28 * k));
      windows(x, BASE - h, w, h, night, 0.72);
    }
    // Landmark silhouette fades toward its base like mist.
    const fill = ctx.createLinearGradient(0, 110, 0, BASE);
    fill.addColorStop(0, rgb(ink, 0.72 * a));
    fill.addColorStop(0.55, rgb(ink, 0.56 * a));
    fill.addColorStop(1, rgb(ink, 0.24 * a));
    ctx.fillStyle = fill;

    // 东方明珠广播电视塔
    const pearl = 126;
    ctx.fillRect(pearl - 12, BASE - 8, 24, 8);
    ctx.fillRect(pearl - 11, BASE - 40, 6, 33);
    ctx.fillRect(pearl - 5 + 10, BASE - 40, 6, 33);
    ctx.fillRect(pearl - 3.5, 252, 7, 50);
    ctx.beginPath();
    ctx.arc(pearl, 246, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(pearl - 2.5, 208, 5, 28);
    ctx.beginPath();
    ctx.arc(pearl, 198, 6.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(pearl - 1.6, 146, 3.2, 46);
    ctx.beginPath();
    ctx.arc(pearl, 150, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(pearl - 0.6, 112, 1.2, 36);

    // 金茂大厦
    const jm = 156;
    ctx.fillRect(jm - 14, 300, 28, 38);
    ctx.fillRect(jm - 11, 276, 22, 24);
    ctx.fillRect(jm - 8, 256, 16, 20);
    ctx.fillRect(jm - 5, 240, 10, 16);
    ctx.fillRect(jm - 2.5, 206, 5, 34);
    ctx.fillRect(jm - 0.8, 176, 1.6, 30);

    // 环球金融中心（顶部风洞用 evenodd 真正镂空）
    ctx.beginPath();
    ctx.moveTo(168, BASE);
    ctx.lineTo(172, 178);
    ctx.lineTo(196, 178);
    ctx.lineTo(200, BASE);
    ctx.closePath();
    ctx.moveTo(180.5, 184);
    ctx.lineTo(187.5, 184);
    ctx.lineTo(186, 198);
    ctx.lineTo(182, 198);
    ctx.closePath();
    ctx.fill('evenodd');

    // 上海中心（旋转收分的塔身）
    ctx.beginPath();
    ctx.moveTo(198, BASE);
    ctx.bezierCurveTo(200, 282, 206, 196, 210, 132);
    ctx.quadraticCurveTo(214, 119, 218, 132);
    ctx.bezierCurveTo(222, 196, 228, 282, 230, BASE);
    ctx.closePath();
    ctx.fill();

    // 少量暖白微光：只点在高处窗格与塔身，不铺满
    if (night > 0.08) {
      const warm = [255, 228, 182];
      for (let y = 256, i = 0; y > 146; y -= 9, i++) {
        const edge = 4.5 + i * 0.35;
        box(pearl + (i % 2 ? edge : -edge), y, 1.5, 1.2, rgb(warm, night * 0.62));
      }
      for (let y = 262, i = 0; y > 222; y -= 8, i++) {
        box(jm - 12 + i * 3, y, 1.6, 1.2, rgb(warm, night * 0.5));
        box(jm + 10 - i * 3, y, 1.6, 1.2, rgb(warm, night * 0.46));
      }
      for (let y = 190; y < 330; y += 11) {
        box(175, y, 1.5, 1.2, rgb(warm, night * 0.44));
        box(193.5, y + 4, 1.5, 1.2, rgb(warm, night * 0.4));
      }
      for (let y = 146; y < 332; y += 10) {
        box(204 + (y % 20 === 6 ? 1 : 0), y, 1.5, 1.2, rgb(warm, night * 0.46));
        box(223, y + 4, 1.5, 1.2, rgb(warm, night * 0.42));
      }
    }
  }

  /* ---------------- 商丘：商丘古城南门（拱阳门）城楼 + 城墙剪影，静态 ---------------- */
  function skylineShangqiu(alpha: number, ink: Color, night: number, fog: number) {
    const a = alpha * (1 - fog * 0.28) * 0.86;
    const cx = 150;
    const wallTop = 306;
    // 城墙与垛口：按中心位置在 228–258 渐隐
    for (let i = 0, x = 14; x < 254; i++, x += 6) {
      const k = a * colFade(x + 3);
      if (k <= 0.01) continue;
      box(x, wallTop, 6.4, BASE - wallTop, rgb(ink, 0.3 * k));
      if (i % 2 === 0) box(x, wallTop - 4.5, 4.6, 4.5, rgb(ink, 0.3 * k));
    }
    // 拱券门洞（比墙体略深，读出城门）
    ctx.fillStyle = rgb(ink, 0.52 * a);
    ctx.beginPath();
    ctx.moveTo(cx - 11, BASE);
    ctx.lineTo(cx - 11, 323);
    ctx.arc(cx, 323, 11, Math.PI, 0);
    ctx.lineTo(cx + 11, BASE);
    ctx.closePath();
    ctx.fill();

    // 城台
    box(cx - 30, 294, 60, 13, rgb(ink, 0.36 * a));
    // 下层厅身
    box(cx - 21, 274, 42, 21, rgb(ink, 0.34 * a));
    // 下层重檐
    ctx.fillStyle = rgb(ink, 0.44 * a);
    eaveRoof(cx, 260, 20, 41, 277);
    // 上层楼身
    box(cx - 12, 244, 24, 16, rgb(ink, 0.36 * a));
    // 上层歇山顶
    ctx.fillStyle = rgb(ink, 0.5 * a);
    eaveRoof(cx, 232, 13, 30, 248);
    // 正脊与两端鸱吻
    box(cx - 15, 230, 30, 2.4, rgb(ink, 0.52 * a));
    box(cx - 16, 225, 4.2, 5.4, rgb(ink, 0.52 * a));
    box(cx + 11.8, 225, 4.2, 5.4, rgb(ink, 0.52 * a));
    // 檐下柱间留白（极淡）
    for (let i = 0; i < 5; i++) {
      box(cx - 18 + i * 9, 277, 1.6, 15, rgb([238, 244, 249], 0.2 * a));
    }
    // 垛口暖灯与檐下微光（仅夜间，少量）
    if (night > 0.08) {
      for (let i = 0; i < 4; i++) {
        const lx = [28, 84, 210, 240][i];
        glow(lx, wallTop - 7, 9, 9, [255, 214, 160], night * 0.5 * a);
        disk(lx, wallTop - 7, 1.5, rgb([255, 226, 178], night * 0.85 * a));
      }
      box(cx - 16, 280, 3.4, 4.4, rgb([255, 220, 168], night * 0.55 * a));
      box(cx + 12.6, 280, 3.4, 4.4, rgb([255, 220, 168], night * 0.55 * a));
    }
  }

  /* ---------------- 其他城市：通用低层城镇剪影 ---------------- */
  function skylineTown(alpha: number, ink: Color, night: number, fog: number) {
    const a = alpha * (1 - fog * 0.36);
    for (const b of smallRow) {
      const cx = b.x + b.w / 2;
      box(b.x, 318 - b.h, b.w, b.h + 20, rgb(ink, 0.11 * a * colFade(cx)));
    }
    for (const t of townTrees) {
      const k = a * colFade(t.x);
      disk(t.x, BASE - 12, t.r, rgb(ink, 0.2 * k));
      disk(t.x + t.r * 0.8, BASE - 6, t.r * 0.7, rgb(ink, 0.2 * k));
    }
    for (const b of townRow) {
      const cx = b.x + b.w / 2;
      const k = a * colFade(cx);
      if (k <= 0.01) continue;
      box(b.x, BASE - b.h, b.w, b.h, rgb(ink, 0.3 * k));
      if (b.pitched) poly([[b.x - 2, BASE - b.h], [cx, BASE - b.h - 9], [b.x + b.w + 2, BASE - b.h]]);
      windows(b.x, BASE - b.h, b.w, b.h, night, 0.66);
      if (b.light > 0.6 && night > 0.08) box(cx - 1, BASE - b.h - 6, 1.4, 3, rgb([255, 226, 176], night * 0.6 * k));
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

    const night = clamp(s.night);
    const wet = clamp(s.rain / 18);
    const fog = clamp(s.fog);
    const storm = clamp(s.storm);
    const overcast = clamp(s.cloud * 0.62 + wet * 0.5 + fog * 0.55 + storm * 0.2);

    /* 天空：白天按云/雨/雾压灰；夜间只把顶部 34% 做成低饱和暮蓝，不整窗变黑。 */
    let dayTop: Color = tone(tone([104, 183, 248], [120, 142, 166], overcast), [148, 178, 200], fog);
    let dayMid: Color = tone(tone([166, 208, 242], [172, 190, 206], overcast), [182, 204, 218], fog);
    let dayLow: Color = tone(tone([230, 240, 248], [226, 234, 241], overcast), [224, 235, 242], fog);
    const dayBase: Color = dark ? [15, 30, 49] : [224, 240, 250];
    if (dark) {
      dayTop = tone(dayTop, [22, 34, 48], 0.84);
      dayMid = tone(dayMid, [22, 34, 48], 0.86);
      dayLow = tone(dayLow, [22, 34, 48], 0.9);
    }
    const twilight = dark ? night * 0.14 : night;
    const nightTop = tone([92, 114, 143], [86, 104, 128], overcast * 0.45);
    const nightUpper = tone([124, 147, 176], [116, 134, 158], overcast * 0.45);
    const nightMid = tone([159, 177, 198], [152, 168, 184], overcast * 0.4);
    const nightLow = tone([214, 224, 234], [204, 214, 224], wet * 0.5);
    const nightBase = tone([240, 244, 247], [230, 237, 242], wet * 0.5);

    ctx.save();
    ctx.globalAlpha = clamp(s.city);
    const stop044 = tone(tone(dayMid, dayLow, 0.75), nightLow, twilight);
    const stop072 = tone(dayLow, nightBase, twilight);
    const stop100 = tone(dayBase, nightBase, twilight);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, rgb(tone(dayTop, nightTop, twilight)));
    sky.addColorStop(0.2, rgb(tone(tone(dayTop, dayMid, 0.5), nightUpper, twilight)));
    sky.addColorStop(0.34, rgb(tone(dayMid, nightMid, twilight)));
    sky.addColorStop(0.44, rgb(stop044));
    sky.addColorStop(0.72, rgb(stop072));
    sky.addColorStop(1, rgb(stop100));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    /* 星点：只在黄昏蓝区域内，云多或雷暴时隐去 */
    if (night > 0.05 && storm < 0.5) {
      for (const st of stars) {
        const x = 14 + st.x * 430;
        const y = 12 + st.y * 170;
        const tw = 0.55 + 0.45 * Math.sin(elapsed * 0.8 + st.p);
        disk(x, y, st.r, rgb([238, 243, 250], night * tw * (1 - overcast * 0.85) * 0.85));
      }
    }

    /* 太阳 / 月牙 */
    if (s.sun > 0.01) {
      const sx = 208;
      const sy = 92;
      const golden: Color = [255, 240, 190];
      if (night < 0.6) {
        const pulse = Math.sin(elapsed * 1.8);
        const lit = s.sun * (1 - night);
        glow(sx, sy, 64 + 7 * pulse, 56 + 7 * pulse, golden, lit * (0.72 + 0.2 * pulse));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(elapsed * 0.16);
        ctx.strokeStyle = rgb([255, 248, 214], lit * 0.9);
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath();
          ctx.moveTo(0, 25);
          ctx.lineTo(0, 31 + 2 * pulse);
          ctx.stroke();
        }
        ctx.restore();
        disk(sx, sy, 20, rgb(golden, lit * 0.36));
        disk(sx, sy, 15, rgb([255, 252, 234], lit));
      }
      if (night > 0.01) {
        const localSky = tone(tone(dayTop, dayMid, 0.4), nightMid, night);
        glow(sx, sy, 60, 52, [214, 226, 242], s.sun * night * 0.55);
        disk(sx, sy, 15.5, rgb([244, 238, 220], s.sun * night));
        // 用当地天空色挖出月牙
        disk(sx + 6.4, sy - 4.4, 13.6, rgb(localSky, s.sun * night));
      }
    }

    /* 云层：全窗漂移 */
    if (s.cloud > 0.06) {
      const strength = clamp((s.cloud - 0.06) * 1.7);
      const dayCloudTop = tone([255, 255, 255], [186, 202, 218], clamp(wet * 0.55 + overcast * 0.5));
      const dayCloudBase = tone([184, 202, 220], [118, 136, 156], clamp(wet * 0.5 + overcast * 0.45));
      let cloudTop = tone(dayCloudTop, [132, 150, 172], night);
      let cloudBase = tone(dayCloudBase, [90, 108, 132], night);
      if (dark) {
        cloudTop = tone(cloudTop, [58, 74, 94], 0.6);
        cloudBase = tone(cloudBase, [34, 46, 62], 0.7);
      }
      for (let layer = 0; layer < 2; layer++) {
        const shadeK = layer ? 0.88 : 1;
        const top = tone(cloudTop, cloudBase, layer ? 0.09 : 0);
        const bottom = cloudBase;
        const layerSpeed = layer ? 32 : 15;
        for (let i = 0; i < 6; i++) {
          const x = ((i * 190 + (layer ? 150 : 30) + drift * layerSpeed) % (W + 300)) - 150;
          const y = (layer ? 92 : 44) + (i % 2) * 13 + 5 * Math.sin(elapsed * 0.52 + i);
          const size = (layer ? 1.14 : 0.94) * (0.86 + (i % 2) * 0.22);
          cloudBank(ctx, x, y, size, top, bottom, strength * (layer ? 0.9 : 0.62) * shadeK);
        }
      }
    }

    /* 闪电（雷暴，保留动画强度设置） */
    if (s.storm > 0.01) {
      const phase = stormTime % 9.7;
      const lit = mode === 'gentle' || mode === 'static' ? 0 : clamp(1 - Math.abs(phase - 1.32) / 0.27);
      glow(196, 128, 63, 49, [202, 221, 255], lit * s.storm * 0.72);
      ctx.save();
      ctx.translate(206, 86);
      ctx.shadowBlur = 6 + lit * 8;
      ctx.shadowColor = 'rgba(45,62,116,.65)';
      ctx.fillStyle = rgb([255, 242, 162], s.storm * 0.99);
      poly([
        [3, 0], [-11, 22], [-2, 21], [-10, 40], [12, 14], [3, 15], [12, 0],
      ]);
      ctx.restore();
    }

    /* 城市剪影：缩小后放进温度右侧的开阔天空（x≈108–256，y≈70–190） */
    const ink: Color = dark ? [140, 170, 202] : tone([50, 78, 102], [34, 50, 74], night);
    const showSh = clamp(s.shanghai);
    const showSq = clamp(s.shangqiu);
    const showTown = clamp(1 - showSh - showSq);
    const landmark = (skyline: (a: number, c: Color, n: number, f: number) => void, alpha: number, box: { scale: number; anchorRight: number }) => {
      if (alpha <= 0.01) return;
      const dx = LANDMARK_RIGHT - box.anchorRight * box.scale;
      const dy = LANDMARK_BASE_Y - BASE * box.scale;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(box.scale, box.scale);
      skyline(alpha, ink, night, fog);
      ctx.restore();
    };
    landmark(skylineShanghai, showSh, LANDMARK_SHANGHAI);
    landmark(skylineShangqiu, showSq, LANDMARK_SHANGQIU);
    landmark(skylineTown, showTown, LANDMARK_TOWN);
    /* 地平线柔雾：从 156 开始渐显、194 完全覆盖，地标底座与云层在这里柔和收尾，
       下方 AQI / 风况 / 未来六小时及左栏底部背后只留干净天空。 */
    const mist = ctx.createLinearGradient(0, LANDMARK_MIST_TOP, 0, H);
    const mistAt = (y: number) => clamp((y - LANDMARK_MIST_TOP) / (H - LANDMARK_MIST_TOP));
    mist.addColorStop(0, rgb(stop044, 0));
    mist.addColorStop(mistAt(166), rgb(tone(stop044, stop072, 0.14), 0.36));
    mist.addColorStop(mistAt(180), rgb(tone(stop044, stop072, 0.34), 0.82));
    mist.addColorStop(mistAt(LANDMARK_MIST_SOLID), rgb(tone(stop044, stop072, 0.48), 1));
    mist.addColorStop(mistAt(276), rgb(stop072, 1));
    mist.addColorStop(1, rgb(stop100, 1));
    ctx.fillStyle = mist;
    ctx.fillRect(0, LANDMARK_MIST_TOP, W, H - LANDMARK_MIST_TOP);

    // Overlapping bands of light drift behind the frosted panes. Mix the same
    // continuous sky weights as the clouds, including interrupted transitions.
    const daylight = tone([84,205,227],[255,193,107],s.sun);
    const hazeLight = tone(tone(daylight,[124,148,235],wet),[137,162,248],night);
    const accent = tone(tone([130,173,238],[255,214,148],s.sun),[103,134,215],wet);
    const phase = elapsed * .34 + drift * .068;
    const x = 431 + 287 * Math.sin(phase);
    const strength = dark ? .32 : .52;
    glow(x, 285 + 93*Math.cos(phase*.82), 363, 220, hazeLight, strength);
    glow(536 + 222*Math.cos(phase*.77), 454 + 82*Math.sin(phase), 305, 238,
      tone(accent,[95,134,211],night), strength*.93);
    glow(152 + 91*Math.sin(phase*.61), 486, 317, 197,
      tone([94,210,193],[74,138,206],wet+night), dark ? .17 : .26);
    glow(463 + 265*Math.cos(phase*.9), 287 + 163*Math.sin(phase*.62), 265, 123,
      dark ? [172,212,255] : [255,255,255], dark ? .13 : .5);

    /* 雾：覆盖全窗的柔雾带，夜间为冷灰蓝 */
    if (fog > 0.01) {
      const fogColor: Color = dark
        ? tone([132, 150, 170], [110, 128, 150], night * 0.4)
        : tone([230, 238, 244], [196, 210, 224], night * 0.55);
      for (let i = 0; i < 5; i++) {
        const x = 60 + i * 152 + 59 * Math.sin(drift * 0.45 + i * 1.7);
        const y = 128 + (i % 3) * 84 + 12 * Math.sin(drift * 0.22 + i);
        glow(x, y, 250 + (i % 2) * 60, 62 + (i % 3) * 16, fogColor, (0.42 + 0.2 * Math.sin(drift * 0.3 + i)) * fog);
      }
      const haze = ctx.createLinearGradient(0, 40, 0, H);
      haze.addColorStop(0, rgb(fogColor, 0.3 * fog));
      haze.addColorStop(0.45, rgb(fogColor, 0.18 * fog));
      haze.addColorStop(1, rgb(fogColor, 0.07 * fog));
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, W, H);
    }

    /* 雨雪：只在实况为降水时由 sky.ts 给出非零强度；雨丝冷灰蓝、雨夜冷银 */
    ctx.lineCap = 'round';
    const rainBase: Color = night > 0.5 ? [194, 208, 224] : [82, 106, 134];
    const rainLight: Color = night > 0.5 ? [228, 236, 246] : [150, 172, 196];
    drops.forEach(({ x, y, z, v }, i) => {
      // 雨雪铺满整窗后，用同样的强度值驱动更多雨滴，避免左栏显得空
      const a = clamp((s.rain * density * 2.1 - i) / 6);
      const snow = clamp((s.snow * density * 2 - i) / 5);
      if (!a && !snow) return;
      const py = -20 + ((y + fall * v) % 1) * (H + 40);
      const slope = 0.085 + s.wind * 0.21 + s.squall * 0.48 + Math.sin(drift * 0.8) * 0.036;
      // Reserve one in four foreground particles for the clear space over the landmarks.
      const foreground = i % 4 === 0;
      const px = foreground ? 139 + x*125 - (py-125)*slope
        : 16 + x * (W - 32) - (py - H * 0.45) * slope;
      const side = px <= 300 ? 1 : Math.max(0.32, clamp(1 - (px - 300) / 760));
      // 左栏下半区纵向渐隐：雨雪在「未来六小时」上方自然停住
      const lowMask = px <= 300 ? clamp((RAIN_FADE_END - py) / (RAIN_FADE_END - RAIN_FADE_START)) : 1;
      // Keep the title and main temperature quiet. Let the window over the skyline carry the rain.
      const openSky = clamp((px - 104) / 56);
      const mask = clamp(py / 24) * side * lowMask * (0.17 + 0.83 * openSky);
      if (mask < 0.005) return;
      if (a) {
        const length = (9 + s.rain * 0.095) * (0.7 + z * 0.86);
        // 白天雨丝更轻透（0.28–0.45），夜里保留冷银亮度
        const streak = night > 0.5 ? 0.62 + 0.34 * z : 0.28 + 0.17 * z;
        ctx.strokeStyle = rgb(z < 0.28 || dark ? rainLight : rainBase, a * mask * streak * (1 + 0.34 * openSky));
        ctx.lineWidth = 0.66 + z * 1.12;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - length * slope, py + length);
        ctx.stroke();
      }
      if (snow) {
        const ox = px + Math.sin(elapsed * (0.75 + v * 0.48) + i) * (8+z*13);
        disk(ox, py, 1.2 + z * 1.9, rgb([103, 155, 198], snow * mask * 0.45));
        disk(ox, py, 1 + z * 1.75, rgb([255, 255, 255], snow * mask * 0.96));
      }
    });

    // Small refractive beads collect over the skyline. Their specular rim fades
    // before each drop resets. No extra timer or canvas reads.
    if (s.rain > 0 && mode !== 'gentle') {
      const count = Math.min(16, s.rain * density * 0.14);
      for (let i=0; i<count; i++) {
        const {x,y,z}=drops[i];
        const phase=(y+elapsed*(0.16+0.12*z))%1;
        const a=clamp(count-i)*clamp(phase*7)*clamp((1-phase)*5);
        const bx=156+sparkle(x,i)*96;
        const by=40+z*76+Math.pow(phase,3)*54;
        const radius=(1.7+z*2.15)*(0.65+0.55*phase);
        ctx.save();
        ctx.translate(bx,by);
        ctx.scale(1,1+phase*phase*.68);
        disk(0,0,radius,rgb([48,97,138],a*.3));
        disk(0,.2*radius,radius*.77,rgb([187,226,255],a*.56));
        disk(-radius*.26,-radius*.44,radius*.29,rgb([255,255,255],a*.94));
        ctx.restore();
      }
    }

    /* 台风风线 */
    if (s.squall > 0.01) {
      ctx.strokeStyle = rgb(dark ? [150, 185, 222] : [255, 255, 255], 0.62 * s.squall);
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 8; i++) {
        const x = 520 - ((i * 0.17 + drift * 0.22) % 1) * 500;
        const y = 84 + i * 12;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - 30, y + 5, x - 54, y + 18);
        ctx.stroke();
      }
    }

    /* 夜间：在左栏顶部用柔和的白光提亮，保证深色文字可读，不出现硬边矩形 */
    if (!dark && night > 0.01) {
      glow(104, 68, 320, 118, [246, 250, 253], 0.68 * night);
      glow(196, 116, 190, 86, [246, 250, 253], 0.32 * night);
    }

    /* 左栏遮罩：左侧略白向右淡出；建筑在左栏右缘渐隐后自然收束 */
    if (!dark) {
      const veil = ctx.createLinearGradient(COLUMN_LEFT, 0, COLUMN_LEFT + COLUMN_WIDTH, 0);
      veil.addColorStop(0, 'rgba(251,253,254,.46)');
      veil.addColorStop(0.62, 'rgba(251,253,254,.16)');
      veil.addColorStop(1, 'rgba(251,253,254,0)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, COLUMN_LEFT + COLUMN_WIDTH, H);
      glow(88, 150, 150, 88, [255, 255, 255], 0.24 * (1 - night * 0.5));
    }
    ctx.restore();
  };
}
