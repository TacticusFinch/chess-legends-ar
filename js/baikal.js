/* ==========================================================
   БАЙКАЛЬСКИЙ ГАМБИТ — один файл, без зависимостей.
   (классический скрипт, вставляется вместо старого js/baikal.js)

   Внутри:
     1. CONFIG / STAGES  — маршрут пяти этапов
     2. Storm            — ветер метели на Web Audio (свой, не sfx)
     3. Blizzard         — canvas-метель: 4 слоя, порывы, дымка,
                           нанос, ударная волна, тряска кадра
     4. Экраны           — приветствие и брифинг этапа
     5. API              — BaikalGambit.start(heroId) / .close()

   Ничего не требует от index.html и css: слой метели и окно
   квеста создаются из JS. В css нужна только секция .bg-*
   (см. комментарий в конце файла).

   Использует, если он есть: HEROES (js/heroes-data.js),
   getActiveHeroId() (js/app.js), sfx.playMove() — необязательно.
   ========================================================== */
(function () {
  'use strict';

  /* ==========================================================
     1. КОНФИГ И МАРШРУТ
     ========================================================== */
  var CONFIG = {
    maxLives: 5,
    storagePrefix: 'bg_v2_',
    reducedQuery: '(prefers-reduced-motion: reduce)'
  };

  var STAGES = [
    {
      num: 'I', key: 'storm', title: 'Шторм', tag: 'жертвы на время',
      lead: 'Фигуру отдают не от отчаяния. Её отдают, чтобы выиграть.',
      text: 'Серия позиций, где нужно пожертвовать материал. На каждый ход — 25 секунд: ошибка отнимает жизнь, верный ответ добавляет время.',
      bullets: ['5 задач на жертву', '25 секунд на решение', 'Верный ответ: +3 секунды форы']
    },
    {
      num: 'II', key: 'fork', title: 'Развилка', tag: 'партия с вопросами',
      lead: 'Одна партия, сыгранная больше ста лет назад, — и до сих пор в учебниках.',
      text: 'Партия останавливается в ключевых точках. Где-то нужно выбрать план из вариантов, где-то — сделать ход самому. Каждая развилка меняет оценку позиции.',
      bullets: ['Ход за ходом по партии чемпиона', 'Тест или ход на доске — по ситуации', 'Разбор: почему сыгранное сильнее']
    },
    {
      num: 'III', key: 'coop', title: 'Товарищ', tag: 'штурм вдвоём',
      lead: 'Одному штурмовать холодно.',
      text: 'Код связывает два устройства: вы получаете одинаковый набор задач и общий запас жизней. Результат засчитывается вместе — как в парной партии.',
      bullets: ['Код-сид: одинаковый набор у обоих', 'Общие жизни на двоих', 'Итог = сумма решённых']
    },
    {
      num: 'IV', key: 'duels', title: 'Три дуэли', tag: 'арена',
      lead: 'Три соперника. Три эпохи. Ни одного проходного.',
      text: 'Механика прежняя: 50 HP, атака, защита и коронный ход. Победа открывает следующий рубеж.',
      bullets: ['Таль · Фишер · Карлсен', 'Победа = пропуск дальше', 'Поражение стоит жизни']
    },
    {
      num: 'V', key: 'boss', title: 'Двойник', tag: 'финальный босс',
      lead: 'В конце пути ты встретишь себя.',
      text: 'doppel-ganger знает твои ходы, потому что это твоя копия. Одна партия — и победить себя труднее всего.',
      bullets: ['Бот doppel-ganger на Lichess', 'Контроль 5+5', 'Победа подтверждается словом судьи']
    }
  ];

  /* ==========================================================
     СОСТОЯНИЕ
     ========================================================== */
  var state = {
    heroId: null,
    hero: null,
    stage: 0,
    lives: CONFIG.maxLives,
    opened: false,
    lastFocus: null,
    timers: []
  };

  var dom = null;
  var blizzard = null;
  var reduced = window.matchMedia(CONFIG.reducedQuery);

  function after(ms, fn) {
    var id = setTimeout(function () {
      if (!state.opened) return;
      fn();
    }, ms);
    state.timers.push(id);
    return id;
  }

  function clearTimers() {
    state.timers.forEach(function (id) { clearTimeout(id); });
    state.timers = [];
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      if (c === '&') return '&amp;';
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '"') return '&quot;';
      return '&#39;';
    });
  }

  /* ==========================================================
     2. STORM — ветер метели на Web Audio
     Свой генератор, чтобы baikal.js не зависел от js/sound.js.
     ========================================================== */
  var Storm = (function () {
    var ctx = null;
    var master = null;
    var wind = null;
    var enabled = true;

    function ensure() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
        } catch (e) {
          return null;
        }
        master = ctx.createGain();
        master.gain.value = enabled ? 0.9 : 0.0001;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return ctx;
    }

    /* Коричневатый шум: на слух это ветер, а не шипение */
    function noiseBuffer(seconds) {
      var len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      var prev = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        prev += 0.22 * (white - prev);
        data[i] = prev * 2.4;
      }
      return buf;
    }

    function tone(freq, dur, gain, type, when, glideTo) {
      var c = ensure();
      if (!c || !master) return;

      var t0 = c.currentTime + (when || 0);
      var osc = c.createOscillator();
      var g = c.createGain();

      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.06);
    }

    return {
      init: function () { ensure(); },

      isEnabled: function () { return enabled; },

      setEnabled: function (on) {
        enabled = !!on;
        if (master && ctx) {
          master.gain.setTargetAtTime(enabled ? 0.9 : 0.0001, ctx.currentTime, 0.05);
        }
      },

      click: function () {
        if (!enabled) return;
        tone(430, 0.09, 0.05, 'sine', 0);
      },

      chime: function () {
        if (!enabled) return;
        tone(1046, 0.9, 0.06, 'triangle', 0);
        tone(1568, 1.1, 0.04, 'triangle', 0.06);
      },

      blizzardStart: function () {
        var c = ensure();
        if (!c || !master || !enabled || wind) return;

        var src = c.createBufferSource();
        src.buffer = noiseBuffer(4);
        src.loop = true;

        var hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 140;

        var bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 480;
        bp.Q.value = 0.6;

        var g = c.createGain();
        g.gain.value = 0.0001;

        /* Медленный LFO по полосе: ветер «дышит» */
        var lfo = c.createOscillator();
        lfo.frequency.value = 0.12;
        var lfoGain = c.createGain();
        lfoGain.gain.value = 300;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);

        /* Второй LFO качает громкость — порывы */
        var lfo2 = c.createOscillator();
        lfo2.frequency.value = 0.08;
        var lfo2Gain = c.createGain();
        lfo2Gain.gain.value = 0.07;
        lfo2.connect(lfo2Gain);
        lfo2Gain.connect(g.gain);

        /* Низкий вой поверх ветра */
        var howl = c.createOscillator();
        howl.type = 'sine';
        howl.frequency.value = 168;
        var howlGain = c.createGain();
        howlGain.gain.value = 0.055;

        var vib = c.createOscillator();
        vib.frequency.value = 0.8;
        var vibGain = c.createGain();
        vibGain.gain.value = 6;
        vib.connect(vibGain);
        vibGain.connect(howl.frequency);

        src.connect(hp);
        hp.connect(bp);
        bp.connect(g);
        g.connect(master);
        howl.connect(howlGain);
        howlGain.connect(master);

        var now = c.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.5, now + 1.2);

        /* Удар: низкий гул на входе в бурю */
        var boom = c.createOscillator();
        var boomGain = c.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(84, now);
        boom.frequency.exponentialRampToValueAtTime(34, now + 1.1);
        boomGain.gain.setValueAtTime(0.0001, now);
        boomGain.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
        boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        boom.connect(boomGain);
        boomGain.connect(master);
        boom.start(now);
        boom.stop(now + 1.5);

        src.start(now);
        lfo.start(now);
        lfo2.start(now);
        howl.start(now);
        vib.start(now);

        wind = { src: src, g: g, howl: howl, howlGain: howlGain, lfo: lfo, lfo2: lfo2, vib: vib };
      },

      blizzardStop: function () {
        if (!wind || !ctx) return;

        var c = ctx;
        var now = c.currentTime;
        var w = wind;
        wind = null;

        try {
          w.g.gain.cancelScheduledValues(now);
          w.g.gain.setValueAtTime(Math.max(0.0001, w.g.gain.value), now);
          w.g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

          w.howlGain.gain.cancelScheduledValues(now);
          w.howlGain.gain.setValueAtTime(Math.max(0.0001, w.howlGain.gain.value), now);
          w.howlGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        } catch (e) {}

        setTimeout(function () {
          [w.src, w.howl, w.lfo, w.lfo2, w.vib].forEach(function (node) {
            try { node.stop(); } catch (e) {}
          });
        }, 1300);
      }
    };
  })();

  /* ==========================================================
     3. BLIZZARD — canvas-метель
     Слои: far (крупа), mid (снежинки), shards (позёмка),
     near (крупные хлопья у камеры). Плюс дымка, нанос,
     искры, ударная волна и порывы.
     ========================================================== */
  function createBlizzard(canvas) {
    var ctx = canvas.getContext('2d');
    var TAU = Math.PI * 2;

    var st = {
      w: 1, h: 1,
      running: false, raf: 0, last: 0,
      t: 0, life: 0,
      intensity: 0, target: 0,
      gust: 0, nextGust: 1.6,
      wave: 0,
      far: [], mid: [], near: [], shards: [], sparks: [],
      sprite: null, stopTimer: 0
    };

    function rnd(a, b) { return a + Math.random() * (b - a); }

    function makeSprite(size) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var g = c.getContext('2d');
      var r = size / 2;
      var grd = g.createRadialGradient(r, r, 0, r, r, r);
      grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grd.addColorStop(0.34, 'rgba(232, 247, 255, 0.52)');
      grd.addColorStop(0.72, 'rgba(214, 240, 255, 0.14)');
      grd.addColorStop(1, 'rgba(200, 232, 255, 0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(r, r, r, 0, TAU);
      g.fill();
      return c;
    }

    function build() {
      var area = st.w * st.h;
      var k = reduced.matches ? 0.28 : 1;
      var i;

      var farN = Math.round(Math.min(820, area / 2700) * k);
      var midN = Math.round(Math.min(380, area / 7600) * k);
      var nearN = Math.round(Math.min(64, area / 36000) * k);
      var shardN = Math.round(Math.min(140, area / 17000) * k);
      var sparkN = Math.round(26 * k);

      st.far = [];
      for (i = 0; i < farN; i++) {
        st.far.push({ x: Math.random() * st.w, y: Math.random() * st.h, d: rnd(0.18, 0.5), r: rnd(0.4, 1.4) });
      }

      st.mid = [];
      for (i = 0; i < midN; i++) {
        st.mid.push({ x: Math.random() * st.w, y: Math.random() * st.h, d: rnd(0.4, 0.85), r: rnd(1.2, 3.4), ph: Math.random() * TAU });
      }

      st.near = [];
      for (i = 0; i < nearN; i++) {
        st.near.push({ x: Math.random() * st.w, y: Math.random() * st.h, d: rnd(0.85, 1.35), r: rnd(9, 26), a: rnd(0.07, 0.2) });
      }

      st.shards = [];
      for (i = 0; i < shardN; i++) {
        st.shards.push({ x: Math.random() * st.w, y: Math.random() * st.h, d: rnd(0.5, 1.2), len: rnd(14, 70), a: rnd(0.1, 0.4) });
      }

      st.sparks = [];
      for (i = 0; i < sparkN; i++) {
        st.sparks.push({ x: Math.random() * st.w, y: Math.random() * st.h, s: rnd(1.2, 2.6), ph: Math.random() * TAU });
      }
    }

    function resize() {
      var w = Math.max(1, window.innerWidth);
      var h = Math.max(1, window.innerHeight);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);

      st.w = w;
      st.h = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!st.sprite) st.sprite = makeSprite(64);
      build();
    }

    function frame(now) {
      if (!st.running) return;

      if (!st.last) st.last = now;
      var dt = (now - st.last) / 1000;
      st.last = now;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;

      st.t += dt;
      st.life += dt;

      st.intensity += (st.target - st.intensity) * Math.min(1, dt * 4.2);
      st.wave = Math.max(0, st.wave - dt * 1.5);

      if (st.t > st.nextGust) {
        st.gust = 1;
        st.nextGust = st.t + 2.2 + Math.random() * 4.5;
      }
      st.gust *= Math.pow(0.3, dt);

      var I = st.intensity;
      var i;

      ctx.clearRect(0, 0, st.w, st.h);

      if (I > 0.012) {
        var wobble =
          Math.sin(st.t * 0.7) * 0.35 +
          Math.sin(st.t * 1.9 + 1.1) * 0.18 +
          Math.sin(st.t * 0.23 + 0.6) * 0.4;

        var windSpeed = (300 + 520 * st.gust + 220 * wobble) * I;
        var fallSpeed = (150 + 280 * st.gust) * I;

        /* 1. Ледяная дымка */
        var haze = ctx.createLinearGradient(0, 0, st.w * 0.35, st.h);
        haze.addColorStop(0, 'rgba(196, 232, 255, ' + (0.14 * I).toFixed(3) + ')');
        haze.addColorStop(0.45, 'rgba(160, 208, 240, ' + (0.07 * I).toFixed(3) + ')');
        haze.addColorStop(1, 'rgba(232, 246, 255, ' + (0.16 * I).toFixed(3) + ')');
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, st.w, st.h);

        /* 2. Дальняя крупа — одной заливкой */
        ctx.fillStyle = 'rgba(238, 250, 255, ' + (0.55 * I).toFixed(3) + ')';
        ctx.beginPath();
        for (i = 0; i < st.far.length; i++) {
          var p = st.far[i];
          p.x -= windSpeed * p.d * 0.5 * dt;
          p.y += fallSpeed * p.d * 0.75 * dt;

          if (p.y > st.h + 6) { p.y = -6; p.x = Math.random() * (st.w + 160); }
          if (p.x < -12) p.x = st.w + 8;
          if (p.x > st.w + 12) p.x = -8;

          ctx.moveTo(p.x + p.r, p.y);
          ctx.arc(p.x, p.y, p.r, 0, TAU);
        }
        ctx.fill();

        /* 3. Средние снежинки — мягкое свечение */
        for (i = 0; i < st.mid.length; i++) {
          var m = st.mid[i];
          m.x -= windSpeed * m.d * 0.85 * dt;
          m.y += fallSpeed * m.d * 1.05 * dt;
          m.x += Math.sin(st.t * 1.8 + m.ph) * 26 * m.d * dt;

          if (m.y > st.h + 10) { m.y = -10; m.x = Math.random() * (st.w + 140); }
          if (m.x < -14) m.x = st.w + 10;
          if (m.x > st.w + 14) m.x = -10;

          var mr = m.r * (0.85 + I * 0.6);
          ctx.globalAlpha = Math.min(1, (0.35 + m.d * 0.6) * I);
          ctx.drawImage(st.sprite, m.x - mr * 2, m.y - mr * 2, mr * 4, mr * 4);
        }
        ctx.globalAlpha = 1;

        /* 4. Позёмка — штрихи вдоль вектора скорости */
        ctx.lineCap = 'round';
        for (i = 0; i < st.shards.length; i++) {
          var s = st.shards[i];
          var vx = -windSpeed * s.d * 2.4;
          var vy = fallSpeed * s.d * 1.1;
          var vlen = Math.sqrt(vx * vx + vy * vy) || 1;
          var ux = vx / vlen;
          var uy = vy / vlen;

          s.x += vx * dt;
          s.y += vy * dt;

          if (s.y > st.h + 40 || s.x < -80) {
            s.y = -40 - Math.random() * st.h * 0.4;
            s.x = st.w + Math.random() * 160;
          }

          var L = s.len * (0.5 + I * 1.1) * s.d;
          ctx.strokeStyle = 'rgba(228, 246, 255, ' + (s.a * I).toFixed(3) + ')';
          ctx.lineWidth = 0.8 + s.d * 1.5;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - ux * L, s.y - uy * L);
          ctx.stroke();
        }

        /* 5. Крупные хлопья у камеры — аддитивно, дают объём */
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < st.near.length; i++) {
          var n = st.near[i];
          n.x -= windSpeed * n.d * 1.55 * dt;
          n.y += fallSpeed * n.d * 1.5 * dt;

          if (n.y > st.h + n.r * 2) { n.y = -n.r * 2; n.x = Math.random() * (st.w + 240); }
          if (n.x < -n.r * 2) n.x = st.w + n.r;

          var persp = 0.55 + (n.y / st.h) * 1.5;
          var nr = n.r * persp;

          ctx.globalAlpha = Math.min(0.5, n.a * (0.7 + I * 0.9));
          ctx.drawImage(st.sprite, n.x - nr, n.y - nr, nr * 2, nr * 2);
        }
        ctx.globalAlpha = 1;

        /* 6. Искры-кристаллы */
        for (i = 0; i < st.sparks.length; i++) {
          var sp = st.sparks[i];
          sp.x -= windSpeed * 0.75 * dt;
          sp.y += fallSpeed * 0.55 * dt;

          if (sp.y > st.h + 8) { sp.y = -8; sp.x = Math.random() * st.w; }
          if (sp.x < -8) sp.x = st.w + 4;

          var tw = 0.35 + 0.65 * Math.abs(Math.sin(st.t * 2.4 + sp.ph));
          var sz = sp.s * (0.8 + tw * 0.8);

          ctx.strokeStyle = 'rgba(245, 253, 255, ' + (tw * 0.5 * I).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x - sz, sp.y);
          ctx.lineTo(sp.x + sz, sp.y);
          ctx.moveTo(sp.x, sp.y - sz);
          ctx.lineTo(sp.x, sp.y + sz);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';

        /* 7. Нанос снизу */
        var drift = Math.min(1, st.life / 2.2) * I;
        var bank = ctx.createLinearGradient(0, st.h * 0.62, 0, st.h);
        bank.addColorStop(0, 'rgba(226, 244, 255, 0)');
        bank.addColorStop(0.65, 'rgba(226, 244, 255, ' + (0.10 * drift).toFixed(3) + ')');
        bank.addColorStop(1, 'rgba(236, 249, 255, ' + (0.34 * drift).toFixed(3) + ')');
        ctx.fillStyle = bank;
        ctx.fillRect(0, st.h * 0.62, st.w, st.h * 0.38);

        /* 8. Ударная волна */
        if (st.wave > 0.01) {
          var prog = 1 - st.wave;
          var rad = Math.max(st.w, st.h) * (0.12 + prog * 0.95);

          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(232, 248, 255, ' + (0.5 * st.wave).toFixed(3) + ')';
          ctx.lineWidth = 6 + 54 * st.wave;
          ctx.beginPath();
          ctx.arc(st.w * 0.5, st.h * 0.46, rad, 0, TAU);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }
      }

      st.raf = requestAnimationFrame(frame);
    }

    function loopOn() {
      if (st.running) return;
      st.running = true;
      st.last = 0;
      st.raf = requestAnimationFrame(frame);
    }

    function loopOff() {
      st.running = false;
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      ctx.clearRect(0, 0, st.w, st.h);
    }

    var api = {
      start: function (intensity) {
        resize();
        clearTimeout(st.stopTimer);
        var v = typeof intensity === 'number' ? intensity : 1;
        st.target = Math.max(0.05, Math.min(1, v));
        st.life = 0;
        st.wave = 1;
        st.gust = 1;
        loopOn();
      },
      burst: function (strength) {
        st.wave = Math.min(1, Math.max(st.wave, typeof strength === 'number' ? strength : 1));
        st.gust = 1;
      },
      setIntensity: function (v) {
        st.target = Math.max(0, Math.min(1, v));
      },
      stop: function () {
        st.target = 0;
        clearTimeout(st.stopTimer);
        st.stopTimer = setTimeout(loopOff, 1400);
      },
      destroy: function () {
        clearTimeout(st.stopTimer);
        loopOff();
      }
    };

    window.addEventListener('resize', function () {
      if (st.running) resize();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (st.running) {
          st.running = false;
          cancelAnimationFrame(st.raf);
          st.raf = 0;
        }
      } else if (st.intensity > 0.02) {
        loopOn();
      }
    });

    resize();
    return api;
  }

  /* ==========================================================
     4. DOM — слой метели и окно квеста создаются из JS
     ========================================================== */
  function ensureDOM() {
    if (dom) return dom;

    var layer = document.createElement('div');
    layer.className = 'blizzard';
    layer.id = 'bg-blizzard';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML =
      '<canvas id="bg-blizzard-canvas"></canvas>' +
      '<div class="blizzard-frost"></div>' +
      '<div class="blizzard-flash" id="bg-flash"></div>';

    var quest = document.createElement('div');
    quest.className = 'quest-layer';
    quest.id = 'bg-quest';
    quest.setAttribute('aria-hidden', 'true');
    quest.innerHTML =
      '<div class="quest-window" role="dialog" aria-modal="true" aria-label="Байкальский гамбит">' +
        '<button class="quest-close" type="button" id="bg-close" aria-label="Закрыть">✕</button>' +
        '<div id="bg-content"></div>' +
      '</div>';

    document.body.appendChild(layer);
    document.body.appendChild(quest);

    dom = {
      layer: layer,
      canvas: layer.querySelector('#bg-blizzard-canvas'),
      flash: layer.querySelector('#bg-flash'),
      quest: quest,
      content: quest.querySelector('#bg-content'),
      closeBtn: quest.querySelector('#bg-close'),
      burstTimer: 0
    };

    blizzard = createBlizzard(dom.canvas);

    dom.closeBtn.addEventListener('click', close);

    quest.addEventListener('click', function (e) {
      if (e.target === quest) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.opened) close();
    });

    return dom;
  }

  function flashScreen() {
    if (!dom) return;
    dom.flash.classList.remove('is-flash');
    void dom.flash.offsetWidth;
    dom.flash.classList.add('is-flash');
  }

  /* Встряска кадра: импульс и снятие класса */
  function burst(strength) {
    if (!dom || !blizzard) return;
    blizzard.burst(strength);
    if (reduced.matches) return;

    dom.layer.classList.remove('is-burst');
    void dom.layer.offsetWidth;
    dom.layer.classList.add('is-burst');

    clearTimeout(dom.burstTimer);
    dom.burstTimer = setTimeout(function () {
      dom.layer.classList.remove('is-burst');
    }, 700);
  }

  /* ==========================================================
     ЭКРАНЫ
     ========================================================== */
  function snowMarkup(count) {
    var glyphs = ['❄', '❅', '❆'];
    var out = '';
    for (var i = 0; i < count; i++) {
      out += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'animation-delay:' + (Math.random() * 7).toFixed(2) + 's;' +
        'animation-duration:' + (6 + Math.random() * 6).toFixed(2) + 's;' +
        'font-size:' + (7 + Math.round(Math.random() * 9)) + 'px">' +
        glyphs[i % glyphs.length] + '</i>';
    }
    return out;
  }

  function renderWelcome() {
    var hero = state.hero;

    dom.content.innerHTML =
      '<div class="qw-greet">' +
        '<div class="qw-snow" aria-hidden="true">' + snowMarkup(12) + '</div>' +
        '<p class="qw-kicker">21–22 ноября · благотворительный турнир</p>' +
        '<h2 class="qw-title">Байкальский<br>гамбит</h2>' +
        '<p class="qw-lead">Гамбит — это когда отдают фигуру, чтобы получить большее. ' +
          'Здесь ты будешь отдавать снова и снова — и каждый раз выигрывать.</p>' +
        (hero
          ? '<div class="qw-plate">' +
              '<span class="qw-ava" aria-hidden="true">' + esc(hero.glyph || '♚') + '</span>' +
              '<span class="qw-plate-body">' +
                '<span class="qw-plate-kicker">твоя карточка</span>' +
                '<span class="qw-plate-name">' + esc(hero.name || 'Чемпион') + '</span>' +
                '<span class="qw-plate-title">' + esc(hero.title || '') + '</span>' +
              '</span>' +
            '</div>'
          : '') +
        '<div class="qw-stats">' +
          '<span><b>' + STAGES.length + '</b> этапов</span>' +
          '<span><b>' + CONFIG.maxLives + '</b> жизней</span>' +
          '<span><b>1</b> двойник</span>' +
        '</div>' +
        '<ol class="qw-route">' +
          STAGES.map(function (s, i) {
            return '<li class="qw-stage' + (i === 0 ? ' is-now' : '') + '">' +
              '<span class="qw-stage-num">' + s.num + '</span>' +
              '<span class="qw-stage-body"><b>' + esc(s.title) + '</b><i>' + esc(s.tag) + '</i></span>' +
              '<span class="qw-stage-state">' + (i === 0 ? 'сейчас' : 'впереди') + '</span>' +
            '</li>';
          }).join('') +
        '</ol>' +
        '<div class="qw-actions">' +
          '<button class="btn primary" type="button" data-act="start">Начать путь</button>' +
          '<button class="btn ghost" type="button" data-act="later">Позже</button>' +
        '</div>' +
        '<p class="qw-fine">Демо-данные · прогресс не сохраняется</p>' +
      '</div>';

    focusFirst();
  }

  function renderBriefing(index) {
    var s = STAGES[index] || STAGES[0];

    dom.content.innerHTML =
      '<div class="qw-brief">' +
        '<div class="qw-route-bar" aria-hidden="true">' +
          STAGES.map(function (it, i) {
            var cls = i < index ? ' is-done' : i === index ? ' is-now' : '';
            return '<span class="qw-pill' + cls + '">' + it.num + '</span>';
          }).join('') +
        '</div>' +
        '<p class="qw-kicker">этап ' + s.num + ' · ' + esc(s.tag) + '</p>' +
        '<h2 class="qw-brief-title">' + esc(s.title) + '</h2>' +
        '<p class="qw-lead">' + esc(s.lead) + '</p>' +
        '<p class="qw-text">' + esc(s.text) + '</p>' +
        '<ul class="qw-list">' +
          s.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') +
        '</ul>' +
        '<div class="qw-actions">' +
          '<button class="btn primary" type="button" data-act="later">Закрыть демо</button>' +
          '<button class="btn ghost" type="button" data-act="back">Назад</button>' +
        '</div>' +
        '<p class="qw-fine">Здесь стартует BoardKit.create(host, fen, { solution, onResult }) ' +
          'с таймером, жизнями и звуком.</p>' +
      '</div>';

    focusFirst();
  }

  function focusFirst() {
    var first = dom.content.querySelector('.btn');
    if (first) first.focus({ preventScroll: true });
  }

  /* ==========================================================
     ПЕРЕХОД
     ========================================================== */
  function openQuest() {
    if (state.opened) return;
    ensureDOM();

    state.opened = true;
    state.lastFocus = document.activeElement;

    Storm.init();
    Storm.blizzardStart();

    blizzard.start(reduced.matches ? 0.32 : 1);
    flashScreen();
    burst(1);
    after(260, flashScreen);

    document.body.classList.add('quest-open');
    dom.quest.classList.add('is-on');
    dom.quest.setAttribute('aria-hidden', 'false');
    dom.layer.classList.add('is-on');
    dom.layer.setAttribute('aria-hidden', 'false');

    renderWelcome();

    /* Ступенчатое затухание: буря видна, но текст читается */
    after(1100, function () {
      blizzard.setIntensity(reduced.matches ? 0.24 : 0.82);
    });
    after(2400, function () {
      blizzard.setIntensity(reduced.matches ? 0.2 : 0.58);
    });
  }

  function close() {
    if (!state.opened || !dom) return;
    state.opened = false;

    clearTimers();
    Storm.click();

    dom.quest.classList.remove('is-on');
    dom.quest.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('quest-open');

    /* Прощальный шквал: снег уходит вместе со звуком */
    burst(0.55);
    blizzard.setIntensity(reduced.matches ? 0.22 : 0.9);
    setTimeout(function () {
      blizzard.stop();
      Storm.blizzardStop();
      dom.layer.classList.remove('is-on');
      dom.layer.setAttribute('aria-hidden', 'true');
    }, 520);

    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      state.lastFocus.focus({ preventScroll: true });
    }

    if (typeof stopAllTargetVideosImmediate === 'function') {
      try { stopAllTargetVideosImmediate(); } catch (e) {}
    }
  }

  /* Кнопки внутри окна */
  function bindActions() {
    dom.content.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;

      var act = btn.getAttribute('data-act');

      if (act === 'start') {
        Storm.chime();
        burst(0.6);
        blizzard.setIntensity(reduced.matches ? 0.3 : 0.88);
        after(900, function () {
          blizzard.setIntensity(reduced.matches ? 0.24 : 0.56);
        });
        renderBriefing(0);
      } else if (act === 'back') {
        Storm.click();
        burst(0.35);
        blizzard.setIntensity(reduced.matches ? 0.24 : 0.7);
        renderWelcome();
      } else {
        close();
      }
    });
  }

  /* ==========================================================
     ГЕРОЙ
     ========================================================== */
  function findHero(id) {
    if (typeof HEROES !== 'undefined' && HEROES && id != null) {
      if (HEROES[id]) return HEROES[id];
      var keys = Object.keys(HEROES);
      for (var i = 0; i < keys.length; i++) {
        var h = HEROES[keys[i]];
        if (h && String(h.id) === String(id)) return h;
      }
    }
    /* Демо-карточка, если HEROES не подключён */
    return {
      name: 'Михаил Таль',
      title: 'Восьмой чемпион мира · Рига, 1960',
      glyph: '♞'
    };
  }

  /* ==========================================================
     5. API
     ========================================================== */
  function start(heroId) {
    ensureDOM();
    if (!dom.actionsBound) {
      bindActions();
      dom.actionsBound = true;
    }

    var id = heroId;
    if (id == null && typeof getActiveHeroId === 'function') {
      id = getActiveHeroId();
    }

    state.heroId = id;
    state.hero = findHero(id);
    state.stage = 0;
    state.lives = CONFIG.maxLives;
    clearTimers();

    openQuest();
    return true;
  }

  window.BaikalGambit = {
    start: start,
    close: close,
    config: CONFIG,
    stages: STAGES,
    state: state,
    storm: Storm,
    setSound: function (on) {
      Storm.init();
      Storm.setEnabled(on);
    },
    soundOn: function () { return Storm.isEnabled(); }
  };
})();

/* ==========================================================
   CSS, который нужен этому файлу (добавить в css/baikal.css):

   .blizzard            — fixed inset 0, z-index 60, pointer-events none
   .blizzard.is-on      — opacity 1
   .blizzard.is-burst   — анимация тряски кадра (translate ±9px, scale 1.05)
   .blizzard canvas     — absolute inset 0, width/height 100%
   .blizzard-frost      — свечение по краям, mix-blend-mode screen
   .blizzard::after     — виньетка поверх, держит контраст текста
   .blizzard-flash      — белая вспышка, .is-flash → анимация двойного удара
   .quest-layer         — fixed inset 0, z-index 70, opacity 0 → .is-on
   .quest-window        — карточка окна, скролл внутри
   .quest-close         — кнопка закрытия
   .qw-*                — экраны приветствия и брифинга
   .btn / .btn.primary / .btn.ghost

   Готовый блок — в styles.css этого стенда, секции
   «Метель» и «Слой квеста». Переносятся как есть, только
   с префиксом .bg-, если нужна изоляция от time-machine.
   ========================================================== */