/* ==========================================================
   БАЙКАЛЬСКИЙ ГАМБИТ — квест в одном файле.

   Интерфейс — те же классы, что у «Машины времени»: .tmq-overlay,
   .tmq-card, .tmq-head, .tmq-beat, .tmq-chapter, .tmq-opt,
   .tmq-feedback, .tmq-cta, .tmq-lives. Свои стили — только для
   метели, инея и счётчика охоты (префикс bg-/bgs-).

   Доска и движок — BoardKit (js/board.js).
   Дуэли — NetDuel (js/net-duel.js): свои бои здесь не рисуются.

   Этапы (порядок задан в STAGE_ORDER ниже):
     I.   Жертвы            — отдай фигуру, выиграй партию
     II.  Хранитель огня    — бой с Кудесником из Риги (NetDuel)
     III. Гамбиты           — десять имён, десять жертв
     IV.  Хранитель точности— бой с Одиноким гением (NetDuel)
     V.   Колыбель          — партия, на которой учились чемпионы
     VI.  Хранитель времени — бой с Шахматным Моцартом (NetDuel)
     VII. Охотник за головами — три победы над разными игроками
     VIII.Двойник           — doppel-ganger, победить себя

   Сюжет: наставник прошёл турнир и застрял — три хранителя
   не пустили его дальше. Он учит игрока и подсказывает, где
   тот споткнётся. В конце — бой с собой.

   Сквозная мысль: гамбит — это когда отдаёшь малое, чтобы
   победить вместе. Так же устроен и благотворительный турнир.

   API: BaikalGambit.start(heroId) / .close()
   ========================================================== */
