/* ==========================================================
   БАЙКАЛЬСКИЙ ГАМБИТ — новогодний благотворительный квест
   (v1, классический скрипт)

   Четыре этапа:
     I.  Жертвы    — серия задач, где фигуру нужно отдать
     II. Партия    — тест по партии чемпиона: кнопка «Вперёд»
                     двигает фигуры, в ключевой момент останавливается
     III. Дуэли    — три поединка на существующей арене NetDuel
     IV. Финал     — партия с ботом doppel-ganger: победить себя

   Жизней пять. Ошибка — минус одна.

   Что переиспользуется, а не пишется заново:
     • доска        — TimeMachineQuest.createBoard(host, fen, opts)
     • арена дуэлей — NetDuel.startQuestDuel({ playerId, enemyId, onEnd })
     • оформление   — классы .tmq-* из css/time-machine.css

   Свои классы только для новогоднего вида: .bg-*.

   API: BaikalGambit.start(heroId) / .close()
   ========================================================== */
(function () {
  'use strict';

  var CONFIG = {
    maxLives: 5,
    botName: 'doppel-ganger',
    botUrl: 'https://lichess.org/@/doppel-ganger',
    judgeCode: '2027',
    winPhrase: 'байкальский гамбит',
    storagePrefix: 'bg_v1_',
    timekeeperAvatar: './assets/avatars/doppelganger.png'
  };

  /* ==========================================================
     ЭТАП I — ЖЕРТВЫ
     В каждой позиции нужно отдать фигуру, чтобы выиграть.
     Формат: s(fen, откуда, куда, задание, разбор)
     ========================================================== */
  function s(fen, from, to, task, why) {
    return { fen: fen, from: from, to: to, task: task, why: why };
  }

  var SACRIFICES = [
    s('r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5',
      'f3', 'e5',
      'Ход белых. Ферзь под ударом слона — и это не повод его спасать. Найдите ход, который начинает знаменитую ловушку.',
      'Кxe5! — жертва ферзя. Чёрные берут Сxd1, а дальше Сxf7+ Крe7 Кd5×. Этот мат называется матом Легаля.'),

    s('r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1',
      'd3', 'h7',
      'Ход белых. Позиция спокойная, но у чёрного короля есть слабое поле. Отдайте фигуру, чтобы его вскрыть.',
      'Сxh7+! — «греческий подарок». Король обязан взять, после чего конь идёт на g5, а ферзь — на h5. Мат по чёрным полям почти неизбежен.'),

    s('6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1',
      'b3', 'g8',
      'Ход белых. У чёрного короля нет ни одного свободного поля. Найдите жертву, после которой он задохнётся.',
      'Фg8+!! — ферзь отдаётся, чтобы ладья перекрыла выход. Лxg8 Кf7× — спёртый мат, классика из учебника.'),

    s('5r1k/4Nppp/8/8/8/8/R6R/7K w - - 0 1',
      'h2', 'h7',
      'Ход белых. Две ладьи на второй горизонтали, конь держит поле g8. Отдайте фигуру — и король не уйдёт.',
      'Лh7+! — жертва ладьи. Крxh7, затем Лh2× — мат Анастасии. Король заперт своими же пешками.'),

    s('r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 1',
      'g5', 'f7',
      'Ход белых. Поле f7 защищает только король. Вспомните, что бывает, когда это поле перестаёт быть крепостью.',
      'Кxf7! — «жареная печень». После Крxf7 Фf3+ ферзь подключается с темпом, и атака не утихает до мата.')
  ];

  /* ==========================================================
     ЭТАП II — ПАРТИЯ
     moves — последовательность в формате UCI (откуда-куда).
     checkpoints — точки, где игрок останавливается:
       { at, type:'move', from, to, task, why }
       { at, type:'quiz', q, options:[{text,correct,comment}] }
     Каждая контрольная точка забирает один ход из moves[at].
     ========================================================== */
  var GAMES = {
    legal: {
      title: 'Лёгаль — Сен-Бри',
      place: 'Париж, 1750',
      subtitle: 'Мат Легаля: как отдать ферзя и выиграть в семь ходов',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'd7d6', 'b1c3', 'c8g4'],
      checkpoints: [
        {
          at: 8,
          type: 'move',
          from: 'f3', to: 'e5',
          task: 'Чёрные только что связали коня, напав на ферзя. Найдите ход, после которого эта связка станет ловушкой.',
          why: 'Кxe5! Ферзь под боем, но чёрные не удержатся: Сxd1 Сxf7+ Крe7 Кd5×.'
        },
        {
          at: 9,
          type: 'quiz',
          q: 'Чёрные принимают вызов и берут ферзя: 5...Сxd1. Что играют белые?',
          options: [
            { text: 'Сxf7+ — с шахом, а дальше конь ставит мат', correct: true,
              comment: 'Именно так. Слон бьёт f7 с шахом, король уходит на e7, и Кd5× завершает партию.' },
            { text: 'Крxd1 — забрать слона обратно', correct: false,
              comment: 'Материал вернулся бы, но атака исчезла. В этой партии белые не считали материал.' },
            { text: 'Лxf7 — удар ладьёй', correct: false,
              comment: 'Ладья на a1 не достаёт до f7. Такого хода просто нет.' }
          ]
        }
      ]
    },

    /* Второй тест — Стейниц против Барделебена (Гастингс, 1895).
       Позиция и ходы: перед турниром прогоните последовательность
       в редакторе Lichess и сверьте — партия длинная, ошибка
       в одном ходе остановит показ. */
    bardeleben: {
      title: 'Стейниц — Барделебен',
      place: 'Гастингс, 1895',
      subtitle: 'Погоня за королём: самое знаменитое преследование в истории',
      fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1',
      moves: ['f3e5', 'c6e5', 'd4e5', 'f6d7', 'f2f4', 'd7b6', 'd3e4', 'c8e6'],
      checkpoints: [
        {
          at: 0,
          type: 'quiz',
          q: 'Белые начинают знаменитую комбинацию. С чего?',
          options: [
            { text: 'Кxe5 — конь уходит на e5, освобождая дорогу пешкам', correct: true,
              comment: 'Да. Дальше пешка d4 идёт вперёд, а слон с d3 занимает диагональ на h7.' },
            { text: 'Сg5 — связка коня', correct: false,
              comment: 'Связка есть, но атаки нет. Стейниц искал короля, а не фигуры.' },
            { text: 'Фe2 — подготовка', correct: false,
              comment: 'Слишком медленно. В этой партии белые играли без пауз.' }
          ]
        },
        {
          at: 6,
          type: 'move',
          from: 'd3', to: 'e4',
          task: 'Слон с d3 смотрит на h7. Переведите его на диагональ, чтобы угроза стала реальной.',
          why: 'Сe4! — слон встаёт на большую диагональ. Отсюда начнётся погоня за королём.'
        }
      ]
    }
  };

  /* ==========================================================
     ЭТАП III — ТРИ ДУЭЛИ
     ========================================================== */
  var DUELS = [
    {
      name: 'Михаил Таль', enemyId: 7, years: 'Рига, 1960',
      quote: '«Затащите его в лес, где два плюс два равно пять»',
      why: 'Он жертвует первым и не извиняется. Проверим, кто кого затащит.'
    },
    {
      name: 'Роберт Фишер', enemyId: 10, years: 'Рейкьявик, 1972',
      quote: '«Я не верю в психологию. Я верю в сильные ходы»',
      why: 'Он не прощает неточности и не соглашается на ничью. Только точность.'
    },
    {
      name: 'Магнус Карлсен', enemyId: 18, years: 'Дубай, 2021',
      quote: '«Я выжму воду даже из сухого камня»',
      why: 'Он выигрывает позиции, где выигрывать нечего. Терпение против терпения.'
    }
  ];

  var ROUTE = [
    { num: 'I', title: 'Жертвы', sub: 'Пять позиций, где фигуру нужно отдать' },
    { num: 'II', title: 'Партия', sub: 'Разбор партии чемпиона по шагам' },
    { num: 'III', title: 'Дуэли', sub: 'Три поединка на арене' },
    { num: 'IV', title: 'Штурм', sub: 'Шесть матов на время' },
    { num: 'V', title: 'Финал', sub: 'Победить себя' }
  ];

  /* ==========================================================
     ТАКТИЧЕСКИЙ ШТУРМ
     Шесть матов в один ход. На каждый — 25 секунд, за верное
     решение следующая задача получает +3 секунды форы.
     ========================================================== */
  var RUSH = {
    seconds: 25,
    bonus: 3,
    tasks: [
      { fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', from: 'b1', to: 'b8' },
      { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', from: 'a1', to: 'a8' },
      { fen: '6k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1', from: 'e1', to: 'e8' },
      { fen: '7k/5Kpp/8/8/8/8/8/R7 w - - 0 1', from: 'a1', to: 'a8' },
      { fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', from: 'd1', to: 'd8' },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', from: 'f3', to: 'f7' }
    ]
  };

  /* Зимний слой приветствия: сияние, снежинки-глифы и мелкая крупа */
  function winterMarkup() {
    var glyphs = ['❄', '❅', '❆'];
    var flakes = '';
    for (var i = 0; i < 14; i++) {
      var size = 8 + Math.round(Math.random() * 11);
      flakes += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'font-size:' + size + 'px;' +
        'animation-delay:' + (Math.random() * 6).toFixed(2) + 's;' +
        'animation-duration:' + (7 + Math.random() * 6).toFixed(2) + 's;">' +
        glyphs[i % glyphs.length] + '</i>';
    }

    var dots = '';
    for (var j = 0; j < 30; j++) {
      var d = 2 + Math.round(Math.random() * 3);
      dots += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'width:' + d + 'px;height:' + d + 'px;' +
        'animation-delay:' + (Math.random() * 8).toFixed(2) + 's;' +
        'animation-duration:' + (6 + Math.random() * 7).toFixed(2) + 's;"></i>';
    }

    return '<div class="bg-aurora"></div>' +
      '<div class="bg-flakes">' + flakes + '</div>' +
      '<div class="bg-snowfall">' + dots + '</div>';
  }

  /* ==========================================================
     СОСТОЯНИЕ
     ========================================================== */
  var state = {
    heroId: null,
    hero: null,
    screen: 'greet',
    stage: 0,
    step: 0,
    lives: CONFIG.maxLives,
    played: 0,
    rushIdx: 0,
    rushSolved: 0,
    rushBonus: 0,
    rushTime: 0,
    rushTick: null,
    game: null,
    gameKey: 'legal',
    chess: null,
    board: null,
    answered: false,
    chosen: null,
    duelIdx: 0,
    busy: false,
    inBattle: false,
    timers: []
  };

  var dom = null;
  var storageOk = true;

  /* ==========================================================
     УТИЛИТЫ
     ========================================================== */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      if (c === '&') return '&amp;';
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '"') return '&quot;';
      return '&#39;';
    });
  }

  function after(ms, fn) {
    var id = setTimeout(function () {
      if (!isOpen()) return;
      fn();
    }, ms);
    state.timers.push(id);
    return id;
  }

  function clearTimers() {
    state.timers.forEach(function (id) { clearTimeout(id); });
    state.timers = [];
  }

  function isOpen() {
    return !!dom && dom.overlay.classList.contains('tmq-open');
  }

  function play(name) {
    try {
      if (typeof sfx === 'undefined' || !sfx || sfx.enabled === false) return;
      if (typeof sfx.init === 'function' && !sfx.ctx) sfx.init();
      var method = name;
      if (typeof sfx[method] === 'function') sfx[method]();
    } catch (e) {}
  }

  function normalizeWord(v) {
    return String(v == null ? '' : v).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
  }

  function checkWord(v) {
    var n = normalizeWord(v);
    if (!n) return false;
    return n === normalizeWord(CONFIG.winPhrase) || n === normalizeWord(CONFIG.judgeCode);
  }

  function storageKey() { return CONFIG.storagePrefix + (state.heroId || 'guest'); }

  function saveProgress() {
    if (!storageOk) return;
    try {
      localStorage.setItem(storageKey(), JSON.stringify({
        stage: state.stage, step: state.step, lives: state.lives, duelIdx: state.duelIdx
      }));
    } catch (e) { storageOk = false; }
  }

  function loadProgress() {
    if (!storageOk) return null;
    try {
      var raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : null;
    } catch (e) { storageOk = false; return null; }
  }

  function clearSaved() {
    if (!storageOk) return;
    try { localStorage.removeItem(storageKey()); } catch (e) { storageOk = false; }
  }

  function findHero(id) {
    if (typeof HEROES === 'undefined' || !HEROES || id == null) return null;
    if (HEROES[id]) return HEROES[id];
    var keys = Object.keys(HEROES);
    for (var i = 0; i < keys.length; i++) {
      var h = HEROES[keys[i]];
      if (h && String(h.id) === String(id)) return h;
    }
    return null;
  }

  function avatarHtml(hero, cls) {
    var src = (hero && hero.avatar) ? hero.avatar : '';
    var name = esc((hero && hero.name) || 'Чемпион');
    if (!src) {
      return '<span class="tmq-ava ' + (cls || '') + '"><img src="" alt="' + name + '"></span>';
    }
    return '<span class="tmq-ava ' + (cls || '') + '">' +
      '<img src="' + esc(src) + '" alt="' + name + '" loading="lazy">' +
      '</span>';
  }

  /* ==========================================================
     DOM
     ========================================================== */
  function ensureDOM() {
    if (dom) return dom;

    var overlay = document.createElement('div');
    overlay.className = 'tmq-overlay bg-overlay';
    overlay.id = 'bg-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="tmq-card bg-card" role="dialog" aria-modal="true" aria-label="Байкальский гамбит">' +
        '<header class="tmq-head">' +
          '<div class="tmq-head-main">' +
            '<div class="tmq-era"><span class="bg-snow">❄</span> БАЙКАЛЬСКИЙ ГАМБИТ</div>' +
            '<div class="tmq-head-sub" id="bg-head-sub">новогодний турнир</div>' +
          '</div>' +
          '<div class="tmq-head-side">' +
            '<div class="tmq-lives" id="bg-lives"></div>' +
            '<button class="tmq-close" type="button" id="bg-close" aria-label="Закрыть">✕</button>' +
          '</div>' +
        '</header>' +
        '<div class="tmq-beat" id="bg-beat" aria-live="polite"></div>' +
        '<div class="tmq-body" id="bg-body"></div>' +
        '<div class="tmq-foot" id="bg-foot" hidden></div>' +
      '</div>';

    document.body.appendChild(overlay);

    dom = {
      overlay: overlay,
      body: overlay.querySelector('#bg-body'),
      beat: overlay.querySelector('#bg-beat'),
      lives: overlay.querySelector('#bg-lives'),
      headSub: overlay.querySelector('#bg-head-sub'),
      foot: overlay.querySelector('#bg-foot'),
      closeBtn: overlay.querySelector('#bg-close')
    };

    dom.closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay && !state.inBattle) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen() && !state.inBattle) close();
    });

    return dom;
  }

  function renderHead() {
    if (!dom) return;
    var out = '';
    for (var i = 1; i <= CONFIG.maxLives; i++) {
      out += '<i class="tmq-life' + (i <= state.lives ? '' : ' is-off') + '"></i>';
    }
    dom.lives.innerHTML = out + '<b class="tmq-lives-num">' + state.lives + '/' + CONFIG.maxLives + '</b>';

    var route = ROUTE[state.stage];
    dom.headSub.textContent = route
      ? ('этап ' + route.num + ' · ' + route.title)
      : 'путь пройден';
  }

  function setBody(html) {
    stopRushTimer();
    if (state.board && typeof state.board.destroy === 'function') {
      try { state.board.destroy(); } catch (e) {}
    }
    state.board = null;

    renderHead();
    dom.body.innerHTML = html;
    dom.body.scrollTop = 0;
    dom.foot.innerHTML = '';
    dom.foot.hidden = true;
  }

  function setFoot(html) {
    dom.foot.innerHTML = html || '';
    dom.foot.hidden = !html;
  }

  function say(text) {
    if (!dom || !dom.beat) return;
    dom.beat.textContent = text;
    dom.beat.classList.remove('is-in');
    void dom.beat.offsetWidth;
    dom.beat.classList.add('is-in');
  }

  function loseLife(reason) {
    state.lives = Math.max(0, state.lives - 1);
    saveProgress();
    play('playWrong');
    renderHead();
    dom.lives.classList.remove('is-broken');
    void dom.lives.offsetWidth;
    dom.lives.classList.add('is-broken');

    if (state.lives <= 0) {
      after(700, function () { renderGameOver(reason); });
      return false;
    }
    return true;
  }

  function progressBar() {
    var out = '<div class="bg-route">';
    ROUTE.forEach(function (r, i) {
      var cls = i < state.stage ? 'is-done' : i === state.stage ? 'is-now' : '';
      out += '<span class="bg-route-item ' + cls + '">' +
        '<b>' + (i < state.stage ? '✓' : r.num) + '</b>' + esc(r.title) +
        '</span>';
    });
    return out + '</div>';
  }

  /* ==========================================================
     ЭКРАН 0 — ПРИВЕТСТВИЕ
     ========================================================== */
  function renderGreet() {
    state.screen = 'greet';
    var saved = state.stage;
    var hero = state.hero;

    setBody(
      '<div class="bg-greet">' +
        '<div class="bg-winter" id="bg-winter-layer" aria-hidden="true"></div>' +
        '<div class="bg-kicker">21–22 ноября · благотворительный</div>' +
        '<h2 class="bg-title">Байкальский<br>гамбит</h2>' +
        '<p class="bg-lead">Добро пожаловать на новогодний турнир «Байкальский гамбит».</p>' +
        '<p class="bg-text">' +
          'Гамбит — это когда отдают фигуру, чтобы получить большее. ' +
          'В этой игре ты будешь отдавать снова и снова: пешки, фигуры, ферзя. ' +
          'И каждый раз — чтобы выиграть.' +
        '</p>' +
        (hero
          ? '<div class="tmq-plate bg-plate">' +
              '<span class="tmq-plate-ava">' + avatarHtml(hero, 'is-plate') + '</span>' +
              '<span class="tmq-plate-body">' +
                '<span class="tmq-plate-eyebrow">твоя карточка</span>' +
                '<span class="tmq-plate-name">' + esc(hero.name || 'Чемпион') + '</span>' +
                '<span class="tmq-plate-rule" aria-hidden="true"></span>' +
                '<span class="tmq-plate-title">' + esc(hero.title || '') + '</span>' +
              '</span>' +
            '</div>'
          : '') +
        '<div class="bg-steps">' +
          '<span><b>4</b> этапа</span>' +
          '<span><b>' + CONFIG.maxLives + '</b> жизней</span>' +
          '<span><b>1</b> бот</span>' +
        '</div>' +
        '<button class="tmq-cta bg-cta" type="button" id="bg-start">' +
          (saved > 0 ? 'Продолжить' : 'Начать приключение') +
        '</button>' +
        (saved > 0
          ? '<button class="tmq-link" type="button" id="bg-restart">Начать заново</button>'
          : '') +
      '</div>'
    );

    var winter = dom.body.querySelector('#bg-winter-layer');
    if (winter) winter.innerHTML = winterMarkup();

    dom.body.querySelector('#bg-start').addEventListener('click', function () {
      play('choir');
      if (state.stage > 0) renderStageIntro(state.stage);
      else renderStageIntro(0);
    });

    var restart = dom.body.querySelector('#bg-restart');
    if (restart) {
      restart.addEventListener('click', function () {
        clearSaved();
        state.stage = 0;
        state.step = 0;
        state.lives = CONFIG.maxLives;
        state.duelIdx = 0;
        renderGreet();
      });
    }

    say('Карточка в твоих руках. Дальше её держит только время.');
  }

  /* ==========================================================
     БРИФИНГ ЭТАПА
     ========================================================== */
  function renderStageIntro(index) {
    state.screen = 'intro';
    state.stage = index;
    saveProgress();

    var route = ROUTE[index];
    if (!route) { renderMap(); return; }

    var bodies = [
      {
        lead: 'Фигуру отдают не от отчаяния. Её отдают, чтобы выиграть.',
        text: 'Пять позиций. В каждой нужно найти ход, который отдаёт материал — и приводит к победе. Не жадничай: в гамбите жадность проигрывает.'
      },
      {
        lead: 'Одна партия, сыгранная больше ста лет назад — и до сих пор в учебниках.',
        text: 'Ты будешь двигать фигуры вперёд, ход за ходом. В ключевой момент кнопка остановится: дальше играешь ты.'
      },
      {
        lead: 'Три соперника. Три эпохи. Ни одного проходного.',
        text: 'Механика та же, что в дуэлях: 50 HP, атака, защита и коронный ход. Победа открывает следующий рубеж.'
      },
      {
        lead: 'Шесть матов. Двадцать пять секунд на каждый.',
        text: 'Тактический штурм: доска, задача и часы, которые не ждут. За верное решение следующая задача получает три секунды форы. За ошибку платишь жизнью — и временем.'
      },
      {
        lead: 'В конце пути ты встретишь себя.',
        text: 'Бот doppel-ganger знает твои ходы, потому что он — это ты. Одна партия. Победить себя труднее всего.'
      }
    ][index];

    setBody(
      progressBar() +
      '<div class="tmq-title">' + esc(route.title) + '</div>' +
      '<div class="tmq-sub">' + esc(route.sub) + '</div>' +
      '<div class="tmq-copy">' +
        '<p class="is-lead">' + esc(bodies.lead) + '</p>' +
        '<p>' + esc(bodies.text) + '</p>' +
      '</div>' +
      '<button class="tmq-cta bg-cta" type="button" id="bg-go">Начать этап</button>' +
      (index > 0
        ? '<button class="tmq-btn tmq-btn-ghost tmq-btn-sm" type="button" id="bg-back">К карте</button>'
        : '')
    );

    dom.body.querySelector('#bg-go').addEventListener('click', function () {
      play('playMove');
      state.step = 0;
      state.answered = false;
      state.chosen = null;
      enterStage(index);
    });

    var back = dom.body.querySelector('#bg-back');
    if (back) {
      back.addEventListener('click', function () { play('click'); renderMap(); });
    }
  }

  function renderMap() {
    state.screen = 'map';
    setBody(
      progressBar() +
      '<div class="tmq-title">Карта приключения</div>' +
      '<div class="bg-map">' +
        ROUTE.map(function (r, i) {
          var st = i < state.stage ? 'done' : i === state.stage ? 'now' : 'locked';
          var label = st === 'done' ? 'Пройдено' : st === 'now' ? 'Сейчас' : 'Впереди';
          return '<div class="bg-map-row ' + st + '">' +
            '<span class="bg-map-num">' + (st === 'done' ? '✓' : r.num) + '</span>' +
            '<span class="bg-map-body">' +
              '<span class="bg-map-title">' + esc(r.title) + '</span>' +
              '<span class="bg-map-sub">' + esc(r.sub) + '</span>' +
            '</span>' +
            '<span class="bg-map-status">' + label + '</span>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="bg-fineprint">Ошибка −1 ♥ · в дуэли поражение тоже отнимает жизнь</div>'
    );

    var current = state.stage < ROUTE.length ? state.stage : -1;
    if (current >= 0) {
      setFoot('<button class="tmq-cta bg-cta" type="button" id="bg-enter">Продолжить</button>');
      dom.foot.querySelector('#bg-enter').addEventListener('click', function () {
        play('playMove');
        renderStageIntro(current);
      });
    }
  }

  function enterStage(index) {
    if (index === 0) renderSacrifice();
    else if (index === 1) renderGame();
    else if (index === 2) renderDuel();
    else if (index === 3) renderRush();
    else renderFinal();
  }

  /* ==========================================================
     ЭТАП I — ЖЕРТВЫ
     ========================================================== */
  function renderSacrifice() {
    state.screen = 'sacrifice';
    var item = SACRIFICES[state.step];
    if (!item) { finishStage(0); return; }

    var total = SACRIFICES.length;

    setBody(
      '<div class="tmq-chapter">' +
        '<span class="tmq-chapter-num">I</span>' +
        '<span class="tmq-chapter-title">Жертвы</span>' +
        '<span class="tmq-chapter-note">' + (state.step + 1) + ' / ' + total + '</span>' +
      '</div>' +
      '<div class="tmq-question">' + esc(item.task) + '</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');
    if (!window.BoardKit) {
      dom.body.querySelector('#bg-fb').innerHTML =
        '<div class="tmq-feedback is-bad">Движок доски не загружен. Проверьте js/board.js</div>';
      return;
    }

    state.board = window.BoardKit.create(host, item.fen, {
      solution: { from: item.from, to: item.to },
      onResult: function (ok) {
        var fb = dom.body.querySelector('#bg-fb');
        if (!fb) return;

        if (ok) {
          play('playCorrect');
          fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Жертва найдена.</b> ' + esc(item.why) + '</div>';

          /* Кнопка — в закреплённой нижней панели: не нужно
             проматывать окно, чтобы дойти до неё. */
          setFoot(
            '<button class="tmq-cta bg-cta" type="button" id="bg-sac-next">' +
            (state.step < total - 1 ? 'Дальше' : 'К следующему этапу') + '</button>'
          );
          dom.foot.querySelector('#bg-sac-next').addEventListener('click', function () {
            play('playMove');
            if (state.step < total - 1) {
              state.step++;
              saveProgress();
              renderSacrifice();
            } else {
              finishStage(0);
            }
          });
          say('Ты отдал фигуру — и получил позицию. Так и работает гамбит.');
        } else {
          say('Не та жертва. В гамбите важно не отдать, а отдать вовремя.');
          loseLife('Неверный ход в задаче на жертву');
        }
      }
    });
  }

  /* ==========================================================
     ЭТАП II — ПАРТИЯ
     ========================================================== */
  function gameData() {
    return GAMES[state.gameKey] || GAMES.legal;
  }

  function checkpointAt(index) {
    var g = gameData();
    var list = g.checkpoints || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].at === index) return list[i];
    }
    return null;
  }

  /* ==========================================================
     ЭТАП IV — ТАКТИЧЕСКИЙ ШТУРМ
     ========================================================== */
  function stopRushTimer() {
    if (state.rushTick) {
      clearInterval(state.rushTick);
      state.rushTick = null;
    }
  }

  function startRushTimer() {
    stopRushTimer();

    var fill = dom.body.querySelector('#bg-rush-fill');
    var sec = dom.body.querySelector('#bg-rush-sec');
    var total = RUSH.seconds * 1000;
    var last = Date.now();

    state.rushTick = setInterval(function () {
      if (!isOpen() || state.screen !== 'rush') { stopRushTimer(); return; }

      var now = Date.now();
      state.rushTime -= (now - last);
      last = now;

      if (state.rushTime <= 0) {
        stopRushTimer();
        if (fill) fill.style.width = '0%';
        if (sec) sec.textContent = '0';
        say('Время вышло. Штурм не прощает пауз.');
        loseLife('Время вышло в тактическом штурме');
        if (state.lives > 0) after(450, function () { renderRush(); });
        return;
      }

      var pct = Math.max(0, Math.min(100, (state.rushTime / total) * 100));
      if (fill) {
        fill.style.width = pct.toFixed(1) + '%';
        fill.style.background = pct < 30 ? '#e0655f' : (pct < 60 ? '#d4b475' : '#7de3ff');
      }
      if (sec) sec.textContent = String(Math.ceil(state.rushTime / 1000));
    }, 100);
  }

  function renderRush() {
    state.screen = 'rush';
    var task = RUSH.tasks[state.rushIdx];
    if (!task) { finishStage(3); return; }

    setBody(
      '<div class="tmq-chapter">' +
        '<span class="tmq-chapter-num">IV</span>' +
        '<span class="tmq-chapter-title">Тактический штурм</span>' +
        '<span class="tmq-chapter-note">' + (state.rushIdx + 1) + ' / ' + RUSH.tasks.length + '</span>' +
      '</div>' +
      '<div class="bg-rush-bar">' +
        '<span class="bg-rush-label">Время</span>' +
        '<span class="bg-rush-track"><i id="bg-rush-fill"></i></span>' +
        '<span class="bg-rush-sec" id="bg-rush-sec">' + RUSH.seconds + '</span>' +
      '</div>' +
      '<div class="tmq-question">Мат в один ход. Успей.</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-rush-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');
    state.board = window.BoardKit.create(host, task.fen, {
      orientation: 'white',
      solution: { from: task.from, to: task.to },
      onResult: function (ok) {
        if (!isOpen() || state.screen !== 'rush') return;

        if (ok) {
          stopRushTimer();
          play('tacticWin');
          state.rushSolved++;
          state.rushIdx++;
          state.rushBonus = RUSH.bonus * 1000;
          say('Есть! Следующая задача — с форой.');
          if (state.rushIdx >= RUSH.tasks.length) { finishStage(3); return; }
          after(340, function () { renderRush(); });
          return;
        }

        say('Мимо. Штурм не прощает пауз.');
        loseLife('Ошибка в тактическом штурме');
        if (state.lives > 0) after(450, function () { renderRush(); });
      }
    });

    state.rushTime = RUSH.seconds * 1000 + (state.rushBonus || 0);
    state.rushBonus = 0;
    startRushTimer();
  }

  function renderGame() {
    state.screen = 'game';
    var g = gameData();

    if (state.played === 0 && !state.chess) {
      try {
        state.chess = new window.Chess(g.fen);
      } catch (e) {
        setBody('<div class="tmq-feedback is-bad">Не удалось создать партию: ' + esc(e.message) + '</div>');
        return;
      }
    }

    var cp = checkpointAt(state.played);
    var moveNumber = Math.floor(state.played / 2) + 1;

    setBody(
      '<div class="tmq-chapter">' +
        '<span class="tmq-chapter-num">II</span>' +
        '<span class="tmq-chapter-title">Партия</span>' +
        '<span class="tmq-chapter-note">ход ' + moveNumber + '</span>' +
      '</div>' +
      /* Шапка партии в одну строку: название, место и подзаголовок
         раньше занимали три строки и выдавливали доску вниз. */
      '<div class="bg-game-head">' +
        '<span class="bg-game-title">' + esc(g.title) + '</span>' +
        '<span class="bg-game-place">' + esc(g.place) + '</span>' +
      '</div>' +
      '<div class="bg-task" id="bg-task"></div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-game-zone"></div>'
    );

    var host = dom.body.querySelector('#bg-board');
    var zone = dom.body.querySelector('#bg-game-zone');
    var task = dom.body.querySelector('#bg-task');

    /* Доска всегда от белых: играем за главного героя партии,
       а не за того, чей сейчас ход. */
    var baseOpts = { orientation: 'white' };
    state.board = window.BoardKit.create(host, state.chess.fen(), baseOpts);
    if (state.board && state.board.setFen) state.board.setFen(state.chess.fen());

    if (cp && cp.type === 'quiz') {
      if (task) {
        task.innerHTML =
          '<div class="bg-stop">Партия остановлена</div>' +
          '<div class="tmq-question">' + esc(cp.q) + '</div>';
      }
      renderQuizCheckpoint(zone, cp);
      return;
    }

    if (cp && cp.type === 'move') {
      if (task) {
        task.innerHTML =
          '<div class="bg-stop">Ход за тобой</div>' +
          '<div class="tmq-question">' + esc(cp.task) + '</div>' +
          '<div class="bg-stop-note">Дальше партия сама не пойдёт.</div>';
      }
      zone.innerHTML = '<div id="bg-move-fb"></div>';

      if (state.board) {
        state.board.destroy();
      }
      state.board = window.BoardKit.create(host, state.chess.fen(), {
        orientation: 'white',
        solution: { from: cp.from, to: cp.to },
        onResult: function (ok) {
          var fb = dom.body.querySelector('#bg-move-fb');
          if (!fb) return;
          if (ok) {
            play('playCorrect');
            try {
              state.chess.move({ from: cp.from, to: cp.to, promotion: 'q' });
            } catch (e) {}
            state.played++;
            fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Точно.</b> ' + esc(cp.why) +
              '<div class="tmq-actions"><button class="tmq-btn tmq-btn-sm" type="button" id="bg-cont">Вперёд</button></div></div>';
            fb.querySelector('#bg-cont').addEventListener('click', function () {
              play('playMove');
              renderGame();
            });
            say('Верный ход. Партия продолжается.');
          } else {
            say('Не тот ход. Стейниц бы не одобрил.');
            loseLife('Неверный ход в партии чемпиона');
          }
        }
      });
      return;
    }

    var atEnd = state.played >= g.moves.length;
    zone.innerHTML =
      '<div class="bg-move-note">' +
        (atEnd
          ? 'Партия доиграна. Ты видел её целиком.'
          : 'Нажмите «Вперёд» — фигуры сделают следующий ход.') +
      '</div>';

    setFoot(
      '<button class="tmq-cta bg-cta" type="button" id="bg-fwd"' + (atEnd ? ' disabled' : '') + '>' +
        (atEnd ? 'Партия закончена' : 'Вперёд') +
      '</button>'
    );

    var fwd = dom.foot.querySelector('#bg-fwd');
    if (fwd && !atEnd) {
      fwd.addEventListener('click', function () { forwardMove(); });
    }
    if (atEnd) {
      var btn = document.createElement('button');
      btn.className = 'tmq-cta bg-cta';
      btn.type = 'button';
      btn.textContent = 'К дуэлям';
      btn.addEventListener('click', function () { play('playMove'); finishStage(1); });
      dom.foot.appendChild(btn);
    }
  }

  function forwardMove() {
    var g = gameData();
    if (state.played >= g.moves.length) return;

    var uci = g.moves[state.played];
    var from = uci.slice(0, 2);
    var to = uci.slice(2, 4);
    var made = null;
    try {
      made = state.chess.move({ from: from, to: to, promotion: 'q' });
    } catch (e) { made = null; }

    if (!made) {
      console.warn('[BaikalGambit] ход не применился:', uci, '— проверьте последовательность партии');
      dom.body.querySelector('#bg-game-zone').innerHTML =
        '<div class="tmq-feedback is-bad">Ход ' + esc(uci) + ' не подходит к позиции. ' +
        'Проверьте последовательность в данных партии.</div>';
      return;
    }

    play('playMove');
    state.played++;
    renderGame();
  }

  function renderQuizCheckpoint(zone, cp) {
    var opts = cp.options.map(function (o, i) {
      var cls = 'tmq-opt';
      var mark = String.fromCharCode(1040 + i);
      if (state.answered) {
        if (o.correct) { cls += ' is-correct'; mark = '✓'; }
        else if (i === state.chosen) { cls += ' is-wrong'; mark = '✕'; }
      }
      return '<button class="' + cls + '" type="button" data-bg-opt="' + i + '"' +
        (state.answered ? ' disabled' : '') + '>' +
        '<span class="tmq-opt-mark">' + mark + '</span>' +
        '<span class="tmq-opt-text">' + esc(o.text) + '</span></button>';
    }).join('');

    var chosen = state.chosen !== null ? cp.options[state.chosen] : null;
    var fb = '';
    if (state.answered && chosen) {
      fb = '<div class="tmq-feedback ' + (chosen.correct ? 'is-ok' : 'is-bad') + '">' +
        '<b>' + (chosen.correct ? 'Верно.' : 'Неверно.') + '</b> ' + esc(chosen.comment || '') + '</div>';
    }

    zone.innerHTML = '<div class="tmq-options">' + opts + '</div>' + fb;

    /* Кнопка продолжения — внизу, в закреплённой панели */
    if (state.answered && chosen) {
      setFoot(
        '<button class="tmq-cta bg-cta" type="button" id="bg-quiz-next">' +
        (chosen.correct ? 'Вперёд' : 'Попробовать снова') + '</button>'
      );
    }

    Array.prototype.forEach.call(zone.querySelectorAll('[data-bg-opt]'), function (btn) {
      btn.addEventListener('click', function () {
        if (state.answered) return;
        var idx = Number(btn.getAttribute('data-bg-opt'));
        var isRight = !!(cp.options[idx] && cp.options[idx].correct);
        state.chosen = idx;
        state.answered = true;

        if (isRight) {
          play('playCorrect');
          say('Верно. Читаешь партию как книгу.');
          renderGame();
          return;
        }

        say('Мимо. Одна жизнь осталась позади.');
        var alive = loseLife('Неверный ответ о партии чемпиона');
        if (!alive) return;

        state.answered = false;
        state.chosen = null;
        renderGame();
      });
    });

    var next = dom.foot.querySelector('#bg-quiz-next');
    if (next) {
      next.addEventListener('click', function () {
        var pick = cp.options[state.chosen];
        if (!pick || !pick.correct) {
          state.answered = false;
          state.chosen = null;
          renderGame();
          return;
        }
        play('playMove');
        state.answered = false;
        state.chosen = null;
        state.played++;
        renderGame();
      });
    }
  }

  /* ==========================================================
     ЭТАП III — ДУЭЛИ
     ========================================================== */
  function renderDuel() {
    state.screen = 'duels';
    var duel = DUELS[state.duelIdx];
    if (!duel) { finishStage(2); return; }

    var card = (typeof HERO_STATS_DATA !== 'undefined' && HERO_STATS_DATA)
      ? HERO_STATS_DATA[duel.enemyId] : null;

    setBody(
      '<div class="tmq-chapter">' +
        '<span class="tmq-chapter-num">III</span>' +
        '<span class="tmq-chapter-title">Дуэли</span>' +
        '<span class="tmq-chapter-note">' + (state.duelIdx + 1) + ' / ' + DUELS.length + '</span>' +
      '</div>' +
      '<div class="tmq-opp-card">' +
        '<div class="tmq-opp-head">' +
          '<span class="tmq-ava is-opp"><img src="" alt="' + esc(duel.name) + '"></span>' +
          '<div class="tmq-opp-meta">' +
            '<div class="tmq-opp-role">Соперник</div>' +
            '<div class="tmq-opp-name">' + esc(duel.name) + '</div>' +
            '<div class="tmq-opp-title">' + esc(duel.years) + '</div>' +
          '</div>' +
        '</div>' +
        '<blockquote class="tmq-opp-quote">' + esc(duel.quote) + '</blockquote>' +
        '<p class="tmq-opp-story">' + esc(duel.why) + '</p>' +
        (card && card.skillName
          ? '<div class="tmq-opp-skill">' +
              '<span class="tmq-opp-skill-label">Коронный ход</span>' +
              '<span class="tmq-opp-skill-name">' + esc(card.skillName) + '</span>' +
              (card.tip ? '<span class="tmq-opp-skill-tip">' + esc(card.tip) + '</span>' : '') +
            '</div>'
          : '') +
      '</div>' +
      '<button class="tmq-cta bg-cta" type="button" id="bg-duel">Выйти на арену</button>'
    );

    dom.body.querySelector('#bg-duel').addEventListener('click', beginDuel);
  }

  function beginDuel() {
    if (state.busy || state.inBattle) return;
    var duel = DUELS[state.duelIdx];
    if (!duel) return;

    if (typeof NetDuel === 'undefined' || typeof NetDuel.startQuestDuel !== 'function') {
      setBody(
        '<div class="tmq-feedback is-bad">Арена недоступна: не найден js/net-duel.js. ' +
        'Этап можно пропустить.</div>' +
        '<button class="tmq-cta" type="button" id="bg-skip">Пропустить этап</button>'
      );
      dom.body.querySelector('#bg-skip').addEventListener('click', function () { finishStage(2); });
      return;
    }

    state.busy = true;
    state.inBattle = true;

    dom.overlay.classList.remove('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'true');

    var started = NetDuel.startQuestDuel({
      playerId: state.heroId,
      enemyId: duel.enemyId,
      onEnd: function (outcome) {
        state.inBattle = false;
        state.busy = false;
        dom.overlay.classList.add('tmq-open');
        dom.overlay.setAttribute('aria-hidden', 'false');
        handleDuelResult(duel, outcome);
      }
    });

    if (!started) {
      state.inBattle = false;
      state.busy = false;
      dom.overlay.classList.add('tmq-open');
      dom.overlay.setAttribute('aria-hidden', 'false');
      setBody(
        '<div class="tmq-feedback is-bad">Не удалось начать бой: карточка не определена.</div>' +
        '<button class="tmq-cta" type="button" id="bg-skip">Пропустить этап</button>'
      );
      dom.body.querySelector('#bg-skip').addEventListener('click', function () { finishStage(2); });
    }
  }

  function handleDuelResult(duel, outcome) {
    if (outcome === 'win' || outcome === true) {
      play('tacticWin');
      var last = state.duelIdx >= DUELS.length - 1;
      if (!last) {
        state.duelIdx++;
        saveProgress();
      }

      setBody(
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Дуэль ' + (last ? DUELS.length : state.duelIdx) + ' из ' + DUELS.length + '</div>' +
          '<h2 class="tmq-title">' + esc(duel.name) + ' повержен</h2>' +
          '<button class="tmq-cta bg-cta" type="button" id="bg-duel-next">' +
            (last ? 'К финалу' : 'Следующий соперник') +
          '</button>' +
        '</div>'
      );

      dom.body.querySelector('#bg-duel-next').addEventListener('click', function () {
        play('click');
        if (last) finishStage(2);
        else renderDuel();
      });
      return;
    }

    var alive = loseLife('Поражение в дуэли: ' + duel.name);
    if (!alive) return;

    setBody(
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge bg-bad-badge"><i class="bg-cross" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Дуэль не зачтена</div>' +
        '<h2 class="tmq-title">Он оказался сильнее</h2>' +
        '<p class="tmq-done-text">Одна жизнь сгорела. Соперник остался тот же.</p>' +
        '<button class="tmq-cta bg-cta" type="button" id="bg-duel-retry">Попробовать снова</button>' +
      '</div>'
    );

    dom.body.querySelector('#bg-duel-retry').addEventListener('click', function () {
      play('playMove');
      renderDuel();
    });
  }

  /* ==========================================================
     ЭТАП IV — ФИНАЛ
     ========================================================== */
  function renderFinal() {
    state.screen = 'final';

    setBody(
      '<div class="tmq-chapter">' +
        '<span class="tmq-chapter-num">IV</span>' +
        '<span class="tmq-chapter-title">Финал</span>' +
        '<span class="tmq-chapter-note">последний рубеж</span>' +
      '</div>' +
      '<div class="bg-doppel">' +
        '<div class="bg-doppel-glow" aria-hidden="true"></div>' +
        '<h2 class="bg-doppel-title">doppel-ganger</h2>' +
        '<p class="bg-doppel-lead">Он — это ты. Только без сомнений.</p>' +
        '<p class="bg-doppel-text">' +
          'Он знает каждый твой ход, потому что сам их придумал. ' +
          'Он не устаёт, не радуется и не боится проиграть. ' +
          'Победить себя труднее всего — но другого пути к короне нет.' +
        '</p>' +
        '<div class="bg-doppel-quote">«Я уже видел, как ты играешь. Удиви меня»</div>' +
      '</div>' +
      '<a class="tmq-bot-link is-epic" href="' + esc(CONFIG.botUrl) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="tmq-bot-link-halo" aria-hidden="true"></span>' +
        '<span class="tmq-bot-link-body">' +
          '<span class="tmq-bot-link-kicker">Финальная партия</span>' +
          '<span class="tmq-bot-link-title">Вызвать двойника</span>' +
          '<span class="tmq-bot-link-url">' + esc(String(CONFIG.botUrl).replace(/^https?:\/\//, '')) + '</span>' +
        '</span>' +
      '</a>' +
      '<div class="tmq-bot-note">Откроется в новой вкладке. Контроль 5+5.</div>' +
      '<div class="tmq-judge">' +
        '<span class="tmq-judge-label">После победы</span>' +
        '<p>Вернитесь к судье турнира и назовите имя, под которым играли. ' +
          'Он проверит партию и вручит последний ключ — слово, которое знает только он.</p>' +
      '</div>' +
      '<div class="tmq-secret">' +
        '<label class="tmq-secret-label" for="bg-word">Слово двойника</label>' +
        '<div class="tmq-secret-row">' +
          '<input class="tmq-input tmq-secret-input" type="text" id="bg-word" ' +
            'placeholder="Спросите у судьи" autocomplete="off" autocapitalize="off" spellcheck="false">' +
          '<button class="tmq-cta tmq-secret-btn" type="button" id="bg-win">Подтвердить победу</button>' +
        '</div>' +
        '<div class="tmq-err" id="bg-word-err" hidden>Слово не подошло. Спросите его у судьи турнира.</div>' +
      '</div>'
    );

    var input = dom.body.querySelector('#bg-word');
    var err = dom.body.querySelector('#bg-word-err');

    function confirm() {
      var val = input ? input.value : '';
      if (checkWord(val)) {
        if (err) err.hidden = true;
        renderVictory();
        return;
      }
      if (err) err.hidden = false;
      play('playWrong');
      if (input) input.focus();
    }

    dom.body.querySelector('#bg-win').addEventListener('click', confirm);
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') confirm();
      });
    }

    say('Двойник уже за доской. Он ждал.');
  }

  function renderVictory() {
    state.screen = 'victory';
    play('grandFinale');
    state.stage = ROUTE.length;
    saveProgress();

    var hero = state.hero;

    setBody(
      '<div class="tmq-triumph bg-triumph">' +
        '<div class="tmq-triumph-rays" aria-hidden="true"></div>' +
        '<div class="tmq-triumph-sparks" aria-hidden="true">' +
          '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>' +
        '</div>' +
        '<div class="tmq-triumph-crown" aria-hidden="true">❄</div>' +
        '<div class="tmq-kicker">Двойник повержен</div>' +
        '<h2 class="tmq-triumph-title">Ты победил себя</h2>' +
        '<p class="tmq-triumph-text">' +
          'Четыре этапа, три соперника и одна партия с самим собой. ' +
          'Гамбит сработал: ты отдавал фигуры — и получил корону.' +
        '</p>' +
        (hero
          ? '<div class="tmq-triumph-seal">' +
              avatarHtml(hero, 'is-md') +
              '<div class="tmq-triumph-name">' + esc(hero.name || '') + '</div>' +
              '<div class="tmq-triumph-line">' + state.lives + ' из ' + CONFIG.maxLives + ' жизней</div>' +
            '</div>'
          : '') +
      '</div>' +
      '<button class="tmq-cta bg-cta" type="button" id="bg-finish">К карточке</button>'
    );

    var layer = dom.body.querySelector('.bg-triumph');
    if (layer && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      setTimeout(function () {
        var snow = document.createElement('div');
        snow.className = 'bg-confetti';
        for (var i = 0; i < 50; i++) {
          var p = document.createElement('i');
          p.style.left = (Math.random() * 100).toFixed(1) + '%';
          p.style.animationDelay = (Math.random() * 1.5).toFixed(2) + 's';
          p.style.animationDuration = (2.6 + Math.random() * 2).toFixed(2) + 's';
          p.style.setProperty('--drift', ((Math.random() * 2 - 1) * 60).toFixed(0) + 'px');
          snow.appendChild(p);
        }
        layer.appendChild(snow);
        setTimeout(function () { if (snow.parentNode) snow.parentNode.removeChild(snow); }, 7000);
      }, 200);
    }

    dom.body.querySelector('#bg-finish').addEventListener('click', function () {
      close();
    });
  }

  function renderGameOver(reason) {
    state.screen = 'gameover';
    play('playDamageTaken');

    setBody(
      '<div class="tmq-crown tmq-crown-red">ПУТЬ ПРЕРВАН</div>' +
      '<div class="tmq-title">Жизни закончились</div>' +
      '<div class="tmq-sub">0 из ' + CONFIG.maxLives + '</div>' +
      '<div class="tmq-go-reason"><b>Причина:</b> ' + esc(reason) + '</div>' +
      '<div class="tmq-go-note">В турнирном режиме пересдачу открывает судья мастер-кодом.</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Мастер-код судьи</div>' +
        '<input class="tmq-input" type="password" id="bg-pin" placeholder="Код" autocomplete="off">' +
        '<div class="tmq-err" id="bg-pin-err" hidden>Неверный код.</div>' +
        '<button class="tmq-btn" type="button" id="bg-judge">Судейский сброс</button>' +
      '</div>' +
      '<button class="tmq-btn tmq-btn-ghost" type="button" id="bg-close-go">Закрыть</button>'
    );

    var pin = dom.body.querySelector('#bg-pin');
    var err = dom.body.querySelector('#bg-pin-err');

    dom.body.querySelector('#bg-judge').addEventListener('click', function () {
      if (pin.value.trim() !== CONFIG.judgeCode) {
        err.hidden = false;
        pin.focus();
        return;
      }
      clearSaved();
      state.lives = CONFIG.maxLives;
      state.stage = 0;
      state.step = 0;
      state.duelIdx = 0;
      state.played = 0;
      state.chess = null;
      play('playUltimate');
      renderGreet();
    });

    dom.body.querySelector('#bg-close-go').addEventListener('click', close);
  }

  function finishStage(index) {
    var next = Math.min(ROUTE.length, index + 1);
    if (state.stage > index) {
      renderMap();
      return;
    }
    state.stage = next;
    state.step = 0;
    state.answered = false;
    state.chosen = null;
    saveProgress();

    play('playFanfare');

    var titles = [
      'Этап «Жертвы» пройден',
      'Этап «Партия» пройден',
      'Этап «Дуэли» пройден',
      'Штурм выдержан',
      'Финал пройден'
    ];

    var lines = [
      'Пять жертв — и ни одной лишней. Ты понял главное: фигуру отдают, чтобы получить позицию.',
      'Ты прошёл партию чемпиона ход за ходом. Теперь ты видел её изнутри.',
      'Три соперника позади. Впереди — штурм на время и тот, кто знает тебя лучше всех.',
      'Шесть матов, шесть секунд на размышление — и ни одной потерянной жизни. Часы тебя уважают.',
      'Путь пройден.'
    ];

    setBody(
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Этап ' + ROUTE[index].num + ' из V</div>' +
        '<h2 class="tmq-title">' + esc(titles[index] || 'Этап пройден') + '</h2>' +
        '<p class="tmq-done-text">' + esc(lines[index] || '') + '</p>' +
        '<button class="tmq-cta bg-cta" type="button" id="bg-next">Дальше</button>' +
      '</div>'
    );

    dom.body.querySelector('#bg-next').addEventListener('click', function () {
      play('click');
      renderStageIntro(next);
    });
  }

  /* ==========================================================
     API
     ========================================================== */
  function start(heroId) {
    ensureDOM();

    var id = heroId;
    if (id == null && typeof getActiveHeroId === 'function') {
      id = getActiveHeroId();
    }

    state.heroId = id;
    state.hero = findHero(id);
    state.stage = 0;
    state.step = 0;
    state.lives = CONFIG.maxLives;
    state.played = 0;
    state.chess = null;
    state.answered = false;
    state.chosen = null;
    state.duelIdx = 0;
    state.busy = false;
    state.inBattle = false;
    clearTimers();

    var saved = loadProgress();
    if (saved) {
      if (typeof saved.lives === 'number' && saved.lives >= 0) state.lives = saved.lives;
      if (typeof saved.stage === 'number') state.stage = Math.min(saved.stage, ROUTE.length);
      if (typeof saved.duelIdx === 'number') state.duelIdx = Math.max(0, Math.min(saved.duelIdx, DUELS.length - 1));
    }

    dom.overlay.classList.add('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('tmq-running');

    if (state.lives <= 0) {
      renderGameOver('Жизни закончились в прошлой попытке');
    } else {
      renderGreet();
    }
    return true;
  }

  function close() {
    if (!dom) return;
    clearTimers();
    if (state.board && typeof state.board.destroy === 'function') {
      try { state.board.destroy(); } catch (e) {}
    }
    state.board = null;
    dom.overlay.classList.remove('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('tmq-running');
    state.inBattle = false;
    if (typeof stopAllTargetVideosImmediate === 'function') stopAllTargetVideosImmediate();
  }

  window.BaikalGambit = {
    start: start,
    close: close,
    config: CONFIG,
    state: state,
    sacrifices: SACRIFICES,
    games: GAMES,
    duels: DUELS
  };
})();