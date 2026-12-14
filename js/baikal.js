/* ==========================================================
   БАЙКАЛЬСКИЙ ГАМБИТ — квест целиком в одном файле.
   Классический скрипт, без внешних зависимостей: движок шахмат,
   доска, звук, метель и все пять этапов внутри.

   Этапы:
     I.   Шторм     — серия жертв на время
     II.  Развилка  — партия с вопросами и ходами
     III. Товарищ   — штурм вдвоём, общий зачёт
     IV.  Три дуэли — Таль, Фишер, Карлсен
     V.   Двойник   — doppel-ganger, победить себя

   API: BaikalGambit.start(heroId) / .close()
   ========================================================== */
(function () {
  'use strict';

  /* ==========================================================
     КОНФИГ
     ========================================================== */
  var CONFIG = {
    maxLives: 5,
    rushSeconds: 25,
    rushBonus: 3,
    coopSeconds: 30,
    duelSeconds: 25,
    duelHp: 36,
    duelHit: 12,
    bossHp: 60,
    bossHit: 12,
    bossSeconds: 20,
    judgeCode: '2027',
    winPhrase: 'байкальский гамбит',
    storageKey: 'bg_v3_progress',
    botUrl: 'https://lichess.org/@/doppel-ganger'
  };

  /* Хранилище: в проекте работает localStorage, в песочнице молча
     выключается, если доступ к нему закрыт. */
  var store = (function () {
    var ok = true;
    try {
      window.localStorage.setItem('__bg_probe', '1');
      window.localStorage.removeItem('__bg_probe');
    } catch (e) { ok = false; }

    return {
      get: function (k) {
        if (!ok) return null;
        try { return window.localStorage.getItem(k); } catch (e) { return null; }
      },
      set: function (k, v) {
        if (!ok) return;
        try { window.localStorage.setItem(k, v); } catch (e) {}
      },
      del: function (k) {
        if (!ok) return;
        try { window.localStorage.removeItem(k); } catch (e) {}
      }
    };
  })();

  /* ==========================================================
     МАРШРУТ
     ========================================================== */
  var STAGES = [
    {
      num: 'I', key: 'storm', title: 'Шторм', tag: 'жертвы на время',
      lead: 'Фигуру отдают не от отчаяния. Её отдают, чтобы выиграть.',
      text: 'Пять позиций. В каждой нужно найти ход, который отдаёт материал — и приводит к победе. На решение 25 секунд, верный ответ добавляет 3 секунды форы на следующую задачу.',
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
      text: 'Код-сид даёт вам с товарищем одинаковый набор задач. Играете по очереди на одном устройстве или на двух с одним кодом: жизни общие, результат — сумма решённых.',
      bullets: ['Код-сид: одинаковый набор у обоих', 'Общие жизни на двоих', 'Итог = сумма решённых']
    },
    {
      num: 'IV', key: 'duels', title: 'Три дуэли', tag: 'арена',
      lead: 'Три соперника. Три эпохи. Ни одного проходного.',
      text: 'Механика арены: 36 HP, атака, защита и коронный ход. Верное решение бьёт по сопернику, ошибка — по тебе. Победа открывает следующий рубеж.',
      bullets: ['Таль · Фишер · Карлсен', 'Победа = пропуск дальше', 'Поражение стоит жизни']
    },
    {
      num: 'V', key: 'boss', title: 'Двойник', tag: 'финальный босс',
      lead: 'В конце пути ты встретишь себя.',
      text: 'doppel-ganger знает твои ходы, потому что это твоя копия. Шесть задач, двадцать секунд на каждую. Победить себя труднее всего.',
      bullets: ['doppel-ganger — цифровая копия', '6 задач, 20 секунд на ход', 'Победа подтверждается словом судьи']
    }
  ];

  /* ==========================================================
     ЭТАП I — ЖЕРТВЫ
     Формат: { fen, from, to, task, why }
     ========================================================== */
  var SACRIFICES = [
    {
      fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5',
      from: 'f3', to: 'e5',
      task: 'Ход белых. Ферзь под ударом слона — и это не повод его спасать. Найдите ход, который начинает знаменитую ловушку.',
      why: 'Кxe5! — жертва ферзя. Чёрные берут Сxd1, а дальше Сxf7+ Крe7 Кd5×. Это мат Легаля.'
    },
    {
      fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1',
      from: 'd3', to: 'h7',
      task: 'Ход белых. Позиция спокойная, но у чёрного короля есть слабое поле. Отдайте фигуру, чтобы его вскрыть.',
      why: 'Сxh7+! — «греческий подарок». Король обязан взять, после чего конь идёт на g5, а ферзь — на h5. Мат по чёрным полям почти неизбежен.'
    },
    {
      fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1',
      from: 'b3', to: 'g8',
      task: 'Ход белых. У чёрного короля нет ни одного свободного поля. Найдите жертву, после которой он задохнётся.',
      why: 'Фg8+!! — ферзь отдаётся, чтобы ладья перекрыла выход. Лxg8 Кf7× — спёртый мат.'
    },
    {
      fen: '5r1k/4Nppp/8/8/8/8/R6R/7K w - - 0 1',
      from: 'h2', to: 'h7',
      task: 'Ход белых. Две ладьи на второй горизонтали, конь держит поле g8. Отдайте фигуру — и король не уйдёт.',
      why: 'Лh7+! — жертва ладьи. Крxh7, затем Лh2× — мат Анастасии.'
    },
    {
      fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 1',
      from: 'g5', to: 'f7',
      task: 'Ход белых. Поле f7 защищает только король. Вспомните, что бывает, когда это поле перестаёт быть крепостью.',
      why: 'Кxf7! — «жареная печень». После Крxf7 Фf3+ ферзь подключается с темпом, и атака не утихает до мата.'
    }
  ];

  /* ==========================================================
     ЭТАП II — ПАРТИЯ
     steps: auto (ход сам), move (ход игрока), quiz (выбор плана)
     ========================================================== */
  var GAMES = [
    {
      title: 'Легаль — Сен-Бри',
      place: 'Париж, 1750',
      fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5',
      steps: [
        {
          type: 'move', from: 'f3', to: 'e5',
          task: 'Чёрные только что связали коня, напав на ферзя. Найдите ход, после которого эта связка станет ловушкой.',
          why: 'Кxe5! Ферзь под боем, но чёрные не удержатся: Сxd1 Сxf7+ Крe7 Кd5×.'
        },
        {
          type: 'auto', from: 'g4', to: 'd1',
          note: '5...Сxd1 — чёрные принимают жертву и забирают ферзя.'
        },
        {
          type: 'quiz',
          q: 'Чёрные берут ферзя: 5...Сxd1. Что играют белые?',
          options: [
            {
              text: 'Сxf7+ — с шахом, а дальше конь ставит мат',
              correct: true,
              move: { from: 'c4', to: 'f7' },
              comment: 'Именно так. Слон бьёт f7 с шахом, король уходит на e7, и Кd5× завершает партию.'
            },
            {
              text: 'Крxd1 — забрать слона обратно',
              correct: false,
              comment: 'Материал вернулся бы, но атака исчезла. В этой партии белые не считали материал.'
            },
            {
              text: 'Лxf7 — удар ладьёй',
              correct: false,
              comment: 'Ладья с a1 не достаёт до f7. Такого хода просто нет.'
            }
          ]
        },
        {
          type: 'auto', from: 'e8', to: 'e7',
          note: '6...Крe7 — король уходит от шаха на единственное поле.'
        },
        {
          type: 'move', from: 'c3', to: 'd5',
          task: 'Мат в один ход. Конь с c3 и слон с f7 должны сработать вместе.',
          why: 'Кd5×! Конь с e5 держит d7 и f7, слон с f7 — e8 и e6, конь с d5 — f6 и e7. Королю некуда идти.'
        }
      ]
    }
  ];

  /* ==========================================================
     ЭТАП III — ПАРНЫЙ ШТУРМ
     ========================================================== */
  var COOP_TASKS = [
    { fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', from: 'b1', to: 'b8', why: 'Лb8× — ладья по открытой линии.' },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1', from: 'e1', to: 'e8', why: 'Фe8× — ферзь по открытой линии.' },
    { fen: '7k/5Kpp/8/8/8/8/8/R7 w - - 0 1', from: 'a1', to: 'a8', why: 'Лa8× — король h8 заперт своими пешками.' },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', from: 'd1', to: 'd8', why: 'Фd8× — та же идея, другая линия.' },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', from: 'a1', to: 'a8', why: 'Лa8× — ладья входит с края.' },
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', from: 'f3', to: 'f7', why: 'Фxf7× — ферзь и слон на одной диагонали.' }
  ];

  /* ==========================================================
     ЭТАП IV — ТРИ ДУЭЛИ
     ========================================================== */
  var DUELS = [
    {
      name: 'Михаил Таль', years: 'Рига, 1960', glyph: '♞',
      quote: '«Затащите его в лес, где два плюс два равно пять»',
      why: 'Он жертвует первым и не извиняется. Проверим, кто кого затащит.',
      tasks: [
        { fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5', from: 'f3', to: 'e5', why: 'Кxe5! — жертва ферзя, начало мата Легаля.' },
        { fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1', from: 'b3', to: 'g8', why: 'Фg8+!! — спёртый мат после Лxg8 Кf7×.' },
        { fen: '5r1k/4Nppp/8/8/8/8/R6R/7K w - - 0 1', from: 'h2', to: 'h7', why: 'Лh7+! — мат Анастасии: Крxh7 Лh2×.' },
        { fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', from: 'b1', to: 'b8', why: 'Лb8× — ладья по открытой линии.' }
      ]
    },
    {
      name: 'Роберт Фишер', years: 'Рейкьявик, 1972', glyph: '♛',
      quote: '«Я не верю в психологию. Я верю в сильные ходы»',
      why: 'Он не прощает неточности и не соглашается на ничью. Только точность.',
      tasks: [
        { fen: '6k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1', from: 'e1', to: 'e8', why: 'Фe8× — ферзь по открытой линии.' },
        { fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 1', from: 'g5', to: 'f7', why: 'Кxf7! — «жареная печень», атака не утихает до мата.' },
        { fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1', from: 'd3', to: 'h7', why: 'Сxh7+! — «греческий подарок», король обязан взять.' },
        { fen: '7k/5Kpp/8/8/8/8/8/R7 w - - 0 1', from: 'a1', to: 'a8', why: 'Лa8× — король h8 заперт.' }
      ]
    },
    {
      name: 'Магнус Карлсен', years: 'Дубай, 2021', glyph: '♚',
      quote: '«Я выжму воду даже из сухого камня»',
      why: 'Он выигрывает позиции, где выигрывать нечего. Терпение против терпения.',
      tasks: [
        { fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', from: 'd1', to: 'd8', why: 'Фd8× — ферзь по открытой линии.' },
        { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', from: 'f3', to: 'f7', why: 'Фxf7× — ферзь и слон на одной диагонали.' },
        { fen: '5r1k/4Nppp/8/8/8/8/R6R/7K w - - 0 1', from: 'h2', to: 'h7', why: 'Лh7+! — мат Анастасии.' },
        { fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1', from: 'b3', to: 'g8', why: 'Фg8+!! — спёртый мат.' }
      ]
    }
  ];

  /* ==========================================================
     ЭТАП V — ДВОЙНИК
     ========================================================== */
  var BOSS_TASKS = [
    { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', from: 'a1', to: 'a8', why: 'Лa8× — ладья входит с края.' },
    { fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5', from: 'f3', to: 'e5', why: 'Кxe5! — жертва ферзя.' },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', from: 'd1', to: 'd8', why: 'Фd8× — ферзь по открытой линии.' },
    { fen: '5r1k/4Nppp/8/8/8/8/R6R/7K w - - 0 1', from: 'h2', to: 'h7', why: 'Лh7+! — мат Анастасии.' },
    { fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1', from: 'd3', to: 'h7', why: 'Сxh7+! — «греческий подарок».' },
    { fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1', from: 'b3', to: 'g8', why: 'Фg8+!! — спёртый мат.' }
  ];

  /* ==========================================================
     ШАХМАТНЫЙ ДВИЖОК
     Полные правила: ходы фигур, шах, мат, рокировка,
     взятие на проходе, превращение пешки.
     ========================================================== */
  var FILES = 'abcdefgh';
  var KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var KING_D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var BISHOP_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  function sqIndex(s) {
    return (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);
  }

  function sqName(i) {
    return FILES.charAt(i % 8) + (Math.floor(i / 8) + 1);
  }

  function isWhitePiece(p) { return p === p.toUpperCase(); }
  function pieceColor(p) { return isWhitePiece(p) ? 'w' : 'b'; }

  function parseFEN(fen) {
    var parts = String(fen || '').trim().split(/\s+/);
    var rows = (parts[0] || '8/8/8/8/8/8/8/8').split('/');
    var b = [];
    var i;
    for (i = 0; i < 64; i++) b.push('');

    for (var r = 0; r < 8; r++) {
      var rank = 7 - r;
      var file = 0;
      var row = rows[r] || '8';
      for (var k = 0; k < row.length; k++) {
        var ch = row.charAt(k);
        if (ch >= '1' && ch <= '8') file += Number(ch);
        else {
          if (file < 8) b[rank * 8 + file] = ch;
          file++;
        }
      }
    }

    var cast = { K: false, Q: false, k: false, q: false };
    var cs = parts[2] || '-';
    if (cs.indexOf('K') >= 0) cast.K = true;
    if (cs.indexOf('Q') >= 0) cast.Q = true;
    if (cs.indexOf('k') >= 0) cast.k = true;
    if (cs.indexOf('q') >= 0) cast.q = true;

    var ep = -1;
    if (parts[3] && parts[3] !== '-') ep = sqIndex(parts[3]);

    return {
      b: b,
      turn: parts[1] === 'b' ? 'b' : 'w',
      cast: cast,
      ep: ep,
      half: Number(parts[4]) || 0,
      full: Number(parts[5]) || 1
    };
  }

  function fenOf(pos) {
    var rows = [];
    for (var r = 7; r >= 0; r--) {
      var row = '', empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = pos.b[r * 8 + f];
        if (p) {
          if (empty) { row += empty; empty = 0; }
          row += p;
        } else empty++;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    var cs = (pos.cast.K ? 'K' : '') + (pos.cast.Q ? 'Q' : '') +
             (pos.cast.k ? 'k' : '') + (pos.cast.q ? 'q' : '');
    return rows.join('/') + ' ' + pos.turn + ' ' + (cs || '-') + ' ' +
      (pos.ep >= 0 ? sqName(pos.ep) : '-') + ' ' + pos.half + ' ' + pos.full;
  }

  /* Атакует ли поле sq сторона byWhite */
  function attacked(pos, sq, byWhite) {
    var b = pos.b;
    var f = sq % 8;
    var r = Math.floor(sq / 8);
    var i, d, nf, nr, p;

    /* пешки */
    var pr = byWhite ? r - 1 : r + 1;
    if (pr >= 0 && pr < 8) {
      var pawn = byWhite ? 'P' : 'p';
      if (f > 0 && b[pr * 8 + f - 1] === pawn) return true;
      if (f < 7 && b[pr * 8 + f + 1] === pawn) return true;
    }

    /* кони */
    var knight = byWhite ? 'N' : 'n';
    for (i = 0; i < 8; i++) {
      nf = f + KNIGHT_D[i][0];
      nr = r + KNIGHT_D[i][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      if (b[nr * 8 + nf] === knight) return true;
    }

    /* король */
    var king = byWhite ? 'K' : 'k';
    for (i = 0; i < 8; i++) {
      nf = f + KING_D[i][0];
      nr = r + KING_D[i][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      if (b[nr * 8 + nf] === king) return true;
    }

    /* ладья и ферзь */
    var rook = byWhite ? 'R' : 'r';
    var queen = byWhite ? 'Q' : 'q';
    var bishop = byWhite ? 'B' : 'b';

    for (i = 0; i < 4; i++) {
      d = ROOK_D[i];
      nf = f + d[0]; nr = r + d[1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        p = b[nr * 8 + nf];
        if (p) {
          if (p === rook || p === queen) return true;
          break;
        }
        nf += d[0]; nr += d[1];
      }
    }

    /* слон и ферзь */
    for (i = 0; i < 4; i++) {
      d = BISHOP_D[i];
      nf = f + d[0]; nr = r + d[1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        p = b[nr * 8 + nf];
        if (p) {
          if (p === bishop || p === queen) return true;
          break;
        }
        nf += d[0]; nr += d[1];
      }
    }

    return false;
  }

  function kingSquare(pos, white) {
    var k = white ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (pos.b[i] === k) return i;
    return -1;
  }

  /* Псевдолегальные ходы фигуры (без проверки своего короля) */
  function pseudoMoves(pos, from) {
    var b = pos.b;
    var p = b[from];
    if (!p) return [];

    var white = isWhitePiece(p);
    if ((pos.turn === 'w') !== white) return [];

    var f = from % 8;
    var r = Math.floor(from / 8);
    var t = p.toLowerCase();
    var out = [];
    var i, d, nf, nr, target, to;

    function add(toSq, extra) {
      var m = { from: from, to: toSq, promo: '', castle: false, ep: false, capture: false };
      if (extra) for (var k in extra) m[k] = extra[k];
      out.push(m);
    }

    /* ---------- пешка ---------- */
    if (t === 'p') {
      var dir = white ? 1 : -1;
      var startRank = white ? 1 : 6;
      var promoRank = white ? 7 : 0;
      var one = from + dir * 8;

      if (one >= 0 && one < 64 && !b[one]) {
        if (Math.floor(one / 8) === promoRank) add(one, { promo: 'q' });
        else {
          add(one);
          if (r === startRank) {
            var two = from + dir * 16;
            if (!b[two]) add(two);
          }
        }
      }

      for (i = -1; i <= 1; i += 2) {
        nf = f + i;
        nr = r + dir;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        to = nr * 8 + nf;
        target = b[to];
        if (target && pieceColor(target) !== (white ? 'w' : 'b')) {
          if (Math.floor(to / 8) === promoRank) add(to, { promo: 'q', capture: true });
          else add(to, { capture: true });
        } else if (!target && to === pos.ep) {
          add(to, { ep: true, capture: true });
        }
      }
      return out;
    }

    /* ---------- конь и король ---------- */
    if (t === 'n' || t === 'k') {
      var dirs = t === 'n' ? KNIGHT_D : KING_D;
      for (i = 0; i < 8; i++) {
        nf = f + dirs[i][0];
        nr = r + dirs[i][1];
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        to = nr * 8 + nf;
        target = b[to];
        if (target && pieceColor(target) === (white ? 'w' : 'b')) continue;
        add(to, { capture: !!target });
      }

      /* рокировка */
      if (t === 'k' && r === (white ? 0 : 7) && f === 4) {
        var kingSide = white ? pos.cast.K : pos.cast.k;
        var queenSide = white ? pos.cast.Q : pos.cast.q;
        var rookChar = white ? 'R' : 'r';
        var enemy = !white;

        if (kingSide && !b[from + 1] && !b[from + 2] && b[from + 3] === rookChar) {
          if (!attacked(pos, from, enemy) &&
              !attacked(pos, from + 1, enemy) &&
              !attacked(pos, from + 2, enemy)) {
            add(from + 2, { castle: true });
          }
        }
        if (queenSide && !b[from - 1] && !b[from - 2] && !b[from - 3] && b[from - 4] === rookChar) {
          if (!attacked(pos, from, enemy) &&
              !attacked(pos, from - 1, enemy) &&
              !attacked(pos, from - 2, enemy)) {
            add(from - 2, { castle: true });
          }
        }
      }
      return out;
    }

    /* ---------- ладья, слон, ферзь ---------- */
    var dirs2 = [];
    if (t === 'r' || t === 'q') dirs2 = dirs2.concat(ROOK_D);
    if (t === 'b' || t === 'q') dirs2 = dirs2.concat(BISHOP_D);

    for (i = 0; i < dirs2.length; i++) {
      d = dirs2[i];
      nf = f + d[0];
      nr = r + d[1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        to = nr * 8 + nf;
        target = b[to];
        if (!target) add(to);
        else {
          if (pieceColor(target) !== (white ? 'w' : 'b')) add(to, { capture: true });
          break;
        }
        nf += d[0];
        nr += d[1];
      }
    }

    return out;
  }

  /* Применить ход: возвращает новую позицию */
  function applyMove(pos, m) {
    var n = {
      b: pos.b.slice(),
      turn: pos.turn === 'w' ? 'b' : 'w',
      cast: { K: pos.cast.K, Q: pos.cast.Q, k: pos.cast.k, q: pos.cast.q },
      ep: -1,
      half: pos.half + 1,
      full: pos.full
    };

    var p = n.b[m.from];
    var white = isWhitePiece(p);

    n.b[m.from] = '';
    n.b[m.to] = p;

    /* взятие на проходе */
    if (m.ep) {
      var capSq = m.to + (white ? -8 : 8);
      n.b[capSq] = '';
    }

    /* рокировка: переносим ладью */
    if (m.castle) {
      if (m.to > m.from) {
        n.b[m.to - 1] = n.b[m.to + 1];
        n.b[m.to + 1] = '';
      } else {
        n.b[m.to + 1] = n.b[m.to - 2];
        n.b[m.to - 2] = '';
      }
    }

    /* превращение пешки — всегда в ферзя */
    var toRank = Math.floor(m.to / 8);
    if (p === 'P' && toRank === 7) n.b[m.to] = 'Q';
    if (p === 'p' && toRank === 0) n.b[m.to] = 'q';

    /* права на рокировку */
    if (p === 'K') { n.cast.K = false; n.cast.Q = false; }
    if (p === 'k') { n.cast.k = false; n.cast.q = false; }
    if (m.from === 0 || m.to === 0) n.cast.Q = false;
    if (m.from === 7 || m.to === 7) n.cast.K = false;
    if (m.from === 56 || m.to === 56) n.cast.q = false;
    if (m.from === 63 || m.to === 63) n.cast.k = false;

    /* поле для взятия на проходе */
    if ((p === 'P' || p === 'p') && Math.abs(m.to - m.from) === 16) {
      n.ep = (m.from + m.to) / 2;
    }

    if (n.turn === 'w') n.full = pos.full + 1;

    return n;
  }

  /* Легальные ходы фигуры: псевдолегальные минус те, что оставляют
     своего короля под боем. */
  function legalMoves(pos, from) {
    var raw = pseudoMoves(pos, from);
    var out = [];
    var white = pos.turn === 'w';

    for (var i = 0; i < raw.length; i++) {
      var next = applyMove(pos, raw[i]);
      var ks = kingSquare(next, white);
      if (ks >= 0 && attacked(next, ks, !white)) continue;
      out.push(raw[i]);
    }
    return out;
  }

  function inCheck(pos, white) {
    var ks = kingSquare(pos, white);
    if (ks < 0) return false;
    return attacked(pos, ks, !white);
  }

  /* Есть ли у стороны хоть один ход */
  function hasMoves(pos) {
    var white = pos.turn === 'w';
    for (var i = 0; i < 64; i++) {
      var p = pos.b[i];
      if (!p) continue;
      if (isWhitePiece(p) !== white) continue;
      if (legalMoves(pos, i).length) return true;
    }
    return false;
  }

  /* ==========================================================
     ДОСКА
     Сетка 8×8 на кнопках, клик по фигуре — выбор, клик по полю —
     ход. Решение задачи проверяется по паре from/to.
     ========================================================== */
  var PIECE_GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

  function shake(el) {
    if (!el) return;
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
    setTimeout(function () { el.classList.remove('is-shake'); }, 520);
  }

  function createBoard(host, fen, opts) {
    opts = opts || {};

    var pos = parseFEN(fen);
    var orientation = opts.orientation === 'black' ? 'black' : 'white';
    var selected = -1;
    var targets = [];
    var lastMove = opts.lastMove || null;
    var locked = !!opts.locked;
    var destroyed = false;

    var grid = document.createElement('div');
    grid.className = 'bgs-board';
    host.innerHTML = '';
    host.appendChild(grid);

    function paint() {
      if (destroyed) return;

      var html = '';
      for (var row = 0; row < 8; row++) {
        for (var col = 0; col < 8; col++) {
          var rank = orientation === 'white' ? 7 - row : row;
          var file = orientation === 'white' ? col : 7 - col;
          var idx = rank * 8 + file;
          var dark = (rank + file) % 2 === 0;

          var cls = 'bgs-sq ' + (dark ? 'is-dark' : 'is-light');
          if (idx === selected) cls += ' is-sel';
          if (lastMove && (idx === lastMove.from || idx === lastMove.to)) cls += ' is-last';

          html += '<button class="' + cls + '" type="button" data-sq="' + idx + '">';

          var p = pos.b[idx];
          if (p) {
            html += '<span class="bgs-pc ' + (isWhitePiece(p) ? 'is-w' : 'is-b') + '">' +
              (PIECE_GLYPH[p.toLowerCase()] || '') + '</span>';
          }

          for (var i = 0; i < targets.length; i++) {
            if (targets[i].to === idx) {
              html += targets[i].capture
                ? '<i class="bgs-mark is-cap"></i>'
                : '<i class="bgs-mark is-dot"></i>';
            }
          }

          html += '</button>';
        }
      }

      grid.innerHTML = html;
    }

    function onGridClick(e) {
      if (locked || destroyed) return;

      var el = e.target.closest ? e.target.closest('.bgs-sq') : null;
      if (!el) return;
      var idx = Number(el.getAttribute('data-sq'));

      if (selected >= 0) {
        var mv = null;
        for (var i = 0; i < targets.length; i++) {
          if (targets[i].to === idx) mv = targets[i];
        }

        if (mv) {
          if (opts.solution) {
            var wantFrom = sqIndex(opts.solution.from);
            var wantTo = sqIndex(opts.solution.to);
            if (mv.from !== wantFrom || mv.to !== wantTo) {
              selected = -1;
              targets = [];
              paint();
              shake(host);
              if (opts.onWrong) opts.onWrong(mv);
              return;
            }
          }

          pos = applyMove(pos, mv);
          lastMove = { from: mv.from, to: mv.to };
          selected = -1;
          targets = [];
          paint();
          if (opts.onMove) opts.onMove(mv);
          return;
        }
      }

      var piece = pos.b[idx];
      if (piece && pieceColor(piece) === pos.turn) {
        selected = idx;
        targets = legalMoves(pos, idx);
        paint();
        if (opts.onSelect) opts.onSelect(idx);
        return;
      }

      selected = -1;
      targets = [];
      paint();
    }

    grid.addEventListener('click', onGridClick);

    paint();

    return {
      el: grid,
      getFen: function () { return fenOf(pos); },
      setFen: function (f) {
        pos = parseFEN(f);
        selected = -1;
        targets = [];
        lastMove = null;
        paint();
      },
      play: function (from, to) {
        var moves = legalMoves(pos, sqIndex(from));
        var want = sqIndex(to);
        for (var i = 0; i < moves.length; i++) {
          if (moves[i].to === want) {
            pos = applyMove(pos, moves[i]);
            lastMove = { from: moves[i].from, to: moves[i].to };
            selected = -1;
            targets = [];
            paint();
            return true;
          }
        }
        return false;
      },
      setLocked: function (v) { locked = !!v; },
      destroy: function () {
        destroyed = true;
        grid.removeEventListener('click', onGridClick);
        grid.innerHTML = '';
        host.innerHTML = '';
      }
    };
  }

  /* ==========================================================
     ЗВУК
     Ветер метели и короткие сигналы на Web Audio. Свой генератор,
     чтобы файл не зависел от js/sound.js.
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

      move: function () {
        if (!enabled) return;
        tone(620, 0.06, 0.035, 'sine', 0);
      },

      right: function () {
        if (!enabled) return;
        tone(880, 0.14, 0.07, 'triangle', 0);
        tone(1320, 0.22, 0.05, 'triangle', 0.08);
      },

      wrong: function () {
        if (!enabled) return;
        tone(190, 0.28, 0.09, 'sawtooth', 0, 90);
      },

      chime: function () {
        if (!enabled) return;
        tone(1046, 0.9, 0.06, 'triangle', 0);
        tone(1568, 1.1, 0.04, 'triangle', 0.06);
      },

      fanfare: function () {
        if (!enabled) return;
        tone(523, 0.22, 0.07, 'triangle', 0);
        tone(659, 0.22, 0.07, 'triangle', 0.12);
        tone(784, 0.26, 0.07, 'triangle', 0.24);
        tone(1046, 0.7, 0.08, 'triangle', 0.38);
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

        var lfo = c.createOscillator();
        lfo.frequency.value = 0.12;
        var lfoGain = c.createGain();
        lfoGain.gain.value = 300;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);

        var lfo2 = c.createOscillator();
        lfo2.frequency.value = 0.08;
        var lfo2Gain = c.createGain();
        lfo2Gain.gain.value = 0.07;
        lfo2.connect(lfo2Gain);
        lfo2Gain.connect(g.gain);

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
     МЕТЕЛЬ
     Четыре слоя глубины: крупа, снежинки, позёмка и крупные
     хлопья у камеры. Порывы, дымка, нанос, ударная волна.
     ========================================================== */
  function createBlizzard(canvas) {
    var ctx = canvas.getContext('2d');
    var TAU = Math.PI * 2;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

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

        /* 1. Ледяная дымка: метель идёт поверх окна, поэтому она
              приглушена — атмосферная, но не забеливает текст. */
        var haze = ctx.createLinearGradient(0, 0, st.w * 0.35, st.h);
        haze.addColorStop(0, 'rgba(196, 232, 255, ' + (0.10 * I).toFixed(3) + ')');
        haze.addColorStop(0.45, 'rgba(160, 208, 240, ' + (0.045 * I).toFixed(3) + ')');
        haze.addColorStop(1, 'rgba(232, 246, 255, ' + (0.11 * I).toFixed(3) + ')');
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

        /* 7. Нанос — только у самой кромки, чтобы не гасить кнопки */
        var drift = Math.min(1, st.life / 2.2) * I;
        var bank = ctx.createLinearGradient(0, st.h * 0.78, 0, st.h);
        bank.addColorStop(0, 'rgba(226, 244, 255, 0)');
        bank.addColorStop(0.65, 'rgba(226, 244, 255, ' + (0.08 * drift).toFixed(3) + ')');
        bank.addColorStop(1, 'rgba(236, 249, 255, ' + (0.26 * drift).toFixed(3) + ')');
        ctx.fillStyle = bank;
        ctx.fillRect(0, st.h * 0.78, st.w, st.h * 0.22);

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
     СОСТОЯНИЕ
     ========================================================== */
  var state = {
    heroId: null,
    hero: null,
    stage: 0,
    lives: CONFIG.maxLives,
    screen: 'greet',
    opened: false,
    resume: false,
    lastFocus: null,
    timers: [],
    timerId: 0,
    timerLeft: 0,
    timerTotal: 0,
    bonus: 0,
    sacIdx: 0,
    forkPos: null,
    forkStep: 0,
    forkNote: null,
    forkLast: null,
    coopCode: '',
    coopOrder: null,
    coopStep: 0,
    coopScore: [0, 0],
    duelIdx: 0,
    duelEnemyHp: 0,
    duelPlayerHp: 0,
    duelTaskIdx: 0,
    bossEnemyHp: 0,
    bossPlayerHp: 0,
    bossTaskIdx: 0,
    board: null
  };

  var dom = null;
  var blizzard = null;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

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

  function pct(v, max) {
    return Math.max(0, Math.min(100, Math.round((v / max) * 100)));
  }

  function normalizeWord(v) {
    return String(v == null ? '' : v).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
  }

  function checkWord(v) {
    var n = normalizeWord(v);
    if (!n) return false;
    return n === normalizeWord(CONFIG.winPhrase) || n === normalizeWord(CONFIG.judgeCode);
  }

  /* ==========================================================
     DOM: слой метели и окно квеста создаются из JS
     ========================================================== */
  function ensureDOM() {
    if (dom) return dom;

    var layer = document.createElement('div');
    layer.className = 'bgs-blizzard';
    layer.id = 'bgs-blizzard';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML =
      '<canvas id="bgs-blizzard-canvas"></canvas>' +
      '<div class="bgs-blizzard-frost"></div>' +
      '<div class="bgs-flash" id="bgs-flash"></div>';

    var quest = document.createElement('div');
    quest.className = 'bgs-quest';
    quest.id = 'bgs-quest';
    quest.setAttribute('aria-hidden', 'true');
    quest.innerHTML =
      '<div class="bgs-window" role="dialog" aria-modal="true" aria-label="Байкальский гамбит">' +
        '<button class="bgs-close" type="button" id="bgs-close" aria-label="Закрыть">✕</button>' +
        '<div id="bgs-content"></div>' +
        '<div id="bgs-foot" hidden></div>' +
      '</div>';

    document.body.appendChild(quest);
    document.body.appendChild(layer);

    dom = {
      layer: layer,
      canvas: layer.querySelector('#bgs-blizzard-canvas'),
      flash: layer.querySelector('#bgs-flash'),
      quest: quest,
      win: quest.querySelector('.bgs-window'),
      content: quest.querySelector('#bgs-content'),
      foot: quest.querySelector('#bgs-foot'),
      closeBtn: quest.querySelector('#bgs-close'),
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

  function setBody(html) {
    stopTimer();
    if (state.board && state.board.destroy) {
      try { state.board.destroy(); } catch (e) {}
    }
    state.board = null;

    dom.content.innerHTML = html;
    dom.foot.innerHTML = '';
    dom.foot.hidden = true;
    dom.win.scrollTop = 0;
  }

  function setFoot(html) {
    dom.foot.innerHTML = html || '';
    dom.foot.hidden = !html;
  }

  function say(text) {
    var el = dom && dom.content.querySelector('#bgs-say');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('is-in');
    void el.offsetWidth;
    el.classList.add('is-in');
  }

  function focusFirst() {
    var first = dom.foot.querySelector('.bgs-btn') || dom.content.querySelector('.bgs-btn');
    if (first) first.focus({ preventScroll: true });
  }

  function hearts() {
    var out = '';
    for (var i = 0; i < CONFIG.maxLives; i++) {
      out += '<i class="bgs-heart' + (i < state.lives ? '' : ' is-off') + '">♥</i>';
    }
    return out;
  }

  function hud(num, title, pos, total) {
    return '<div class="bgs-hud">' +
      '<span class="bgs-step">Этап ' + num + ' · ' + esc(title) + '</span>' +
      (pos ? '<span class="bgs-pos">' + pos + ' / ' + total + '</span>' : '') +
      '<span class="bgs-lives" id="bgs-lives">' + hearts() + '</span>' +
    '</div>' +
    '<div class="bgs-say" id="bgs-say" aria-live="polite"></div>';
  }

  function timerMarkup(seconds) {
    return '<div class="bgs-timer">' +
      '<span class="bgs-timer-label">Время</span>' +
      '<span class="bgs-timer-track"><i id="bgs-timer-fill"></i></span>' +
      '<span class="bgs-timer-sec" id="bgs-timer-sec">' + seconds + '</span>' +
    '</div>';
  }

  function bars(name, enemyHp, max, playerHp) {
    return '<div class="bgs-bars">' +
      '<div class="bgs-bar-row">' +
        '<span class="bgs-bar-name">' + esc(name) + '</span>' +
        '<span class="bgs-bar"><i class="bgs-bar-fill is-enemy" style="width:' + pct(enemyHp, max) + '%"></i></span>' +
        '<span class="bgs-bar-num">' + Math.max(0, enemyHp) + '</span>' +
      '</div>' +
      '<div class="bgs-bar-row">' +
        '<span class="bgs-bar-name">Ты</span>' +
        '<span class="bgs-bar"><i class="bgs-bar-fill is-me" style="width:' + pct(playerHp, max) + '%"></i></span>' +
        '<span class="bgs-bar-num">' + Math.max(0, playerHp) + '</span>' +
      '</div>' +
    '</div>';
  }

  /* ==========================================================
     ТАЙМЕР
     ========================================================== */
  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = 0;
    }
  }

  function paintTimer(left, total) {
    var fill = dom && dom.content.querySelector('#bgs-timer-fill');
    var sec = dom && dom.content.querySelector('#bgs-timer-sec');
    if (!fill || !sec) return;

    var p = Math.max(0, Math.min(100, (left / total) * 100));
    fill.style.width = p.toFixed(1) + '%';
    fill.style.background = p < 30 ? '#e0655f' : (p < 60 ? '#d4b475' : '#7de3ff');
    sec.textContent = String(Math.ceil(left / 1000));
  }

  function startTimer(seconds, onTimeout) {
    stopTimer();
    state.timerLeft = seconds * 1000;
    state.timerTotal = seconds * 1000;
    paintTimer(state.timerLeft, state.timerTotal);

    var last = Date.now();

    state.timerId = setInterval(function () {
      if (!state.opened || !dom || !dom.content.querySelector('#bgs-timer-fill')) {
        stopTimer();
        return;
      }

      var now = Date.now();
      state.timerLeft -= (now - last);
      last = now;

      if (state.timerLeft <= 0) {
        stopTimer();
        paintTimer(0, state.timerTotal);
        onTimeout();
        return;
      }

      paintTimer(state.timerLeft, state.timerTotal);
    }, 100);
  }

  /* ==========================================================
     ЖИЗНИ
     ========================================================== */
  function loseLife(reason) {
    state.lives = Math.max(0, state.lives - 1);
    save();

    var el = dom.content.querySelector('#bgs-lives');
    if (el) {
      el.innerHTML = hearts();
      el.classList.remove('is-hit');
      void el.offsetWidth;
      el.classList.add('is-hit');
    }

    if (state.lives <= 0) {
      after(700, function () { renderGameOver(reason); });
      return false;
    }
    return true;
  }

  /* ==========================================================
     ЭКРАНЫ: приветствие, брифинг, итоги
     ========================================================== */
  function pills(index) {
    return STAGES.map(function (it, i) {
      var cls = i < index ? ' is-done' : i === index ? ' is-now' : '';
      return '<span class="bgs-pill' + cls + '">' + it.num + '</span>';
    }).join('');
  }

  function renderGreet() {
    state.screen = 'greet';
    var hero = state.hero;

    setBody(
      '<div class="bgs-greet">' +
        '<p class="bgs-kicker">21–22 ноября · благотворительный турнир</p>' +
        '<h2 class="bgs-title">Байкальский<br>гамбит</h2>' +
        '<p class="bgs-lead">Гамбит — это когда отдают фигуру, чтобы получить большее. ' +
          'Здесь ты будешь отдавать снова и снова — и каждый раз выигрывать.</p>' +
        (hero
          ? '<div class="bgs-plate">' +
              '<span class="bgs-ava" aria-hidden="true">' + esc(hero.glyph || '♚') + '</span>' +
              '<span class="bgs-plate-body">' +
                '<span class="bgs-plate-kicker">твоя карточка</span>' +
                '<span class="bgs-plate-name">' + esc(hero.name || 'Чемпион') + '</span>' +
                '<span class="bgs-plate-title">' + esc(hero.title || '') + '</span>' +
              '</span>' +
            '</div>'
          : '') +
        '<div class="bgs-stats">' +
          '<span><b>' + STAGES.length + '</b> этапов</span>' +
          '<span><b>' + CONFIG.maxLives + '</b> жизней</span>' +
          '<span><b>1</b> двойник</span>' +
        '</div>' +
        '<ol class="bgs-route">' +
          STAGES.map(function (s, i) {
            return '<li class="bgs-stage' + (i === 0 ? ' is-now' : '') + '">' +
              '<span class="bgs-stage-num">' + s.num + '</span>' +
              '<span class="bgs-stage-body"><b>' + esc(s.title) + '</b><i>' + esc(s.tag) + '</i></span>' +
              '<span class="bgs-stage-state">' + (i === 0 ? 'сейчас' : 'впереди') + '</span>' +
            '</li>';
          }).join('') +
        '</ol>' +
        '<div class="bgs-actions">' +
          '<button class="bgs-btn is-primary" type="button" data-act="start">' +
            (state.resume ? 'Продолжить путь' : 'Начать приключение') +
          '</button>' +
          (state.resume
            ? '<button class="bgs-btn is-ghost" type="button" data-act="restart">Начать заново</button>'
            : '') +
        '</div>' +
      '</div>'
    );

    focusFirst();
  }

  function renderIntro(i) {
    state.screen = 'intro';
    state.stage = i;
    save();

    var s = STAGES[i];
    if (!s) { renderVictory(); return; }

    var extra = '';
    if (s.key === 'coop') {
      extra =
        '<div class="bgs-judge">' +
          '<label class="bgs-label" for="bgs-coop-code">Код товарища (необязательно)</label>' +
          '<input class="bgs-input" type="text" id="bgs-coop-code" placeholder="4 цифры" ' +
            'inputmode="numeric" maxlength="4" autocomplete="off">' +
          '<div class="bgs-fine">Без кода будет создан свой — назовите его товарищу.</div>' +
        '</div>';
    }

    setBody(
      '<div class="bgs-brief">' +
        '<div class="bgs-route-bar" aria-hidden="true">' + pills(i) + '</div>' +
        '<p class="bgs-kicker">этап ' + s.num + ' · ' + esc(s.tag) + '</p>' +
        '<h2 class="bgs-brief-title">' + esc(s.title) + '</h2>' +
        '<p class="bgs-lead">' + esc(s.lead) + '</p>' +
        '<p class="bgs-text">' + esc(s.text) + '</p>' +
        '<ul class="bgs-list">' +
          s.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') +
        '</ul>' +
        extra +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="enter">Начать этап</button>');
    focusFirst();
  }

  var DONE_TITLES = [
    'Этап «Шторм» пройден',
    'Этап «Развилка» пройден',
    'Этап «Товарищ» пройден',
    'Три дуэли позади',
    'Двойник повержен'
  ];

  var DONE_TEXTS = [
    'Пять жертв — и ни одной лишней. Ты понял главное: фигуру отдают, чтобы получить позицию.',
    'Ты прошёл партию чемпиона ход за ходом. Теперь ты видел её изнутри.',
    'Общий штурм выдержан. Товарищ на втором устройстве с тем же кодом получил тот же набор задач.',
    'Три соперника позади. Впереди — тот, кто знает тебя лучше всех.',
    'Ты победил себя. Осталось назвать слово судьи.'
  ];

  function renderStageDone(i) {
    state.screen = 'done';
    var s = STAGES[i];
    Storm.fanfare();

    setBody(
      '<div class="bgs-done">' +
        '<div class="bgs-done-badge">✓</div>' +
        '<p class="bgs-kicker">этап ' + s.num + ' из V</p>' +
        '<h2 class="bgs-brief-title">' + esc(DONE_TITLES[i] || 'Этап пройден') + '</h2>' +
        '<p class="bgs-text">' + esc(DONE_TEXTS[i] || '') + '</p>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="next">' +
      (i === STAGES.length - 1 ? 'Завершить квест' : 'Дальше') + '</button>');
    focusFirst();
  }

  function renderGameOver(reason) {
    state.screen = 'gameover';
    Storm.wrong();

    setBody(
      '<div class="bgs-done is-bad">' +
        '<div class="bgs-done-badge is-bad">✕</div>' +
        '<p class="bgs-kicker">путь прерван</p>' +
        '<h2 class="bgs-brief-title">Жизни закончились</h2>' +
        '<p class="bgs-text">' + esc(reason) + '</p>' +
        '<div class="bgs-judge">' +
          '<label class="bgs-label" for="bgs-pin">Мастер-код судьи</label>' +
          '<div class="bgs-row">' +
            '<input class="bgs-input" type="password" id="bgs-pin" placeholder="Код" autocomplete="off">' +
            '<button class="bgs-btn is-ghost" type="button" data-act="judge">Судейский сброс</button>' +
          '</div>' +
          '<div class="bgs-err" id="bgs-pin-err" hidden>Неверный код.</div>' +
        '</div>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="retry">Начать заново</button>');
  }

  function renderVictory() {
    state.screen = 'victory';
    state.stage = STAGES.length;
    save();
    Storm.fanfare();

    var hero = state.hero;

    setBody(
      '<div class="bgs-victory">' +
        '<div class="bgs-victory-glow" aria-hidden="true"></div>' +
        '<div class="bgs-victory-crown" aria-hidden="true">❄</div>' +
        '<p class="bgs-kicker">двойник повержен</p>' +
        '<h2 class="bgs-victory-title">Ты победил себя</h2>' +
        '<p class="bgs-text">Пять этапов, три соперника и одна партия с самим собой. ' +
          'Гамбит сработал: ты отдавал фигуры — и получил корону.</p>' +
        (hero
          ? '<div class="bgs-seal">' +
              '<span class="bgs-seal-name">' + esc(hero.name || 'Чемпион') + '</span>' +
              '<span class="bgs-seal-line">' + state.lives + ' из ' + CONFIG.maxLives + ' жизней</span>' +
            '</div>'
          : '') +
        '<div class="bgs-judge">' +
          '<label class="bgs-label" for="bgs-word">Слово двойника</label>' +
          '<div class="bgs-row">' +
            '<input class="bgs-input" type="text" id="bgs-word" placeholder="Спросите у судьи" autocomplete="off">' +
            '<button class="bgs-btn is-primary" type="button" data-act="confirm">Подтвердить победу</button>' +
          '</div>' +
          '<div class="bgs-err" id="bgs-word-err" hidden>Слово не подошло. Спросите его у судьи турнира.</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderTriumph() {
    state.screen = 'triumph';
    setBody(
      '<div class="bgs-victory">' +
        '<div class="bgs-victory-crown" aria-hidden="true">♛</div>' +
        '<p class="bgs-kicker">квест пройден</p>' +
        '<h2 class="bgs-victory-title">Байкальский гамбит</h2>' +
        '<p class="bgs-text">Слово принято. Позади Шторм, Развилка, парный штурм, ' +
          'три дуэли и двойник.</p>' +
        '<div class="bgs-actions">' +
          '<button class="bgs-btn is-primary" type="button" data-act="close">К карточке</button>' +
        '</div>' +
      '</div>'
    );
  }

  /* ==========================================================
     ЭТАП I — ШТОРМ
     ========================================================== */
  function renderStorm() {
    state.screen = 'storm';
    var task = SACRIFICES[state.sacIdx];
    if (!task) { finishStage(0); return; }

    var total = SACRIFICES.length;
    var seconds = CONFIG.rushSeconds + state.bonus;
    state.bonus = 0;

    setBody(
      hud('I', 'Шторм', state.sacIdx + 1, total) +
      timerMarkup(seconds) +
      '<div class="bgs-task">' + esc(task.task) + '</div>' +
      '<div class="bgs-board-wrap" id="bgs-board"></div>' +
      '<div id="bgs-fb"></div>'
    );

    var host = dom.content.querySelector('#bgs-board');

    state.board = createBoard(host, task.fen, {
      orientation: 'white',
      solution: { from: task.from, to: task.to },
      onSelect: function () { Storm.move(); },
      onWrong: function () {
        Storm.wrong();
        say('Не та жертва. В гамбите важно не отдать, а отдать вовремя.');
        loseLife('Неверный ход в задаче на жертву');
      },
      onMove: function () {
        stopTimer();
        Storm.right();
        state.sacIdx++;
        state.bonus = CONFIG.rushBonus;

        var fb = dom.content.querySelector('#bgs-fb');
        if (fb) {
          fb.innerHTML = '<div class="bgs-feedback is-ok"><b>Жертва найдена.</b> ' +
            esc(task.why) + '</div>';
        }

        setFoot('<button class="bgs-btn is-primary" type="button" data-act="next-task">' +
          (state.sacIdx < total ? 'Дальше' : 'К следующему этапу') + '</button>');
      }
    });

    startTimer(seconds, function () {
      Storm.wrong();
      say('Время вышло. Штурм не прощает пауз.');
      var alive = loseLife('Время вышло в тактическом штурме');
      if (alive) after(500, function () { renderStorm(); });
    });
  }

  /* ==========================================================
     ЭТАП II — РАЗВИЛКА
     ========================================================== */
  function quizButtons(step) {
    return step.options.map(function (o, i) {
      return '<button class="bgs-option" type="button" data-opt="' + i + '">' +
        '<span class="bgs-option-mark">' + String.fromCharCode(1040 + i) + '</span>' +
        '<span class="bgs-option-text">' + esc(o.text) + '</span>' +
      '</button>';
    }).join('');
  }

  function playAuto(step) {
    var from = sqIndex(step.from);
    var to = sqIndex(step.to);

    if (state.board && state.board.play) {
      state.board.play(step.from, step.to);
      state.forkPos = parseFEN(state.board.getFen());
    } else {
      state.forkPos = applyMove(state.forkPos, { from: from, to: to });
    }

    state.forkLast = { from: from, to: to };
    state.forkStep++;
    Storm.move();
    renderFork();
  }

  function renderFork() {
    state.screen = 'fork';
    var g = GAMES[0];

    if (!state.forkPos) state.forkPos = parseFEN(g.fen);

    var step = g.steps[state.forkStep];
    if (!step) { finishStage(1); return; }

    var text = '';
    var extra = '';

    if (step.type === 'move') {
      text = '<div class="bgs-task">' + esc(step.task) + '</div>';
    } else if (step.type === 'auto') {
      text = '<div class="bgs-task">' + esc(step.note) + '</div>';
    } else {
      text = '<div class="bgs-task">' + esc(step.q) + '</div>';
      extra = '<div class="bgs-quiz" id="bgs-quiz">' + quizButtons(step) + '</div>';
    }

    setBody(
      hud('II', 'Развилка', state.forkStep + 1, g.steps.length) +
      '<div class="bgs-game-head"><b>' + esc(g.title) + '</b><span>' + esc(g.place) + '</span></div>' +
      text +
      '<div class="bgs-board-wrap" id="bgs-board"></div>' +
      extra +
      '<div id="bgs-fb">' +
        (state.forkNote ? '<div class="bgs-feedback is-ok">' + state.forkNote + '</div>' : '') +
      '</div>'
    );

    var host = dom.content.querySelector('#bgs-board');

    state.board = createBoard(host, fenOf(state.forkPos), {
      orientation: 'white',
      locked: step.type !== 'move' || !!state.forkNote,
      lastMove: state.forkLast || null,
      solution: step.type === 'move' ? { from: step.from, to: step.to } : null,
      onSelect: function () { Storm.move(); },
      onWrong: function () {
        Storm.wrong();
        say('Не тот ход. В этой партии белые не считали материал.');
        loseLife('Неверный ход в партии чемпиона');
      },
      onMove: function () {
        Storm.right();
        state.forkPos = parseFEN(state.board.getFen());
        state.forkLast = { from: sqIndex(step.from), to: sqIndex(step.to) };
        state.forkNote = '<b>Точно.</b> ' + esc(step.why);
        state.forkStep++;
        renderFork();
      }
    });

    if (state.forkNote) {
      setFoot('<button class="bgs-btn is-primary" type="button" data-act="fork-next">Вперёд</button>');
    } else if (step.type === 'auto') {
      setFoot('<button class="bgs-btn is-primary" type="button" data-act="fork-auto">Вперёд</button>');
    }

    var quiz = dom.content.querySelector('#bgs-quiz');
    if (quiz) {
      quiz.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-opt]') : null;
        if (!btn || btn.disabled) return;

        var i = Number(btn.getAttribute('data-opt'));
        var opt = step.options[i];
        if (!opt) return;

        if (opt.correct) {
          Storm.right();
          Array.prototype.forEach.call(quiz.querySelectorAll('button'), function (b) { b.disabled = true; });
          btn.classList.add('is-ok');

          if (opt.move && state.board) {
            state.board.play(opt.move.from, opt.move.to);
            state.forkPos = parseFEN(state.board.getFen());
            state.forkLast = { from: sqIndex(opt.move.from), to: sqIndex(opt.move.to) };
          }

          state.forkNote = '<b>Верно.</b> ' + esc(opt.comment);
          state.forkStep++;
          renderFork();
        } else {
          Storm.wrong();
          btn.classList.add('is-bad');
          btn.disabled = true;
          say(opt.comment || 'Неверно.');
          loseLife('Неверный ответ о партии чемпиона');
        }
      });
    }

    focusFirst();
  }

  /* ==========================================================
     ЭТАП III — ТОВАРИЩ
     ========================================================== */
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function coopOrder(code) {
    var rnd = mulberry32(Number(code) || 1);
    var idx = COOP_TASKS.map(function (_, i) { return i; });

    for (var i = idx.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = idx[i];
      idx[i] = idx[j];
      idx[j] = t;
    }
    return idx;
  }

  function renderCoop() {
    state.screen = 'coop';

    if (!state.coopOrder) {
      if (!state.coopCode) state.coopCode = String(1000 + Math.floor(Math.random() * 9000));
      state.coopOrder = coopOrder(state.coopCode);
      state.coopStep = 0;
      state.coopScore = [0, 0];
    }

    if (state.coopStep >= state.coopOrder.length) { renderCoopResult(); return; }

    var task = COOP_TASKS[state.coopOrder[state.coopStep]];
    var player = state.coopStep % 2;
    var who = player === 0 ? 'Игрок 1' : 'Игрок 2';

    setBody(
      hud('III', 'Товарищ', state.coopStep + 1, state.coopOrder.length) +
      '<div class="bgs-coop-head">' +
        '<span class="bgs-coop-code">Код: <b>' + esc(state.coopCode) + '</b></span>' +
        '<span class="bgs-coop-score">И1 ' + state.coopScore[0] + ' · И2 ' + state.coopScore[1] + '</span>' +
      '</div>' +
      '<div class="bgs-turn' + (player ? ' is-two' : '') + '">Ходит ' + who + '</div>' +
      timerMarkup(CONFIG.coopSeconds) +
      '<div class="bgs-task">Мат в один ход. Жизни общие, счёт — общий.</div>' +
      '<div class="bgs-board-wrap" id="bgs-board"></div>' +
      '<div id="bgs-fb"></div>'
    );

    var host = dom.content.querySelector('#bgs-board');

    state.board = createBoard(host, task.fen, {
      orientation: 'white',
      solution: { from: task.from, to: task.to },
      onSelect: function () { Storm.move(); },
      onWrong: function () {
        Storm.wrong();
        say('Мимо. Жизни общие — ошибка бьёт по обоим.');
        loseLife('Ошибка в парном штурме');
      },
      onMove: function () {
        stopTimer();
        Storm.right();
        state.coopScore[player]++;
        state.coopStep++;

        var fb = dom.content.querySelector('#bgs-fb');
        if (fb) {
          fb.innerHTML = '<div class="bgs-feedback is-ok"><b>' + who + ' решил.</b> ' +
            esc(task.why) + '</div>';
        }

        setFoot('<button class="bgs-btn is-primary" type="button" data-act="coop-next">' +
          (state.coopStep < state.coopOrder.length ? 'Дальше' : 'Итог штурма') + '</button>');
      }
    });

    startTimer(CONFIG.coopSeconds, function () {
      Storm.wrong();
      say('Время вышло. Штурм не прощает пауз.');
      var alive = loseLife('Время вышло в парном штурме');
      if (alive) after(500, function () { renderCoop(); });
    });
  }

  function renderCoopResult() {
    state.screen = 'coop-done';

    var total = state.coopOrder.length;
    var sum = state.coopScore[0] + state.coopScore[1];
    var check = (Number(state.coopCode) * 7 + sum * 13) % 10000;

    setBody(
      hud('III', 'Товарищ') +
      '<div class="bgs-done">' +
        '<div class="bgs-done-badge">✓</div>' +
        '<p class="bgs-kicker">штурм вдвоём</p>' +
        '<h2 class="bgs-brief-title">Вместе: ' + sum + ' из ' + total + '</h2>' +
        '<p class="bgs-text">Игрок 1 — ' + state.coopScore[0] + ', Игрок 2 — ' + state.coopScore[1] + '. ' +
          'Код партии ' + esc(state.coopCode) + ', контрольная сумма ' + check + '. ' +
          'Товарищ на втором устройстве с тем же кодом получит тот же набор задач — сверьте суммы.</p>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="coop-finish">К дуэлям</button>');
  }

  /* ==========================================================
     ЭТАП IV — ТРИ ДУЭЛИ
     ========================================================== */
  function renderDuelIntro() {
    state.screen = 'duel-intro';
    var duel = DUELS[state.duelIdx];
    if (!duel) { finishStage(3); return; }

    setBody(
      hud('IV', 'Три дуэли', state.duelIdx + 1, DUELS.length) +
      '<div class="bgs-opp">' +
        '<div class="bgs-opp-head">' +
          '<span class="bgs-ava" aria-hidden="true">' + duel.glyph + '</span>' +
          '<div class="bgs-opp-meta">' +
            '<span class="bgs-kicker">соперник</span>' +
            '<b class="bgs-opp-name">' + esc(duel.name) + '</b>' +
            '<span class="bgs-opp-years">' + esc(duel.years) + '</span>' +
          '</div>' +
        '</div>' +
        '<blockquote class="bgs-quote">' + esc(duel.quote) + '</blockquote>' +
        '<p class="bgs-text">' + esc(duel.why) + '</p>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="arena">Выйти на арену</button>');
  }

  function startDuelBattle() {
    state.duelEnemyHp = CONFIG.duelHp;
    state.duelPlayerHp = CONFIG.duelHp;
    state.duelTaskIdx = 0;
    renderDuelBattle();
  }

  function duelWin() {
    Storm.fanfare();
    var duel = DUELS[state.duelIdx];
    state.duelIdx++;
    save();

    if (state.duelIdx >= DUELS.length) { finishStage(3); return; }

    setBody(
      hud('IV', 'Три дуэли') +
      '<div class="bgs-done">' +
        '<div class="bgs-done-badge">✓</div>' +
        '<p class="bgs-kicker">дуэль выиграна</p>' +
        '<h2 class="bgs-brief-title">' + esc(duel.name) + ' повержен</h2>' +
        '<p class="bgs-text">' + esc(duel.why) + '</p>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="duel-next">Следующий соперник</button>');
  }

  function renderDuelBattle() {
    state.screen = 'duel';
    var duel = DUELS[state.duelIdx];
    if (!duel) { finishStage(3); return; }

    if (state.duelEnemyHp <= 0) { duelWin(); return; }

    if (state.duelPlayerHp <= 0) {
      var alive = loseLife('Поражение в дуэли: ' + duel.name);
      if (!alive) return;
      startDuelBattle();
      return;
    }

    var task = duel.tasks[state.duelTaskIdx % duel.tasks.length];

    setBody(
      hud('IV', 'Три дуэли', state.duelIdx + 1, DUELS.length) +
      bars(duel.name, state.duelEnemyHp, CONFIG.duelHp, state.duelPlayerHp) +
      timerMarkup(CONFIG.duelSeconds) +
      '<div class="bgs-task">Найдите лучший ход. Верное решение бьёт по сопернику, ошибка — по тебе.</div>' +
      '<div class="bgs-board-wrap" id="bgs-board"></div>' +
      '<div id="bgs-fb"></div>'
    );

    var host = dom.content.querySelector('#bgs-board');

    state.board = createBoard(host, task.fen, {
      orientation: 'white',
      solution: { from: task.from, to: task.to },
      onSelect: function () { Storm.move(); },
      onWrong: function () {
        stopTimer();
        Storm.wrong();
        state.duelPlayerHp -= CONFIG.duelHit;
        state.duelTaskIdx++;
        after(400, function () { renderDuelBattle(); });
      },
      onMove: function () {
        stopTimer();
        Storm.right();
        state.duelEnemyHp -= CONFIG.duelHit;
        state.duelTaskIdx++;

        var fb = dom.content.querySelector('#bgs-fb');
        if (fb) {
          fb.innerHTML = '<div class="bgs-feedback is-ok"><b>Удар.</b> ' + esc(task.why) + '</div>';
        }

        after(650, function () { renderDuelBattle(); });
      }
    });

    startTimer(CONFIG.duelSeconds, function () {
      Storm.wrong();
      state.duelPlayerHp -= CONFIG.duelHit;
      state.duelTaskIdx++;
      after(300, function () { renderDuelBattle(); });
    });
  }

  /* ==========================================================
     ЭТАП V — ДВОЙНИК
     ========================================================== */
  function renderBossIntro() {
    state.screen = 'boss-intro';

    setBody(
      hud('V', 'Двойник') +
      '<div class="bgs-boss">' +
        '<div class="bgs-boss-glow" aria-hidden="true"></div>' +
        '<h2 class="bgs-boss-title">doppel-ganger</h2>' +
        '<p class="bgs-lead">Он — это ты. Только без сомнений.</p>' +
        '<p class="bgs-text">Он знает каждый твой ход, потому что сам их придумал. ' +
          'Он не устаёт, не радуется и не боится проиграть. ' +
          'Шесть задач, двадцать секунд на каждую — и победа над собой.</p>' +
        '<div class="bgs-quote">«Я уже видел, как ты играешь. Удиви меня»</div>' +
      '</div>'
    );

    setFoot('<button class="bgs-btn is-primary" type="button" data-act="boss">Выйти на бой</button>');
  }

  function startBossBattle() {
    state.bossEnemyHp = CONFIG.bossHp;
    state.bossPlayerHp = CONFIG.bossHp;
    state.bossTaskIdx = 0;
    renderBossBattle();
  }

  function renderBossBattle() {
    state.screen = 'boss';

    if (state.bossEnemyHp <= 0) { finishStage(4); return; }

    if (state.bossPlayerHp <= 0) {
      var alive = loseLife('Двойник оказался сильнее');
      if (!alive) return;
      startBossBattle();
      return;
    }

    var task = BOSS_TASKS[state.bossTaskIdx % BOSS_TASKS.length];

    setBody(
      hud('V', 'Двойник') +
      bars('doppel-ganger', state.bossEnemyHp, CONFIG.bossHp, state.bossPlayerHp) +
      timerMarkup(CONFIG.bossSeconds) +
      '<div class="bgs-task">Он повторяет твои ошибки. Найдите ход, который он не ждёт.</div>' +
      '<div class="bgs-board-wrap" id="bgs-board"></div>' +
      '<div id="bgs-fb"></div>'
    );

    var host = dom.content.querySelector('#bgs-board');

    state.board = createBoard(host, task.fen, {
      orientation: 'white',
      solution: { from: task.from, to: task.to },
      onSelect: function () { Storm.move(); },
      onWrong: function () {
        stopTimer();
        Storm.wrong();
        state.bossPlayerHp -= CONFIG.bossHit;
        state.bossTaskIdx++;
        after(400, function () { renderBossBattle(); });
      },
      onMove: function () {
        stopTimer();
        Storm.right();
        state.bossEnemyHp -= CONFIG.bossHit;
        state.bossTaskIdx++;

        var fb = dom.content.querySelector('#bgs-fb');
        if (fb) {
          fb.innerHTML = '<div class="bgs-feedback is-ok"><b>Двойник не ожидал.</b> ' + esc(task.why) + '</div>';
        }

        after(650, function () { renderBossBattle(); });
      }
    });

    startTimer(CONFIG.bossSeconds, function () {
      Storm.wrong();
      state.bossPlayerHp -= CONFIG.bossHit;
      state.bossTaskIdx++;
      after(300, function () { renderBossBattle(); });
    });
  }

  /* ==========================================================
     ОБЩЕЕ: этапы, сохранение
     ========================================================== */
  function enterStage(i) {
    if (i === 0) {
      renderStorm();
    } else if (i === 1) {
      state.forkPos = parseFEN(GAMES[0].fen);
      state.forkStep = 0;
      state.forkNote = null;
      state.forkLast = null;
      renderFork();
    } else if (i === 2) {
      renderCoop();
    } else if (i === 3) {
      renderDuelIntro();
    } else {
      renderBossIntro();
    }
  }

  function finishStage(i) {
    state.stage = i + 1;
    state.bonus = 0;
    save();
    renderStageDone(i);
  }

  function resetRun() {
    state.stage = 0;
    state.lives = CONFIG.maxLives;
    state.resume = false;
    state.bonus = 0;
    state.sacIdx = 0;
    state.forkPos = null;
    state.forkStep = 0;
    state.forkNote = null;
    state.forkLast = null;
    state.coopCode = '';
    state.coopOrder = null;
    state.coopStep = 0;
    state.coopScore = [0, 0];
    state.duelIdx = 0;
    state.duelEnemyHp = 0;
    state.duelPlayerHp = 0;
    state.duelTaskIdx = 0;
    state.bossEnemyHp = 0;
    state.bossPlayerHp = 0;
    state.bossTaskIdx = 0;
  }

  function save() {
    store.set(CONFIG.storageKey, JSON.stringify({ stage: state.stage, lives: state.lives }));
  }

  function load() {
    var raw = store.get(CONFIG.storageKey);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  /* ==========================================================
     ДЕЙСТВИЯ ИНТЕРФЕЙСА
     ========================================================== */
  function bindActions() {
    dom.quest.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;

      var act = btn.getAttribute('data-act');

      if (act === 'start') {
        Storm.click();
        if (state.resume) {
          state.resume = false;
          renderIntro(state.stage);
        } else {
          resetRun();
          renderIntro(0);
        }
        return;
      }

      if (act === 'restart') {
        Storm.click();
        resetRun();
        save();
        renderIntro(0);
        return;
      }

      if (act === 'enter') {
        Storm.click();
        if (state.stage === 2) {
          var inp = dom.content.querySelector('#bgs-coop-code');
          var v = inp ? inp.value.replace(/\D/g, '') : '';
          state.coopCode = v.length === 4 ? v : '';
          state.coopOrder = null;
        }
        enterStage(state.stage);
        return;
      }

      if (act === 'next') {
        Storm.click();
        if (state.stage >= STAGES.length) renderVictory();
        else renderIntro(state.stage);
        return;
      }

      if (act === 'next-task') {
        Storm.click();
        if (state.sacIdx < SACRIFICES.length) renderStorm();
        else finishStage(0);
        return;
      }

      if (act === 'fork-next') {
        Storm.click();
        state.forkNote = null;
        var g1 = GAMES[0];
        var s1 = g1.steps[state.forkStep];
        if (s1 && s1.type === 'auto') playAuto(s1);
        else renderFork();
        return;
      }

      if (act === 'fork-auto') {
        Storm.click();
        var g2 = GAMES[0];
        var s2 = g2.steps[state.forkStep];
        if (s2 && s2.type === 'auto') playAuto(s2);
        return;
      }

      if (act === 'coop-next') {
        Storm.click();
        renderCoop();
        return;
      }

      if (act === 'coop-finish') {
        Storm.click();
        finishStage(2);
        return;
      }

      if (act === 'arena') {
        Storm.click();
        startDuelBattle();
        return;
      }

      if (act === 'duel-next') {
        Storm.click();
        renderDuelIntro();
        return;
      }

      if (act === 'boss') {
        Storm.click();
        startBossBattle();
        return;
      }

      if (act === 'judge') {
        var pin = dom.content.querySelector('#bgs-pin');
        var err = dom.content.querySelector('#bgs-pin-err');
        if (!pin || pin.value.trim() !== CONFIG.judgeCode) {
          if (err) err.hidden = false;
          Storm.wrong();
          return;
        }
        Storm.chime();
        resetRun();
        save();
        renderIntro(0);
        return;
      }

      if (act === 'confirm') {
        var word = dom.content.querySelector('#bgs-word');
        var werr = dom.content.querySelector('#bgs-word-err');
        if (checkWord(word ? word.value : '')) {
          Storm.chime();
          renderTriumph();
        } else {
          if (werr) werr.hidden = false;
          Storm.wrong();
        }
        return;
      }

      if (act === 'retry') {
        Storm.click();
        resetRun();
        save();
        renderIntro(0);
        return;
      }

      if (act === 'close') {
        close();
      }
    });
  }

  /* ==========================================================
     ПЕРЕХОД «КАРТОЧКА → МЕТЕЛЬ → КВЕСТ»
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

    document.body.classList.add('bgs-quest-open');
    dom.quest.classList.add('is-on');
    dom.quest.setAttribute('aria-hidden', 'false');
    dom.layer.classList.add('is-on');
    dom.layer.setAttribute('aria-hidden', 'false');

    renderGreet();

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
    stopTimer();
    Storm.click();

    dom.quest.classList.remove('is-on');
    dom.quest.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('bgs-quest-open');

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
    return {
      name: 'Михаил Таль',
      title: 'Восьмой чемпион мира · Рига, 1960',
      glyph: '♞'
    };
  }

  /* ==========================================================
     API
     ========================================================== */
  function start(heroId) {
    ensureDOM();
    if (!dom.actionsBound) {
      bindActions();
      dom.actionsBound = true;
    }

    var id = heroId;
    if (id == null && typeof getActiveHeroId === 'function') id = getActiveHeroId();

    state.heroId = id;
    state.hero = findHero(id);
    resetRun();

    var saved = load();
    if (saved && saved.stage > 0 && saved.stage <= STAGES.length && saved.lives > 0) {
      state.stage = Math.min(saved.stage, STAGES.length - 1);
      state.lives = saved.lives;
      state.resume = true;
    }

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
   CSS, который нужен этому файлу — блок в конце css/baikal.css.

   Классы с префиксом bgs-:
     .bgs-blizzard / .is-on / .is-burst / canvas / -frost / .bgs-flash
     .bgs-quest / ::before / .bgs-window / .bgs-close / #bgs-foot
     .bgs-hud / .bgs-step / .bgs-pos / .bgs-lives / .bgs-heart
     .bgs-say / .bgs-timer* / .bgs-task
     .bgs-board-wrap / .bgs-board / .bgs-sq(.is-light/.is-dark/.is-sel/.is-last)
     .bgs-pc(.is-w/.is-b) / .bgs-mark(.is-dot/.is-cap) / .is-shake
     .bgs-feedback(.is-ok/.is-bad) / .bgs-quiz / .bgs-option
     .bgs-bars / .bgs-bar* / .bgs-turn / .bgs-coop-* / .bgs-opp*
     .bgs-boss* / .bgs-victory* / .bgs-done* / .bgs-judge / .bgs-input
     .bgs-btn(.is-primary/.is-ghost)

   Метель выше окна: .bgs-blizzard — 9996, .bgs-quest — 9990.
   ========================================================== */