(function () {
  'use strict';

  /* ==========================================================
     КОНФИГ
     ========================================================== */
  var CONFIG = {
    maxLives: 5,

    /* Иней этапа «Жертвы»: 0 — доска чистая, 100 — скована льдом */
    frostMax: 100,
    frostRate: 8,       /* единиц в секунду — доска замерзает за 12–13 секунд */
    frostGain: 22,      /* верная жертва выжигает проталину — но не до конца */
    frostWrong: 18,     /* неверный ход добавляет льда */
    frostRestart: 45,   /* сколько остаётся после потери жизни */
    frostDegrees: 0.4,  /* 100 единиц = −40° */

    huntWins: 3,

    judgeCode: '2027',
    winPhrase: 'байкальский гамбит',
    storageKey: 'bg_v8_progress',
    botUrl: 'https://lichess.org/@/doppel-ganger',
    eventCity: '19–20 декабря',
    eventYear: '2026'
  };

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
      }
    };
  })();

  /* ==========================================================
     МАРШРУТ
     ========================================================== */
  var STAGE_ORDER = [
    'storm', 'boss1', 'gambits', 'boss2',
    'cradle', 'boss3', 'hunt', 'boss'
  ];

  var STAGES = STAGE_ORDER.map(function (key) {
    return { key: key };
  });

  /* ==========================================================
     СЮЖЕТ: порядок и тексты этапов
     ========================================================== */
  var STORY = {
    storm: {
      num: 'I', title: 'Жертвы', sub: 'Отдай фигуру — выиграй партию', glyph: '❄',
      why: 'Гамбит — это когда отдаёшь маленькое, чтобы победить вместе. Отдай фигуру — и получишь победу. Как на нашем турнире: отдаёшь немного — помогаешь другим. Только не тяни: доска замерзает.',
      brief: [
        ['Что будет', 'Шесть позиций. В каждой нужно отдать фигуру — и выиграть.'],
        ['Как играть', 'Нажмите фигуру, затем поле. Верный ход отгоняет иней, неверный отнимает жизнь. Замёрзнет доска — потеряешь жизнь.']
      ]
    },
    boss1: {
      num: 'II', title: 'Хранитель огня', sub: 'Первый бой', glyph: '♞',
      why: 'Первый хранитель — тот, кто жертвует лучше всех. Он бьёт первым и не извиняется. Если ты всё ещё жалеешь фигуры, он тебя разберёт.',
      brief: [
        ['Что будет', 'Бой на арене: пятьдесят HP, атака, защита и коронный ход.'],
        ['Как играть', 'Выберите действие и решите задачу. Верный ход бьёт по сопернику, ошибка — по тебе.']
      ]
    },
    gambits: {
      num: 'III', title: 'Гамбиты', sub: 'Десять имён, десять жертв', glyph: '❖',
      why: 'Гамбит — это когда отдаёшь фигуру, чтобы получить больше. За триста лет их придумали десятки, и у каждого своё имя. Узнай их в лицо: смотри на позицию и называй гамбит.',
      brief: [
        ['Что будет', 'Десять позиций. В каждой — свой гамбит, от королевского до Alien.'],
        ['Как играть', 'Смотрите на доску и выбирайте название. Верно — дальше, ошибка — минус жизнь.']
      ]
    },
    boss2: {
      num: 'IV', title: 'Хранитель точности', sub: 'Второй бой', glyph: '♛',
      why: 'Второй хранитель не прощает неточности. Он ждёт ошибки и забирает её целиком. Здесь важно не отдать лишнего.',
      brief: [
        ['Что будет', 'Бой на арене: пятьдесят HP, атака, защита и коронный ход.'],
        ['Как играть', 'Выберите действие и решите задачу. Верный ход бьёт по сопернику, ошибка — по тебе.']
      ]
    },
    cradle: {
      num: 'V', title: 'Колыбель', sub: 'Партия, на которой учились чемпионы', glyph: '✧',
      why: 'Этой партии больше двухсот лет, и её до сих пор разбирают в учебниках. Белые отдают ферзя — и всё равно ставят мат. Пройди её сам: ходы идут по кнопке, а в ключевых местах партия остановится и спросит, что делать дальше.',
      brief: [
        ['Что будет', 'Одна старинная партия целиком: ходы идут по кнопке, на развилках — вопрос.'],
        ['Как играть', 'Нажимайте «Вперёд» — фигуры пойдут сами. На вопросах выбирайте ход. Ошибка стоит жизни.']
      ]
    },
    boss3: {
      num: 'VI', title: 'Хранитель времени', sub: 'Третий бой', glyph: '♚',
      why: 'Третий хранитель ждёт дольше всех. Он выигрывает позиции, где выигрывать нечего. Терпение против терпения — и ты не один.',
      brief: [
        ['Что будет', 'Бой на арене: пятьдесят HP, атака, защита и коронный ход.'],
        ['Как играть', 'Выберите действие и решите задачу. Верный ход бьёт по сопернику, ошибка — по тебе.']
      ]
    },
    hunt: {
      num: 'VII', title: 'Охотник за головами', sub: 'Три победы над разными игроками', glyph: '⚔',
      why: 'Хранители позади, но дальше просто не пройти. Три живых соперника — три разных человека, и каждого нужно обыграть. Один и тот же стол дважды не считается: охота идёт за новыми именами.',
      brief: [
        ['Что будет', 'Три боя с живыми соперниками на арене.'],
        ['Как играть', 'Создайте стол и назовите код сопернику — или войдите по его коду. Нужны три победы над разными игроками: один и тот же стол дважды не считается.']
      ]
    },
    boss: {
      num: 'VIII', title: 'Двойник', sub: 'Победи себя', glyph: '♛',
      why: 'Последний бой — с самим собой. doppel-ganger — это ты: он играет твои дебюты и сильнее тебя на сто пунктов. Он знает, как ты думаешь. Сыграй иначе — и победишь.',
      brief: [
        ['Что будет', 'Партия против твоей копии на Lichess. doppel-ganger знает твои дебюты.'],
        ['Как играть', 'Сыграйте партию с ботом. После победы назовите слово судьи.']
      ]
    }
  };

  STAGES.forEach(function (s) {
    var patch = STORY[s.key];
    if (!patch) return;
    for (var k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) s[k] = patch[k];
    }
  });

  /* ==========================================================
     ЭТАП I — ЖЕРТВЫ
     ========================================================== */
  var SACRIFICES = [
    {
      fen: '5rk1/pp3ppp/1n2pB2/5r2/1QP1q3/1P3N2/P4PPP/3R2K1 w - - 1 26',
      from: 'b4', to: 'f8',
      task: 'Ход белых. Ферзь под боем, но у чёрного короля неспокойно. Найдите удар, который заканчивает партию.',
      why: 'Фxf8+! — жертва ферзя. Король вынужден взять, и Лd8× ставит мат по последней горизонтали: поле e7 держит слон f6.'
    },
    {
      fen: '4rk2/p4p1p/2q3p1/1p1b1N2/3P2BQ/P3B3/n4PPP/2R3K1 b - - 0 32',
      from: 'c6', to: 'c1',
      task: 'Ход чёрных. Белый король укрылся за ладьёй, но последняя горизонталь трещит. Найдите жертву.',
      why: 'Фc1+! — ферзь врывается на первую горизонталь. Лxc1 Кxc1: конь с a2 забирает ладью, и защищать короля больше некому.'
    },
    {
      fen: 'r1bqnr1N/pppnk1p1/3bpp2/3p3Q/3P4/4P1B1/PPPN1PPP/R3K2R w KQ - 6 13',
      from: 'h5', to: 'f7',
      task: 'Ход белых. Чёрный король застрял в центре. Отдайте ферзя, чтобы вскрыть его позицию.',
      why: 'Фf7+! — ферзь встаёт под удар, но король его не берёт: поле f7 держит конь h8. После Лxf7 конь забирает ладью, и атака не прекращается.'
    },
    {
      fen: '2b3rr/3n1pk1/pq1Q2pp/1p2P3/2pP1P2/P4NR1/1PP4P/6RK w - - 4 31',
      from: 'g3', to: 'g6',
      task: 'Ход белых. Ладья смотрит на g6. Найдите жертву, после которой пешечное укрытие короля рассыплется.',
      why: 'Лxg6+! — жертва ладьи: Крxg6 невозможно, поле g6 держит ферзь d6. Остаётся fxg6, и ферзь врывается на f6 с матом.'
    },
    {
      fen: '2kr4/Qpn5/2b1pp2/2B1q3/2B5/P1p5/2P3P1/1K1R4 w - - 2 26',
      from: 'a7', to: 'b8',
      task: 'Ход белых. Ферзь на a7 и два слона смотрят на короля. Найдите ход, который решает партию.',
      why: 'Фb8+! — ферзь отдаётся за темп: Крxb8, и два слона с ладьёй заканчивают атаку матом.'
    },
    {
      fen: '6rk/2R4p/4p3/5p1Q/1P1PpP2/4q1rP/6P1/6RK b - - 1 43',
      from: 'e3', to: 'g1',
      task: 'Ход чёрных. Ладья на g3 и ферзь на e3 нацелены на короля. Найдите удар по последней горизонтали.',
      why: 'Фxg1+! — ферзь отдаётся за ладью, открывая дорогу ладье g3: Крxg1 и Лxg1×.'
    }
  ];

  /* ==========================================================
     ЭТАП V — КОЛЫБЕЛЬ
     Старинная партия Легаля (Париж, 1750). Ходы идут по кнопке,
     на развилках партия спрашивает, что делать дальше.
     Доска всегда от белых.
     ========================================================== */
  var CRADLE_GAME = {
    title: 'Партия Легаля',
    place: 'Париж, 1750',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    steps: [
      { type: 'auto', from: 'e2', to: 'e4', note: '1. e4 — белые занимают центр.' },
      { type: 'auto', from: 'e7', to: 'e5', note: '1...e5 — чёрные отвечают тем же.' },
      { type: 'auto', from: 'g1', to: 'f3', note: '2. Кf3 — конь выходит и нападает на пешку e5.' },
      { type: 'auto', from: 'd7', to: 'd6', note: '2...d6 — чёрные защищают пешку.' },
      { type: 'auto', from: 'f1', to: 'c4', note: '3. Сc4 — слон смотрит на f7, самое слабое поле у чёрных.' },
      { type: 'auto', from: 'c8', to: 'g4', note: '3...Сg4 — слон связывает коня f3: тот прикрывает ферзя на d1.' },
      {
        type: 'quiz',
        q: 'Слон связал коня, и ферзь под ударом. Что делают белые?',
        options: [
          { text: 'Кxe5 — берут пешку конём, не спасая ферзя', correct: true,
            move: { from: 'f3', to: 'e5' },
            comment: 'Так и было. Белые отдают ферзя за атаку — это и есть гамбит.' },
          { text: 'h2-h3 — отогнать слона', correct: false,
            comment: 'Слон уйдёт, а белые потеряют темп и ничего не получат.' },
          { text: 'Сe2 — защитить коня', correct: false,
            comment: 'Конь всё равно связан, а атака так и не началась.' }
        ]
      },
      { type: 'auto', from: 'g4', to: 'd1', note: '5...Сxd1 — чёрные берут ферзя. Кажется, они выиграли.' },
      { type: 'auto', from: 'c4', to: 'f7', note: '6. Сxf7+! — шах. Король обязан выйти из-под удара.' },
      { type: 'auto', from: 'e8', to: 'e7', note: '6...Крe7 — единственный ход.' },
      {
        type: 'quiz',
        q: 'Ферзя у белых нет, но атака есть. Чем они заканчивают?',
        options: [
          { text: 'Кd5× — конь с c3 встаёт на d5', correct: true,
            move: { from: 'c3', to: 'd5' },
            comment: 'Кd5× — мат: королю некуда уйти, а поле d8 занято своим же ферзём.' },
          { text: 'Кc6+ — шах конём с e5', correct: false,
            comment: 'Король уйдёт на d7, и атака кончится.' },
          { text: 'Лd1 — вернуть ферзя', correct: false,
            comment: 'Ферзя уже нет, возвращать нечего.' }
        ]
      },
      {
        type: 'quiz',
        q: 'Итог: белые отдали ферзя и победили. Почему?',
        options: [
          { text: 'Отдали ферзя, чтобы открыть линии к королю', correct: true,
            comment: 'Именно так. Ферзь стоил дорого, но атака оказалась дороже.' },
          { text: 'Потому что у чёрных не было ферзя', correct: false,
            comment: 'Ферзь у чёрных был — они его и взяли.' },
          { text: 'Потому что белые играли первыми', correct: false,
            comment: 'Первый ход сам по себе ничего не решает.' }
        ]
      }
    ]
  };

  /* ==========================================================
     ЭТАП III — ГАМБИТЫ
     Десять позиций, десять имён. Alien Gambit — линия Каро-Канна
     1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Ng5 h6 6.Nxf7.
     ========================================================== */
  var GAMBITS = [
    {
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4PP2/8/PPPP2PP/RNBQKBNR b KQkq f3 0 2',
      q: 'Белые отдают пешку f, чтобы освободить линию и захватить центр. Что это за гамбит?',
      options: [
        { text: 'Королевский гамбит', correct: true,
          comment: 'Да. 1.e4 e5 2.f4 — самый старый и самый знаменитый гамбит.' },
        { text: 'Ферзевый гамбит', correct: false,
          comment: 'Нет, ферзевый начинается с 1.d4 d5 2.c4.' },
        { text: 'Гамбит Эванса', correct: false,
          comment: 'Гамбит Эванса — это жертва пешки b после 1.e4 e5 2.Кf3 Кc6 3.Сc4 Сc5 4.b4.' }
      ]
    },
    {
      fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3 0 2',
      q: 'Белые предлагают пешку c, чтобы отвлечь чёрную пешку с центра. Что это?',
      options: [
        { text: 'Ферзевый гамбит', correct: true,
          comment: 'Верно. 1.d4 d5 2.c4 — белые не отдают пешку сразу, а предлагают её.' },
        { text: 'Королевский гамбит', correct: false,
          comment: 'Королевский — это 1.e4 e5 2.f4, там жертвуют пешку f.' },
        { text: 'Гамбит Муцио', correct: false,
          comment: 'Муцио — ветка королевского гамбита с жертвой коня.' }
      ]
    },
    {
      fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/1PB1P3/5N2/P1PP1PPP/RNBQK2R b KQkq B3 0 4',
      q: 'Белые отдают пешку b, чтобы выиграть темп и построить центр. Назовите гамбит.',
      options: [
        { text: 'Гамбит Эванса', correct: true,
          comment: 'Да. 1.e4 e5 2.Кf3 Кc6 3.Сc4 Сc5 4.b4 — пешка b уходит за темп.' },
        { text: 'Гамбит Стейница', correct: false,
          comment: 'Стейниц — это 1.e4 e5 2.Кc3 Кc6 3.f4, там жертвуют пешку f.' },
        { text: 'Контргамбит Фалькбеера', correct: false,
          comment: 'Фалькбеер — ответ чёрных на королевский гамбит: 2...d5.' }
      ]
    },
    {
      fen: 'rnbqkbnr/ppp2ppp/8/3pp3/4PP2/8/PPPP2PP/RNBQKBNR w KQkq d6 0 3',
      q: 'В ответ на королевский гамбит чёрные сами отдают пешку и бьют в центр. Что это?',
      options: [
        { text: 'Контргамбит Фалькбеера', correct: true,
          comment: 'Верно. 1.e4 e5 2.f4 d5 — чёрные не защищают пешку, а отдают свою.' },
        { text: 'Гамбит Блэкмара', correct: false,
          comment: 'Блэкмар — 3...d5 после 2...exf4, то есть на ход позже.' },
        { text: 'Гамбит Дамиано', correct: false,
          comment: 'Дамиано — 1.e4 e5 2.Кf3 f6, жертва коня за атаку.' }
      ]
    },
    {
      fen: 'rnbqkbnr/pppp1p1p/8/6p1/2B1Ppp1/5N2/PPPP2PP/RNBQ1RK1 b kq - 1 5',
      q: 'Белые отдают коня и рокируют под удар, чтобы атаковать по линии f. Назовите гамбит.',
      options: [
        { text: 'Гамбит Муцио', correct: true,
          comment: 'Да. 1.e4 e5 2.f4 exf4 3.Кf3 g5 4.Сc4 g4 5.O-O — рокировка под удар.' },
        { text: 'Гамбит Эванса', correct: false,
          comment: 'Эванс — жертва пешки b, а не коня.' },
        { text: 'Гамбит Стейница', correct: false,
          comment: 'Стейниц — 1.e4 e5 2.Кc3 Кc6 3.f4, без жертвы коня.' }
      ]
    },
    {
      fen: 'rnbqkbnr/pppp2pp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KB1R b KQkq - 0 4',
      q: 'Белые отдают коня за пешку и выводят ферзя с шахом. Что это за гамбит?',
      options: [
        { text: 'Гамбит Дамиано', correct: true,
          comment: 'Верно. 1.e4 e5 2.Кf3 f6 3.Кxe5 fxe5 4.Фh5+ — конь за темп.' },
        { text: 'Гамбит Легаля', correct: false,
          comment: 'Легаль — это жертва ферзя в ловушке, а не коня.' },
        { text: 'Гамбит Греко', correct: false,
          comment: 'Греко — 1.e4 e5 2.Кf3 Кc6 3.Сc4 Сc5 4.c3, другой рисунок.' }
      ]
    },
    {
      fen: 'rnbqkbnr/ppp2ppp/8/3p4/4Pp2/5N2/PPPP2PP/RNBQKB1R w KQkq d6 0 4',
      q: 'После королевского гамбита чёрные отвечают ударом в центре, а не защищают пешку. Назовите гамбит.',
      options: [
        { text: 'Гамбит Блэкмара', correct: true,
          comment: 'Да. 1.e4 e5 2.f4 exf4 3.Кf3 d5 — чёрные отдают ещё и пешку d.' },
        { text: 'Контргамбит Фалькбеера', correct: false,
          comment: 'Фалькбеер — 2...d5, сразу, без взятия на f4.' },
        { text: 'Гамбит Муцио', correct: false,
          comment: 'Муцио — 3...g5, атака пешками на королевском фланге.' }
      ]
    },
    {
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4PP2/2N5/PPPP2PP/R1BQKBNR b KQkq f3 0 3',
      q: 'Белые сначала развивают коня, а потом предлагают пешку f. Что это?',
      options: [
        { text: 'Гамбит Стейница', correct: true,
          comment: 'Верно. 1.e4 e5 2.Кc3 Кc6 3.f4 — сначала конь, потом жертва.' },
        { text: 'Королевский гамбит', correct: false,
          comment: 'Королевский — 2.f4 сразу, без Кc3.' },
        { text: 'Гамбит Эванса', correct: false,
          comment: 'Эванс — жертва пешки b, а не f.' }
      ]
    },
    {
      fen: 'rnbqkb1r/pp2ppN1/2p2n1p/8/3P4/8/PPP2PPP/R1BQKBNR b KQkq - 0 6',
      q: 'Странный гамбит из интернета: белые отдают коня на f7, чтобы вскрыть короля. Как он называется?',
      options: [
        { text: 'Alien Gambit', correct: true,
          comment: 'Да! 1.e4 c6 2.d4 d5 3.Кc3 dxe4 4.Кxe4 Кf6 5.Кg5 h6 6.Кxf7 — конь за атаку.' },
        { text: 'Гамбит Хэллоуина', correct: false,
          comment: 'Хэллоуин — 1.e4 e5 2.Кf3 Кc6 3.Кxe5, жертва коня на e5.' },
        { text: 'Ферзевый гамбит', correct: false,
          comment: 'Ферзевый — 1.d4 d5 2.c4, там жертвуют пешку.' }
      ]
    },
    {
      fen: 'r1bqkbnr/pppp1ppp/8/4n3/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 0 4',
      q: 'Белые отдают коня на e5, чтобы вывести второго коня с темпом. Назовите гамбит.',
      options: [
        { text: 'Гамбит Хэллоуина', correct: true,
          comment: 'Верно. 1.e4 e5 2.Кf3 Кc6 3.Кxe5 Кxe5 4.Кc3 — конь за темп.' },
        { text: 'Гамбит Дамиано', correct: false,
          comment: 'Дамиано — 2...f6, там жертвуют коня иначе.' },
        { text: 'Гамбит Легаля', correct: false,
          comment: 'Легаль — жертва ферзя, а не коня.' }
      ]
    }
  ];

  /* ==========================================================
     ХРАНИТЕЛИ — по прозвищам
     ========================================================== */
  var BOSSES = {
    boss1: {
      id: 7, name: 'Кудесник из Риги', real: 'Михаил Таль',
      years: 'Рига, 1960', glyph: '♞',
      quote: '«Затащите его в лес, где два плюс два равно пять»',
      why: 'Он жертвует первым и не извиняется. Проверим, кто кого затащит.'
    },
    boss2: {
      id: 10, name: 'Одинокий гений', real: 'Роберт Фишер',
      years: 'Рейкьявик, 1972', glyph: '♛',
      quote: '«Я не верю в психологию. Я верю в сильные ходы»',
      why: 'Он не прощает неточности и не соглашается на ничью. Только точность.'
    },
    boss3: {
      id: 18, name: 'Шахматный Моцарт', real: 'Магнус Карлсен',
      years: 'Дубай, 2021', glyph: '♚',
      quote: '«Я выжму воду даже из сухого камня»',
      why: 'Он выигрывает позиции, где выигрывать нечего. Терпение против терпения.'
    }
  };

  /* ==========================================================
     ДОСКА — только через BoardKit (js/board.js)
     ========================================================== */
  function applyUci(fen, from, to) {
    try {
      if (window.BoardKit && window.BoardKit.chess && window.BoardKit.chess.apply) {
        return window.BoardKit.chess.apply(fen, from, to);
      }
    } catch (e) {}
    return fen;
  }

  function mountBoard(host, fen, opts) {
    if (typeof window.BoardKit === 'undefined' || !window.BoardKit.create) {
      host.innerHTML = '<div class="tmq-feedback is-bad">Движок доски не загружен. ' +
        'Проверьте js/board.js — он подключается после chess.js и chessboard.js.</div>';
      return null;
    }

    opts = opts || {};

    /* Нет solution — доска не должна двигать фигуры: подсовываем
       заведомо неверный ход, BoardKit откатит попытку. */
    var solution = opts.solution || { from: '--', to: '--' };

    /* Доска повёрнута к тому, чей ход: чёрные — снизу. Если сторону
       задали явно (опция orientation), она важнее. */
    var turn = String(fen).split(' ')[1] === 'b' ? 'black' : 'white';
    var orientation = opts.orientation || turn;

    return window.BoardKit.create(host, fen, {
      orientation: orientation,
      solution: solution,
      onResult: opts.onResult
    });
  }

  /* ==========================================================
     ЗВУК: ветер метели и короткие сигналы на Web Audio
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

      click: function () { if (enabled) tone(430, 0.09, 0.05, 'sine', 0); },
      move: function () { if (enabled) tone(620, 0.06, 0.035, 'sine', 0); },

      right: function () {
        if (!enabled) return;
        tone(880, 0.14, 0.07, 'triangle', 0);
        tone(1320, 0.22, 0.05, 'triangle', 0.08);
      },

      wrong: function () { if (enabled) tone(190, 0.28, 0.09, 'sawtooth', 0, 90); },

      /* Хруст льда: короткий высокий шорох */
      ice: function () {
        if (!enabled) return;
        tone(2400, 0.07, 0.03, 'triangle', 0);
        tone(1800, 0.1, 0.025, 'triangle', 0.04);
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
     МЕТЕЛЬ — только на приветствии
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

        var haze = ctx.createLinearGradient(0, 0, st.w * 0.35, st.h);
        haze.addColorStop(0, 'rgba(196, 232, 255, ' + (0.10 * I).toFixed(3) + ')');
        haze.addColorStop(0.45, 'rgba(160, 208, 240, ' + (0.045 * I).toFixed(3) + ')');
        haze.addColorStop(1, 'rgba(232, 246, 255, ' + (0.11 * I).toFixed(3) + ')');
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, st.w, st.h);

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

        var drift = Math.min(1, st.life / 2.2) * I;
        var bank = ctx.createLinearGradient(0, st.h * 0.78, 0, st.h);
        bank.addColorStop(0, 'rgba(226, 244, 255, 0)');
        bank.addColorStop(0.65, 'rgba(226, 244, 255, ' + (0.08 * drift).toFixed(3) + ')');
        bank.addColorStop(1, 'rgba(236, 249, 255, ' + (0.26 * drift).toFixed(3) + ')');
        ctx.fillStyle = bank;
        ctx.fillRect(0, st.h * 0.78, st.w, st.h * 0.22);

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
    blizzardOn: false,
    lastFocus: null,
    timers: [],

    cold: 0,
    coldStage: 0,
    frostTick: 0,
    sacIdx: 0,

    gambitIdx: 0,

    cradleFen: '',
    cradleStep: 0,

    huntCodes: [],
    huntCode: '',
    huntWatch: 0,
    huntWaitTimer: 0,

    busy: false,
    inBattle: false,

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
     DOM — тот же каркас, что у «Машины времени»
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

    var overlay = document.createElement('div');
    overlay.className = 'tmq-overlay';
    overlay.id = 'bg-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="tmq-card" role="dialog" aria-modal="true" aria-label="Байкальский гамбит">' +
        '<header class="tmq-head">' +
          '<div class="tmq-head-main">' +
            '<div class="tmq-era">' +
              '<span id="bg-era-city">—</span>' +
              '<span class="tmq-era-sep">·</span>' +
              '<span class="tmq-era-year" id="bg-era-year">—</span>' +
            '</div>' +
            '<div class="tmq-head-sub" id="bg-head-sub">—</div>' +
          '</div>' +
          '<div class="tmq-head-side">' +
            '<div class="tmq-lives" id="bg-lives"></div>' +
            '<button class="tmq-close" type="button" id="bg-close" aria-label="Закрыть квест">✕</button>' +
          '</div>' +
        '</header>' +
        '<div class="tmq-beat" id="bg-beat" aria-live="polite"></div>' +
        '<div class="tmq-body" id="bg-body"></div>' +
        '<div class="tmq-foot" id="bg-foot" hidden></div>' +
      '</div>';

    document.body.appendChild(overlay);
    document.body.appendChild(layer);

    dom = {
      layer: layer,
      canvas: layer.querySelector('#bgs-blizzard-canvas'),
      flash: layer.querySelector('#bgs-flash'),
      overlay: overlay,
      card: overlay.querySelector('.tmq-card'),
      body: overlay.querySelector('#bg-body'),
      beat: overlay.querySelector('#bg-beat'),
      lives: overlay.querySelector('#bg-lives'),
      city: overlay.querySelector('#bg-era-city'),
      year: overlay.querySelector('#bg-era-year'),
      headSub: overlay.querySelector('#bg-head-sub'),
      foot: overlay.querySelector('#bg-foot'),
      closeBtn: overlay.querySelector('#bg-close'),
      burstTimer: 0
    };

    blizzard = createBlizzard(dom.canvas);

    dom.closeBtn.addEventListener('click', close);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.opened) close();
    });

    return dom;
  }

  function isOpen() {
    return !!dom && dom.overlay.classList.contains('tmq-open');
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

  /* Метель уходит: после «Начать приключение» или при закрытии */
  function dismissBlizzard(quick) {
    if (!dom || !blizzard) return;
    state.blizzardOn = false;

    burst(0.5);
    blizzard.setIntensity(0.75);

    setTimeout(function () {
      blizzard.stop();
      Storm.blizzardStop();
      dom.layer.classList.remove('is-on');
      dom.layer.setAttribute('aria-hidden', 'true');
    }, quick ? 320 : 480);
  }

  /* ==========================================================
     ШАПКА, РЕПЛИКА, ТЕЛО, ПОДВАЛ
     ========================================================== */
  function renderHead() {
    if (!dom) return;

    dom.city.textContent = CONFIG.eventCity;
    dom.year.textContent = CONFIG.eventYear;

    var q = state.hero || {};
    dom.headSub.textContent = (q.name || 'Чемпион');

    var out = '';
    for (var i = 1; i <= CONFIG.maxLives; i++) {
      out += '<i class="tmq-life' + (i <= state.lives ? '' : ' is-off') + '"></i>';
    }
    dom.lives.innerHTML = out + '<b class="tmq-lives-num">' + state.lives + '/' + CONFIG.maxLives + '</b>';
  }

  function renderLives(shake) {
    renderHead();
    if (shake && dom.lives) {
      dom.lives.classList.remove('is-broken');
      void dom.lives.offsetWidth;
      dom.lives.classList.add('is-broken');
      dom.body.classList.remove('is-shaking');
      void dom.body.offsetWidth;
      dom.body.classList.add('is-shaking');
    }
  }

  function say(text) {
    if (!dom || !dom.beat || !text) return;
    dom.beat.textContent = text;
    dom.beat.classList.remove('is-in');
    void dom.beat.offsetWidth;
    dom.beat.classList.add('is-in');
  }

  function setBody(html) {
    stopFrost();
    if (state.board && state.board.destroy) {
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

  function avatarHtml(hero, cls) {
    var src = hero && hero.avatar;
    var name = esc((hero && hero.name) || 'Чемпион');
    var glyph = (hero && hero.glyph) || '♚';
    var inner = src
      ? '<img src="' + esc(src) + '" alt="Портрет: ' + name + '" loading="lazy">'
      : '<span class="bg-ava-glyph" aria-hidden="true">' + glyph + '</span>';
    return '<span class="tmq-ava ' + (cls || '') + '">' + inner + '</span>';
  }

  /* ==========================================================
     ЖИЗНИ
     ========================================================== */
  function loseLife(reason) {
    state.lives = Math.max(0, state.lives - 1);
    save();
    Storm.wrong();
    renderLives(true);

    if (state.lives <= 0) {
      after(650, function () { renderGameOver(reason); });
      return false;
    }
    return true;
  }

  /* ==========================================================
     ЭКРАН 0 — ПРИВЕТСТВИЕ
     ========================================================== */
  function renderGreet() {
    state.screen = 'greet';
    var hero = state.hero || {};

    setBody(
      '<div class="tmq-welcome">' +
        '<h2 class="tmq-welcome-title">Добро пожаловать<br>на турнир «Байкальский гамбит»</h2>' +
        '<div class="tmq-plate">' +
          '<span class="tmq-plate-ava">' + avatarHtml(hero, 'is-plate') + '</span>' +
          '<span class="tmq-plate-body">' +
            '<span class="tmq-plate-eyebrow">' + esc(CONFIG.eventCity + ' · ' + CONFIG.eventYear) + '</span>' +
            '<span class="tmq-plate-name">' + esc(hero.name || 'Чемпион') + '</span>' +
            '<span class="tmq-plate-rule" aria-hidden="true"></span>' +
            '<span class="tmq-plate-title">' + esc(hero.title || 'Чемпион мира по шахматам') + '</span>' +
          '</span>' +
        '</div>' +
        '<div class="tmq-story">' +
          '<p class="is-lead">Гамбит — это когда отдаёшь маленькое, чтобы победить вместе.</p>' +
          '<p>Отдал фигуру — выиграл партию. Отдал немного — помог другому. ' +
            'Так устроен наш турнир: сначала отдаёшь, потом получаешь.</p>' +
          '<p>Я прошёл его и застрял. Три хранителя не пустили меня дальше: ' +
            'один проверяет, умеешь ли ты жертвовать, второй — знаешь ли ты имена, ' +
            'третий — умеешь ли ждать.</p>' +
          '<p>Между ними ты пройдёшь партию, на которой учились чемпионы, ' +
            'и соберёшь три победы над живыми соперниками. А в конце встретишь себя. ' +
            'Ошибаться можно: жизней пять.</p>' +
        '</div>' +
        '<div class="tmq-stakes">' +
          '<span><b>' + STAGES.length + '</b> этапов</span>' +
          '<span><b>' + CONFIG.maxLives + '</b> жизней</span>' +
          '<span><b>1</b> двойник</span>' +
        '</div>' +
        '<button class="tmq-cta" type="button" data-act="start">' +
          (state.resume ? 'Продолжить путь' : 'Начать приключение') +
        '</button>' +
        (state.resume
          ? '<div class="tmq-linkrow">' +
              '<button class="tmq-link" type="button" data-act="restart">Начать заново</button>' +
            '</div>'
          : '') +
      '</div>'
    );

    say('Карточка ожила. Я расскажу, где ты споткнёшься.');
  }

  /* ==========================================================
     БРИФИНГ ЭТАПА
     ========================================================== */
  function renderIntro(i) {
    state.screen = 'intro';
    state.stage = i;
    save();

    var s = STAGES[i];
    if (!s) { renderVictory(); return; }

    var rows = (s.brief || []).map(function (row) {
      return '<div class="tmq-brief-row">' +
        '<span class="tmq-brief-key">' + esc(row[0]) + '</span>' +
        '<span class="tmq-brief-val">' + esc(row[1]) + '</span>' +
      '</div>';
    }).join('');

    setBody(
      '<div class="tmq-title">' + esc(s.title) + '</div>' +
      '<div class="tmq-sub">' + esc(s.sub) + '</div>' +
      '<div class="tmq-copy">' +
        '<p class="is-lead">' + esc(s.why) + '</p>' +
      '</div>' +
      '<div class="tmq-brief">' + rows + '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="enter">Начать этап</button>');
  }

  var DONE_TITLES = [
    'Первый урок пройден',
    'Хранитель огня повержен',
    'Десять гамбитов',
    'Хранитель точности повержен',
    'Колыбель пройдена',
    'Хранитель времени повержен',
    'Три охоты закрыты',
    'Ты победил себя'
  ];

  var DONE_TEXTS = [
    'Ты отдал фигуру — и выиграл. Так работает гамбит: отдаёшь малое, получаешь большое.',
    'Кудесник из Риги жертвует лучше всех — и ты его выстоял. Значит, жертва тебе больше не страшна.',
    'Теперь ты знаешь их по именам: от королевского до Alien. Гамбит — это не одна идея, а целая семья.',
    'Одинокий гений не прощает неточностей. Ты не дал ему ни одной.',
    'Ты прошёл партию, на которой учились чемпионы: отдал ферзя — и поставил мат.',
    'Шахматный Моцарт ждёт дольше всех — и ты дождался. Три хранителя позади.',
    'Три разных соперника, три победы. Дальше — только ты.',
    'Ты победил себя. Осталось назвать слово судьи.'
  ];

  /* Связки: после каждого этапа наставник объясняет, что дальше
     и зачем. Одно предложение — но оно держит нить. */
  var STAGE_LINKS = [
    'Ты отдал фигуру — и выиграл. Теперь тебя проверит Хранитель огня.',
    'Кудесник из Риги жертвует лучше всех — и ты выстоял. Дальше — имена: гамбитов десятки, и у каждого своё.',
    'Теперь ты знаешь их по именам. Хранитель точности проверит, не забыл ли.',
    'Одинокий гений не прощает неточностей, а ты не дал ему ни одной. Дальше — партия, на которой учились чемпионы.',
    'Ты увидел, как работает жертва в настоящей партии. Теперь Хранитель времени — он ждёт дольше всех.',
    'Три хранителя позади. Но дальше просто не пройти: три живых соперника ждут своей очереди.',
    'Три охоты закрыты. Остался последний бой — с собой.',
    'Всё. Дальше — только ты.'
  ];

  function renderStageDone(i) {
    state.screen = 'done';
    Storm.fanfare();

    var link = STAGE_LINKS[i] || '';

    setBody(
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Этап ' + STAGES[i].num + ' из VIII</div>' +
        '<h2 class="tmq-title">' + esc(DONE_TITLES[i] || 'Этап пройден') + '</h2>' +
        '<p class="tmq-done-text">' + esc(DONE_TEXTS[i] || '') + '</p>' +
        (link
          ? '<blockquote class="tmq-concede">' + esc(link) + '<cite>Наставник</cite></blockquote>'
          : '') +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="next">' +
      (i === STAGES.length - 1 ? 'Завершить квест' : 'Дальше') + '</button>');
  }

  /* ==========================================================
     ЭТАП I — ЖЕРТВЫ: ИНЕЙ
     Доска медленно покрывается льдом: снаружи к центру.
     Верная жертва выжигает проталину, неверный ход добавляет
     льда. Замёрзла доска целиком — потеря жизни.
     ========================================================== */
  function stopFrost() {
    if (state.frostTick) {
      clearInterval(state.frostTick);
      state.frostTick = 0;
    }
  }

  function coldMarkup() {
    return '<div class="bg-cold">' +
      '<span class="bg-cold-label">Мороз</span>' +
      '<span class="bg-cold-track"><i id="bg-cold-fill"></i></span>' +
      '<span class="bg-cold-num" id="bg-cold-num">0°</span>' +
    '</div>';
  }

  /* Кристаллы внутри инея: появляются тем ярче, чем ближе ледок */
  function frostCrystals() {
    var out = '';
    for (var i = 0; i < 16; i++) {
      out += '<span class="bg-ice-crystal" style="left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'top:' + (Math.random() * 100).toFixed(1) + '%;' +
        'font-size:' + (8 + Math.round(Math.random() * 10)) + 'px;' +
        'animation-delay:' + (Math.random() * 4).toFixed(2) + 's">' +
        (i % 3 ? '❄' : '❅') + '</span>';
    }
    return out;
  }

  function flashFrost() {
    if (!dom) return;
    var host = dom.body.querySelector('#bg-board-wrap');
    if (!host) return;
    host.classList.remove('is-frost-hit');
    void host.offsetWidth;
    host.classList.add('is-frost-hit');
    setTimeout(function () { host.classList.remove('is-frost-hit'); }, 520);
  }

  function flashThaw() {
    if (!dom) return;
    var host = dom.body.querySelector('#bg-board-wrap');
    if (!host) return;
    host.classList.remove('is-thaw');
    void host.offsetWidth;
    host.classList.add('is-thaw');
    setTimeout(function () { host.classList.remove('is-thaw'); }, 900);
  }

  function paintCold() {
    if (!dom) return;

    var fill = dom.body.querySelector('#bg-cold-fill');
    var num = dom.body.querySelector('#bg-cold-num');
    var frost = dom.body.querySelector('#bg-frost');
    var host = dom.body.querySelector('#bg-board-wrap');
    var bar = dom.body.querySelector('.bg-cold');

    var c = Math.max(0, Math.min(CONFIG.frostMax, state.cold));
    var hole = 100 - c;

    if (fill) {
      fill.style.width = pct(c, CONFIG.frostMax) + '%';
      fill.style.background = c > 70 ? '#e0655f' : (c > 40 ? '#a9dff5' : '#7de3ff');
    }

    if (num) num.textContent = '−' + Math.round(c * CONFIG.frostDegrees) + '°';
    if (bar) bar.classList.toggle('is-cold', c > 70);

    if (frost) {
      frost.style.setProperty('--hole', hole.toFixed(1));
      frost.style.setProperty('--cold', (c / 100).toFixed(2));
      frost.classList.toggle('is-low', c > 70);
    }

    if (host) host.classList.toggle('is-freezing', c > 70);
    if (dom.card) dom.card.classList.toggle('is-frosted', c > 65);

    /* Хруст льда на порогах: −8°, −16°, −24°… */
    var stage = Math.floor(c / 20);
    if (stage > state.coldStage) Storm.ice();
    state.coldStage = stage;
  }

  function startFrost() {
    stopFrost();
    paintCold();

    var last = Date.now();

    state.frostTick = setInterval(function () {
      if (!isOpen() || !dom.body.querySelector('#bg-frost')) { stopFrost(); return; }

      var now = Date.now();
      var dt = Math.min(0.4, (now - last) / 1000);
      last = now;

      state.cold += CONFIG.frostRate * dt;

      if (state.cold >= CONFIG.frostMax) {
        state.cold = CONFIG.frostMax;
        paintCold();
        stopFrost();
        Storm.ice();
        say('Доска замёрзла. Шторм не прощает пауз.');
        var alive = loseLife('Иней сковал доску в тактическом штурме');
        if (alive) {
          state.cold = CONFIG.frostRestart;
          state.coldStage = 0;
          after(560, function () { renderStorm(); });
        }
        return;
      }

      paintCold();
    }, 100);
  }

  function renderStorm() {
    state.screen = 'storm';
    var task = SACRIFICES[state.sacIdx];
    if (!task) { finishStage('storm'); return; }

    var total = SACRIFICES.length;
    if (!state.cold) state.cold = 0;

    setBody(
      chapterFor('storm', (state.sacIdx + 1) + ' / ' + total) +
      coldMarkup() +
      '<div class="tmq-question">' + esc(task.task) + '</div>' +
      '<div class="tmq-sides">' + (String(task.fen).split(' ')[1] === 'b' ? 'Ход чёрных' : 'Ход белых') +
        ' · верная жертва выжигает иней · нажмите фигуру, затем поле</div>' +
      '<div class="tmq-board-host bg-frost-host" id="bg-board-wrap">' +
        '<div class="tmq-board-mount" id="bg-board"></div>' +
        '<div class="bg-frost" id="bg-frost" aria-hidden="true">' + frostCrystals() + '</div>' +
      '</div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');

    state.board = mountBoard(host, task.fen, {
      solution: { from: task.from, to: task.to },
      onResult: function (ok) {
        if (!ok) {
          state.cold = Math.min(CONFIG.frostMax, state.cold + CONFIG.frostWrong);
          paintCold();
          flashFrost();
          Storm.ice();
          say('Не та жертва. И иней подобрался ближе.');
          loseLife('Неверный ход в задаче на жертву');
          return;
        }

        stopFrost();
        Storm.right();
        state.sacIdx++;
        state.cold = Math.max(0, state.cold - CONFIG.frostGain);
        paintCold();
        flashThaw();

        var fb = dom.body.querySelector('#bg-fb');
        if (fb) {
          fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Проталина.</b> ' +
            esc(task.why) + '</div>';
        }

        setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="next-task">' +
          (state.sacIdx < total ? 'Дальше' : 'К следующему этапу') + '</button>');
      }
    });

    startFrost();
  }

  /* ==========================================================
     ПОИСК ЭТАПА ПО КЛЮЧУ
     ========================================================== */
  function stageIndex(key) {
    for (var i = 0; i < STAGES.length; i++) {
      if (STAGES[i].key === key) return i;
    }
    return -1;
  }

  function stageByKey(key) {
    var i = stageIndex(key);
    return i >= 0 ? STAGES[i] : null;
  }

  function chapterFor(key, note) {
    var s = stageByKey(key);
    return '<div class="tmq-chapter">' +
      '<span class="tmq-chapter-num">' + esc(s ? s.num : '') + '</span>' +
      '<span class="tmq-chapter-title">' + esc(s ? s.title : '') + '</span>' +
      '<span class="tmq-chapter-note">' + esc(note || '') + '</span>' +
    '</div>';
  }

  /* ==========================================================
     ЭТАП III — ГАМБИТЫ
     ========================================================== */
  function gambitButtons(item) {
    return item.options.map(function (o, i) {
      return '<button class="tmq-opt" type="button" data-gambit="' + i + '">' +
        '<span class="tmq-opt-mark">' + String.fromCharCode(1040 + i) + '</span>' +
        '<span class="tmq-opt-text">' + esc(o.text) + '</span>' +
      '</button>';
    }).join('');
  }

  function renderGambits() {
    state.screen = 'gambits';

    var item = GAMBITS[state.gambitIdx || 0];
    if (!item) { finishStage('gambits'); return; }

    setBody(
      chapterFor('gambits', (state.gambitIdx + 1) + ' / ' + GAMBITS.length) +
      '<div class="tmq-question">' + esc(item.q) + '</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div class="tmq-options" id="bg-gambit">' + gambitButtons(item) + '</div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');
    state.board = mountBoard(host, item.fen, {});
  }

  function handleGambitAnswer(btn) {
    var item = GAMBITS[state.gambitIdx || 0];
    if (!item) return;

    var i = Number(btn.getAttribute('data-gambit'));
    var opt = item.options[i];
    if (!opt) return;

    var box = dom.body.querySelector('#bg-gambit');
    var fb = dom.body.querySelector('#bg-fb');

    if (opt.correct) {
      Storm.right();
      if (box) {
        Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = true; });
      }
      btn.classList.add('is-correct');

      if (fb) {
        fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Верно.</b> ' + esc(opt.comment) + '</div>';
      }

      state.gambitIdx = (state.gambitIdx || 0) + 1;

      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="gambit-next">' +
        (state.gambitIdx < GAMBITS.length ? 'Следующий гамбит' : 'К хранителю') + '</button>');
      return;
    }

    Storm.wrong();
    btn.classList.add('is-wrong');
    btn.disabled = true;
    say(opt.comment || 'Неверно.');
    loseLife('Неверное название гамбита');
  }

  /* ==========================================================
     ЭТАП V — КОЛЫБЕЛЬ
     Партия идёт по кнопке, на развилках — вопрос.
     Доска всегда от белых.
     ========================================================== */
  function cradleButtons(step) {
    return step.options.map(function (o, i) {
      return '<button class="tmq-opt" type="button" data-cradle="' + i + '">' +
        '<span class="tmq-opt-mark">' + String.fromCharCode(1040 + i) + '</span>' +
        '<span class="tmq-opt-text">' + esc(o.text) + '</span>' +
      '</button>';
    }).join('');
  }

  function renderCradle() {
    state.screen = 'cradle';

    if (!state.cradleFen) state.cradleFen = CRADLE_GAME.fen;

    var step = CRADLE_GAME.steps[state.cradleStep];
    if (!step) { finishStage('cradle'); return; }

    var total = CRADLE_GAME.steps.length;
    var isQuiz = step.type === 'quiz';

    setBody(
      chapterFor('cradle', (state.cradleStep + 1) + ' / ' + total) +
      '<div class="tmq-stage-head">' +
        '<span class="tmq-badge">' + esc(CRADLE_GAME.title) + '</span>' +
        '<span class="tmq-sides">' + esc(CRADLE_GAME.place) + '</span>' +
      '</div>' +
      '<div class="tmq-question">' + esc(isQuiz ? step.q : step.note) + '</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      (isQuiz
        ? '<div class="tmq-options" id="bg-cradle">' + cradleButtons(step) + '</div>'
        : '') +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');

    /* В «Колыбели» доска всегда от белых: игрок смотрит партию
       глазами того, кто её выиграл. */
    state.board = mountBoard(host, state.cradleFen, { orientation: 'white' });

    if (!isQuiz) {
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="cradle-next">Вперёд</button>');
    }
  }

  function handleCradleAnswer(btn) {
    var step = CRADLE_GAME.steps[state.cradleStep];
    if (!step || step.type !== 'quiz') return;

    var i = Number(btn.getAttribute('data-cradle'));
    var opt = step.options[i];
    if (!opt) return;

    var box = dom.body.querySelector('#bg-cradle');
    var fb = dom.body.querySelector('#bg-fb');

    if (!opt.correct) {
      Storm.wrong();
      btn.classList.add('is-wrong');
      btn.disabled = true;
      say(opt.comment || 'Неверно.');
      loseLife('Неверный ход в партии Легаля');
      return;
    }

    Storm.right();

    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = true; });
    }
    btn.classList.add('is-correct');

    if (opt.move) {
      state.cradleFen = applyUci(state.cradleFen, opt.move.from, opt.move.to);
      if (state.board && state.board.setFen) {
        try { state.board.setFen(state.cradleFen); } catch (e) {}
      }
    }

    if (fb) {
      fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Верно.</b> ' + esc(opt.comment) + '</div>';
    }

    state.cradleStep++;

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="cradle-next">' +
      (state.cradleStep < CRADLE_GAME.steps.length ? 'Дальше' : 'К хранителю') + '</button>');
  }

  function cradleNext() {
    var step = CRADLE_GAME.steps[state.cradleStep];

    /* Автоход: фигуры идут сами, шаг сдвигается */
    if (step && step.type === 'auto') {
      state.cradleFen = applyUci(state.cradleFen, step.from, step.to);
      state.cradleStep++;
      Storm.move();
    }

    renderCradle();
  }

  /* ==========================================================
     ХРАНИТЕЛИ: три боя через NetDuel
     ========================================================== */
  function renderBossStage(key) {
    state.screen = 'boss-stage';

    var duel = BOSSES[key];
    if (!duel) { finishStage(key); return; }

    setBody(
      chapterFor(key, 'хранитель') +
      '<div class="tmq-opp-card">' +
        '<div class="tmq-opp-head">' +
          avatarHtml({ name: duel.name, glyph: duel.glyph }, 'is-opp') +
          '<div class="tmq-opp-meta">' +
            '<div class="tmq-opp-role">Хранитель</div>' +
            '<div class="tmq-opp-name">' + esc(duel.name) + '</div>' +
            '<div class="tmq-opp-title">' + esc(duel.years + ' · ' + duel.real) + '</div>' +
          '</div>' +
        '</div>' +
        '<blockquote class="tmq-opp-quote">' + esc(duel.quote) + '</blockquote>' +
        '<p class="tmq-opp-story">' + esc(duel.why) + '</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="boss-fight" ' +
      'data-key="' + esc(key) + '">Выйти на арену</button>');
  }

  function beginBossFight(key) {
    if (state.busy || state.inBattle) return;

    var duel = BOSSES[key];
    if (!duel) return;

    if (!netDuelReady()) { arenaUnavailable(key); return; }

    state.busy = true;
    state.inBattle = true;

    hideQuestForBattle();
    resetNetDuelState();

    var started = false;
    try {
      started = window.NetDuel.startQuestDuel({
        playerId: state.heroId,
        enemyId: duel.id,
        onEnd: function (outcome) {
          state.inBattle = false;
          state.busy = false;
          restoreQuestAfterBattle();
          handleBossResult(key, resolveOutcome(outcome));
        }
      });
    } catch (e) {
      started = false;
    }

    if (!started) {
      state.inBattle = false;
      state.busy = false;
      restoreQuestAfterBattle();
      arenaUnavailable(key);
    }
  }

  function handleBossResult(key, outcome) {
    var duel = BOSSES[key] || {};

    if (outcome === 'win') {
      Storm.fanfare();
      finishStage(key);
      return;
    }

    if (outcome === 'draw') {
      setBody(
        chapterFor(key, 'ничья') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Боевая ничья</div>' +
          '<h2 class="tmq-title">Никто не уступил</h2>' +
          '<p class="tmq-done-text">Ничья не идёт в зачёт, но и жизни не стоит. Хранитель остался тот же.</p>' +
        '</div>'
      );
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="boss-fight" ' +
        'data-key="' + esc(key) + '">Попробовать снова</button>');
      return;
    }

    var alive = loseLife('Поражение в бою: ' + (duel.name || 'хранитель'));
    if (!alive) return;

    setBody(
      chapterFor(key, 'поражение') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge is-bad">✕</div>' +
        '<div class="tmq-kicker">Бой не зачтён</div>' +
        '<h2 class="tmq-title">' + esc(duel.name || 'Хранитель') + ' оказался сильнее</h2>' +
        '<p class="tmq-done-text">Одна жизнь сгорела. Хранитель остался тот же — попробуйте ещё раз.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="boss-fight" ' +
      'data-key="' + esc(key) + '">Попробовать снова</button>');
  }

  /* ==========================================================
     ЭТАП VII — ОХОТНИК ЗА ГОЛОВАМИ
     Три победы над разными живыми игроками. Разные — значит
     разные столы: один и тот же код дважды не считается.
     ========================================================== */
  function huntSlots() {
    var out = '<div class="bg-collection">';

    for (var i = 0; i < CONFIG.huntWins; i++) {
      var filled = i < state.huntCodes.length;
      out += '<span class="bg-slot' + (filled ? ' is-filled' : '') + '">' +
        (filled ? '★' : '☆') + '</span>';
    }

    return out + '</div>';
  }

  function renderHuntIntro() {
    state.screen = 'hunt';

    var left = CONFIG.huntWins - state.huntCodes.length;

    setBody(
      chapterFor('hunt', 'собрано ' + state.huntCodes.length + ' / ' + CONFIG.huntWins) +
      '<div class="tmq-title">Охотник за головами</div>' +
      '<div class="tmq-sub">Три победы над разными игроками</div>' +
      huntSlots() +
      '<div class="tmq-copy">' +
        '<p class="is-lead">' + (left > 0
          ? 'Осталось ' + left + ' — и охота закрыта.'
          : 'Охота закрыта.') + '</p>' +
        '<p>Каждая победа — над новым человеком. Один и тот же стол дважды не считается: ' +
          'нужны три разных соперника.</p>' +
        '<p>Поражение стоит жизни, но собранные победы не отнимаются.</p>' +
      '</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Код стола</div>' +
        '<input class="tmq-input" type="text" id="bg-hunt-code" placeholder="4 цифры" ' +
          'inputmode="numeric" maxlength="4" autocomplete="off">' +
        '<div class="tmq-err" id="bg-hunt-err" hidden></div>' +
      '</div>' +
      '<div class="tmq-actions">' +
        '<button class="tmq-btn" type="button" data-act="hunt-create">Создать стол</button>' +
        '<button class="tmq-btn tmq-btn-ghost" type="button" data-act="hunt-join">Войти по коду</button>' +
      '</div>'
    );

    say(left > 0
      ? 'Нужны три победы над разными игроками. Осталось ' + left + '.'
      : 'Охота закрыта.');
  }

  function renderHuntWait(code) {
    state.screen = 'hunt-wait';

    setBody(
      chapterFor('hunt', 'ожидание') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Стол готов</div>' +
        '<h2 class="tmq-title">Код: ' + esc(code) + '</h2>' +
        huntSlots() +
        '<p class="tmq-done-text">Назовите код сопернику. Бой начнётся, как только он войдёт. ' +
          'Собрано: ' + state.huntCodes.length + ' из ' + CONFIG.huntWins + '.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-btn tmq-btn-ghost" type="button" data-act="hunt-cancel">Отменить вызов</button>');
  }

  function huntConnect(code) {
    if (!netDuelReady() || typeof window.NetDuel.connect !== 'function') {
      arenaUnavailable('hunt');
      return;
    }

    var ND = window.NetDuel;

    /* герой квеста важнее того, что лежит в currentHeroId */
    try {
      if (typeof ND.buildHeroFromId === 'function') {
        var h = ND.buildHeroFromId(state.heroId);
        if (h) ND.myHero = h;
      }
    } catch (e) {}

    state.huntCode = code;

    resetNetDuelState();

    /* Колбэк ставим ПОСЛЕ сброса: resetNetDuelState обнуляет questHook */
    ND.questHook = function (outcome) { onHuntEnd(outcome); };

    renderHuntWait(code);
    watchBattleStart();

    try {
      ND.connect(code);
    } catch (e) {
      arenaUnavailable('hunt');
      return;
    }

    /* если соперник так и не пришёл — вернём экран через две минуты */
    clearTimeout(state.huntWaitTimer);
    state.huntWaitTimer = setTimeout(function () {
      if (state.screen === 'hunt-wait') {
        stopWatch();
        try { if (ND.ws) { ND.ws.close(); ND.ws = null; } } catch (e) {}
        ND.questHook = null;
        renderHuntIntro();
        say('Соперник не пришёл. Попробуйте другой стол.');
      }
    }, 120000);
  }

  function onHuntEnd(outcome) {
    stopWatch();
    clearTimeout(state.huntWaitTimer);

    restoreQuestAfterBattle();

    /* Итог — из NetDuel, а не из аргумента: см. resolveOutcome() */
    outcome = resolveOutcome(outcome);

    var ND = window.NetDuel;
    if (ND) ND.questHook = null;

    if (outcome === 'win') {
      Storm.fanfare();

      if (state.huntCodes.indexOf(state.huntCode) >= 0) {
        setBody(
          chapterFor('hunt', 'повтор') +
          '<div class="tmq-done">' +
            '<div class="tmq-done-badge is-bad">✕</div>' +
            '<div class="tmq-kicker">Этот соперник уже в списке</div>' +
            '<h2 class="tmq-title">Нужен новый</h2>' +
            huntSlots() +
            '<p class="tmq-done-text">Победа есть, но этот стол уже засчитан. ' +
              'Охота идёт за новыми именами: соберите стол с другим игроком.</p>' +
          '</div>'
        );
        setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="hunt-next">К другому сопернику</button>');
        return;
      }

      state.huntCodes.push(state.huntCode);
      save();

      if (state.huntCodes.length >= CONFIG.huntWins) {
        finishStage('hunt');
        return;
      }

      setBody(
        chapterFor('hunt', 'победа') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Собрано: ' + state.huntCodes.length + ' / ' + CONFIG.huntWins + '</div>' +
          '<h2 class="tmq-title">Голова в коллекции</h2>' +
          huntSlots() +
          '<p class="tmq-done-text">Победа идёт в зачёт. Осталось ещё ' +
            (CONFIG.huntWins - state.huntCodes.length) + ' — и охота закрыта.</p>' +
        '</div>'
      );

      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="hunt-next">Следующий соперник</button>');
      return;
    }

    if (outcome === 'draw') {
      setBody(
        chapterFor('hunt', 'ничья') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Боевая ничья</div>' +
          '<h2 class="tmq-title">Никто не уступил</h2>' +
          huntSlots() +
          '<p class="tmq-done-text">Ничья не идёт в зачёт, но и жизни не стоит. ' +
            'Собранное остаётся: ' + state.huntCodes.length + ' из ' + CONFIG.huntWins + '.</p>' +
        '</div>'
      );
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="hunt-next">Попробовать снова</button>');
      return;
    }

    var alive = loseLife('Поражение в бою за коллекцию');
    if (!alive) return;

    setBody(
      chapterFor('hunt', 'поражение') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge is-bad">✕</div>' +
        '<div class="tmq-kicker">Бой проигран</div>' +
        '<h2 class="tmq-title">Он оказался сильнее</h2>' +
        huntSlots() +
        '<p class="tmq-done-text">Одна жизнь сгорела, но коллекция цела: ' +
          state.huntCodes.length + ' из ' + CONFIG.huntWins + '. Попробуйте другого соперника.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="hunt-next">Попробовать снова</button>');
  }

  /* ==========================================================
     АРЕНА: NetDuel (js/net-duel.js)
     Своих боёв здесь нет — только вызовы NetDuel.
     ========================================================== */
  function netDuelReady() {
    return typeof window.NetDuel !== 'undefined' && window.NetDuel &&
      typeof window.NetDuel.startQuestDuel === 'function';
  }

  /* Итог боя берём у NetDuel, а не из аргумента колбэка. */
  function resolveOutcome(fallback) {
    var ND = window.NetDuel;
    var raw = null;

    if (ND) {
      if (ND.lastOutcome === 'win' || ND.lastOutcome === 'lose' || ND.lastOutcome === 'draw') {
        raw = ND.lastOutcome;
      }

      if (!raw && typeof ND.myHp === 'number' && typeof ND.enemyHp === 'number') {
        if (ND.myHp <= 0 && ND.enemyHp <= 0) raw = 'draw';
        else if (ND.enemyHp <= 0) raw = 'win';
        else if (ND.myHp <= 0) raw = 'lose';
      }
    }

    if (!raw) raw = fallback;

    return (raw === 'win' || raw === 'draw') ? raw : 'lose';
  }

  /* Перед новым боем чистим прошлый итог, чтобы он не «протёк»
     в следующий колбэк. */
  function resetNetDuelState() {
    var ND = window.NetDuel;
    if (!ND) return;
    ND.lastOutcome = null;
    ND.questHook = null;
  }

  function hideQuestForBattle() {
    if (!dom) return;
    dom.overlay.classList.remove('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'true');
  }

  function restoreQuestAfterBattle() {
    if (!dom) return;
    dom.overlay.classList.add('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'false');
  }

  /* Бой стартует в своём оверлее (#net-battle-overlay) — как только
     он виден, прячем окно квеста, чтобы не перекрывать арену. */
  function watchBattleStart() {
    stopWatch();

    var tries = 0;
    state.huntWatch = setInterval(function () {
      tries++;
      var ov = document.getElementById('net-battle-overlay');
      var visible = ov && ov.style.display !== 'none';
      if (visible) {
        stopWatch();
        hideQuestForBattle();
        return;
      }
      if (tries > 600) stopWatch();
    }, 250);
  }

  function stopWatch() {
    if (state.huntWatch) {
      clearInterval(state.huntWatch);
      state.huntWatch = 0;
    }
  }

  function arenaUnavailable(key) {
    stopWatch();
    setBody(
      chapterFor(key || 'hunt', 'арена') +
      '<div class="tmq-feedback is-bad">Арена недоступна: не найден js/net-duel.js. ' +
        'Бои идут через него — подключите модуль перед baikal.js.</div>'
    );
    setFoot('<button class="tmq-btn tmq-btn-ghost" type="button" data-act="skip-stage">Пропустить этап</button>');
  }

  /* ==========================================================
     ЭТАП VIII — ДВОЙНИК
     ========================================================== */
  function renderBossIntro() {
    state.screen = 'boss-intro';

    setBody(
      chapterFor('boss', 'последний рубеж') +
      '<div class="tmq-boss-brief">' +
        '<div class="tmq-boss-brief-glow" aria-hidden="true"></div>' +
        '<h2 class="tmq-boss-brief-title">doppel-ganger</h2>' +
        '<p class="tmq-boss-brief-lead">Он — это ты. Только сильнее на сто пунктов.</p>' +
        '<p class="tmq-boss-brief-text">Он играет твои дебюты. Он знает, где ты медлишь, ' +
          'где торопишься и где жалеешь фигуру. Он не устаёт и не боится проиграть. ' +
          'Сыграй с ним партию на Lichess — и победи себя.</p>' +
        '<div class="tmq-boss-brief-quote">«Я уже видел, как ты играешь. Удиви меня»</div>' +
      '</div>' +
      '<a class="tmq-bot-link is-epic" href="' + esc(CONFIG.botUrl) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="tmq-bot-link-halo" aria-hidden="true"></span>' +
        '<span class="tmq-bot-link-body">' +
          '<span class="tmq-bot-link-kicker">Финальный поединок</span>' +
          '<span class="tmq-bot-link-title">Вызвать двойника</span>' +
          '<span class="tmq-bot-link-url">' + esc(String(CONFIG.botUrl).replace(/^https?:\/\//, '')) + '</span>' +
        '</span>' +
      '</a>' +
      '<div class="tmq-bot-note">Откроется в новой вкладке. Сыграйте партию — и возвращайтесь сюда.</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="boss">Я сыграл · к судье</button>');
  }

  /* ==========================================================
     ФИНАЛ: СЛОВО СУДЬИ И ПОБЕДА
     ========================================================== */
  function renderVictory() {
    state.screen = 'victory';
    state.stage = STAGES.length;
    save();
    Storm.fanfare();

    setBody(
      chapterFor('boss', 'финал') +
      '<div class="tmq-keeper">' +
        avatarHtml({ name: 'doppel-ganger', glyph: '♛' }, 'is-keeper') +
      '</div>' +
      '<div class="tmq-judge">' +
        '<span class="tmq-judge-label">После победы</span>' +
        '<p>Вернитесь к судье турнира и назовите имя, под которым вы сражались с двойником. ' +
          'Он сверит его со списком и вручит вам последний ключ — слово, которое знает только он.</p>' +
      '</div>' +
      '<div class="tmq-secret">' +
        '<label class="tmq-secret-label" for="bg-word">Слово двойника</label>' +
        '<div class="tmq-secret-row">' +
          '<input class="tmq-input tmq-secret-input" type="text" id="bg-word" ' +
            'placeholder="Спросите у судьи" autocomplete="off" autocapitalize="off" spellcheck="false">' +
          '<button class="tmq-cta tmq-secret-btn" type="button" data-act="confirm">Подтвердить победу</button>' +
        '</div>' +
        '<div class="tmq-err" id="bg-word-err" hidden>Слово не подошло. Спросите его у судьи турнира.</div>' +
      '</div>'
    );

    say('Двойник уже за доской. Он ждал.');
  }

  function renderTriumph() {
    state.screen = 'triumph';
    Storm.fanfare();

    var hero = state.hero || {};

    setBody(
      '<div class="tmq-triumph">' +
        '<div class="tmq-triumph-rays" aria-hidden="true"></div>' +
        '<div class="tmq-triumph-sparks" aria-hidden="true">' +
          '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>' +
        '</div>' +
        '<div class="tmq-triumph-crown" aria-hidden="true">❄</div>' +
        '<div class="tmq-kicker">Двойник повержен</div>' +
        '<h2 class="tmq-triumph-title">Ты победил себя</h2>' +
        '<p class="tmq-triumph-text">Ты отдал фигуру. Отдал время. Отдал право играть одному. ' +
          'И получил корону. Так работает гамбит: жертвуешь малым — и получаешь больше.</p>' +
        '<blockquote class="tmq-concede">«Три хранителя пропустили тебя. Три соперника не удержали. ' +
          'А себя ты обыграл сам — этого я не смог».<cite>Наставник</cite></blockquote>' +
        '<div class="tmq-triumph-seal">' +
          avatarHtml(hero, 'is-md') +
          '<div class="tmq-triumph-name">' + esc(hero.name || 'Чемпион') + '</div>' +
          '<div class="tmq-triumph-line">Восемь этапов · ' + state.lives + ' из ' + CONFIG.maxLives + ' жизней</div>' +
        '</div>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="close">К карточке</button>');
  }

  function renderGameOver(reason) {
    state.screen = 'gameover';
    Storm.wrong();

    setBody(
      '<div class="tmq-crown tmq-crown-red">ПУТЬ ПРЕРВАН</div>' +
      '<div class="tmq-title">Жизни закончились</div>' +
      '<div class="tmq-sub">0 из ' + CONFIG.maxLives + '</div>' +
      '<div class="tmq-go-reason"><b>Причина:</b> ' + esc(reason) + '</div>' +
      '<blockquote class="tmq-concede">«Я тоже застревал. Не на этом этапе — на своём. ' +
        'Начни заново: теперь ты знаешь, где споткнулся».<cite>Наставник</cite></blockquote>' +
      '<div class="tmq-go-note">В турнирном режиме пересдачу открывает судья мастер-кодом. Здесь можно начать заново.</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Мастер-код судьи</div>' +
        '<input class="tmq-input" type="password" id="bg-pin" placeholder="Код" autocomplete="off">' +
        '<div class="tmq-err" id="bg-pin-err" hidden>Неверный код.</div>' +
        '<button class="tmq-btn" type="button" data-act="judge">Судейский сброс</button>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="retry">Начать заново</button>');
  }

  /* ==========================================================
     ОБЩЕЕ: этапы, сохранение
     ========================================================== */
  function enterStage(i) {
    var s = STAGES[i];
    if (!s) { renderVictory(); return; }

    var key = s.key;

    if (key === 'storm') {
      state.cold = 0;
      state.coldStage = 0;
      renderStorm();
      return;
    }

    if (key === 'boss1' || key === 'boss2' || key === 'boss3') {
      renderBossStage(key);
      return;
    }

    if (key === 'gambits') {
      state.gambitIdx = 0;
      renderGambits();
      return;
    }

    if (key === 'cradle') {
      state.cradleFen = CRADLE_GAME.fen;
      state.cradleStep = 0;
      renderCradle();
      return;
    }

    if (key === 'hunt') {
      renderHuntIntro();
      return;
    }

    renderBossIntro();
  }

  function finishStage(key) {
    var idx = stageIndex(key);
    if (idx < 0) { renderVictory(); return; }

    stopFrost();
    stopWatch();

    state.stage = idx + 1;
    save();
    renderStageDone(idx);
  }

  function resetRun() {
    stopFrost();
    stopWatch();
    clearTimeout(state.huntWaitTimer);
    state.stage = 0;
    state.lives = CONFIG.maxLives;
    state.resume = false;
    state.cold = 0;
    state.sacIdx = 0;
    state.gambitIdx = 0;
    state.cradleFen = '';
    state.cradleStep = 0;
    state.huntCodes = [];
    state.huntCode = '';
    state.busy = false;
    state.inBattle = false;
  }

  function save() {
    store.set(CONFIG.storageKey, JSON.stringify({
      stage: state.stage,
      lives: state.lives,
      huntCodes: state.huntCodes
    }));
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
    /* Ответы «Гамбитов» */
    dom.overlay.addEventListener('click', function (e) {
      var g = e.target.closest ? e.target.closest('[data-gambit]') : null;
      if (!g || g.disabled) return;
      handleGambitAnswer(g);
    });

    /* Ответы «Колыбели» */
    dom.overlay.addEventListener('click', function (e) {
      var c = e.target.closest ? e.target.closest('[data-cradle]') : null;
      if (!c || c.disabled) return;
      handleCradleAnswer(c);
    });

    dom.overlay.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;

      var act = btn.getAttribute('data-act');

      if (act === 'start') {
        Storm.click();
        dismissBlizzard();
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
        dismissBlizzard(true);
        resetRun();
        save();
        renderIntro(0);
        return;
      }

      if (act === 'enter') {
        Storm.click();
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
        else finishStage('storm');
        return;
      }

      if (act === 'gambit-next') {
        Storm.click();
        if ((state.gambitIdx || 0) < GAMBITS.length) renderGambits();
        else finishStage('gambits');
        return;
      }

      if (act === 'cradle-next') {
        Storm.click();
        cradleNext();
        return;
      }

      if (act === 'boss-fight') {
        Storm.click();
        beginBossFight(btn.getAttribute('data-key'));
        return;
      }

      if (act === 'hunt-create') {
        Storm.click();
        var gen = String(1000 + Math.floor(Math.random() * 9000));
        huntConnect(gen);
        return;
      }

      if (act === 'hunt-join') {
        var codeInp = dom.body.querySelector('#bg-hunt-code');
        var c = codeInp ? codeInp.value.replace(/\D/g, '') : '';
        var cErr = dom.body.querySelector('#bg-hunt-err');

        if (c.length !== 4) {
          if (cErr) { cErr.hidden = false; cErr.textContent = 'Код стола — ровно четыре цифры.'; }
          Storm.wrong();
          if (codeInp) codeInp.focus();
          return;
        }

        Storm.click();
        huntConnect(c);
        return;
      }

      if (act === 'hunt-cancel') {
        Storm.click();
        stopWatch();
        clearTimeout(state.huntWaitTimer);
        try {
          if (window.NetDuel) {
            window.NetDuel.questHook = null;
            if (window.NetDuel.ws) { window.NetDuel.ws.close(); window.NetDuel.ws = null; }
          }
        } catch (e) {}
        renderHuntIntro();
        return;
      }

      if (act === 'hunt-next') {
        Storm.click();
        renderHuntIntro();
        return;
      }

      if (act === 'skip-stage') {
        /* Арена недоступна — закрываем текущий этап по ключу. */
        Storm.click();
        var cur = STAGES[state.stage];
        finishStage(cur ? cur.key : 'hunt');
        return;
      }

      if (act === 'boss') {
        Storm.click();
        renderVictory();
        return;
      }

      if (act === 'judge') {
        var pin = dom.body.querySelector('#bg-pin');
        var pinErr = dom.body.querySelector('#bg-pin-err');
        if (!pin || pin.value.trim() !== CONFIG.judgeCode) {
          if (pinErr) pinErr.hidden = false;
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
        var word = dom.body.querySelector('#bg-word');
        var werr = dom.body.querySelector('#bg-word-err');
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
    state.blizzardOn = true;
    state.lastFocus = document.activeElement;

    Storm.init();
    Storm.blizzardStart();

    blizzard.start(reduced.matches ? 0.32 : 1);
    flashScreen();
    burst(1);
    after(260, flashScreen);

    dom.overlay.classList.add('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'false');
    dom.layer.classList.add('is-on');
    dom.layer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('tmq-running');

    renderGreet();

    after(1100, function () {
      if (state.blizzardOn) blizzard.setIntensity(reduced.matches ? 0.24 : 0.82);
    });
    after(2400, function () {
      if (state.blizzardOn) blizzard.setIntensity(reduced.matches ? 0.2 : 0.58);
    });
  }

  function close() {
    if (!state.opened || !dom) return;
    state.opened = false;
    state.blizzardOn = false;

    clearTimers();
    stopFrost();
    stopWatch();
    clearTimeout(state.huntWaitTimer);
    Storm.click();

    dom.overlay.classList.remove('tmq-open');
    dom.overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('tmq-running');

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
      state.stage = Math.min(saved.stage, STAGES.length);
      state.lives = saved.lives;
      if (saved.huntCodes && saved.huntCodes.length) {
        state.huntCodes = saved.huntCodes.slice(0, CONFIG.huntWins - 1);
      }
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

   Интерфейс — классы .tmq-* из css/time-machine.css и доска
   из css/board.css. Своё, с префиксом bg-/bgs-:
     .bgs-blizzard / .is-on / .is-burst / canvas / -frost / .bgs-flash
     .bg-cold / -label / -track / -num     — термометр «Жертв»
     .bg-frost-host / .bg-frost(.is-low)   — иней на доске
     .bg-collection / .bg-slot             — счётчик охоты
     .bg-ava-glyph                         — глиф вместо портрета
   Метель выше окна: .bgs-blizzard — 9996, .tmq-overlay — 1300.
   ========================================================== */