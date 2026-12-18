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
     Follows the system. The button flips it for this visit only. */
  const themeMeta = $('meta[name="theme-color"]');
  const currentTheme = () => root.dataset.theme || (systemLight.matches ? 'light' : 'dark');

  function paintTheme() {
    if (themeMeta) themeMeta.content = currentTheme() === 'light' ? '#f4f6f9' : '#090b0f';
    grid.readColors();
    grid.draw();
  }
  function toggleTheme() {
    root.dataset.theme = currentTheme() === 'light' ? 'dark' : 'light';
    paintTheme();
    return currentTheme();
  }

  /* ── The dot grid behind the page ───────────────────────────────
     Dots near the pointer light up and lean away from it. */
  const grid = (() => {
    const canvas = $('#grid');
    const ctx = canvas.getContext('2d');
    const GAP = 30;
    const REACH = 150;
    let w = 0, h = 0, dot = '', hot = '';
    const ptr = { x: -999, y: -999, tx: -999, ty: -999, glow: 0, want: 0 };
    let frame = 0;

    function readColors() {
      const cs = getComputedStyle(root);
      dot = cs.getPropertyValue('--dot').trim();
      hot = cs.getPropertyValue('--dot-hot').trim();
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

    function draw() {
      ctx.clearRect(0, 0, w, h);
      const lit = [];
      ctx.fillStyle = dot;
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const dx = x - ptr.x, dy = y - ptr.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (ptr.glow > 0.01 && d < REACH) {
            lit.push(x, y, dx, dy, d);
          } else {
            ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
          }
        }
      }
      for (let i = 0; i < lit.length; i += 5) {
        const x = lit[i], y = lit[i + 1], dx = lit[i + 2], dy = lit[i + 3], d = lit[i + 4];
        const k = (1 - d / REACH) * ptr.glow;
        const e = k * k;
        const push = e * 7 / (d || 1);
        ctx.fillStyle = `rgba(${hot}, ${0.14 + 0.8 * e})`;
        ctx.beginPath();
        ctx.arc(x + dx * push, y + dy * push, 0.9 + 2.3 * e, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function tick() {
      ptr.x += (ptr.tx - ptr.x) * 0.2;
      ptr.y += (ptr.ty - ptr.y) * 0.2;
      ptr.glow += (ptr.want - ptr.glow) * 0.12;
      draw();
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

    return { start, draw, readColors };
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
     It is the site's way around. A place's name is its section's id, so "otto" scrolls to #otto.
     To add a place: a line here, a row and a button in index.html, and a command below. */
  const PLACES = [
    ['projects', 'both apps, side by side'],
    ['stonefold', 'budget and planner'],
    ['otto', 'Mac window layouts'],
    ['code', 'get Otto\'s source'],
    ['privacy', 'what this site keeps'],
  ];

  function terminal(toyOtto) {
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
        say('stonefold        Stonefold, up close');
        say('otto             Otto, up close');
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
        say('Scrolling to it. There is a toy version to try.', 'ok');
        goTo('stonefold');
      },
      /* "otto" goes to Otto. "otto snap left" and "otto desk" work the toy desktop, as the real one's would. */
      otto(verb, side) {
        const did = toyOtto && verb ? toyOtto(verb, side) : '';
        if (did) {
          say(did + ' On the toy desktop, below.', 'ok');
          return goTo('demo');
        }
        if (verb) say('The toy knows: otto snap left, right, up or down, and otto desk, write or thirds.', 'dim');
        else say('One small menu bar app for the Mac that does the work of four.');
        say('Scrolling to it. There is a toy version to try.', 'ok');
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

  /* ── The toy Otto ───────────────────────────────────────────────
     Three pretend windows. Frames are percentages of the toy screen: [x, y, width, height]. */
  function ottoDemo() {
    const demo = $('#demo'), stage = $('#stage');
    if (!demo || !stage) return;
    const cmdOut = $('#demo-cmd'), noteOut = $('#demo-note');
    const T = 100 / 3;

    const wins = {};
    $$('.win', stage).forEach((node) => {
      wins[node.dataset.win] = { node, name: node.dataset.name, frame: [0, 0, 50, 50], before: null, snap: null };
    });
    let order = ['notes', 'shell', 'browser'];   // back to front
    const front = () => wins[order[order.length - 1]];

    const MESS = { notes: [5, 9, 42, 54], browser: [27, 26, 50, 58], shell: [53, 6, 41, 46] };
    const LAYOUTS = {
      desk:   { label: 'Desk',   frames: { browser: [0, 0, 2 * T, 100], notes: [2 * T, 0, T, 50], shell: [2 * T, 50, T, 50] } },
      write:  { label: 'Write',  frames: { notes: [0, 0, 50, 100], browser: [50, 0, 50, 58], shell: [50, 58, 50, 42] } },
      thirds: { label: 'Thirds', frames: { notes: [0, 0, T, 100], browser: [T, 0, T, 100], shell: [2 * T, 0, T, 100] } },
    };
    /* Left and Right step through half, two-thirds and a third, as the real Otto does. */
    const STEPS = [[50, 'half'], [2 * T, 'two-thirds'], [T, 'third']];

    function place(win, frame) {
      win.frame = frame;
      const s = win.node.style;
      s.left = frame[0] + '%';
      s.top = frame[1] + '%';
      s.width = frame[2] + '%';
      s.height = frame[3] + '%';
    }
    function restack() {
      order.forEach((id, i) => {
        wins[id].node.style.zIndex = String(i + 1);
        wins[id].node.classList.toggle('is-front', i === order.length - 1);
      });
    }
    function raise(id) {
      order = order.filter((x) => x !== id).concat(id);
      restack();
    }
    function report(cmd, note) {
      cmdOut.textContent = cmd;
      noteOut.textContent = note;
    }

    function snap(side) {
      const win = front();
      if (side === 'down') {
        if (!win.before) return report('otto snap down', 'Nothing to put back yet. Snap a window first.');
        place(win, win.before);
        win.before = null;
        win.snap = null;
        return report('otto snap down', win.name + ' is back where it was.');
      }
      if (!win.snap) win.before = win.frame;
      if (side === 'up') {
        win.snap = { side, step: 0 };
        place(win, [0, 0, 100, 100]);
        return report('otto snap up', win.name + ' fills the screen.');
      }
      const step = win.snap && win.snap.side === side ? (win.snap.step + 1) % STEPS.length : 0;
      win.snap = { side, step };
      const [width, word] = STEPS[step];
      place(win, [side === 'left' ? 0 : 100 - width, 0, width, 100]);
      report('otto snap ' + side, win.name + ': ' + side + ' ' + word + '.' + (step === 0 ? ' Press again for two-thirds.' : ''));
    }

    function layout(key) {
      if (key === 'mess') {
        Object.keys(wins).forEach((id) => {
          const [x, y, w, h] = MESS[id];
          const j = () => (lessMotion.matches ? 0 : Math.round((Math.random() - 0.5) * 8));
          place(wins[id], [x + j(), y + j(), w, h]);
          wins[id].before = null;
          wins[id].snap = null;
        });
        return report('otto', 'Windows everywhere. Press 1, 2 or 3 to tidy up.');
      }
      const chosen = LAYOUTS[key];
      if (!chosen) return;
      Object.keys(chosen.frames).forEach((id) => {
        place(wins[id], chosen.frames[id]);
        wins[id].before = null;
        wins[id].snap = null;
      });
      report('otto ' + key, 'Layout "' + chosen.label + '": every window moved at once.');
    }

    function press(button) {
      if (!button) return;
      button.classList.add('is-down');
      setTimeout(() => button.classList.remove('is-down'), 130);
    }

    Object.keys(wins).forEach((id) => {
      wins[id].node.addEventListener('click', () => {
        raise(id);
        report('otto', wins[id].name + ' is in front. Snap it with the arrows.');
      });
      wins[id].node.addEventListener('focus', () => raise(id));
    });
    $$('[data-snap]', demo).forEach((b) => b.addEventListener('click', () => snap(b.dataset.snap)));
    $$('[data-layout]', demo).forEach((b) => b.addEventListener('click', () => layout(b.dataset.layout)));

    const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    const DIGITS = { 1: 'desk', 2: 'write', 3: 'thirds' };
    demo.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (ARROWS[e.key]) {
        e.preventDefault();
        snap(ARROWS[e.key]);
        press($('[data-snap="' + ARROWS[e.key] + '"]', demo));
      } else if (DIGITS[e.key]) {
        layout(DIGITS[e.key]);
        press($('[data-layout="' + DIGITS[e.key] + '"]', demo));
      }
    });

    /* Start scattered. */
    Object.keys(wins).forEach((id) => place(wins[id], MESS[id]));
    restack();

    /* For the terminal: "otto snap left", "otto desk". Returns what it did, or nothing if it didn't follow. */
    return (verb, side) => {
      if (verb === 'snap' && Object.values(ARROWS).includes(side)) snap(side);
      else if (LAYOUTS[verb]) layout(verb);
      else return '';
      return noteOut.textContent;
    };
  }

  /* ── The toy Stonefold ──────────────────────────────────────────
     Three made-up bills. Each press moves one along: not there, due, paid, not there.
     A bill shows in the budget, on its day in the calendar and in the reminders at once. */
  function foldDemo() {
    const demo = $('#fold');
    if (!demo) return;
    const noteOut = $('#fold-note'), sentOut = $('#fold-sent'), leftOut = $('#fold-left'),
      noneOut = $('#fold-none'), stateOut = $('#fold-state'), lockKey = $('[data-fold="lock"]', demo);
    const PAYCHECK = 2400;
    const BILLS = {
      rent: { name: 'Rent', day: 1, nth: '1st', cost: 1450 },
      power: { name: 'Power', day: 12, nth: '12th', cost: 96 },
      net: { name: 'Internet', day: 20, nth: '20th', cost: 60 },
    };
    const START = { rent: 'due', power: 'off', net: 'off' };
    const NEXT = { off: 'due', due: 'paid', paid: 'off' };
    const DOES = { off: 'add it', due: 'mark it paid', paid: 'take it out' };
    const state = Object.assign({}, START);
    let locked = false;

    function paint() {
      let left = PAYCHECK;
      Object.keys(BILLS).forEach((id, i) => {
        const bill = BILLS[id], now = state[id], on = now !== 'off';
        if (on) left -= bill.cost;
        $$('[data-row="' + id + '"]', demo).forEach((row) => {
          row.hidden = !on;
          row.classList.toggle('is-paid', now === 'paid');
        });
        const day = $('[data-day="' + bill.day + '"]', demo);
        day.classList.toggle('is-due', now === 'due');
        day.classList.toggle('is-paid', now === 'paid');
        const key = $('[data-bill="' + id + '"]', demo);
        key.classList.toggle('is-on', on);
        key.setAttribute('aria-pressed', String(on));
        key.setAttribute('aria-label', bill.name + ': ' + DOES[now]);
        $('kbd', key).textContent = now === 'paid' ? '✓' : String(i + 1);
      });
      leftOut.textContent = '$' + left.toLocaleString('en-US');
      noneOut.hidden = Object.keys(state).some((id) => state[id] !== 'off');
      demo.classList.toggle('is-locked', locked);
      stateOut.textContent = locked ? 'Locked' : 'Unlocked';
      lockKey.textContent = locked ? 'Unlock' : 'Lock';
      lockKey.setAttribute('aria-pressed', String(locked));
    }
    function report(note) {
      noteOut.textContent = note;
      sentOut.classList.remove('blip');
      void sentOut.offsetWidth;   // lets the same animation run again
      sentOut.classList.add('blip');
    }

    function press(id) {
      const bill = BILLS[id];
      if (!bill) return;
      if (locked) return report('Locked. Unlock it first.');
      state[id] = NEXT[state[id]];
      paint();
      if (state[id] === 'due') report(bill.name + ': in the budget, on the ' + bill.nth + ', and a reminder to pay. Press again to mark it paid.');
      else if (state[id] === 'paid') report(bill.name + ' is paid, in all three places. The real app asks first.');
      else report(bill.name + ' is out of all three.');
    }
    function lock() {
      locked = !locked;
      paint();
      report(locked
        ? 'Locked. The budget, the planner and the notes each have their own key.'
        : 'One unlock opens them all: Face ID, Touch ID or your passcode.');
    }
    function reset() {
      Object.assign(state, START);
      locked = false;
      paint();
      report('Back to the start.');
    }

    $$('[data-bill]', demo).forEach((b) => b.addEventListener('click', () => press(b.dataset.bill)));
    lockKey.addEventListener('click', lock);
    $('[data-fold="reset"]', demo).addEventListener('click', reset);
    demo.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const id = Object.keys(BILLS)[Number(e.key) - 1];
      if (!id) return;
      press(id);
      const key = $('[data-bill="' + id + '"]', demo);
      key.classList.add('is-down');
      setTimeout(() => key.classList.remove('is-down'), 130);
    });

    paint();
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
  $('#theme-toggle').addEventListener('click', toggleTheme);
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

  terminal(ottoDemo());
  tilt();
  foldDemo();
  copyButtons();
  reveals();
})();
