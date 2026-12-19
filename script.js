/* p3rk5 · the moving parts.
   Nothing here saves anything, sends anything, or asks another site for anything. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const systemLight = window.matchMedia('(prefers-color-scheme: light)');
  /* A mouse or trackpad, as against a finger on glass. */
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  /* ── Light and dark ─────────────────────────────────────────────
     Follows the system. The theme command flips it for this visit only.
     The dark look is called Tide and the light one Frost. */
  const themeMeta = $('meta[name="theme-color"]');
  const currentTheme = () => root.dataset.theme || (systemLight.matches ? 'light' : 'dark');
  const lookName = () => (currentTheme() === 'light' ? 'frost' : 'tide');

  function paintTheme() {
    if (themeMeta) themeMeta.content = currentTheme() === 'light' ? '#f4f6f9' : '#090b0f';
    backdrop.repaint();
    pond.repaint();
    city.repaint();
    scene.sort();     /* the city steps out for the light look, and the koi take its place */
  }
  function setTheme(name) {
    root.dataset.theme = name;
    paintTheme();
  }

  /* ── The background ─────────────────────────────────────────────
     A field of faint dots in both looks. Nothing moves until the visitor does.
     Dark (Tide): the dots lie on still water. The pointer rests on it like a fingertip: the dots
     around it part and light up, and moving it sends soft waves out that sway the dots they pass.
     Only the pointer does this. Nothing drops in, and typing leaves the water alone.
     Light (Frost): the dots lie blurred behind frosted glass. The pointer rubs the glass clear:
     the dots under it sharpen and take colour, and the path it took frosts over again behind it.
     For anyone who asks for less motion, it is the dots alone. */
  const backdrop = (() => {
    const canvas = $('#grid');
    const ctx = canvas.getContext('2d');
    const TAU = Math.PI * 2;
    const GAP = 30;             /* one dot per square this size */
    const CELL = GAP / 4;       /* the water is worked out on a finer grid; every fourth point is a dot */
    const SPEED = 0.25;         /* how fast waves travel; above 0.5 the sums run away */
    const SHEEN = 0.275;        /* how brightly the lit side of a wave shows */
    const LEAN = 22;            /* how far a dot sways on a slope */
    const NEAR = 105;           /* water: how far from the pointer the dots part and light up */
    const REACH = 115;          /* frost: how far from the pointer the glass is clear */
    const FROSTS = 0.967;       /* frost: how much of a rubbed path is still clear a moment later */
    const CALM = 0.008;         /* water flatter than this counts as still */

    let w = 0, h = 0, dpr = 1, scene = 'water';
    let dot = '', hot = '', hot2 = '';
    let cols = 0, rows = 0;
    /* One grid of numbers serves both looks. On water it is the height of each point, now and a
       moment ago, and how fast each point dies down. On frost it is how clear the glass is there. */
    let cur = null, prev = null, hold = null;
    let sheen = null, sheenCtx = null, sheenImg = null;   /* the grid as a picture, drawn small and stretched to fit */
    let grain = null;                              /* the frost on the glass */
    let frame = 0, last = 0, owed = 0, swell = 0;
    const ptr = { x: -999, y: -999, seen: false, glow: 0, want: 0 };
    const lamp = { x: -999, y: -999 };

    /* Full strength at the top of the window, a little under half at the bottom. */
    const fadeAt = (y) => 1 - 0.55 * Math.min(1, Math.max(0, y / h));
    /* Start the loop if it is at rest. It stops itself once everything has settled. */
    const wake = () => {
      if (frame || lessMotion.matches) return;
      last = performance.now() - 16;
      frame = requestAnimationFrame(tick);
    };

    /* ── Water ── */

    /* Press the water down (or lift it) around a point. On frost: rub the glass clear there. */
    function press(x, y, amount, spread, most = 1.3) {
      if (!cur) return;
      const cx = x / CELL, cy = y / CELL;
      const x0 = Math.max(1, Math.floor(cx - spread)), x1 = Math.min(cols - 2, Math.ceil(cx + spread));
      const y0 = Math.max(1, Math.floor(cy - spread)), y1 = Math.min(rows - 2, Math.ceil(cy + spread));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const d2 = ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy)) / (spread * spread);
          if (d2 >= 1) continue;
          const i = gy * cols + gx;
          cur[i] = Math.max(-most, Math.min(most, cur[i] + amount * (1 - d2) * (1 - d2)));
        }
      }
      swell = Math.max(swell, Math.abs(amount));
    }
    /* The pointer drawn through the water from one place to the next. A slow pointer barely
       disturbs it; a quick one leaves a wake. */
    function stir(x0, y0, x1, y1) {
      const far = Math.hypot(x1 - x0, y1 - y0);
      if (far < 0.5 || far > 260) return;
      const steps = Math.max(1, Math.ceil(far / CELL));
      const amount = -0.006 * Math.min(1, far / CELL);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        press(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, amount, 4.5);
      }
    }
    /* Move every point of the water on by one sixtieth of a second. */
    function step() {
      const W = cols;
      let most = 0;
      for (let gy = 1; gy < rows - 1; gy++) {
        let i = gy * W + 1;
        for (let gx = 1; gx < W - 1; gx++, i++) {
          const c = cur[i];
          const v = (2 * c - prev[i] + SPEED * (cur[i - 1] + cur[i + 1] + cur[i - W] + cur[i + W] - 4 * c)) * hold[i];
          prev[i] = v;
          if (v > most) most = v; else if (-v > most) most = -v;
        }
      }
      const was = cur;
      cur = prev;
      prev = was;
      swell = most;
    }
    function drawWater() {
      const W = cols;
      ctx.clearRect(0, 0, w, h);

      /* The lit side of each wave, as a soft sheen. */
      const data = sheenImg.data;
      for (let gy = 1; gy < rows - 1; gy++) {
        const f = fadeAt(gy * CELL) * 255;
        let i = gy * W + 1;
        for (let gx = 1; gx < W - 1; gx++, i++) {
          const slope = (cur[i - 1] - cur[i + 1]) + (cur[i - W] - cur[i + W]);
          data[i * 4 + 3] = slope > 0 ? Math.min(0.022, slope * SHEEN) * f : 0;
        }
      }
      sheenCtx.putImageData(sheenImg, 0, 0);
      ctx.drawImage(sheen, -CELL / 2, -CELL / 2, W * CELL, rows * CELL);
      const on = ptr.glow > 0.004;
      if (on) light(lamp.x, lamp.y, 165, hot, 0.011 * ptr.glow);

      /* The dots. One on flat water is plain. One on a wave sways with the slope and lights up.
         Those around the pointer part from it and light up, the nearest the most. */
      ctx.fillStyle = dot;
      const lit = [];
      for (let gy = 2; gy < rows - 1; gy += 4) {
        const y = gy * CELL;
        ctx.globalAlpha = fadeAt(y);
        let i = gy * W + 2;
        for (let gx = 2; gx < W - 1; gx += 4, i += 4) {
          const x = gx * CELL;
          const sx = cur[i + 1] - cur[i - 1], sy = cur[i + W] - cur[i - W];
          let e = Math.abs(cur[i]) * 3 + (Math.abs(sx) + Math.abs(sy)) * 2.4;
          let ox = -sx * LEAN, oy = -sy * LEAN;
          if (on) {
            const dx = x - lamp.x, dy = y - lamp.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < NEAR * NEAR) {
              const d = Math.sqrt(d2) || 1;
              const k = (1 - d / NEAR) * (1 - d / NEAR) * ptr.glow;
              e += k * 0.3;
              ox += (dx / d) * k * 2.5;
              oy += (dy / d) * k * 2.5;
            }
          }
          if (e > 0.03) lit.push(x + ox, y + oy, Math.min(1, e));
          else ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
        }
      }
      ctx.globalAlpha = 1;
      for (let n = 0; n < lit.length; n += 3) {
        const e = lit[n + 2];
        ctx.fillStyle = `rgba(${hot}, ${((0.15 + 0.28 * e) * fadeAt(lit[n + 1])).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lit[n], lit[n + 1], 0.85 + 1.5 * e, 0, TAU);
        ctx.fill();
      }
    }

    /* ── Frost ── */

    function makeGrain() {
      const size = 128;
      const tile = document.createElement('canvas');
      tile.width = tile.height = size;
      const tctx = tile.getContext('2d');
      const img = tctx.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        const o = i * 4;
        if (Math.random() < 0.5) {            /* a speck of ice */
          img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
          img.data[o + 3] = Math.random() * 90;
        } else {                              /* a speck of shadow */
          img.data[o] = 40; img.data[o + 1] = 60; img.data[o + 2] = 100;
          img.data[o + 3] = Math.random() * 15;
        }
      }
      tctx.putImageData(img, 0, 0);
      grain = ctx.createPattern(tile, 'repeat');
    }
    function light(x, y, r, rgb, strength) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb}, ${strength.toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${rgb}, ${(strength * 0.42).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    /* The pointer rubbed across the glass from one place to the next. */
    function rub(x0, y0, x1, y1) {
      const far = Math.hypot(x1 - x0, y1 - y0);
      if (far < 0.5 || far > 260) return;
      const steps = Math.max(1, Math.ceil(far / (CELL * 2)));
      const amount = 0.075 * Math.min(1, far / (CELL * 2));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        press(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, amount, 6.5, 0.5);
      }
    }
    /* The glass frosts over again, a little each moment. */
    function refrost(beats) {
      const keep = Math.pow(FROSTS, beats);
      let most = 0;
      for (let i = 0; i < cur.length; i++) {
        const v = cur[i] * keep;
        cur[i] = v;
        if (v > most) most = v;
      }
      swell = most;
    }
    function drawFrost() {
      const W = cols;
      ctx.clearRect(0, 0, w, h);
      const on = ptr.glow > 0.004;
      /* Colour shows through wherever the glass is clear: along the rubbed path, and under the pointer. */
      if (swell > 0) {
        const data = sheenImg.data;
        for (let gy = 1; gy < rows - 1; gy++) {
          const f = fadeAt(gy * CELL) * 255 * 0.055;
          let i = gy * W + 1;
          for (let gx = 1; gx < W - 1; gx++, i++) data[i * 4 + 3] = cur[i] * f;
        }
        sheenCtx.putImageData(sheenImg, 0, 0);
        ctx.drawImage(sheen, -CELL / 2, -CELL / 2, W * CELL, rows * CELL);
      }
      if (on) light(lamp.x, lamp.y, 175, hot, 0.015 * ptr.glow);
      /* The frost on the glass: one speck to a point, whatever the screen. */
      if (grain) {
        const k = dpr >= 2 ? 2 : 1;
        ctx.save();
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, canvas.width / k, canvas.height / k);
        ctx.restore();
      }
      /* The dots: soft and pale behind the frost, sharp and coloured where the glass is clear. */
      ctx.fillStyle = dot;
      const lit = [];
      for (let gy = 2; gy < rows - 1; gy += 4) {
        const y = gy * CELL;
        ctx.globalAlpha = fadeAt(y) * 0.6;
        let i = gy * W + 2;
        for (let gx = 2; gx < W - 1; gx += 4, i += 4) {
          const x = gx * CELL;
          let e = cur[i];
          if (on) {
            const dx = x - lamp.x, dy = y - lamp.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < REACH * REACH) {
              const k = 1 - Math.sqrt(d2) / REACH;
              e += k * k * 0.5 * ptr.glow;
            }
          }
          if (e > 0.03) { lit.push(x, y, Math.min(1, e)); continue; }
          ctx.beginPath();
          ctx.arc(x, y, 1.7, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (let n = 0; n < lit.length; n += 3) {
        const e = lit[n + 2];
        ctx.fillStyle = `rgba(${hot}, ${((0.12 + 0.17 * e) * fadeAt(lit[n + 1])).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lit[n], lit[n + 1], 1.7 - 0.5 * Math.min(1, e * 3) + 1.3 * e, 0, TAU);
        ctx.fill();
      }
    }

    /* ── Both ── */

    function paint() {
      if (!w) return;
      if (scene === 'frost') drawFrost();
      else drawWater();
    }
    function tick(now) {
      frame = 0;
      const gap = Math.min(64, now - last);
      last = now;
      /* The light under the pointer glides after it, and fades in and out. */
      const beats = gap / 16.7;
      const ease = (k) => 1 - Math.pow(1 - k, beats);
      ptr.glow += (ptr.want - ptr.glow) * ease(0.09);
      lamp.x += (ptr.x - lamp.x) * ease(0.2);
      lamp.y += (ptr.y - lamp.y) * ease(0.2);
      let moving = Math.abs(ptr.want - ptr.glow) > 0.004 ||
        (ptr.glow > 0.004 && (Math.abs(ptr.x - lamp.x) > 0.4 || Math.abs(ptr.y - lamp.y) > 0.4));
      if (scene === 'water') {
        owed += gap;
        let done = 0;
        while (owed >= 16 && done < 3) { step(); owed -= 16; done++; }
        if (done === 3) owed = 0;
      } else if (swell) refrost(beats);
      if (swell > CALM) moving = true;
      else if (swell) { cur.fill(0); prev.fill(0); swell = 0; }
      paint();
      if (moving) frame = requestAnimationFrame(tick);
    }

    function readTheme() {
      const cs = getComputedStyle(root);
      dot = cs.getPropertyValue('--dot').trim() || 'rgba(255, 255, 255, .15)';
      hot = cs.getPropertyValue('--ripple').trim() || '109, 155, 255';
      hot2 = cs.getPropertyValue('--ripple-2').trim() || '78, 225, 193';
      scene = currentTheme() === 'light' ? 'frost' : 'water';
      if (sheenImg) tint();
    }
    /* The picture of the grid takes the theme's colour (blue for the lit side of a wave, green for
       a rubbed path); only how strongly each point shows changes after this. */
    function tint() {
      const rgb = (scene === 'frost' ? hot2 : hot).split(',').map(Number);
      const data = sheenImg.data;
      for (let o = 0; o < data.length; o += 4) {
        data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 0;
      }
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const c = Math.ceil(w / CELL) + 3, r = Math.ceil(h / CELL) + 3;
      if (c !== cols || r !== rows) {
        cols = c;
        rows = r;
        cur = new Float32Array(cols * rows);
        prev = new Float32Array(cols * rows);
        /* Waves die down a little each moment, and quickly near the edges, so they don't bounce back. */
        hold = new Float32Array(cols * rows);
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            const edge = Math.min(gx, gy, cols - 1 - gx, rows - 1 - gy);
            hold[gy * cols + gx] = edge < 8 ? 0.888 + 0.0094 * edge : 0.955;
          }
        }
        sheen = document.createElement('canvas');
        sheen.width = cols;
        sheen.height = rows;
        sheenCtx = sheen.getContext('2d');
        sheenImg = sheenCtx.createImageData(cols, rows);
        tint();
        swell = 0;
      }
      paint();
    }
    /* After the theme changes: the other scene, in the other colours. */
    function repaint() {
      readTheme();
      if (cur) { cur.fill(0); prev.fill(0); swell = 0; }
      ptr.glow = 0;
      ptr.want = ptr.seen ? 1 : 0;
      lamp.x = ptr.x;
      lamp.y = ptr.y;
      paint();
      if (ptr.want) wake();
    }
    function start() {
      readTheme();
      makeGrain();
      resize();
      window.addEventListener('resize', resize);
      if (lessMotion.matches) return;

      /* The pointer is at this place now. If it was already on the page, it came here through
         the water, or across the glass. */
      const here = (x, y, drawn) => {
        if (drawn && ptr.seen) (scene === 'water' ? stir : rub)(ptr.x, ptr.y, x, y);
        if (ptr.glow < 0.02) { lamp.x = x; lamp.y = y; }
        ptr.want = 1;
        ptr.x = x;
        ptr.y = y;
        ptr.seen = true;
        wake();
      };
      window.addEventListener('pointermove', (e) => here(e.clientX, e.clientY, true), { passive: true });
      /* A finger set down lights the spot under it, with no move needed. */
      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') here(e.clientX, e.clientY, false);
      }, { passive: true });
      const gone = () => { ptr.seen = false; ptr.want = 0; wake(); };
      document.addEventListener('pointerleave', gone);
      window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') gone(); }, { passive: true });
      window.addEventListener('pointercancel', gone, { passive: true });
      window.addEventListener('blur', gone);
    }

    return { start, repaint };
  })();

  /* ── The koi ────────────────────────────────────────────────────
     Three koi swim behind the page from the start. Typing koi sends them off, and typing it again
     calls them back. They are drawn the way Stonefold's sheep are: a white body with a pale edge,
     the page's blue for patches and fins, and one green circle each. A body lies along the path its
     nose has just swum, with a wave running down it that grows toward the tail.
     They get a layer of their own between the dots and the words. It is taken away when they are
     sent off, and nothing draws while the tab is out of sight. Nothing about them is kept: sent
     off, they are back at the next visit.
     For anyone who asks for less motion they are not there unless asked for, and then hold still. */
  const pond = (() => {
    const TAU = Math.PI * 2;
    const LEN = 72, WMAX = 13.5;    /* a body's length and half its width, in the koi's own units */
    const N = 36;                   /* the joints along its backbone */
    /* Screen points to one of those units, in a wide window and on a phone: a koi is about 125
       points from nose to tail in the one and about 95 in the other. */
    const BIG = 1.2, SMALL = 0.9;
    const BANK = 95;                /* how near an edge a koi comes before it turns back */
    /* A pellet lands no nearer an edge than this. Any nearer and a koi, which can't turn on the
       spot, has no room to come round to it and noses along the edge instead. */
    const SHORE = 60;
    const STALE = 120;              /* seconds until a pellet nobody ate is gone */
    const TS = [0, 0.015, 0.05, 0.11, 0.19, 0.27, 0.4, 0.55, 0.7, 0.85, 1];
    const TAIL = 'M-5 -3C4 -5 14 -10 24 -15C30 -18 35 -14 32 -9C30 -5 26 -2 23 0' +
                 'C26 2 30 5 32 9C35 14 30 18 24 15C14 10 4 5 -5 3Z';
    /* marks: [how far along the body, side from -1 to 1, rx, ry, colour] */
    const SPECS = [
      { body: 'wool', fins: 'blue', eye: 'wool', barbel: 'blue', dorsal: false,
        marks: [[0.1, 0, 10, 11, 'blue'], [0.48, -0.5, 11, 8, 'blue'], [0.8, 0.5, 7, 5, 'blue'], [0.3, 0.55, 5, 5, 'mint']] },
      { body: 'wool', fins: 'blue', eye: 'blue', barbel: 'blue', dorsal: true,
        marks: [[0.21, 0, 5.5, 5.5, 'mint']] },
      { body: 'blue', fins: 'wool', eye: 'wool', barbel: 'blue', dorsal: false,
        marks: [[0.42, 0.45, 11, 8, 'wool'], [0.74, -0.4, 7, 6, 'wool'], [0.2, -0.5, 5, 5, 'mint']] },
    ];
    /* Where each one starts, as a share of the window; the way it faces; what sets its wandering apart. */
    const STARTS = [[0.29, 0.31, 0.4, 1.3], [0.73, 0.4, 2.7, 4.1], [0.5, 0.74, -1.1, 7.7]];
    /* The colours, taken from the page's own (see readTheme). */
    const ink = { wool: '#ffffff', blue: '#6d9bff', mint: '#4ee1c1', edge: '#c5d7ff' };

    let canvas = null, ctx = null, tail = null;
    let W = 0, H = 0, scale = BIG, bank = BANK, shore = SHORE;   /* the window, in the koi's units */
    let fish = [], pellets = [], ripples = [];
    let time = 0, frame = 0, last = 0, leaving = 0;
    let sized = '', watch = null;   /* what the layer was last fitted to, and what watches its box */

    const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    function halfWidth(t) {
      const tm = 0.27, tail = 0.26;
      if (t < tm) {
        const u = (tm - t) / tm;
        return WMAX * Math.sqrt(Math.max(0, 1 - u * u));
      }
      const u = (t - tm) / (1 - tm);
      return WMAX * (1 - (1 - tail) * Math.pow(u, 1.2));
    }

    function makeFish(spec, x, y, a, seed) {
      const trail = [];
      for (let d = 2; d <= LEN + 40; d += 2) trail.push({ x: x - Math.cos(a) * d, y: y - Math.sin(a) * d });
      return { ...spec, x, y, a, seed, trail, turn: 0, speed: 28, phase: seed * 3, wag: 1, P: [], T: [] };
    }

    function turnTo(want, a) {
      let d = (want - a) % TAU;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      return d;
    }

    function steer(f, dt) {
      /* wander */
      let turn = (Math.sin(time * 0.37 + f.seed) + Math.sin(time * 0.19 + f.seed * 2.3)) * 0.38;
      let boost = 1;

      /* a pellet, if there is one */
      let best = null, bd = Infinity;
      for (const p of pellets) {
        const d = Math.hypot(p.x - f.x, p.y - f.y);
        if (p.age > 0.35 && d < bd) { bd = d; best = p; }
      }
      if (best) {
        turn = turnTo(Math.atan2(best.y - f.y, best.x - f.x), f.a) * 3.2;
        boost = 1.7;
        if (bd < 9) {
          best.eaten = true;
          ripples.push({ x: best.x, y: best.y, age: 0 });
        }
      } else {
        /* keep a little room from the others */
        for (const g of fish) {
          if (g === f) continue;
          for (const back of [0, 36]) {
            const mx = g.x - Math.cos(g.a) * back, my = g.y - Math.sin(g.a) * back;
            const d = Math.hypot(f.x - mx, f.y - my);
            if (d < 80 && d > 0.01) turn += turnTo(Math.atan2(f.y - my, f.x - mx), f.a) * (80 - d) / 80 * 1.4;
          }
        }
      }

      /* the banks: the edges of the window */
      const m = bank;
      let wx = 0, wy = 0;
      if (f.x < m) wx += (m - f.x) / m;
      if (f.x > W - m) wx -= (f.x - (W - m)) / m;
      if (f.y < m) wy += (m - f.y) / m;
      if (f.y > H - m) wy -= (f.y - (H - m)) / m;
      if (wx || wy) {
        const want = Math.atan2(Math.sin(f.a) + wy * 2.5, Math.cos(f.a) + wx * 2.5 + 0.001);
        turn += turnTo(want, f.a) * (best ? 1.2 : 3);
      }

      /* no tighter than a gentle curve, so the body never folds up; a little tighter right at a bank */
      const most = f.speed / (Math.hypot(wx, wy) > 0.55 ? 27 : 40);
      turn = within(turn, -most, most);
      f.turn += (turn - f.turn) * Math.min(1, dt * 4);
      const cruise = (27 + 7 * Math.sin(time * 0.23 + f.seed * 1.7)) * boost;
      f.speed += (cruise - f.speed) * Math.min(1, dt * 2);

      /* It never leaves the window. If the window has just shrunk and left it outside, it may come
         back in but go no further out. */
      f.a += f.turn * dt;
      f.x = within(f.x + Math.cos(f.a) * f.speed * dt, Math.min(12, f.x), Math.max(W - 12, f.x));
      f.y = within(f.y + Math.sin(f.a) * f.speed * dt, Math.min(12, f.y), Math.max(H - 12, f.y));
      f.phase += dt * (3.2 + f.speed * 0.11);

      const head = f.trail[0];
      if (Math.hypot(f.x - head.x, f.y - head.y) >= 2) {
        f.trail.unshift({ x: f.x, y: f.y });
        if (f.trail.length > 70) f.trail.pop();
      }
    }

    /* Where the backbone is now: N + 1 points from the nose to the tail, and the way each one faces. */
    function bend(f) {
      const step = LEN / N;
      const P = [[f.x, f.y]];
      let cx = f.x, cy = f.y, k = 0;
      for (let i = 1; i <= N; i++) {
        let left = step;
        while (k < f.trail.length) {
          const q = f.trail[k];
          const dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy);
          if (d >= left) { cx += dx / d * left; cy += dy / d * left; left = 0; break; }
          left -= d; cx = q.x; cy = q.y; k++;
        }
        if (left > 0) { cx -= Math.cos(f.a) * left; cy -= Math.sin(f.a) * left; }
        P.push([cx, cy]);
      }
      const facing = (pts) => pts.map((p, i) => {
        const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, N)];
        const dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || 1;
        return [dx / d, dy / d];
      });
      const T0 = facing(P);
      const wag = 0.75 + f.speed / 120;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const amp = (1.1 + 6.4 * Math.pow(t, 1.6)) * wag * Math.sin(f.phase - TAU * 0.9 * t);
        P[i] = [P[i][0] - T0[i][1] * amp, P[i][1] + T0[i][0] * amp];
      }
      f.P = P;
      f.T = facing(P);
      f.wag = wag;
    }

    function tick(dt) {
      time += dt;
      for (const p of pellets) p.age += dt;
      for (const r of ripples) r.age += dt;
      for (const f of fish) steer(f, dt);
      pellets = pellets.filter((p) => !p.eaten && p.age < STALE);
      ripples = ripples.filter((r) => r.age < 0.9);
    }

    function smooth(path, pts, closed) {
      const k = pts.length;
      path.moveTo(pts[0][0], pts[0][1]);
      const at = (i) => (closed ? pts[(i + k) % k] : pts[within(i, 0, k - 1)]);
      for (let i = 0; i < (closed ? k : k - 1); i++) {
        const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
        path.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                           p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
      if (closed) path.closePath();
    }

    function drawFish(f) {
      bend(f);
      const spot = (t) => {
        const s = Math.min(t * N, N - 1e-6), i = Math.floor(s), u = s - i;
        const p = [f.P[i][0] + (f.P[i + 1][0] - f.P[i][0]) * u, f.P[i][1] + (f.P[i + 1][1] - f.P[i][1]) * u];
        let fx = f.T[i][0] + (f.T[i + 1][0] - f.T[i][0]) * u, fy = f.T[i][1] + (f.T[i + 1][1] - f.T[i][1]) * u;
        const d = Math.hypot(fx, fy) || 1;
        fx /= d; fy /= d;
        return { p, fx, fy, nx: -fy, ny: fx };
      };
      const off = (t, side, back = 0) => {
        const q = spot(t);
        return [q.p[0] + q.nx * side - q.fx * back, q.p[1] + q.ny * side - q.fy * back];
      };
      /* Anything white gets the pale edge, so it shows on a light page too. */
      const edged = (colour) => {
        ctx.fillStyle = ink[colour];
        ctx.strokeStyle = ink.edge;
        ctx.lineWidth = 1.5;
        return colour === 'wool';
      };

      /* the tail, behind the body */
      const end = spot(1);
      const swish = 0.28 * f.wag * Math.cos(f.phase - TAU * 0.9);
      ctx.save();
      ctx.translate(end.p[0], end.p[1]);
      ctx.rotate(Math.atan2(-end.fy, -end.fx) - swish);
      ctx.scale(0.9, 0.9);
      const finEdge = edged(f.fins);
      ctx.fill(tail);
      if (finEdge) ctx.stroke(tail);
      ctx.restore();

      /* the fins: the sheep's ear, twice over */
      for (const [t, reach, back, rx, ry, sweep] of [[0.3, 5.5, 4, 11, 5.5, 38], [0.64, 2.5, 2, 6.5, 3.2, 50]]) {
        for (const s of [1, -1]) {
          const c = off(t, s * (halfWidth(t) + reach), back);
          const q = spot(t);
          const a = sweep * Math.PI / 180 + 0.16 * Math.sin(f.phase * 0.5 + (s > 0 ? 0 : Math.PI));
          const dx = q.nx * s * Math.cos(a) - q.fx * Math.sin(a), dy = q.ny * s * Math.cos(a) - q.fy * Math.sin(a);
          ctx.beginPath();
          ctx.ellipse(c[0], c[1], rx, ry, Math.atan2(dy, dx), 0, TAU);
          edged(f.fins);
          ctx.fill();
          if (finEdge) ctx.stroke();
        }
      }

      /* whiskers */
      ctx.strokeStyle = ink[f.barbel];
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const s of [1, -1]) {
        const a = off(0.012, s * 3), c = off(0, s * 4, -4), b = off(0, s * 7.5, -6);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
        ctx.stroke();
      }

      /* the body */
      const outline = TS.map((t) => off(t, halfWidth(t)))
        .concat(TS.slice(1).reverse().map((t) => off(t, -halfWidth(t))));
      const body = new Path2D();
      smooth(body, outline, true);
      const bodyEdge = edged(f.body);
      ctx.fill(body);
      if (bodyEdge) ctx.stroke(body);

      /* its marks, kept inside the body */
      ctx.save();
      ctx.clip(body);
      for (const [t, side, rx, ry, colour] of f.marks) {
        const c = off(t, side * halfWidth(t));
        const q = spot(t);
        ctx.beginPath();
        ctx.ellipse(c[0], c[1], rx, ry, Math.atan2(q.fy, q.fx), 0, TAU);
        ctx.fillStyle = ink[colour];
        ctx.fill();
      }
      ctx.restore();

      if (f.dorsal) {
        const line = new Path2D();
        smooth(line, [0.36, 0.45, 0.54, 0.63, 0.72].map((t) => off(t, 0)), false);
        ctx.strokeStyle = ink[f.fins];
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.stroke(line);
      }

      ctx.fillStyle = ink[f.eye];
      for (const s of [1, -1]) {
        const c = off(0.1, s * halfWidth(0.1) * 0.62);
        ctx.beginPath();
        ctx.arc(c[0], c[1], 2, 0, TAU);
        ctx.fill();
      }
    }

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);

      /* a pellet, and the ring where one landed or was eaten */
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = ink.mint;
      for (const r of ripples) {
        const u = r.age / 0.9;
        ctx.globalAlpha = 0.7 * (1 - u);
        ctx.beginPath();
        ctx.arc(r.x, r.y, 4 + 24 * u, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = ink.mint;
      for (const p of pellets) {
        ctx.globalAlpha = Math.min(1, (STALE - p.age) / 2);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5 * Math.min(1, p.age * 6 + 0.3), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const f of fish) drawFish(f);
    }

    /* The page's blue and green, whichever look is on. */
    function readTheme() {
      const cs = getComputedStyle(root);
      const read = (name, or) => {
        ctx.fillStyle = or;
        ctx.fillStyle = cs.getPropertyValue(name).trim();   /* the canvas hands a colour back as #rrggbb */
        return /^#[0-9a-f]{6}$/.test(ctx.fillStyle) ? ctx.fillStyle : or;
      };
      ink.blue = read('--accent', '#6d9bff');
      ink.mint = read('--accent-2', '#4ee1c1');
      /* The pale edge: 40% of the blue in white, as round the sheep's wool. */
      ink.edge = '#' + [1, 3, 5].map((i) => {
        const v = parseInt(ink.blue.slice(i, i + 2), 16);
        return Math.round(255 - (255 - v) * 0.4).toString(16).padStart(2, '0');
      }).join('');
    }

    /* The pond is the window. A koi stays one size whatever the window's: smaller on a phone. */
    function fit() {
      if (!canvas) return;
      /* On a first visit Safari runs this before the stylesheet has arrived, and the layer has no
         place of its own yet. Until it has, go by the window, as the dots do. */
      const placed = getComputedStyle(canvas).position === 'fixed';
      const w = (placed && canvas.clientWidth) || window.innerWidth;
      const h = (placed && canvas.clientHeight) || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const now = w + ' ' + h + ' ' + dpr;
      if (now === sized) return;
      sized = now;
      scale = w < 700 || h < 500 ? SMALL : BIG;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      W = w / scale;
      H = h / scale;
      bank = Math.min(BANK, Math.min(W, H) * 0.3);
      shore = Math.min(SHORE, Math.min(W, H) / 4);
      /* A koi left far outside a window that has just shrunk is set back inside, body and all.
         One left just outside swims back by itself. */
      for (const f of fish) {
        const dx = f.x > W - 12 + bank ? W - 12 - f.x : 0, dy = f.y > H - 12 + bank ? H - 12 - f.y : 0;
        if (!dx && !dy) continue;
        f.x += dx;
        f.y += dy;
        for (const q of f.trail) { q.x += dx; q.y += dy; }
      }
      for (const p of pellets) {
        p.x = within(p.x, shore, W - shore);
        p.y = within(p.y, shore, H - shore);
      }
      draw();
    }

    function loop(ms) {
      frame = requestAnimationFrame(loop);
      const now = ms / 1000;
      /* About sixty frames a second is plenty, on a screen that could show twice that. */
      if (last && now - last < 0.014) return;
      const dt = Math.min(0.05, last ? now - last : 0.016);
      last = now;
      tick(dt);
      draw();
    }
    /* Swim while there is someone to see it, and they haven't asked for less motion. */
    function swim() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!canvas || document.hidden || lessMotion.matches) return;
      last = 0;
      frame = requestAnimationFrame(loop);
    }

    function arrive() {
      if (leaving) {              /* called back while on their way out */
        clearTimeout(leaving);
        leaving = 0;
      }
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'koi';
        canvas.setAttribute('aria-hidden', 'true');
        ctx = canvas.getContext('2d');
        tail = tail || new Path2D(TAIL);
        $('#grid').after(canvas);
        readTheme();
        sized = '';
        fit();
        time = Math.random() * 600;
        fish = SPECS.map((spec, i) => {
          const [x, y, a, seed] = STARTS[i];
          return makeFish(spec, x * W, y * H, a, seed);
        });
        for (let i = 0; i < 240; i++) tick(1 / 30);   /* start mid-swim, not in three straight lines */
        draw();
        window.addEventListener('resize', fit);
        /* The layer's own box can change with no word from the window: the stylesheet arriving
           after this has run, for one. So it is watched, and the colours are read again once the
           page has loaded. */
        if (window.ResizeObserver) {
          watch = new ResizeObserver(fit);
          watch.observe(canvas);
        }
        if (document.readyState !== 'complete') window.addEventListener('load', settle, { once: true });
        document.addEventListener('visibilitychange', swim);
        lessMotion.addEventListener('change', swim);
        void canvas.offsetWidth;    /* so they fade in from nothing */
      }
      canvas.classList.add('in');
      swim();
    }
    /* They fade out, and then their layer is taken away. */
    function leave() {
      if (!canvas || leaving) return;
      canvas.classList.remove('in');
      leaving = setTimeout(() => {
        leaving = 0;
        window.removeEventListener('resize', fit);
        window.removeEventListener('load', settle);
        if (watch) watch.disconnect();
        watch = null;
        document.removeEventListener('visibilitychange', swim);
        lessMotion.removeEventListener('change', swim);
        canvas.remove();
        canvas = ctx = null;
        swim();
        fish = [];
        pellets = [];
        ripples = [];
      }, lessMotion.matches ? 0 : 700);
    }
    const here = () => Boolean(canvas) && !leaving;

    /* A pellet dropped at this place in the window. All three race for it. */
    function feed(x, y) {
      if (!here() || lessMotion.matches) return;
      const at = { x: within(x / scale, shore, W - shore), y: within(y / scale, shore, H - shore), age: 0 };
      if (pellets.length < 12) pellets.push(at);
      ripples.push({ x: at.x, y: at.y, age: 0 });
    }
    /* After the theme changes: the same koi in the other colours. */
    function repaint() {
      if (!canvas) return;
      readTheme();
      draw();
    }
    /* Once the page has loaded: the layer's true size and the theme's true colours. */
    function settle() {
      fit();
      repaint();
    }

    return { arrive, leave, here, feed, repaint };
  })();

  /* ── Letters that decode themselves ─────────────────────────── */
  const GLYPHS = '01<>/\\[]{}#$%&*+=_';
  function scramble(el, ms = 800) {
    if (lessMotion.matches || el.dataset.busy) return;
    const final = el.dataset.text || (el.dataset.text = el.textContent);
    el.dataset.busy = '1';
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const shown = Math.floor(p * final.length);
      let out = '';
      for (let i = 0; i < final.length; i++) {
        const c = final[i];
        out += i < shown || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
      else { el.textContent = final; delete el.dataset.busy; }
    };
    requestAnimationFrame(step);
  }
  function decodes(el) {
    $$('[data-scramble]', el).forEach((n) => {
      scramble(n, 1100);
      n.addEventListener('pointerenter', () => scramble(n, 600));
    });
  }

  /* ── The night city ─────────────────────────────────────────────
     A skyline that stands behind the page once a visitor types night, until they type it again or
     clear the screen. It belongs to the dark look (Tide) only: typed in the light look, night
     turns the page dark first, and whenever the page is light the city is out of sight.
     It is drawn here from nothing, with no picture files, in the page's own two colours: four rows
     of buildings, far to near, a banded moon behind them, and water in front that mirrors their
     lights. It is the same city every time, because every measure comes from one fixed seed.
     It gets a layer of its own under the dots, standing on the bottom edge of the window. The city
     is drawn once for each window size and kept as a still picture. After that only the few things
     that move are drawn again, each over its own small patch: the lamps on the masts, a handful of
     windows going on and off, small lights crossing the sky, and the cursor on the sign with the
     site's name. Nothing draws while the tab is out of sight, and nothing about it is kept: reload
     the page and it is gone.
     For anyone who asks for less motion, it is the still picture. */
  const city = (() => {
    const TAU = Math.PI * 2;
    const SEED = 53355;
    /* The rows of buildings, far to near: how wide a building is, the gap to the next one, how
       high the row stands against the tallest, and how far one building's height strays. */
    const ROWS = [
      { minW: 13, maxW: 30, gap: [-3, 5], up: 1, lo: 0.6, hi: 1.12 },
      { minW: 20, maxW: 46, gap: [-5, 9], up: 0.8, lo: 0.55, hi: 1.12 },
      { minW: 30, maxW: 70, gap: [-6, 16], up: 0.58, lo: 0.5, hi: 1.15 },
      { minW: 56, maxW: 120, gap: [4, 70], up: 0.33, lo: 0.45, hi: 1.2 },
    ];
    /* The few great towers the skyline is known by, in the two far rows: the shape, where it
       stands across the window, and its height as a share of the height above the water. */
    const GREATS = [
      [['pin', 0.47, 0.44], ['needle', 0.615, 0.62], ['slab', 0.905, 0.55]],
      [['twin', 0.7, 0.66], ['ziggurat', 0.805, 0.6]],
      [], [],
    ];
    const TONES = [[24, 34, 56], [17, 25, 43], [11, 16, 28], [5, 7, 11]];   /* a row's walls, far to near */
    const WINDOWS = [0.5, 0.68, 0.85, 0.9];     /* how strongly a row's windows show */
    const PALE = [214, 232, 255];               /* a window lit white */
    const WHITE = [255, 255, 255];
    const UNLIT = [6, 9, 15];                   /* the face of a sign, behind its lights */
    /* The small lights that cross the sky. Each: how high above the water (a share of the
       window's height), where it comes in and goes out (shares of its width), points a second,
       the length of its trail, its colour (0 blue, 1 green), how far along it is at the start,
       and the seconds it stays away between crossings. They keep to the side away from the words. */
    const FLIERS = [
      [0.47, 0.5, 1.03, 14, 22, 0, 0.3, 9],
      [0.41, 1.03, 0.52, 11, 30, 1, 0.35, 13],
      [0.3, 0.5, 1.03, 9, 26, 1, 0.25, 7],
      [0.2, 0.76, 0.5, 8, 20, 0, 0.5, 11],
      [0.27, 1.03, 0.66, 12, 18, 0, 0.2, 15],
    ];
    /* On a phone the words lie across the whole window, so the lights fly low, among the towers. */
    const FLIERS_SMALL = [
      [0.11, 1.03, 0.38, 8, 18, 0, 0.5, 9],
      [0.17, 0.4, 1.05, 9, 20, 1, 0.55, 12],
    ];

    let canvas = null, ctx = null, still = null;
    let wanted = false, leaving = 0, fitting = 0, frame = 0, drawnAt = 0, began = 0;
    let w = 0, h = 0, dpr = 1, water = 0;
    let blue = [109, 155, 255], mint = [78, 225, 193], both = [94, 190, 224], page = [9, 11, 15];
    /* What moves. It is all found while the still picture is drawn. */
    let lamps = [], blinks = [], fliers = [], cursor = null, roofs = null, glows = [], dirty = [];
    /* The tallest the window has been at the width it has now. A phone's window shrinks while its
       keyboard is up and as Safari's bars come and go, and the city is drawn for the whole of it. */
    let seenW = window.innerWidth, seenH = window.innerHeight;
    window.addEventListener('resize', () => {
      if (window.innerWidth !== seenW) {
        seenW = window.innerWidth;
        seenH = window.innerHeight;
      } else seenH = Math.max(seenH, window.innerHeight);
    });

    const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
    const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
    const smooth = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    /* Numbers that look thrown but come out the same every time. */
    function dice(seed) {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    /* How tall the city stands at each place across the window: low on the left, where the words
       are, and high on the right. */
    const profile = (u) => 0.15 + 0.47 * smooth(0.26, 0.7, u) * (1 - 0.3 * smooth(0.87, 1, u));

    function readTheme() {
      const cs = getComputedStyle(root);
      const three = (name, or) => {
        const parts = cs.getPropertyValue(name).split(',').map(Number);
        return parts.length === 3 && parts.every(Number.isFinite) ? parts : or;
      };
      blue = three('--ripple', [109, 155, 255]);
      mint = three('--ripple-2', [78, 225, 193]);
      both = mix(blue, mint, 0.5);
      const bg = cs.getPropertyValue('--bg').trim();
      page = /^#[0-9a-f]{6}$/i.test(bg) ? [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16)) : [9, 11, 15];
    }

    /* ── The still picture ── */

    function build() {
      const small = w < 700;
      const G = Math.round(h - (small ? 96 : 118));      /* the waterline */
      const tall = small ? 0.5 : 1;
      /* One set of dice lays out the city. The other only picks what will move, so the city itself
         comes out the same whether or not anything does. */
      const r = dice(SEED), r2 = dice(SEED + 1);
      const pick = (list) => list[Math.floor(r() * list.length)];

      /* Everything above the water goes on a sheet of its own first, so the water can mirror it. */
      const sheet = document.createElement('canvas');
      sheet.width = canvas.width;
      sheet.height = canvas.height;
      const c = sheet.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      const all = [];       /* every building, in the order drawn: a later one stands in front */
      const maybe = [];     /* windows that may go on and off: its building's place in all, then x, y, width, height, colour, strength */
      const posts = [];     /* the lamps on masts: its building's place in all, then x, y, size, colour */
      let nameSign = null;

      /* ── The sky ── */
      let g = c.createLinearGradient(0, G - h * 0.72, 0, G);
      g.addColorStop(0, rgba(blue, 0));
      g.addColorStop(0.62, rgba(blue, 0.08));
      g.addColorStop(1, rgba(mix(blue, mint, 0.65), 0.19));
      c.fillStyle = g;
      c.fillRect(0, 0, w, G);

      const R = small ? w * 0.2 : Math.min(w * 0.15, h * 0.25);
      const mx = w * (small ? 0.7 : 0.755), my = G - (small ? h * 0.2 : h * 0.46);
      g = c.createRadialGradient(mx, my, R * 0.5, mx, my, R * 2.4);
      g.addColorStop(0, rgba(blue, 0.13));
      g.addColorStop(1, rgba(blue, 0));
      c.fillStyle = g;
      c.fillRect(mx - R * 2.4, my - R * 2.4, R * 4.8, R * 4.8);
      /* The moon: blue at the top, green at the bottom, cut into bands as it nears the water. */
      c.save();
      c.beginPath();
      c.rect(mx - R, my - R, 2 * R, R * 1.08);
      for (let y = my + R * 0.08, gap = R * 0.02, bar = R * 0.12; y < my + R; ) {
        y += gap;
        c.rect(mx - R, y, 2 * R, bar);
        y += bar;
        gap *= 1.5;
        bar *= 0.84;
      }
      c.clip();
      const dim = small ? 0.6 : 1;
      g = c.createLinearGradient(0, my - R, 0, my + R);
      g.addColorStop(0, rgba(blue, 0.34 * dim));
      g.addColorStop(0.55, rgba(both, 0.42 * dim));
      g.addColorStop(1, rgba(mint, 0.52 * dim));
      c.fillStyle = g;
      c.beginPath();
      c.arc(mx, my, R, 0, TAU);
      c.fill();
      c.restore();

      /* ── A building: blocks, slopes and masts, and how its windows are lit ── */
      const blank = (li) => ({ li, rects: [], polys: [], masts: [], x0: 1e9, x1: -1e9, top: 1e9,
        style: 'grid', tint: 0, lit: 1, signs: [], great: false });
      const addRect = (b, x, y, bw, bh) => {
        b.rects.push([x, y, bw, bh]);
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x + bw);
        b.top = Math.min(b.top, y);
      };
      const addPoly = (b, pts) => {
        b.polys.push(pts);
        pts.forEach(([x, y]) => {
          b.x0 = Math.min(b.x0, x);
          b.x1 = Math.max(b.x1, x);
          b.top = Math.min(b.top, y);
        });
      };
      const dress = (b) => {
        const k = r();
        b.style = k < 0.5 ? 'grid' : k < 0.67 ? 'bands' : k < 0.83 ? 'strips' : 'dark';
        const t = r();
        b.tint = t < 0.42 ? 0 : t < 0.8 ? 1 : 2;
        b.lit = 0.55 + r() * 0.9;
        return b;
      };

      function ordinary(li, x, bw, bh) {
        const b = dress(blank(li));
        const top = G - bh;
        addRect(b, x, top, bw, bh + 2);
        const kind = li === 3 ? pick(['flat', 'roof', 'roof', 'step']) :
          pick(['flat', 'flat', 'step', 'step', 'slant', 'mast', 'crown']);
        if (kind === 'step') {
          let cx = x, cw = bw, cy = top;
          const n = r() < 0.4 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const nw = cw * (0.42 + r() * 0.3), nh = bh * (0.05 + r() * 0.11);
            const nx = cx + (cw - nw) * (r() < 0.5 ? 0.5 : r());
            cy -= nh;
            addRect(b, nx, cy, nw, nh + 1);
            cx = nx;
            cw = nw;
          }
          if (r() < 0.55) b.masts.push([cx + cw / 2, cy, cy - bh * (0.05 + r() * 0.1)]);
        } else if (kind === 'slant') {
          const d = bw * (0.22 + r() * 0.4);
          addPoly(b, r() < 0.5 ? [[x, top + 1], [x, top - d], [x + bw, top + 1]] :
            [[x, top + 1], [x + bw, top - d], [x + bw, top + 1]]);
        } else if (kind === 'mast') {
          const at = x + bw * (0.3 + r() * 0.4);
          addRect(b, at - 3, top - 4, 6, 5);
          b.masts.push([at, top - 4, top - 4 - bh * (0.1 + r() * 0.2)]);
        } else if (kind === 'crown') {
          const pw = Math.max(2, bw * 0.16), ph = 5 + r() * 9;
          addRect(b, x, top - ph, pw, ph + 1);
          addRect(b, x + bw - pw, top - ph, pw, ph + 1);
        } else if (kind === 'roof') {
          /* What stands on a near roof: boxes, a tank on legs, a mast. */
          const n = 1 + Math.floor(r() * 3);
          for (let k = 0; k < n; k++) {
            const cw = 7 + r() * 16, ch = 4 + r() * 9;
            addRect(b, x + 3 + r() * Math.max(1, bw - cw - 6), top - ch, cw, ch + 1);
          }
          if (r() < 0.6) {
            const tx = x + 6 + r() * Math.max(1, bw - 30);
            addRect(b, tx, top - 20, 15, 11);
            addRect(b, tx + 1.5, top - 9, 1.5, 9);
            addRect(b, tx + 12, top - 9, 1.5, 9);
          }
          if (r() < 0.7) b.masts.push([x + 4 + r() * (bw - 8), top, top - 16 - r() * 26]);
        }
        /* A sign down one side of some of them. */
        if (li >= 1 && bw > 20 && bh > 70 && r() < (li === 3 ? 0.5 : 0.3)) {
          const sw = li === 1 ? 6 : li === 2 ? 8 : 11;
          const sh = Math.min(bh * 0.5, (li === 1 ? 26 : 34) + r() * (li === 3 ? 60 : 40));
          const side = r() < 0.5;
          b.signs.push(['neon', side ? x - sw * 0.35 : x + bw - sw * 0.65, top + 8 + r() * bh * 0.22, sw, sh, r() < 0.55 ? 1 : 0]);
        }
        return b;
      }

      function great(kind, u, share, li) {
        const b = blank(li);
        const cx = w * u, H = G * share * tall, top = G - H;
        b.style = 'bands';
        b.tint = 1;
        b.lit = 1.2;
        b.great = true;
        if (kind === 'needle') {
          addPoly(b, [[cx - 23, G + 2], [cx - 8, top], [cx + 8, top], [cx + 23, G + 2]]);
          addRect(b, cx - 13, top - 5, 26, 5);
          addRect(b, cx - 5, top - 26, 10, 22);
          b.masts.push([cx, top - 26, top - 26 - H * 0.2]);
          b.tint = 0;
        } else if (kind === 'twin') {
          addRect(b, cx - 26, top, 21, H + 2);
          addRect(b, cx + 5, top + H * 0.1, 21, H * 0.9 + 2);
          addRect(b, cx - 6, top + H * 0.24, 12, 7);
          addRect(b, cx - 6, top + H * 0.5, 12, 5);
          addPoly(b, [[cx - 26, top + 1], [cx - 26, top - 16], [cx - 5, top + 1]]);
          b.masts.push([cx + 15, top + H * 0.1, top + H * 0.1 - 34]);
          b.style = 'strips';
          b.tint = 0;
        } else if (kind === 'ziggurat') {
          addRect(b, cx - 46, G - H * 0.5, 92, H * 0.5 + 2);
          addRect(b, cx - 34, G - H * 0.72, 68, H * 0.23);
          addRect(b, cx - 22, G - H * 0.88, 44, H * 0.17);
          addRect(b, cx - 11, top, 22, H * 0.13);
          b.masts.push([cx, top, top - H * 0.16]);
          /* The site's own name in lights, where there is room for it. */
          if (!small) b.name = [cx - 37, G - H * 0.47, 74, 27];
          b.style = 'grid';
          b.tint = 0;
        } else if (kind === 'slab') {
          addRect(b, cx - 27, top, 54, H + 2);
          addPoly(b, [[cx - 27, top + 1], [cx + 27, top - 24], [cx + 27, top + 1]]);
          b.masts.push([cx + 21, top - 21, top - 21 - 40]);
          b.signs.push(['line', cx - 16, top + 12, 2.5, H * 0.62, 1]);
          b.style = 'strips';
          b.tint = 1;
        } else if (kind === 'pin') {
          addRect(b, cx - 9, top, 18, H + 2);
          addRect(b, cx - 4, top - 14, 8, 14);
          b.masts.push([cx, top - 14, top - 14 - H * 0.22]);
          b.style = 'grid';
          b.tint = 1;
        }
        return b;
      }

      function outline(b) {
        const p = new Path2D();
        b.rects.forEach(([x, y, bw, bh]) => p.rect(x, y, bw, bh));
        b.polys.forEach((pts) => {
          p.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
          p.closePath();
        });
        return p;
      }
      /* The colour of one lit window: mostly the building's own, now and then another. */
      const tintOf = (b, roll) => {
        const k = roll();
        if (b.tint === 0) return k < 0.7 ? blue : k < 0.88 ? PALE : mint;
        if (b.tint === 1) return k < 0.7 ? mint : k < 0.88 ? PALE : blue;
        return k < 0.4 ? PALE : k < 0.7 ? blue : mint;
      };

      function sign(s) {
        const [kind, x, y, sw, sh, which] = s;
        const col = which ? mint : blue;
        c.save();
        c.shadowColor = rgba(col, 0.95);
        c.shadowBlur = (kind === 'line' ? 10 : 13) * dpr;
        if (kind === 'line') {
          c.fillStyle = rgba(col, 0.675);
          c.fillRect(x, y, sw, sh);
        } else if (kind === 'neon') {
          /* A tall sign: a lit frame, and marks down it that stand for writing. */
          c.fillStyle = rgba(UNLIT, 0.78);
          c.fillRect(x, y, sw, sh);
          c.strokeStyle = rgba(col, 0.9);
          c.lineWidth = 1;
          c.strokeRect(x + 0.5, y + 0.5, sw - 1, sh - 1);
          const gs = sw - 4, n = Math.floor((sh - 3) / (gs + 2.5)), q = gs / 3;
          c.shadowBlur = 5 * dpr;
          c.fillStyle = rgba(col, 0.9);
          for (let k = 0; k < n; k++) {
            const gy = y + 3 + k * (gs + 2.5);
            for (let i = 0; i < 9; i++) {
              if (r() < 0.56) c.fillRect(x + 2 + (i % 3) * q, gy + Math.floor(i / 3) * q, q + 0.2, q + 0.2);
            }
          }
        } else if (kind === 'board') {
          const gr = c.createLinearGradient(x, y, x + sw, y + sh);
          gr.addColorStop(0, rgba(blue, 0.62));
          gr.addColorStop(1, rgba(mint, 0.62));
          c.shadowColor = rgba(both, 0.9);
          c.shadowBlur = 20 * dpr;
          c.fillStyle = gr;
          c.fillRect(x, y, sw, sh);
          c.shadowBlur = 0;
          c.fillStyle = rgba(page, 0.3);
          for (let yy = y + 2; yy < y + sh; yy += 3) c.fillRect(x, yy, sw, 1);
        } else if (kind === 'bars') {
          c.fillStyle = rgba(UNLIT, 0.8);
          c.fillRect(x, y, sw, sh);
          c.strokeStyle = rgba(col, 0.81);
          c.lineWidth = 1;
          c.strokeRect(x + 0.5, y + 0.5, sw - 1, sh - 1);
          c.shadowBlur = 5 * dpr;
          const n = Math.floor((sw - 6) / 5);
          for (let k = 0; k < n; k++) {
            const bh = (sh - 8) * (0.25 + r() * 0.75);
            c.fillStyle = rgba(mix(blue, mint, k / Math.max(1, n - 1)), 0.9);
            c.fillRect(x + 4 + k * 5, y + sh - 4 - bh, 3, bh);
          }
        }
        c.restore();
      }

      function building(b) {
        const li = b.li, tone = TONES[li], top = b.top;
        const place = all.push(b) - 1;
        if (b.name) nameSign = [place, ...b.name];
        const path = outline(b);
        const gr = c.createLinearGradient(0, top, 0, G);
        gr.addColorStop(0, rgba(tone, 1));
        gr.addColorStop(1, rgba(mix(tone, both, 0.16 - li * 0.045), 1));
        c.fillStyle = gr;
        c.fill(path);
        b.masts.forEach(([x, y0, y1]) => c.fillRect(x - (li === 3 ? 0.8 : 0.5), y1, li === 3 ? 1.6 : 1, y0 - y1 + 1));

        /* The lit windows: a grid of them, lines of light along the floors, or strips down the face. */
        c.save();
        c.clip(path);
        const cw = [4, 5, 7, 10][li], ch = [5, 6.5, 8.5, 12][li];
        const ww = [1.6, 2.2, 3.1, 4.6][li], wh = [2.2, 2.8, 3.7, 6][li];
        const strong = WINDOWS[li];
        if (b.style === 'grid' || b.style === 'dark') {
          const p = (b.style === 'dark' ? 0.035 : [0.23, 0.25, 0.25, 0.19][li]) * b.lit;
          for (let y = top + ch * 0.7; y < G - 3; y += ch) {
            const floor = r() < 0.1 ? 2.6 : 1;
            for (let x = b.x0 + cw * 0.45; x < b.x1 - ww; x += cw) {
              if (r() > p * floor) {
                /* A dark window. A few of them will go on and off. */
                if (li >= 1 && b.style === 'grid' && r2() < 0.02 &&
                    b.rects.some(([rx, ry, rw, rh]) => x >= rx && x + ww <= rx + rw && y >= ry && y + wh <= ry + rh)) {
                  maybe.push([place, x, y, ww, wh, tintOf(b, r2), (0.35 + r2() * 0.45) * strong]);
                }
                continue;
              }
              c.fillStyle = rgba(tintOf(b, r), (0.22 + r() * 0.6) * strong);
              c.fillRect(x, y, ww, wh);
            }
          }
        } else if (b.style === 'bands') {
          for (let y = top + ch; y < G - 3; y += ch * (b.great ? 1.5 : 1.25)) {
            if (r() < 0.25) continue;
            const col = tintOf(b, r);
            c.fillStyle = rgba(col === PALE ? blue : col, (r() < 0.14 ? 0.5 : 0.12 + r() * 0.2) * strong);
            c.fillRect(b.x0 + 1, y, b.x1 - b.x0 - 2, li >= 2 ? 1.5 : 1);
          }
        } else {
          for (let x = b.x0 + cw * 0.6; x < b.x1 - 1; x += cw * 1.25) {
            const col = tintOf(b, r), a = (0.1 + r() * 0.26) * strong;
            let y = top + 3 + r() * 20;
            while (y < G - 4) {
              const run = 14 + r() * 70;
              c.fillStyle = rgba(col, a * (r() < 0.2 ? 2 : 1));
              c.fillRect(x, y, li >= 2 ? 1.5 : 1, Math.min(run, G - 4 - y));
              y += run + 3 + r() * 16;
            }
          }
        }
        c.restore();

        /* A line of light along each roof, and a lamp on top of most masts. */
        c.fillStyle = rgba(li === 3 ? mint : blue, 0.2 * (li === 0 ? 0.6 : 1));
        b.rects.forEach(([x, y, bw], i) => { if (i === 0 || y < G - 8) c.fillRect(x, y, bw, 1); });
        b.masts.forEach(([x, , y1]) => {
          if (r() < 0.3) return;
          posts.push([place, x, y1, li === 3 ? 1.7 : 1.3, r() < 0.6 ? 1 : 0]);
        });
        b.signs.forEach(sign);
      }

      /* A beam of light standing up from a tower. */
      function beam(x, y, len, col) {
        let gr = c.createLinearGradient(0, y, 0, y - len);
        gr.addColorStop(0, rgba(col, 0.26));
        gr.addColorStop(1, rgba(col, 0));
        c.fillStyle = gr;
        c.fillRect(x - 0.75, y - len, 1.5, len);
        gr = c.createLinearGradient(0, y, 0, y - len * 0.8);
        gr.addColorStop(0, rgba(col, 0.042));
        gr.addColorStop(1, rgba(col, 0));
        c.fillStyle = gr;
        c.fillRect(x - 7, y - len * 0.8, 14, len * 0.8);
      }
      /* Haze over the feet of a row, so the rows behind it stand back. */
      function fog(strength) {
        const gr = c.createLinearGradient(0, G - h * 0.42, 0, G);
        gr.addColorStop(0, rgba(both, 0));
        gr.addColorStop(1, rgba(both, 0.1 * strength));
        c.fillStyle = gr;
        c.fillRect(0, G - h * 0.42, w, h * 0.42);
      }

      ROWS.forEach((row, li) => {
        const list = [];
        let x = -30 - r() * 30;
        while (x < w + 20) {
          const bw = row.minW + r() * (row.maxW - row.minW);
          const u = (x + bw / 2) / w;
          const bh = Math.max(10, profile(u) * G * tall * row.up * (row.lo + r() * (row.hi - row.lo)));
          list.push(ordinary(li, x, bw, bh));
          x += bw + row.gap[0] + r() * (row.gap[1] - row.gap[0]);
        }
        if (!small || li === 1) GREATS[li].forEach(([kind, u, share]) => list.push(great(kind, u, share, li)));
        /* A lit board on a few of the nearer faces, on the side away from the words. */
        if (li >= 2) {
          let boards = 0;
          list.forEach((b) => {
            const bw = b.x1 - b.x0;
            if (b.great || boards >= 2 || b.x0 < w * 0.5 || bw < 44 || G - b.top < 70 || r() < 0.45) return;
            boards++;
            const sw = Math.min(bw - 12, 34 + r() * 30), sh = 16 + r() * 12;
            b.signs.push([boards === 1 && li === 2 ? 'board' : 'bars', b.x0 + (bw - sw) / 2, b.top + 9 + r() * 12, sw, sh, li === 3 ? 1 : 0]);
          });
        }
        list.forEach(building);
        if (li === 0) {
          beam(w * 0.615, G - G * 0.62 * tall - 30, h * 0.2, mint);
          beam(w * 0.905 + 21, G - G * 0.55 * tall - 60, h * 0.16, blue);
        }
        if (li === 1) beam(w * 0.805, G - G * 0.6 * tall * 1.16, h * 0.2, mint);
        if (li < 3) fog([1, 0.8, 0.55][li]);
      });

      /* Is this patch behind a building that was drawn later, and so stands in front of it? */
      const overlaps = (x, y, bw, bh, [rx, ry, rw, rh]) => x < rx + rw && x + bw > rx && y < ry + rh && y + bh > ry;
      const boxOf = (pts) => {
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      };
      const hidden = (place, x, y, bw, bh) => {
        for (let i = place + 1; i < all.length; i++) {
          const b = all[i];
          if (x > b.x1 + 8 || x + bw < b.x0 - 8 || y + bh < b.top) continue;
          if (b.rects.some((box) => overlaps(x, y, bw, bh, box))) return true;
          if (b.polys.some((pts) => overlaps(x, y, bw, bh, boxOf(pts)))) return true;
          if (b.signs.some(([, sx, sy, sw, sh]) => overlaps(x, y, bw, bh, [sx - 2, sy - 2, sw + 4, sh + 4]))) return true;
        }
        return false;
      };

      /* The sign with the site's name goes up last, and only if nothing stands in front of it. */
      cursor = null;
      if (nameSign && !hidden(nameSign[0], nameSign[1] - 3, nameSign[2] - 3, nameSign[3] + 6, nameSign[4] + 6)) {
        const [, x, y, sw, sh] = nameSign;
        const k = (sh - 11) / 192.63;               /* the logo is 192.63 of its own units tall */
        const lw = 541.6 * k, left = x + (sw - lw - 7) / 2, base = y + 5.5 + 146.32 * k;
        c.save();
        c.fillStyle = rgba(UNLIT, 0.82);
        c.fillRect(x, y, sw, sh);
        c.shadowColor = rgba(both, 0.9);
        c.shadowBlur = 16 * dpr;
        c.strokeStyle = rgba(both, 0.9);
        c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, sw - 1, sh - 1);
        c.translate(left - 8 * k, base);
        c.scale(k, k);
        c.shadowBlur = 8 * dpr;
        $$('#logo-name path').forEach((el) => {
          const cls = el.getAttribute('class') || '';
          const col = cls.includes('num') ? blue : cls.includes('prompt') ? mint : [226, 236, 252];
          c.shadowColor = rgba(col, 0.8);
          c.fillStyle = rgba(col, 0.95);
          c.fill(new Path2D(el.getAttribute('d')));
        });
        c.restore();
        cursor = [left + lw + 1.5, base - 138 * k, 4.5, 138 * k];
      }

      /* ── The still picture: the city, and its reflection in the water ── */
      still = document.createElement('canvas');
      still.width = canvas.width;
      still.height = canvas.height;
      const s = still.getContext('2d');
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.save();
      s.beginPath();
      s.rect(0, 0, w, G);
      s.clip();
      s.drawImage(sheet, 0, 0, w, h);
      s.restore();

      const deep = h - G;
      s.save();
      s.beginPath();
      s.rect(0, G, w, deep);
      s.clip();
      s.translate(0, G);
      s.scale(1, -0.62);
      s.translate(0, -G);
      [[-1.6, 0.3], [0, 0.4], [1.6, 0.3]].forEach(([off, a]) => {
        s.globalAlpha = a;
        s.drawImage(sheet, off, 0, w, h);
      });
      s.restore();
      /* Ripples break the reflection up, and it sinks into the dark toward the bottom. */
      for (let y = G + 2; y < h; y += 3) {
        s.fillStyle = rgba(page, 0.25 + 0.35 * r());
        s.fillRect(0, y, w, 1);
      }
      g = s.createLinearGradient(0, G, 0, h);
      g.addColorStop(0, rgba(page, 0.05));
      g.addColorStop(0.75, rgba(page, 0.8));
      g.addColorStop(1, rgba(page, 0.95));
      s.fillStyle = g;
      s.fillRect(0, G, w, deep);
      g = s.createLinearGradient(0, G - 5, 0, G + 5);
      g.addColorStop(0, rgba(mint, 0));
      g.addColorStop(0.5, rgba(mint, 0.22));
      g.addColorStop(1, rgba(mint, 0));
      s.fillStyle = g;
      s.fillRect(0, G - 5, w, 10);

      /* ── What moves ── */
      water = G;
      /* The lamps: each glows and dims in its own time. */
      lamps = posts.filter(([place, x, y]) => !hidden(place, x - 2, y - 2, 4, 4))
        .map(([, x, y, size, which]) => [x, y, size / 1.3, which, 0.7 + r2() * 0.9, r2() * TAU]);
      /* The windows that go on and off: no more than there is room to notice. */
      const most = small ? 26 : 70;
      const signed = (place, x, y, bw, bh) =>
        all[place].signs.some(([, sx, sy, sw, sh]) => overlaps(x, y, bw, bh, [sx - 3, sy - 3, sw + 6, sh + 6])) ||
        (cursor && nameSign && overlaps(x, y, bw, bh, [nameSign[1] - 3, nameSign[2] - 3, nameSign[3] + 6, nameSign[4] + 6]));
      const free = maybe.filter(([place, x, y, bw, bh]) =>
        !signed(place, x, y, bw, bh) && !hidden(place, x - 1, y - 1, bw + 2, bh + 2));
      const every = Math.max(1, Math.ceil(free.length / most));
      blinks = free.filter((_, i) => i % every === 0)
        .map(([, x, y, bw, bh, col, strength]) => {
          const round = 10 + r2() * 26;
          return [x, y, bw, bh, col, strength, round, r2() * round];
        });
      fliers = small ? FLIERS_SMALL : FLIERS;
      /* How high the two near rows stand at each point across the window. A light in the sky is
         only seen above them: lower down, it is behind them. */
      roofs = new Float32Array(Math.ceil(w) + 2).fill(G);
      all.forEach((b) => {
        if (b.li < 2) return;
        b.rects.concat(b.polys.map(boxOf)).forEach(([x, y, bw]) => {
          for (let i = Math.max(0, Math.floor(x)); i <= Math.min(roofs.length - 1, Math.ceil(x + bw)); i++) {
            if (y < roofs[i]) roofs[i] = y;
          }
        });
      });
      /* A lamp's glow in each of the two colours, drawn once and stamped where it is wanted. */
      glows = [blue, mint].map((col) => {
        const dot = document.createElement('canvas');
        dot.width = dot.height = Math.round(28 * dpr);
        const d = dot.getContext('2d');
        d.setTransform(dpr, 0, 0, dpr, 0, 0);
        d.shadowColor = rgba(col, 1);
        d.shadowBlur = 8 * dpr;
        d.fillStyle = rgba(mix(col, WHITE, 0.35), 0.95);
        d.beginPath();
        d.arc(14, 14, 1.3, 0, TAU);
        d.fill();
        return dot;
      });
    }

    /* ── The moving parts ── */

    /* Put a patch of the window back to the still picture. Measured in the screen's own dots, so
       no edge is left half wiped. */
    function wipe(x, y, bw, bh) {
      const x0 = Math.max(0, Math.floor(x * dpr)), y0 = Math.max(0, Math.floor(y * dpr));
      const x1 = Math.min(canvas.width, Math.ceil((x + bw) * dpr)), y1 = Math.min(canvas.height, Math.ceil((y + bh) * dpr));
      if (x1 <= x0 || y1 <= y0) return;
      ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
      ctx.drawImage(still, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    /* Draw what moves as it stands this many seconds in. Held still, the lamps are simply lit. */
    function paint(t, held) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      dirty.forEach(([x, y, bw, bh]) => wipe(x, y, bw, bh));
      dirty = [];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      /* A window comes on, stays a while, and goes off again. */
      for (const [x, y, bw, bh, col, strength, round, lead] of blinks) {
        const at = (t + lead) % round, lit = round * 0.42;
        if (at >= lit) continue;
        ctx.fillStyle = rgba(col, strength * Math.min(1, at / 0.7, (lit - at) / 0.7));
        ctx.fillRect(x, y, bw, bh);
        dirty.push([x - 1, y - 1, bw + 2, bh + 2]);
      }
      for (const [x, y, size, which, speed, lead] of lamps) {
        ctx.globalAlpha = held ? 1 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * speed + lead));
        ctx.drawImage(glows[which], x - 14 * size, y - 14 * size, 28 * size, 28 * size);
        dirty.push([x - 14 * size, y - 14 * size, 28 * size, 28 * size]);
      }
      ctx.globalAlpha = 1;
      /* A small light crossing the sky, its trail behind it. */
      for (const [lift, from, to, speed, len, which, start, rest] of fliers) {
        const far = Math.abs(to - from) * w, way = to > from ? 1 : -1;
        const gone = ((t + start * far / speed) % (far / speed + rest)) * speed;
        if (gone > far) continue;
        const x = from * w + way * gone, y = water - h * lift;
        const col = which ? mint : blue;
        const fade = Math.min(1, gone / 40, (far - gone) / 40);
        for (let k = 0; k < len; k += 2) {
          const tx = x - way * k;
          if (tx < 1 || tx >= w - 1 || y >= roofs[tx | 0] - 1) continue;
          ctx.fillStyle = rgba(col, 0.75 * fade * (1 - k / len));
          ctx.fillRect(way > 0 ? tx - 2 : tx, y - 0.5, 2, 1);
        }
        if (x >= 2 && x < w - 2 && y < roofs[x | 0] - 1 && y < roofs[(x - 2) | 0] - 1 && y < roofs[(x + 2) | 0] - 1) {
          ctx.globalAlpha = fade;
          ctx.drawImage(glows[which], x - 14, y - 14, 28, 28);
          ctx.fillStyle = rgba(mix(col, WHITE, 0.5), 0.95);
          ctx.fillRect(x - 1.5, y - 1, 3, 2);
          ctx.globalAlpha = 1;
        }
        dirty.push([Math.min(x, x - way * len) - 16, y - 16, len + 32, 32]);
      }
      /* The cursor on the sign blinks, as the one in the prompt does. */
      if (cursor && (held || t % 1.06 < 0.53)) {
        const [x, y, bw, bh] = cursor;
        ctx.save();
        ctx.shadowColor = rgba(mint, 0.8);
        ctx.shadowBlur = 6 * dpr;
        ctx.fillStyle = rgba(mint, 0.95);
        ctx.fillRect(x, y, bw, bh);
        ctx.restore();
        dirty.push([x - 10, y - 10, bw + 20, bh + 20]);
      }
    }

    function loop(ms) {
      frame = requestAnimationFrame(loop);
      if (ms - drawnAt < 33) return;      /* thirty times a second is plenty for things this slow */
      drawnAt = ms;
      paint((ms - began) / 1000, false);
    }
    /* Keep the lights moving while there is someone to see them, and they haven't asked for less motion. */
    function run() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!canvas || !still || document.hidden) return;
      if (lessMotion.matches) { paint(0, true); return; }
      if (!began) began = performance.now();
      drawnAt = 0;
      frame = requestAnimationFrame(loop);
    }

    /* Draw the city for the window as it is now. */
    function fit(anyway) {
      /* With a mouse, the window as it is. Under a finger, the window at its tallest: the city
         stands on the bottom edge, so while the keyboard is up its top is simply out of sight, and
         it is not drawn again a little taller each time Safari's bars come and go. */
      const touch = !finePointer.matches;
      const nw = window.innerWidth, nh = touch ? Math.max(seenH, window.innerHeight) : window.innerHeight;
      if (anyway !== true && still && nw === w && (touch ? nh - h < 130 : nh === h)) return;
      w = nw;
      h = nh;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      readTheme();
      build();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(still, 0, 0);
      dirty = [];
      paint(began ? (performance.now() - began) / 1000 : 0, lessMotion.matches);
    }
    /* A window being dragged to a new size is drawn for once it comes to rest. */
    function refit() {
      clearTimeout(fitting);
      fitting = setTimeout(fit, 140);
    }

    function show() {
      if (leaving) {              /* called back while on its way out */
        clearTimeout(leaving);
        leaving = 0;
      }
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'city';
        canvas.setAttribute('aria-hidden', 'true');
        ctx = canvas.getContext('2d');
        $('#grid').before(canvas);
        fit(true);
        window.addEventListener('resize', refit);
        document.addEventListener('visibilitychange', run);
        lessMotion.addEventListener('change', run);
        void canvas.offsetWidth;    /* so it fades in from nothing */
      }
      canvas.classList.add('in');
      run();
    }
    /* It fades out, and then its layer is taken away. */
    function hide() {
      if (!canvas || leaving) return;
      canvas.classList.remove('in');
      leaving = setTimeout(() => {
        leaving = 0;
        clearTimeout(fitting);
        window.removeEventListener('resize', refit);
        document.removeEventListener('visibilitychange', run);
        lessMotion.removeEventListener('change', run);
        canvas.remove();
        canvas = ctx = still = roofs = cursor = null;
        lamps = [];
        blinks = [];
        glows = [];
        dirty = [];
        began = 0;
        run();
      }, lessMotion.matches ? 0 : 1000);
    }

    /* Night comes: the city shows, as long as the page is dark. */
    function arrive() {
      wanted = true;
      if (currentTheme() !== 'light') show();
    }
    function leave() {
      wanted = false;
      hide();
    }
    const here = () => wanted && Boolean(canvas) && !leaving;
    /* After the theme changes: the city steps out for the light look, and back in for the dark. */
    function repaint() {
      if (!wanted) return;
      if (currentTheme() === 'light') hide();
      else show();
    }

    return { arrive, leave, here, repaint };
  })();

  /* ── One background at a time ───────────────────────────────────
     The koi and the night city never share the page. While the city is up, the koi are away. The
     rest of the time the page is the koi's, unless the visitor has sent them off: so they come
     back by themselves when the city's lights go off, and while the page is light, where the city
     is never seen. One fades out as the other fades in, and that is the only time both are there.
     Nothing about this is kept either. */
  const scene = (() => {
    /* Whether the visitor wants the koi, city or no city. For anyone who asks for less motion
       they are not wanted until asked for. */
    let wanted = !lessMotion.matches;
    /* Put the right one behind the page. Says whether that is the koi. */
    function sort() {
      const swim = wanted && !city.here();
      if (!swim) pond.leave();
      else if (!pond.here()) pond.arrive();
      return swim;
    }
    /* The visitor calls the koi (true) or sends them off (false). Called while the city is up,
       they take the page from it: its lights go off. */
    function koi(yes) {
      wanted = yes;
      if (yes && city.here()) city.leave();
      return sort();
    }
    return { sort, koi };
  })();

  /* ── The terminal ───────────────────────────────────────────────
     The whole page. A place's name is the id of its section in "shelf" in index.html: typing or
     tapping the name prints a copy of that section under the prompt.
     To add a place: a line here, a row in the list and a section in "shelf" in index.html, and a
     button in "keys". */
  const PLACES = [
    ['stonefold', 'budget, planner, calendar, reminders, notes'],
    ['otto', 'Mac window layouts'],
    ['code', 'Otto\'s source'],
    ['privacy', 'what this site keeps'],
  ];
  const EXTRAS = [
    ['ls', 'every place on this site'],
    ['theme', 'flip light and dark'],
    ['koi', 'send the koi off, or call them back'],
    ['clear', 'wipe the screen'],
    ['home', 'back to the start'],
  ];

  function terminal() {
    const intro = $('#intro'), log = $('#log'), form = $('#prompt'), input = $('#cmd'), keys = $('.keys');
    if (!log || !form || !input) return;
    const typed = $('.typed', form), typedA = $('#typed-a'), typedB = $('#typed-b'), cursor = $('#cursor');
    const shelf = new Map($$('[data-place]').map((s) => [s.id, s]));
    const names = [...PLACES, ...EXTRAS].map(([name]) => name).concat('help', 'whoami');
    const past = [];
    let at = 0, entry = null, shown = '', tapping = false;

    const SVG = 'http://www.w3.org/2000/svg';
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    /* The small logo that stands in front of a command once it has been run. */
    function mark() {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('class', 'logo logo--sm');
      svg.setAttribute('viewBox', '8 -146.32 541.6 192.63');
      svg.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS(SVG, 'use');
      use.setAttribute('href', '#logo-name');
      svg.appendChild(use);
      return svg;
    }
    const say = (text, cls) => entry.appendChild(el('p', 'line' + (cls ? ' ' + cls : ''), text));
    /* A name that can be tapped, and what it is. */
    function row(name, note, slash) {
      const line = el('div', 'row');
      const a = el('a', '', name + (slash ? '/' : ''));
      a.href = '#' + name;
      a.dataset.cmd = name;
      line.append(a, el('span', 'dim', note));
      return entry.appendChild(line);
    }
    /* Print a place: a copy of its section, without the command line written above it there. */
    function print(name) {
      const box = el('div', 'printout');
      Array.from(shelf.get(name).cloneNode(true).children).forEach((child) => {
        if (!child.classList.contains('cmdline')) box.appendChild(child);
      });
      entry.appendChild(box);
      shown = name;
    }
    const tidy = (name) => (name || '').replace(/^\.?\//, '').replace(/\/$/, '');
    function wipe() {
      log.textContent = '';
      window.scrollTo({ top: 0, behavior: 'instant' });
      return 'wiped';
    }

    const commands = {
      help() {
        PLACES.forEach(([name, note]) => row(name, note));
        EXTRAS.forEach(([name, note]) => row(name, note));
      },
      ls() { PLACES.forEach(([name, note]) => row(name, note, true)); },
      whoami() {
        const top = $('#top');
        const line = el('p', 'headline');
        Array.from($('.headline', top).childNodes).forEach((n) => line.appendChild(n.cloneNode(true)));
        entry.append(line, $('.counts', top).cloneNode(true));
        decodes(line);
      },
      who() {
        say('visitor');
        say('No cookies and no analytics here, so that is all this site knows.', 'dim');
      },
      stonefold() { print('stonefold'); },
      otto() { print('otto'); },
      code() { print('code'); },
      privacy() { print('privacy'); },
      projects() { print('stonefold'); print('otto'); shown = 'projects'; },
      git() { commands.code(); },
      open(name) {
        const place = tidy(name);
        if (shelf.has(place)) commands[place]();
        else if (!place || place === '~') return commands.home();
        else say('no such place: ' + place + '. Try ls.', 'err');
        return undefined;
      },
      cd(name) { return commands.open(name); },
      cat(name) { return commands.open(name || '?'); },
      theme() {
        setTheme(currentTheme() === 'light' ? 'dark' : 'light');
        say('theme: ' + lookName(), 'ok');
      },
      tide() { setTheme('dark'); say('theme: tide', 'ok'); },
      frost() { setTheme('light'); say('theme: frost', 'ok'); },
      clear() {
        intro.hidden = true;
        return wipe();
      },
      home() {
        intro.hidden = false;
        city.leave();
        scene.sort();
        return wipe();
      },
      /* The koi are there from the start. This sends them off, and calls them back. Called while
         the night city is up, they take its place: the two never share the page (see scene). */
      koi() {
        if (pond.here()) {
          scene.koi(false);
          say('0 koi · 0 cookies', 'ok');
          say('Type koi to call them back.', 'dim');
          return;
        }
        const lit = city.here();
        scene.koi(true);
        say('3 koi · 0 cookies', 'ok');
        if (lit) say('The city turned its lights off for them.', 'dim');
        say(lessMotion.matches
          ? 'Holding still, as your device asks for less motion. Type koi again to send them off.'
          : 'Tap an empty spot to feed them. Type koi again to send them off.', 'dim');
      },
      /* Not in help or on a key: a visitor finds it or doesn't. Typed again, it turns the lights
         off, and so does home; clear leaves them on, with the words out of the city's way. The
         city is for the dark look only, so typed in the light one it brings the dark. The koi make
         way for the city, and come back when its lights go off, unless they had been sent off. */
      night() {
        if (city.here()) {
          city.leave();
          say('city lights off · 0 cookies', 'ok');
          if (scene.sort()) say('The koi are back.', 'dim');
          return;
        }
        const swimming = pond.here();
        if (currentTheme() === 'light') {
          setTheme('dark');
          say('theme: tide', 'ok');
        }
        city.arrive();
        scene.sort();
        say('city lights on · 0 cookies', 'ok');
        say(swimming
          ? 'The koi made way for the city. Type night again to call them back.'
          : 'Type night again to turn them off.', 'dim');
      },
      sudo() { say('Nice try.', 'err'); },
      exit() { say('There is no leaving. Try ls.', 'dim'); },
    };

    const pad = 22;
    /* How much of the page is in sight: the window, less a phone's keyboard while it is up.
       (Safari's innerHeight doesn't say: with the keyboard up it changes as the page scrolls.)
       Times scale, so pinching to zoom in makes no difference. */
    const view = window.visualViewport;
    const inSight = () => (view ? view.height * view.scale : window.innerHeight);
    /* Where to scroll to so the prompt sits just above the row of keys. */
    const atPrompt = () =>
      form.getBoundingClientRect().bottom + window.scrollY + pad + (keys ? keys.offsetHeight : 0) - inSight();
    function scroll(top, atOnce) {
      window.scrollTo({ top: Math.max(0, top), behavior: atOnce || lessMotion.matches ? 'instant' : 'smooth' });
    }
    /* Bring what was just printed into view: its first line stays on screen, and the prompt under
       it too when there is room for both. */
    function show(node, atOnce) {
      scroll(Math.min(node.getBoundingClientRect().top + window.scrollY - pad, atPrompt()), atOnce);
    }
    /* Bring the prompt back if it is out of sight. If it isn't, the page stays where it is. */
    function showPrompt(atOnce) {
      const box = form.getBoundingClientRect();
      const end = Math.min(inSight(), keys ? keys.getBoundingClientRect().top : Infinity);
      if (box.top < 0 || box.bottom > end) scroll(atPrompt(), atOnce);
    }
    /* The address follows the place on show, so the page can be linked to with it open.
       Nothing is stored: the address is all there is. */
    function address(place) {
      try {
        history.replaceState(null, '', place ? '#' + place : location.pathname + location.search);
      } catch (err) { /* A browser that won't: the address just stays as it was. */ }
    }

    function run(raw, atOnce) {
      const text = raw.trim().slice(0, 60);
      if (!text) return;
      entry = el('section', 'entry printed');
      const echo = el('p', 'cmdline');
      echo.append(mark(), document.createTextNode(' ' + text));
      entry.appendChild(echo);
      if (past[past.length - 1] !== text) past.push(text);
      at = past.length;
      shown = '';

      const [first, ...rest] = text.toLowerCase().split(/\s+/);
      const name = tidy(first);
      let wiped = false;
      if (Object.prototype.hasOwnProperty.call(commands, name)) wiped = commands[name](...rest) === 'wiped';
      else {
        say('command not found: ' + first, 'err');
        say('Type help, or tap a name below.', 'dim');
      }
      if (!wiped) {
        log.appendChild(entry);
        show(entry, atOnce);
      }
      /* A command that shows no place (help, theme) leaves the address as it was. */
      if (shown || wiped) address(shown);
    }

    /* ── The prompt ── */

    /* Show what the unseen field holds, with the cursor block where its cursor is. */
    function sync(fresh) {
      const text = input.value;
      const here = document.activeElement === input && input.selectionStart != null ? input.selectionStart : text.length;
      typedA.textContent = text.slice(0, here);
      typedB.textContent = text.slice(here);
      typed.classList.toggle('has-text', text.length > 0);
      cursor.classList.toggle('mid', here < text.length);
      typed.scrollLeft = typed.scrollWidth;
      if (!fresh) return;
      /* A key was just pressed: the cursor shows solid for a moment before it blinks again. */
      cursor.classList.remove('blink');
      void cursor.offsetWidth;
      cursor.classList.add('blink');
    }
    /* A tapped name is typed into the prompt, quickly, and then run. */
    async function tap(text) {
      if (tapping) return;
      if (lessMotion.matches) { run(text); return; }
      tapping = true;
      input.value = '';
      for (const letter of text) {
        input.value += letter;
        sync(true);
        await wait(24);
      }
      await wait(110);
      input.value = '';
      sync();
      tapping = false;
      run(text);
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (tapping) return;
      const text = input.value;
      input.value = '';
      sync();
      run(text);
    });
    input.addEventListener('input', () => {
      sync(true);
      showPrompt(true);   /* typing with the prompt out of sight brings it back */
    });
    /* A phone's keyboard comes up over the page, and Safari leaves the prompt behind it until a
       letter is typed. So when a keyboard's worth of the page goes out of sight while the prompt is
       in use, bring the prompt up above it. */
    if (view) {
      let was = inSight();
      view.addEventListener('resize', () => {
        const now = inSight(), shorter = now < was - 1;
        was = now;
        if (shorter && root.clientHeight - now > 100 && document.activeElement === input) showPrompt();
      });
    }
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!past.length) return;
        e.preventDefault();
        at = Math.max(0, Math.min(past.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
        input.value = past[at] || '';
        sync(true);
      } else if (e.key === 'Tab' && input.value.trim()) {
        /* Tab finishes a name. With nothing typed, Tab moves on down the page as usual. */
        const stem = input.value.trim().toLowerCase();
        const match = names.find((name) => name.startsWith(stem) && name !== stem);
        e.preventDefault();
        if (match) { input.value = match; sync(true); }
      } else if (e.key === 'Escape') {
        input.value = '';
        sync();
      }
    });
    ['focus', 'blur', 'keyup', 'click', 'select'].forEach((type) => input.addEventListener(type, () => sync()));

    /* Anything on the page that names a command runs it when tapped. */
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const named = target.closest('[data-cmd]');
      if (named) {
        e.preventDefault();
        tap(named.dataset.cmd);
        if (finePointer.matches) input.focus({ preventScroll: true });
        return;
      }
      if (target.closest('a, button, input, pre') || String(window.getSelection())) return;
      /* A click or tap on empty screen drops a pellet for the koi, if they are there. */
      if (!target.closest('.keys')) pond.feed(e.clientX, e.clientY);
      /* With a mouse it also puts the cursor in the prompt, as a terminal would. Not on a phone,
         where it would throw the keyboard up at every touch. */
      if (finePointer.matches) input.focus({ preventScroll: true });
    });
    /* Start typing anywhere and it goes to the prompt. */
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target && target.closest('input, textarea, select, [contenteditable]')) return;
      if (e.key.length === 1 && e.key !== ' ') input.focus({ preventScroll: true });
    });

    /* A link straight to a place, like p3rk5.com/#otto, prints it on arrival. */
    const asked = () => {
      let name = '';
      try { name = tidy(decodeURIComponent(location.hash.slice(1))).toLowerCase(); } catch (err) { name = ''; }
      return shelf.has(name) || name === 'projects' ? name : '';
    };
    window.addEventListener('hashchange', () => { if (asked()) run(asked()); });
    if (asked()) run(asked(), true);
    sync();
  }

  /* ── Copy button ────────────────────────────────────────────── */
  function copyButtons() {
    document.addEventListener('click', async (e) => {
      const btn = e.target instanceof Element ? e.target.closest('[data-copy]') : null;
      if (!btn || btn.classList.contains('done')) return;
      const source = $('code', btn.closest('.codeblock'));
      if (!source) return;
      const label = btn.textContent;
      let said = 'copied';
      try {
        await navigator.clipboard.writeText(source.textContent);
      } catch (err) {
        /* No clipboard access: select the text and try the older way. If that fails too,
           the text stays selected so the visitor can copy it themselves. */
        const range = document.createRange();
        range.selectNodeContents(source);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (err2) { ok = false; }
        if (ok) sel.removeAllRanges();
        else said = 'selected';
      }
      btn.textContent = said;
      btn.classList.add('done');
      setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
    });
  }

  /* ── Go ─────────────────────────────────────────────────────── */
  backdrop.start();
  scene.sort();       /* the koi, unless the visitor's device asks for less motion */
  systemLight.addEventListener('change', paintTheme);
  decodes(document);
  terminal();
  copyButtons();
})();
