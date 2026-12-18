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

  /* ── Light and dark ─────────────────────────────────────────────
     Follows the system. The terminal's theme command flips it for this visit only. */
  const themeMeta = $('meta[name="theme-color"]');
  const currentTheme = () => root.dataset.theme || (systemLight.matches ? 'light' : 'dark');

  function paintTheme() {
    if (themeMeta) themeMeta.content = currentTheme() === 'light' ? '#f4f6f9' : '#090b0f';
    grid.repaint();
  }
  function toggleTheme() {
    root.dataset.theme = currentTheme() === 'light' ? 'dark' : 'light';
    paintTheme();
    return currentTheme();
  }

  /* ── The code behind the page ───────────────────────────────────
     A faint field of hex bytes, like a dump of something encrypted. The bytes near the pointer
     light up, lean away from it, and the closest ones keep changing. The field fades toward the
     bottom of the window. It is drawn once; after that only the bytes near the pointer are redrawn. */
  const grid = (() => {
    const canvas = $('#grid');
    const ctx = canvas.getContext('2d');
    const HEX = '0123456789abcdef';
    const GAP_X = 38, GAP_Y = 30;   /* one byte per cell this size */
    const REACH = 150;              /* how far from the pointer bytes light up */
    const SIZE = 10.5;              /* type size of a resting byte */
    const TURN = 140;               /* ms between changes for the bytes that keep changing */
    let w = 0, h = 0, ink = '', hot = '', face = 'monospace';
    const ptr = { x: -999, y: -999, tx: -999, ty: -999, glow: 0, want: 0 };
    let frame = 0;
    let last = null;                /* the block of cells drawn lit last time */

    /* The byte at a place in the field. A place always gives the same byte, so resizing the window
       doesn't reshuffle them; "turn" picks a different one, for the bytes that keep changing. */
    function byteAt(col, row, turn) {
      let n = Math.imul(col + 1, 73856093) ^ Math.imul(row + 1, 19349663) ^ Math.imul(turn + 1, 83492791);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      n ^= n >>> 16;
      return HEX[n & 15] + HEX[(n >>> 4) & 15];
    }
    /* Full strength at the top of the window, a little under half at the bottom. */
    function fadeAt(y) { return 1 - 0.55 * (y / h); }

    function readColors() {
      const cs = getComputedStyle(root);
      ink = cs.getPropertyValue('--code').trim();
      hot = cs.getPropertyValue('--code-hot').trim();
      face = cs.getPropertyValue('--mono').trim() || 'monospace';
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    /* Wipe one cell and draw its byte: lit if the pointer is near, resting if not. */
    function paintCell(col, row, turn) {
      const x = GAP_X / 2 + col * GAP_X, y = GAP_Y / 2 + row * GAP_Y;
      ctx.clearRect(x - GAP_X / 2, y - GAP_Y / 2, GAP_X, GAP_Y);
      ctx.globalAlpha = fadeAt(y);
      const dx = x - ptr.x, dy = y - ptr.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (ptr.glow > 0.01 && d < REACH) {
        const k = (1 - d / REACH) * ptr.glow;
        const e = k * k;
        const push = e * 7 / (d || 1);
        ctx.fillStyle = `rgba(${hot}, ${0.14 + 0.76 * e})`;
        ctx.font = `500 ${(SIZE + 3 * e).toFixed(1)}px ${face}`;
        ctx.fillText(byteAt(col, row, k > 0.4 ? turn : 0), x + dx * push, y + dy * push);
      } else {
        ctx.fillStyle = ink;
        ctx.font = `500 ${SIZE}px ${face}`;
        ctx.fillText(byteAt(col, row, 0), x, y);
      }
    }

    /* The block of cells within reach of the pointer, or nothing when it isn't glowing. */
    function near() {
      if (ptr.glow <= 0.01) return null;
      return {
        c0: Math.max(0, Math.floor((ptr.x - REACH) / GAP_X)),
        c1: Math.min(Math.ceil(w / GAP_X) - 1, Math.floor((ptr.x + REACH) / GAP_X)),
        r0: Math.max(0, Math.floor((ptr.y - REACH) / GAP_Y)),
        r1: Math.min(Math.ceil(h / GAP_Y) - 1, Math.floor((ptr.y + REACH) / GAP_Y)),
      };
    }
    function paintBlock(b, turn) {
      for (let row = b.r0; row <= b.r1; row++) {
        for (let col = b.c0; col <= b.c1; col++) paintCell(col, row, turn);
      }
    }

    /* Redraw what was lit last time and what is lit now. Everything else is already there. */
    function drawNear() {
      const turn = Math.floor(performance.now() / TURN);
      const now = near();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (last) paintBlock(last, turn);
      if (now) paintBlock(now, turn);
      ctx.globalAlpha = 1;
      last = now;
    }

    /* The whole field, from scratch. */
    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      last = null;
      paintBlock({ c0: 0, c1: Math.ceil(w / GAP_X) - 1, r0: 0, r1: Math.ceil(h / GAP_Y) - 1 },
        Math.floor(performance.now() / TURN));
      ctx.globalAlpha = 1;
      last = near();
    }

    function tick() {
      ptr.x += (ptr.tx - ptr.x) * 0.2;
      ptr.y += (ptr.ty - ptr.y) * 0.2;
      ptr.glow += (ptr.want - ptr.glow) * 0.12;
      drawNear();
      const settled = Math.abs(ptr.tx - ptr.x) < 0.3 && Math.abs(ptr.ty - ptr.y) < 0.3 &&
        Math.abs(ptr.want - ptr.glow) < 0.01;
      frame = settled ? 0 : requestAnimationFrame(tick);
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };

    function start() {
      readColors();
      resize();
      window.addEventListener('resize', resize);
      if (lessMotion.matches) return;

      window.addEventListener('pointermove', (e) => {
        if (ptr.glow < 0.02) { ptr.x = e.clientX; ptr.y = e.clientY; }
        ptr.tx = e.clientX;
        ptr.ty = e.clientY;
        ptr.want = 1;
        wake();
      }, { passive: true });
      const fade = () => { ptr.want = 0; wake(); };
      document.addEventListener('pointerleave', fade);
      window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') fade(); }, { passive: true });
      window.addEventListener('pointercancel', fade, { passive: true });
      window.addEventListener('blur', fade);
    }

    /* After the colours change (light and dark): read them again and redraw the lot. */
    const repaint = () => { readColors(); draw(); };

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

  /* ── The pretend terminal ───────────────────────────────────────
     It is the site's way around. A place's name is the id of the part of the page it goes to,
     so "otto" scrolls to #otto. To add a place: a line here, a row and a button in index.html,
     and a command below. */
  const PLACES = [
    ['projects', 'both apps, side by side'],
    ['stonefold', 'budget and planner'],
    ['otto', 'Mac window layouts'],
    ['code', 'get Otto\'s source'],
    ['privacy', 'what this site keeps'],
  ];

  function terminal() {
    const box = $('#term'), out = $('#term-out'), log = $('#term-log'), places = $('#term-places'),
      form = $('#term-form'), input = $('#term-input');
    if (!box || !form || !log) return;
    const history = [];
    let at = 0;

    const add = (node) => { log.appendChild(node); return node; };
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const say = (text, cls) => add(el('div', 'tl' + (cls ? ' ' + cls : ''), text));
    function sayLink(label, href, note) {
      const row = el('div', 'tl row');
      const a = el('a', '', label);
      a.href = href;
      if (/^https:/.test(href)) a.rel = 'noopener noreferrer';
      row.append(a, el('span', 'dim', note));
      return add(row);
    }
    const goTo = (id) => {
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: lessMotion.matches ? 'auto' : 'smooth', block: 'start' });
    };
    const list = () => PLACES.forEach(([name, note]) => sayLink(name + '/', '#' + name, note));
    const tidy = (name) => (name || '').replace(/^\.?\//, '').replace(/\/$/, '');

    const commands = {
      help() {
        say('ls               every place on this site');
        say('projects         both apps, side by side');
        say('stonefold        the budget and planner');
        say('otto             the Mac window app');
        say('code             where to get Otto\'s code');
        say('privacy          what this site keeps');
        say('whoami           what this site knows about you');
        say('theme            flip light and dark');
        say('clear            wipe this window');
      },
      ls: list,
      projects() {
        sayLink('stonefold/', '#stonefold', 'budget and planner');
        sayLink('otto/', '#otto', 'Mac window layouts');
        say('Scrolling to both.', 'ok');
        goTo('projects');
      },
      stonefold() {
        say('A household budget with a calendar, reminders and notes built in.');
        sayLink('stonefoldapp.com', 'https://stonefoldapp.com', 'its own site');
        say('Scrolling to its card.', 'ok');
        goTo('stonefold');
      },
      otto() {
        say('One small menu bar app for the Mac that does the work of four.');
        say('Scrolling to its card. Type code for the source.', 'ok');
        goTo('otto');
      },
      code() {
        say('git clone https://github.com/brandonperko/otto.git');
        say('Scrolling to the download.', 'ok');
        goTo('code');
      },
      git() { commands.code(); },
      privacy() {
        say('No cookies. No analytics. Nothing kept in your browser.');
        say('Scrolling to the rest.', 'ok');
        goTo('privacy');
      },
      open(name) {
        const place = tidy(name);
        if (PLACES.some(([known]) => known === place)) commands[place]();
        else say('open what? Try: open otto', 'err');
      },
      cd(name) { commands.open(name); },
      whoami() {
        say('visitor');
        say('No cookies and no analytics here, so that is all this site knows.', 'dim');
      },
      theme() { say('theme: ' + toggleTheme(), 'ok'); },
      clear() {
        log.textContent = '';
        if (places) places.hidden = true;
      },
      sudo() { say('Nice try.', 'err'); },
      exit() { say('There is no leaving. Scroll down instead.', 'dim'); },
    };

    function run(raw) {
      const text = raw.trim().slice(0, 60);
      if (!text) return;
      const row = el('div', 'tl cmd');
      row.append(el('span', 'prompt', '~ $'), document.createTextNode(' ' + text));
      add(row);
      history.push(text);
      at = history.length;

      const [first, ...rest] = text.toLowerCase().split(/\s+/);
      const name = tidy(first);
      if (Object.prototype.hasOwnProperty.call(commands, name)) commands[name](...rest);
      else {
        say('command not found: ' + first, 'err');
        say('Type help for the list.', 'dim');
      }
      out.scrollTop = out.scrollHeight;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      run(input.value);
      input.value = '';
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (!history.length) return;
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[at] || '';
    });
    $$('[data-cmd]', box).forEach((b) => b.addEventListener('click', () => run(b.dataset.cmd)));
    /* A click on the window's empty space puts the cursor in the prompt, as a terminal would. */
    out.addEventListener('click', (e) => {
      if (!e.target.closest('a') && !String(window.getSelection())) input.focus({ preventScroll: true });
    });
  }

  /* ── Cards that tilt toward the pointer ─────────────────────── */
  function tilt() {
    $$('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        if (lessMotion.matches) return;
        card.style.setProperty('--ry', ((x - 0.5) * 5).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((0.5 - y) * 5).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ── Copy button ────────────────────────────────────────────── */
  function copyButtons() {
    $$('[data-copy]').forEach((btn) => {
      const label = btn.textContent;
      btn.addEventListener('click', async () => {
        const source = document.getElementById(btn.dataset.copy);
        if (!source) return;
        let said = 'Copied';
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
          else said = 'Selected';
        }
        btn.textContent = said;
        btn.classList.add('done');
        setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
      });
    });
  }

  /* ── Fade things in as they scroll into view ────────────────── */
  function reveals() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window) || lessMotion.matches) {
      items.forEach((n) => n.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((n) => io.observe(n));
  }

  /* ── Go ─────────────────────────────────────────────────────── */
  grid.start();
  systemLight.addEventListener('change', paintTheme);

  $$('[data-scramble="load"]').forEach((n) => {
    scramble(n, 1100);
    n.addEventListener('pointerenter', () => scramble(n, 600));
  });
  $$('[data-scramble="hover"]').forEach((n) => {
    const host = n.closest('a') || n;
    host.addEventListener('pointerenter', () => scramble(n, 450));
    host.addEventListener('focus', () => scramble(n, 450));
  });

  terminal();
  tilt();
  copyButtons();
  reveals();
})();
