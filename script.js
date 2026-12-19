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
        return wipe();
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
      /* With a mouse, a click on empty screen puts the cursor in the prompt, as a terminal would.
         Not on a phone, where it would throw the keyboard up at every touch. */
      if (finePointer.matches && !target.closest('a, button, input, pre') && !String(window.getSelection())) {
        input.focus({ preventScroll: true });
      }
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
  systemLight.addEventListener('change', paintTheme);
  decodes(document);
  terminal();
  copyButtons();
})();
