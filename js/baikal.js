/* ==========================================================
   БАЙКАЛЬСКИЙ ГАМБИТ — квест в одном файле.

   Интерфейс — те же классы, что у «Машины времени»: .tmq-overlay,
   .tmq-card, .tmq-head, .tmq-beat, .tmq-chapter, .tmq-opt,
   .tmq-feedback, .tmq-cta, .tmq-lives. Свои стили — только для
   метели, инея и таймера (префикс bg-/bgs-).

   Доска и движок — BoardKit (js/board.js).
   Дуэли — NetDuel (js/net-duel.js): свои бои здесь не рисуются.

   Этапы (порядок задан в STORY ниже):
     I.   Жертвы            — отдай фигуру, выиграй партию
     II.  Колыбель          — партия, на которой учились чемпионы
     III. Три дуэли         — Таль, Фишер, Карлсен (NetDuel)
     IV.  Товарищ           — три задания вместе с другом
     V.   Дуэль с товарищем — до трёх побед (NetDuel)
     VI.  Двойник           — doppel-ganger, победить себя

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

    /* Иней этапа «Шторм»: 0 — доска чистая, 100 — скована льдом */
    frostMax: 100,
    frostRate: 8,       /* единиц в секунду — доска замерзает за 12–13 секунд */
    frostGain: 22,      /* верная жертва выжигает проталину — но не до конца */
    frostWrong: 18,     /* неверный ход добавляет льда */
    frostRestart: 45,   /* сколько остаётся после потери жизни */
    frostDegrees: 0.4,  /* 100 единиц = −40° */

    coopSeconds: 30,
    pvpWins: 3,

    duelEnemies: [
      { id: 7, name: 'Михаил Таль', years: 'Рига, 1960', glyph: '♞',
        quote: '«Затащите его в лес, где два плюс два равно пять»',
        why: 'Он жертвует первым и не извиняется. Проверим, кто кого затащит.' },
      { id: 10, name: 'Роберт Фишер', years: 'Рейкьявик, 1972', glyph: '♛',
        quote: '«Я не верю в психологию. Я верю в сильные ходы»',
        why: 'Он не прощает неточности и не соглашается на ничью. Только точность.' },
      { id: 18, name: 'Магнус Карлсен', years: 'Дубай, 2021', glyph: '♚',
        quote: '«Я выжму воду даже из сухого камня»',
        why: 'Он выигрывает позиции, где выигрывать нечего. Терпение против терпения.' }
    ],

    bossHp: 60,
    bossHit: 12,
    bossSeconds: 20,

    judgeCode: '2027',
    winPhrase: 'байкальский гамбит',
    storageKey: 'bg_v6_progress',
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
  var STAGES = [
    {
      num: 'I', key: 'storm', title: 'Шторм', sub: 'Жертвы, пока иней не сковал доску', glyph: '❄',
      why: 'Гамбит — это когда отдают фигуру, чтобы получить большее. Шесть позиций, и доска замерзает за двенадцать секунд: иней наступает быстро, от края к центру. Верная жертва выжигает проталину, но не всю — оттает лишь часть. Неверный ход отнимает жизнь и подгоняет холод. Замёрзнет доска целиком — этап провален.',
      brief: [
        ['Что будет', 'Шесть позиций на жертву. Иней наступает сам и быстро: верный ход отгоняет его лишь частично, неверный — отнимает жизнь и добавляет льда.'],
        ['Как играть', 'Нажмите фигуру — подсветятся её ходы, затем поле. Не тяните: доска замерзает за двенадцать секунд, а каждая жертва оттаивает только на четверть.']
      ]
    },
    {
      num: 'II', key: 'fork', title: 'Развилка', sub: 'Партия с вопросами', glyph: '❖',
      why: 'Одна партия, сыгранная больше ста лет назад, — и до сих пор в учебниках. Она начинается с первого хода: нажимайте «Вперёд», фигуры пойдут сами. В ключевые моменты партия остановится и спросит, что делать дальше.',
      brief: [
        ['Что будет', 'Партия Легаль — Сен-Бри с нуля: ходы идут по кнопке, на развилках — вопрос или свой ход.'],
        ['Как играть', 'Выберите вариант плана — фигуры пойдут по нему. Или сделайте ход на доске, если партия просит.']
      ]
    },
    {
      num: 'III', key: 'coop', title: 'Товарищ', sub: 'Штурм вдвоём', glyph: '⚔',
      why: 'Одному штурмовать холодно, и в одиночку этот этап не пройти. Код комнаты делит шесть задач на две половины: твою и товарища. Каждое устройство решает свою половину и выдаёт печать — четыре цифры. В финале этапа нужна печать товарища, а не своя.',
      brief: [
        ['Что будет', 'Шесть матов в один ход делятся на две половины. Ты решаешь свою, товарищ — свою, на втором устройстве с тем же кодом комнаты.'],
        ['Как играть', 'Введите общий код, выберите роль, решите свои три задачи и введите печать товарища. Без второго устройства этап не закрыть.']
      ]
    },
    {
      num: 'IV', key: 'pvp', title: 'Вызов', sub: 'Дуэль с другим игроком', glyph: '⚡',
      why: 'Соперник эпохи — это портрет. Живой соперник — совсем другое дело. Создайте стол или войдите по коду, сыграйте бой на арене — и заберите победу. Нужно три победы, и каждая над новым именем.',
      brief: [
        ['Что будет', 'Сетевая дуэль с живым игроком на арене NetDuel: пятьдесят HP, атака, защита и коронный ход.'],
        ['Как играть', 'Создайте стол и назовите код сопернику — или войдите по его коду. Победа идёт в зачёт, поражение стоит жизни.']
      ]
    },
    {
      num: 'V', key: 'duels', title: 'Три дуэли', sub: 'Соперники эпохи', glyph: '♞',
      why: 'Три соперника. Три эпохи. Ни одного проходного. Механика арены: пятьдесят HP, атака, защита и коронный ход. Верное решение бьёт по сопернику, ошибка — по тебе.',
      brief: [
        ['Что будет', 'Поединки с Талем, Фишером и Карлсеном на арене NetDuel.'],
        ['Как играть', 'Выберите действие, решите тактическую задачу — и не отдавайте короля. Победа открывает следующий рубеж.']
      ]
    },
    {
      num: 'VI', key: 'boss', title: 'Двойник', sub: 'Финал', glyph: '♚',
      why: 'В конце пути ты встретишь себя. doppel-ganger знает твои ходы, потому что это твоя копия. Шесть задач, двадцать секунд на каждую — и победа над собой.',
      brief: [
        ['Что будет', 'Шесть задач против цифровой копии: шестьдесят HP, двадцать секунд на ход.'],
        ['Как играть', 'Найдите ход, который он не ждёт. Победа подтверждается словом судьи.']
      ]
    }
  ];

  /* ==========================================================
     СЮЖЕТ: порядок и тексты этапов

     Порядок приключения задан здесь, а не порядком объявления
     механик. Механики остались прежними, меняются номера,
     названия и тексты:

       I   Жертвы            — отдай фигуру, выиграй партию
       II  Колыбель          — партия, на которой учились чемпионы
       III Три дуэли         — три боя на арене
       IV  Товарищ           — три задания вместе с другом
       V   Дуэль с товарищем — до трёх побед
       VI  Двойник           — победи себя

     Сквозная мысль: гамбит — это когда отдаёшь малое, чтобы
     победить вместе. Так же устроен и благотворительный турнир:
     отдаёшь немного — помогаешь другому.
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
    fork: {
      num: 'II', title: 'Колыбель', sub: 'Партия, на которой учились все чемпионы', glyph: '❖',
      why: 'Давно жил человек, который отдавал фигуры лучше всех. Он отдавал ферзя так, будто это пешка, — и выигрывал партии, которые уже были проиграны. На его партии учились все чемпионы мира. Пройди её вместе с нами, ход за ходом.',
      brief: [
        ['Что будет', 'Одна старинная партия с самого начала. Жмите «Вперёд» — фигуры пойдут сами.'],
        ['Как играть', 'В важный момент партия остановится и спросит: что делать дальше? Выберите ответ или сделайте ход сами.']
      ]
    },
    duels: {
      num: 'III', title: 'Три дуэли', sub: 'Три боя на арене', glyph: '♞',
      why: 'Три сильных соперника проверят, чему ты научился. Таль, Фишер и Карлсен. Каждый бьёт по-своему. Побеждает тот, кто не боится отдавать.',
      brief: [
        ['Что будет', 'Три боя на арене. У каждого по пятьдесят HP.'],
        ['Как играть', 'Выберите действие и решите задачу. Верный ход бьёт по сопернику, ошибка — по тебе.']
      ]
    },
    coop: {
      num: 'IV', title: 'Товарищ', sub: 'Три задания вместе с другом', glyph: '⚔',
      why: 'Один ты не справишься. Позови друга. Три задания подряд, и в каждом нужны оба: память на двоих, мост через пропасть и цепочка ходов. В конце понадобится знак друга.',
      brief: [
        ['Что будет', 'Память на двоих: позиция гаснет через четыре секунды, у каждого свой вопрос. Мост: ошибка роняет пролёт, товарищ должен успеть закрепить. Цепочка: комбинация из трёх ходов по очереди.'],
        ['Как играть', 'Введите код комнаты и выберите роль. Передавайте телефон по очереди. В конце введите знак друга — свой не подойдёт.']
      ]
    },
    pvp: {
      num: 'V', title: 'Дуэль с товарищем', sub: 'Три победы над тем, кто помогал', glyph: '⚡',
      why: 'Вот и поворот. Друг, который только что помогал, теперь стоит напротив. Так устроен турнир: корона достаётся тому, кто остался один. Он не обидится — он знал правило.',
      brief: [
        ['Что будет', 'Дуэль с другом до трёх побед.'],
        ['Как играть', 'Создайте стол и назовите код другу — или войдите по его коду. Победа идёт в зачёт, поражение стоит жизни.']
      ]
    },
    boss: {
      num: 'VI', title: 'Двойник', sub: 'Победи себя', glyph: '♚',
      why: 'Последний бой — с самим собой. doppel-ganger — это ты: он играет твои дебюты и сильнее тебя на сто пунктов. Он знает, как ты думаешь. Сыграй иначе — и победишь.',
      brief: [
        ['Что будет', 'Шесть задач против твоей копии. Шестьдесят HP, двадцать секунд на ход.'],
        ['Как играть', 'Найдите ход, который он не ждёт. Победа подтверждается словом судьи.']
      ]
    }
  };

  var STAGE_ORDER = ['storm', 'fork', 'duels', 'coop', 'pvp', 'boss'];

  STAGES.forEach(function (s) {
    var patch = STORY[s.key];
    if (!patch) return;
    for (var k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) s[k] = patch[k];
    }
  });

  STAGES.sort(function (a, b) {
    return STAGE_ORDER.indexOf(a.key) - STAGE_ORDER.indexOf(b.key);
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
     ЭТАП II — ПАРТИЯ С НУЛЯ
     ========================================================== */
  /* Старинная партия. Имён и годов не называем: игрок должен
     пройти её сам, а не прочитать разбор в интернете.
     Смысл ровно тот же, что у турнира: чёрные отдают пешку —
     и получают за неё нечто большее. */
  var GAMES = [
    {
      title: 'Старинная партия',
      place: 'XIX век',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      steps: [
        { type: 'auto', from: 'e2', to: 'e4', note: '1. e4 — белые занимают центр.' },
        { type: 'auto', from: 'e7', to: 'e5', note: '1...e5 — чёрные отвечают тем же.' },
        { type: 'auto', from: 'f2', to: 'f4', note: '2. f4 — белые отдают пешку, чтобы забрать центр. Это гамбит.' },
        { type: 'auto', from: 'd7', to: 'd5', note: '2...d5! — чёрные не спасают свою пешку, а отдают ещё одну. Контргамбит.' },
        { type: 'auto', from: 'e4', to: 'd5', note: '3. exd5 — белые берут. Кажется, что материал выигран.' },
        { type: 'auto', from: 'e5', to: 'e4', note: '3...e4! — а пешка идёт вперёд, в лагерь белых. Отданная пешка оказалась сильнее взятой.' },
        {
          type: 'quiz',
          q: 'Чёрные отдали пешку, но их пешка на e4 стоит в самом центре и мешает белым развиваться. Что делают белые?',
          options: [
            {
              text: 'Кc3 — блокируют пешку конём',
              correct: true,
              move: { from: 'b1', to: 'c3' },
              comment: 'Так и было сыграно. Конь встаёт на пути пешки — но чёрные уже получили то, что хотели: темп.'
            },
            {
              text: 'Фe2 — защищают пешку d5',
              correct: false,
              comment: 'Ферзь вышел рано и сам попал под темп. В гамбите так не играют.'
            },
            {
              text: 'd2-d3 — сразу нападают на пешку',
              correct: false,
              comment: 'Рано: пешка ещё сильна, а белые только открывают свои линии.'
            }
          ]
        },
        { type: 'auto', from: 'g8', to: 'f6', note: '4...Кf6 — конь выходит и нападает на пешку d5.' },
        { type: 'auto', from: 'd2', to: 'd3', note: '5. d3 — белые подрывают пешку e4.' },
        { type: 'auto', from: 'f8', to: 'b4', note: '5...Сb4 — слон связывает коня c3: тот прикован к королю и не может уйти.' },
        { type: 'auto', from: 'c1', to: 'd2', note: '6. Сd2 — единственный способ закрыться.' },
        { type: 'auto', from: 'e4', to: 'e3', note: '6...e3! — пешка идёт прямо под удар. Она мешает белым больше, чем помогает чёрным.' },
        {
          type: 'quiz',
          q: 'Пешка на e3 стоит под боем. Что делают белые?',
          options: [
            {
              text: 'Берут её слоном — и открывают чёрным линии',
              correct: true,
              move: { from: 'd2', to: 'e3' },
              comment: 'Так и было. Слон уходит с d2, и чёрные фигуры получают дорогу к королю. Взял пешку — отдал темп.'
            },
            {
              text: 'Игнорируют и развивают коня',
              correct: false,
              comment: 'Пешка на e3 продолжила бы мешать, а чёрные успели бы вывести всё.'
            },
            {
              text: 'Меняют ферзей',
              correct: false,
              comment: 'Размен ферзей здесь не решает главную проблему — пешку на e3.'
            }
          ]
        },
        { type: 'auto', from: 'f6', to: 'g4', note: '7...Кg4 — конь идёт к пешке e3.' },
        { type: 'auto', from: 'd1', to: 'e2', note: '8. Фe2 — белые защищают слона.' },
        { type: 'auto', from: 'g4', to: 'e3', note: '8...Кxe3! — конь забирает слона.' },
        { type: 'auto', from: 'e2', to: 'e3', note: '9. Фxe3+ — белые отыгрывают фигуру с шахом.' },
        { type: 'auto', from: 'd8', to: 'e7', note: '9...Фe7 — чёрные закрываются ферзём.' },
        { type: 'auto', from: 'e3', to: 'e7', note: '10. Фxe7+ — размен ферзей.' },
        { type: 'auto', from: 'b4', to: 'e7', note: '10...Сxe7 — слон забирает ферзя.' },
        {
          type: 'quiz',
          q: 'Итог: чёрные отдали пешку. Что они за неё получили?',
          options: [
            {
              text: 'Темп: их пешка увела белых в защиту, а фигуры вышли вперёд',
              correct: true,
              comment: 'Именно так. Пешка стоила мало, а дала много: белые весь дебют только отбивались. Это и есть гамбит.'
            },
            {
              text: 'Ничего — они просто потеряли пешку',
              correct: false,
              comment: 'Посмотрите на позицию: чёрные фигуры уже в игре, а белые ещё не развиты.'
            },
            {
              text: 'Лишнюю фигуру',
              correct: false,
              comment: 'Фигуры остались равны. Выиграно было время, а не материал.'
            }
          ]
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
     КООПЕРАТИВ 1 — ПАМЯТЬ НА ДВОИХ
     Позиция видна четыре секунды, потом фигуры исчезают.
     У каждого свой вопрос. Оба ответили верно — задание решено.
     Говорить можно и полезно, но память словами не заменишь.
     ========================================================== */
  var MEMORY_TASKS = [
    {
      fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1',
      questions: [
        { q: 'На какой вертикали стояла белая ладья?', options: [
          { text: 'b', correct: true }, { text: 'a', correct: false }, { text: 'd', correct: false } ] },
        { q: 'На каком поле стоял чёрный король?', options: [
          { text: 'g8', correct: true }, { text: 'h8', correct: false }, { text: 'f8', correct: false } ] }
      ]
    },
    {
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      questions: [
        { q: 'На каком поле стоял белый ферзь?', options: [
          { text: 'f3', correct: true }, { text: 'e2', correct: false }, { text: 'd1', correct: false } ] },
        { q: 'На каком поле стоял чёрный конь?', options: [
          { text: 'c6', correct: true }, { text: 'b8', correct: false }, { text: 'f6', correct: false } ] }
      ]
    },
    {
      fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1',
      questions: [
        { q: 'На каком поле стоял белый ферзь?', options: [
          { text: 'b3', correct: true }, { text: 'c3', correct: false }, { text: 'b6', correct: false } ] },
        { q: 'На каком поле стоял белый конь?', options: [
          { text: 'e5', correct: true }, { text: 'd5', correct: false }, { text: 'f5', correct: false } ] }
      ]
    }
  ];

  /* ==========================================================
     КООПЕРАТИВ 3 — ЦЕПОЧКА
     Комбинация из трёх ходов. Первый делает Игрок 1, второй
     (ответ соперника) идёт сам, третий — Игрок 2. Никто не
     знает замысел другого: надо понять, зачем он пошёл туда.
     ========================================================== */
  var CHAIN_TASKS = [
    {
      fen: '6rk/6pp/8/4N3/8/1Q6/8/7K w - - 0 1',
      steps: [
        { who: 0, from: 'b3', to: 'g8', why: 'Фg8+! — ферзь отдаётся, чтобы ладья перекрыла выход.' },
        { who: 'auto', from: 'h8', to: 'g8', why: 'Лxg8 — чёрные обязаны взять.' },
        { who: 1, from: 'e5', to: 'f7', why: 'Кf7× — спёртый мат.' }
      ]
    },
    {
      fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5',
      steps: [
        { who: 0, from: 'f3', to: 'e5', why: 'Кxe5! — жертва ферзя, начало ловушки.' },
        { who: 'auto', from: 'g4', to: 'd1', why: 'Сxd1 — чёрные принимают вызов.' },
        { who: 1, from: 'c4', to: 'f7', why: 'Сxf7+ — атака продолжается, королю не уйти.' }
      ]
    },
    {
      fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1',
      steps: [
        { who: 0, from: 'd3', to: 'h7', why: 'Сxh7+! — «греческий подарок».' },
        { who: 'auto', from: 'g8', to: 'h7', why: 'Крxh7 — король обязан взять.' },
        { who: 1, from: 'f3', to: 'g5', why: 'Кg5+ — конь подключается с шахом, атака не утихает.' }
      ]
    }
  ];

  /* ==========================================================
     ЭТАП VI — ДВОЙНИК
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
    timerId: 0,
    timerLeft: 0,
    timerTotal: 0,

    cold: 0,
    coldStage: 0,
    frostTick: 0,
    sacIdx: 0,

    forkFen: '',
    forkStep: 0,
    forkNote: null,

    coopCode: '',
    coopRole: '',
    coopStage: 0,
    coopTest: false,

    /* 1. Память на двоих */
    coopMemIdx: 0,
    coopMemPhase: 'show',
    coopMemAnswers: [null, null],
    coopMemTick: 0,

    /* 2. Мост */
    coopBeams: [0, 0],
    coopBridgeIdx: 0,
    coopPending: false,
    coopPendingTick: 0,

    /* 3. Цепочка */
    coopChainIdx: 0,
    coopChainStep: 0,
    coopChainFen: '',

    pvpWins: 0,
    pvpCode: '',
    pvpWatch: 0,
    pvpWaitTimer: 0,

    duelIdx: 0,
    busy: false,
    inBattle: false,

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

  /* Номер и название главы берём из маршрута: порядок этапов
     задан в STORY, а в вызовах остались старые ярлыки механик. */
  var CHAPTER_KEY = { I: 'storm', II: 'fork', III: 'coop', IV: 'pvp', V: 'duels', VI: 'boss' };

  function chapter(num, title, note) {
    var key = CHAPTER_KEY[num];
    var n = num;
    var t = title;

    for (var i = 0; i < STAGES.length; i++) {
      if (STAGES[i].key === key) { n = STAGES[i].num; t = STAGES[i].title; break; }
    }

    return '<div class="tmq-chapter">' +
      '<span class="tmq-chapter-num">' + esc(n) + '</span>' +
      '<span class="tmq-chapter-title">' + esc(t) + '</span>' +
      '<span class="tmq-chapter-note">' + esc(note || '') + '</span>' +
    '</div>';
  }

  function setBody(html) {
    stopTimer();
    stopFrost();
    stopCoopTicks();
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

  /* Таймер и полосы HP — то, чего нет в «Машине времени» */
  function timerMarkup(seconds) {
    return '<div class="bgs-timer">' +
      '<span class="bgs-timer-label">Время</span>' +
      '<span class="bgs-timer-track"><i id="bg-timer-fill"></i></span>' +
      '<span class="bgs-timer-sec" id="bg-timer-sec">' + seconds + '</span>' +
    '</div>';
  }

  function hpBar(value, max, cls) {
    return '<div class="tmq-hpbar"><i class="' + cls + '" style="width:' + pct(value, max) + '%"></i></div>';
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
    var fill = dom && dom.body.querySelector('#bg-timer-fill');
    var sec = dom && dom.body.querySelector('#bg-timer-sec');
    if (!fill || !sec) return;

    var p = Math.max(0, Math.min(100, (left / total) * 100));
    fill.style.width = p.toFixed(1) + '%';
    fill.style.background = p < 30 ? '#e0655f' : (p < 60 ? '#d4b475' : '#35d6f0');
    sec.textContent = String(Math.ceil(left / 1000));
  }

  function startTimer(seconds, onTimeout) {
    stopTimer();
    state.timerLeft = seconds * 1000;
    state.timerTotal = seconds * 1000;
    paintTimer(state.timerLeft, state.timerTotal);

    var last = Date.now();

    state.timerId = setInterval(function () {
      if (!isOpen() || !dom.body.querySelector('#bg-timer-fill')) {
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
          '<p>Шесть уроков. Я пройду их с тобой и подскажу, где ты споткнёшься. ' +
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

    say('Карточка ожила. Дальше её держит только время.');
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

    var note = '';
    if (s.key === 'coop') {
      note = '<div class="tmq-step">' +
        '<div class="tmq-step-title">Внимание</div>' +
        '<div class="tmq-sides">Этап проходится только вдвоём: понадобится второе устройство с тем же кодом комнаты.</div>' +
      '</div>';
    }

    setBody(
      '<div class="tmq-title">' + esc(s.title) + '</div>' +
      '<div class="tmq-sub">' + esc(s.sub) + '</div>' +
      '<div class="tmq-copy">' +
        '<p class="is-lead">' + esc(s.why) + '</p>' +
      '</div>' +
      '<div class="tmq-brief">' + rows + '</div>' +
      note
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="enter">Начать этап</button>');
  }

  var DONE_TITLES = [
    'Первый урок пройден',
    'Второй урок пройден',
    'Три дуэли позади',
    'Ты нашёл друга',
    'Ты остался один',
    'Ты победил себя'
  ];

  var DONE_TEXTS = [
    'Ты отдал фигуру — и выиграл. Так работает гамбит: отдаёшь малое, получаешь большое.',
    'Ты прошёл партию, на которой учились все чемпионы мира. Теперь ты видел, как отдают фигуры.',
    'Три соперника проверили тебя. Ты выстоял.',
    'Вдвоём вы сделали то, что один не смог. Это и есть общая победа.',
    'Друг стал соперником — так устроен турнир. Теперь ты один.',
    'Ты победил себя. Осталось назвать слово судьи.'
  ];

  function renderStageDone(i) {
    state.screen = 'done';
    Storm.fanfare();

    setBody(
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Этап ' + STAGES[i].num + ' из VI</div>' +
        '<h2 class="tmq-title">' + esc(DONE_TITLES[i] || 'Этап пройден') + '</h2>' +
        '<p class="tmq-done-text">' + esc(DONE_TEXTS[i] || '') + '</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="next">' +
      (i === STAGES.length - 1 ? 'Завершить квест' : 'Дальше') + '</button>');
  }

  /* ==========================================================
     ЭТАП I — ШТОРМ: ИНЕЙ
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
    if (!task) { finishStage(0); return; }

    var total = SACRIFICES.length;
    if (!state.cold) state.cold = 0;

    setBody(
      chapter('I', 'Шторм', (state.sacIdx + 1) + ' / ' + total) +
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
     ЭТАП II — РАЗВИЛКА
     ========================================================== */
  function quizButtons(step) {
    return step.options.map(function (o, i) {
      return '<button class="tmq-opt" type="button" data-opt="' + i + '">' +
        '<span class="tmq-opt-mark">' + String.fromCharCode(1040 + i) + '</span>' +
        '<span class="tmq-opt-text">' + esc(o.text) + '</span>' +
      '</button>';
    }).join('');
  }

  function renderFork() {
    state.screen = 'fork';
    var g = GAMES[0];
    var step = g.steps[state.forkStep];

    if (!step) { finishStage(1); return; }

    /* Раскладка — как в «Машине времени»: глава, вопрос, доска
       в полную ширину, затем варианты и разбор. */
    var text = '';
    var extra = '';
    var sides = '';

    if (step.type === 'move') {
      text = '<div class="tmq-question">' + esc(step.task) + '</div>';
      sides = '<div class="tmq-sides">Ход белых · нажмите фигуру, затем поле</div>';
    } else if (step.type === 'auto') {
      text = '<div class="tmq-question">' + esc(step.note) + '</div>';
    } else {
      text = '<div class="tmq-question">' + esc(step.q) + '</div>';
      extra = '<div class="tmq-options" id="bg-quiz">' + quizButtons(step) + '</div>';
    }

    setBody(
      chapter('II', 'Развилка', (state.forkStep + 1) + ' / ' + g.steps.length) +
      '<div class="tmq-stage-head">' +
        '<span class="tmq-badge">' + esc(g.title) + '</span>' +
        '<span class="tmq-sides">' + esc(g.place) + '</span>' +
      '</div>' +
      text +
      sides +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      extra +
      '<div id="bg-fb">' +
        (state.forkNote ? '<div class="tmq-feedback is-ok">' + state.forkNote + '</div>' : '') +
      '</div>'
    );

    var host = dom.body.querySelector('#bg-board');

    state.board = mountBoard(host, state.forkFen, {
      /* В «Развилке» доска всегда от белых: игрок смотрит партию
         глазами чемпиона, а не того, чей сейчас ход. */
      orientation: 'white',
      solution: step.type === 'move' ? { from: step.from, to: step.to } : null,
      onResult: function (ok) {
        /* В тесте и на автопоказе доска только показывает позицию */
        if (step.type !== 'move') return;

        if (!ok) {
          say('Не тот ход. В этой партии белые не считали материал.');
          loseLife('Неверный ход в партии чемпиона');
          return;
        }

        Storm.right();
        if (state.board && state.board.getFen) state.forkFen = state.board.getFen();
        state.forkNote = '<b>Точно.</b> ' + esc(step.why);
        state.forkStep++;
        renderFork();
      }
    });

    if (step.type === 'auto') {
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="fork-next">Вперёд</button>');
    }

    var quiz = dom.body.querySelector('#bg-quiz');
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
          btn.classList.add('is-correct');

          if (opt.move) state.forkFen = applyUci(state.forkFen, opt.move.from, opt.move.to);

          state.forkNote = '<b>Верно.</b> ' + esc(opt.comment);
          state.forkStep++;
          after(260, function () { renderFork(); });
        } else {
          Storm.wrong();
          btn.classList.add('is-wrong');
          btn.disabled = true;
          say(opt.comment || 'Неверно.');
          loseLife('Неверный ответ о партии чемпиона');
        }
      });
    }
  }

  /* ==========================================================
     ЭТАП III — ТОВАРИЩ: ТОЛЬКО ВДВОЁМ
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

  /* Половина задач для роли: A — чётные позиции, B — нечётные */
  function coopHalf(code, role) {
    var order = coopOrder(code);
    var list = [];
    for (var i = 0; i < order.length; i++) {
      if ((i % 2 === 0) === (role === 'A')) list.push(order[i]);
    }
    return list;
  }

  /* Печать роли: детерминированные 4 цифры из кода и роли */
  function sealFor(code, role) {
    var s = String(code) + role;
    var sum = 7;
    for (var i = 0; i < s.length; i++) {
      sum = (sum * 31 + s.charCodeAt(i) * 17 + 29) % 9000;
    }
    return String(1000 + sum);
  }

  function renderCoopRole() {
    state.screen = 'coop-role';

    setBody(
      chapter('III', 'Товарищ', 'комната') +
      '<div class="tmq-question">Этот этап проходится только вдвоём</div>' +
      '<div class="tmq-copy">' +
        '<p>Один ты не справишься. Позови друга: вместе вы решите то, что один не решит.</p>' +
        '<p>Три задания подряд: память на двоих, мост и цепочка. В каждом нужны оба — по очереди передавайте телефон.</p>' +
        '<p>В конце понадобится знак друга — четыре цифры. Свой не подойдёт.</p>' +
      '</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Код комнаты</div>' +
        '<input class="tmq-input" type="text" id="bg-coop-code" placeholder="4 цифры" ' +
          'inputmode="numeric" maxlength="4" autocomplete="off">' +
        '<div class="tmq-err" id="bg-coop-err" hidden></div>' +
      '</div>' +
      '<div class="tmq-sides">Проверка на одном устройстве: введите код 0000.</div>' +
      '<div class="tmq-options">' +
        '<button class="tmq-opt" type="button" data-act="coop-role" data-role="A">' +
          '<span class="tmq-opt-mark">1</span>' +
          '<span class="tmq-opt-text">Я — Игрок 1</span>' +
        '</button>' +
        '<button class="tmq-opt" type="button" data-act="coop-role" data-role="B">' +
          '<span class="tmq-opt-mark">2</span>' +
          '<span class="tmq-opt-text">Я — Игрок 2</span>' +
        '</button>' +
      '</div>'
    );

    say('Одному штурмовать холодно. Позовите товарища и назовите ему код комнаты.');
  }

  /* ==========================================================
     ЭТАП IV — ТРИ КООПЕРАТИВА
     Три разных задания подряд, и каждое держится на том, что
     один его не пройдёт:

       1. Память на двоих — позиция гаснет, у каждого свой вопрос
       2. Мост           — ошибка роняет пролёт, товарищ держит
       3. Цепочка        — комбинация из трёх ходов по очереди
     ========================================================== */
  function coopWho(player) {
    return player === 0 ? 'Игрок 1' : 'Игрок 2';
  }

  function renderCoop() {
    state.screen = 'coop';

    if (!state.coopRole) { renderCoopRole(); return; }

    if (state.coopStage === 0) renderCoopMemory();
    else if (state.coopStage === 1) renderCoopBridge();
    else if (state.coopStage === 2) renderCoopChain();
    else coopFinish();
  }

  function coopFinish() {
    stopCoopTicks();
    if (state.coopTest) { finishStage(2); return; }
    renderCoopSeal();
  }

  function stopCoopTicks() {
    if (state.coopMemTick) { clearInterval(state.coopMemTick); state.coopMemTick = 0; }
    if (state.coopPendingTick) { clearInterval(state.coopPendingTick); state.coopPendingTick = 0; }
  }

  /* ---------- 1. ПАМЯТЬ НА ДВОИХ ---------- */
  function memoryQuestions(task) {
    var out = '';

    for (var p = 0; p < 2; p++) {
      var q = task.questions[p];
      var picked = state.coopMemAnswers[p];

      var opts = q.options.map(function (o, i) {
        var cls = 'tmq-opt';
        if (picked !== null) {
          if (o.correct) cls += ' is-correct';
          else if (i === picked) cls += ' is-wrong';
        }
        return '<button class="' + cls + '" type="button" data-mem="' + p + ':' + i + '"' +
          (picked !== null ? ' disabled' : '') + '>' +
          '<span class="tmq-opt-mark">' + String.fromCharCode(1040 + i) + '</span>' +
          '<span class="tmq-opt-text">' + esc(o.text) + '</span></button>';
      }).join('');

      out += '<div class="bg-mem-block">' +
        '<div class="bg-mem-who">' + coopWho(p) + '</div>' +
        '<div class="tmq-question">' + esc(q.q) + '</div>' +
        '<div class="tmq-options">' + opts + '</div>' +
      '</div>';
    }

    return out;
  }

  function renderCoopMemory() {
    state.screen = 'coop-memory';

    var task = MEMORY_TASKS[state.coopMemIdx];
    if (!task) { state.coopStage = 1; renderCoop(); return; }

    var hidden = state.coopMemPhase === 'ask';

    setBody(
      chapter('IV', 'Товарищ', 'память · ' + (state.coopMemIdx + 1) + ' / ' + MEMORY_TASKS.length) +
      '<div class="tmq-question">' + (hidden
        ? 'Доска пуста. Каждый отвечает на свой вопрос — вспоминайте.'
        : 'Смотрите на позицию. Через четыре секунды фигуры исчезнут.') + '</div>' +
      '<div class="tmq-board-host' + (hidden ? ' bg-memory-hidden' : '') + '">' +
        '<div class="tmq-board-mount" id="bg-board"></div>' +
      '</div>' +
      (hidden
        ? memoryQuestions(task)
        : '<div class="bgs-timer">' +
            '<span class="bgs-timer-label">Смотри</span>' +
            '<span class="bgs-timer-track"><i id="bg-mem-fill"></i></span>' +
            '<span class="bgs-timer-sec" id="bg-mem-sec">4</span>' +
          '</div>')
    );

    var host = dom.body.querySelector('#bg-board');
    state.board = mountBoard(host, task.fen, { orientation: 'white' });

    if (!hidden) { startMemoryCountdown(); return; }

  }

  /* Ответ в «Памяти на двоих». Слушатель один — в bindActions,
     иначе он накапливался бы при каждой перерисовке. */
  function handleMemoryAnswer(btn) {
    var task = MEMORY_TASKS[state.coopMemIdx];
    if (!task) return;

    var parts = btn.getAttribute('data-mem').split(':');
    var p = Number(parts[0]);
    var i = Number(parts[1]);
    var opt = task.questions[p] && task.questions[p].options[i];
    if (!opt) return;

    state.coopMemAnswers[p] = i;

    if (!opt.correct) {
      Storm.wrong();
      say(coopWho(p) + ' не вспомнил. Позиция была перед вами четыре секунды.');
      var alive = loseLife('Память подвела в парном задании');
      if (!alive) return;
      state.coopMemAnswers = [null, null];
      state.coopMemPhase = 'show';
      after(500, function () { renderCoopMemory(); });
      return;
    }

    Storm.right();

    if (state.coopMemAnswers[0] !== null && state.coopMemAnswers[1] !== null) {
      state.coopMemIdx++;
      state.coopMemAnswers = [null, null];
      state.coopMemPhase = 'show';

      if (state.coopMemIdx >= MEMORY_TASKS.length) {
        state.coopStage = 1;
        after(400, function () { renderCoop(); });
        return;
      }

      after(400, function () { renderCoopMemory(); });
      return;
    }

    renderCoopMemory();
  }

  function startMemoryCountdown() {
    stopCoopTicks();

    var left = 4000;
    var total = 4000;
    var last = Date.now();

    state.coopMemTick = setInterval(function () {
      if (!isOpen() || !dom.body.querySelector('#bg-mem-fill')) {
        stopCoopTicks();
        return;
      }

      var now = Date.now();
      left -= (now - last);
      last = now;

      var fill = dom.body.querySelector('#bg-mem-fill');
      var sec = dom.body.querySelector('#bg-mem-sec');

      if (fill) fill.style.width = Math.max(0, (left / total) * 100).toFixed(1) + '%';
      if (sec) sec.textContent = String(Math.max(0, Math.ceil(left / 1000)));

      if (left <= 0) {
        stopCoopTicks();
        state.coopMemPhase = 'ask';
        Storm.ice();
        renderCoopMemory();
      }
    }, 100);
  }

  /* ---------- 2. МОСТ ---------- */
  function bridgeMarkup() {
    var cells = '';
    var left = state.coopBeams[0];
    var right = state.coopBeams[1];

    for (var i = 0; i < 6; i++) {
      var on = (i < left) || (i >= 6 - right);
      cells += '<i class="bg-beam' + (on ? ' is-on' : '') + '"></i>';
    }

    return '<div class="bg-bridge' + (state.coopPending ? ' is-shaking' : '') + '">' +
      '<span class="bg-bridge-bank is-left"></span>' +
      '<span class="bg-bridge-span">' + cells + '</span>' +
      '<span class="bg-bridge-bank is-right"></span>' +
    '</div>';
  }

  function renderCoopBridge() {
    state.screen = 'coop-bridge';

    var task = COOP_TASKS[state.coopBridgeIdx % COOP_TASKS.length];
    var player = state.coopBridgeIdx % 2;
    var who = coopWho(player);

    setBody(
      chapter('IV', 'Товарищ', 'мост · ' + (state.coopBridgeIdx + 1) + ' / ' + COOP_TASKS.length) +
      bridgeMarkup() +
      '<div class="tmq-sub">Строит ' + who + '</div>' +
      '<div class="tmq-question">Мат в один ход. Верный ход — балка. Ошибка — пролёт дрожит, и товарищ должен успеть закрепить.</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');

    state.board = mountBoard(host, task.fen, {
      solution: { from: task.from, to: task.to },
      onResult: function (ok) {
        if (state.coopPending) return;

        if (!ok) {
          Storm.wrong();
          say('Балка встала криво. Передайте телефон — товарищ должен закрепить пролёт.');
          startBridgePending(player);
          return;
        }

        Storm.right();
        state.coopBeams[player]++;
        state.coopBridgeIdx++;

        var fb = dom.body.querySelector('#bg-fb');
        if (fb) {
          fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Балка на месте.</b> ' +
            esc(task.why) + '</div>';
        }

        if (state.coopBeams[0] + state.coopBeams[1] >= 6) {
          state.coopStage = 2;
          setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="coop-next">Мост сомкнулся</button>');
          return;
        }

        setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="coop-next">Дальше</button>');
      }
    });
  }

  function startBridgePending(player) {
    stopCoopTicks();
    state.coopPending = true;

    var left = 3;
    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="bridge-secure">' +
      'Закрепить пролёт · ' + left + '</button>');

    var bridge = dom.body.querySelector('.bg-bridge');
    if (bridge) bridge.classList.add('is-shaking');

    state.coopPendingTick = setInterval(function () {
      if (!isOpen()) { stopCoopTicks(); return; }

      left--;

      if (left <= 0) {
        stopCoopTicks();
        state.coopPending = false;
        state.coopBeams[player] = Math.max(0, state.coopBeams[player] - 2);
        Storm.ice();
        say('Пролёт рухнул. Товарищ не успел закрепить.');
        var alive = loseLife('Пролёт рухнул: товарищ не успел закрепить');
        if (alive) after(500, function () { renderCoopBridge(); });
        return;
      }

      var btn = dom.foot.querySelector('[data-act="bridge-secure"]');
      if (btn) btn.textContent = 'Закрепить пролёт · ' + left;
    }, 1000);
  }

  /* ---------- 3. ЦЕПОЧКА ---------- */
  function renderCoopChain() {
    state.screen = 'coop-chain';

    var task = CHAIN_TASKS[state.coopChainIdx];
    if (!task) { state.coopStage = 3; coopFinish(); return; }

    if (!state.coopChainFen) state.coopChainFen = task.fen;

    var step = task.steps[state.coopChainStep];

    if (!step) {
      state.coopChainIdx++;
      state.coopChainStep = 0;
      state.coopChainFen = '';

      if (state.coopChainIdx >= CHAIN_TASKS.length) {
        state.coopStage = 3;
        coopFinish();
        return;
      }

      renderCoopChain();
      return;
    }

    /* Ответ соперника идёт сам — цепочка не должна рваться */
    if (step.who === 'auto') {
      state.coopChainFen = applyUci(state.coopChainFen, step.from, step.to);
      state.coopChainStep++;
      Storm.move();
      after(420, function () { renderCoopChain(); });
      return;
    }

    var who = coopWho(step.who);

    setBody(
      chapter('IV', 'Товарищ', 'цепочка · ' + (state.coopChainIdx + 1) + ' / ' + CHAIN_TASKS.length) +
      '<div class="tmq-sub">Ходит ' + who + '</div>' +
      '<div class="tmq-question">Комбинация из трёх ходов. Первый делает Игрок 1, третий — Игрок 2. Поймите замысел друг друга.</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');

    state.board = mountBoard(host, state.coopChainFen, {
      solution: { from: step.from, to: step.to },
      onResult: function (ok) {
        if (!ok) {
          Storm.wrong();
          say('Цепочка порвалась. ' + who + ' не понял замысел.');
          var alive = loseLife('Цепочка порвалась в парном задании');
          if (!alive) return;
          state.coopChainFen = task.fen;
          state.coopChainStep = 0;
          after(500, function () { renderCoopChain(); });
          return;
        }

        Storm.right();
        state.coopChainFen = applyUci(state.coopChainFen, step.from, step.to);
        state.coopChainStep++;

        var fb = dom.body.querySelector('#bg-fb');
        if (fb) {
          fb.innerHTML = '<div class="tmq-feedback is-ok"><b>' + who + ' продолжил.</b> ' +
            esc(step.why) + '</div>';
        }

        after(600, function () { renderCoopChain(); });
      }
    });
  }

  function renderCoopSeal() {
    state.screen = 'coop-seal';
    var mine = sealFor(state.coopCode, state.coopRole);
    var who = state.coopRole === 'A' ? 'Игрок 1' : 'Игрок 2';

    setBody(
      chapter('III', 'Товарищ', 'печать') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Ваша половина решена</div>' +
        '<h2 class="tmq-title">Ваша печать: ' + mine + '</h2>' +
        '<p class="tmq-done-text">' + who + ', комната ' + esc(state.coopCode) + '. ' +
          'Покажите печать товарищу и введите его печать ниже. Своя не подойдёт.</p>' +
      '</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Печать товарища</div>' +
        '<input class="tmq-input" type="text" id="bg-coop-seal" placeholder="4 цифры" ' +
          'inputmode="numeric" maxlength="4" autocomplete="off">' +
        '<div class="tmq-err" id="bg-coop-seal-err" hidden></div>' +
        '<button class="tmq-btn" type="button" data-act="coop-seal">Проверить печать</button>' +
      '</div>'
    );

    say('Печать товарища — с его устройства. Иначе этап не закрыть.');
  }

  /* ==========================================================
     АРЕНА: NetDuel (js/net-duel.js)
     Своих боёв здесь нет — только вызовы NetDuel.
     ========================================================== */
  function netDuelReady() {
    return typeof window.NetDuel !== 'undefined' && window.NetDuel &&
      typeof window.NetDuel.startQuestDuel === 'function';
  }

  /* Итог боя берём у NetDuel, а не из аргумента колбэка.
     Причина: closeVictoryModal() передаёт lastOutcome, но если
     бой закончился не через модалку (выход из боя, обрыв,
     повторный вход), в колбэк может прийти пустое значение или
     итог предыдущей партии. Тогда поражение засчитывалось как
     победа. Здесь три источника по убыванию надёжности:
       1) NetDuel.lastOutcome — выставляется в endBattle();
       2) HP на момент возврата;
       3) аргумент колбэка.
     Всё, что не 'win' и не 'draw', считается поражением. */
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
    state.pvpWatch = setInterval(function () {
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
    if (state.pvpWatch) {
      clearInterval(state.pvpWatch);
      state.pvpWatch = 0;
    }
  }

  /* ==========================================================
     ЭТАП IV — ВЫЗОВ: ТРИ ПОБЕДЫ НАД ЖИВЫМ ИГРОКОМ
     ========================================================== */
  function renderPvpIntro() {
    state.screen = 'pvp';

    setBody(
      chapter('IV', 'Вызов', 'дуэль с игроком') +
      '<div class="tmq-title">Вызов на дуэль</div>' +
      '<div class="tmq-sub">Победы: ' + state.pvpWins + ' / ' + CONFIG.pvpWins + '</div>' +
      '<div class="tmq-copy">' +
        '<p class="is-lead">Соперник эпохи — это портрет. Живой соперник — совсем другое дело.</p>' +
        '<p>Создайте стол и назовите код товарищу — или войдите по его коду. ' +
          'Бой идёт на арене NetDuel: пятьдесят HP, атака, защита и коронный ход. ' +
          'Победа идёт в зачёт, поражение стоит жизни. Нужно три победы.</p>' +
      '</div>' +
      '<div class="tmq-step">' +
        '<div class="tmq-step-title">Код стола</div>' +
        '<input class="tmq-input" type="text" id="bg-pvp-code" placeholder="4 цифры" ' +
          'inputmode="numeric" maxlength="4" autocomplete="off">' +
        '<div class="tmq-err" id="bg-pvp-err" hidden></div>' +
      '</div>' +
      '<div class="tmq-actions">' +
        '<button class="tmq-btn" type="button" data-act="pvp-create">Создать стол</button>' +
        '<button class="tmq-btn tmq-btn-ghost" type="button" data-act="pvp-join">Войти по коду</button>' +
      '</div>'
    );

    say('Вызовите живого игрока. Три победы — и этап ваш.');
  }

  function renderPvpWait(code) {
    state.screen = 'pvp-wait';

    setBody(
      chapter('IV', 'Вызов', 'ожидание') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
        '<div class="tmq-kicker">Стол готов</div>' +
        '<h2 class="tmq-title">Код: ' + esc(code) + '</h2>' +
        '<p class="tmq-done-text">Назовите код сопернику. Бой начнётся, как только он войдёт. ' +
          'Побед в копилке: ' + state.pvpWins + ' из ' + CONFIG.pvpWins + '.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-btn tmq-btn-ghost" type="button" data-act="pvp-cancel">Отменить вызов</button>');
  }

  function pvpConnect(code) {
    if (!netDuelReady() || typeof window.NetDuel.connect !== 'function') {
      pvpUnavailable();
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

    ND.questHook = function (outcome) { onPvpEnd(outcome); };

    state.pvpCode = code;
    state.pvpWins = state.pvpWins || 0;

    resetNetDuelState();

    renderPvpWait(code);
    watchBattleStart();

    try {
      ND.connect(code);
    } catch (e) {
      pvpUnavailable();
      return;
    }

    /* если соперник так и не пришёл — вернём экран через две минуты */
    clearTimeout(state.pvpWaitTimer);
    state.pvpWaitTimer = setTimeout(function () {
      if (state.screen === 'pvp-wait') {
        stopWatch();
        try { if (ND.ws) { ND.ws.close(); ND.ws = null; } } catch (e) {}
        ND.questHook = null;
        renderPvpIntro();
        say('Соперник не пришёл. Попробуйте ещё раз.');
      }
    }, 120000);
  }

  function pvpUnavailable() {
    stopWatch();
    setBody(
      chapter('IV', 'Вызов', 'арена') +
      '<div class="tmq-feedback is-bad">Арена недоступна: не найден js/net-duel.js. ' +
        'Дуэли работают через него — подключите модуль перед baikal.js.</div>'
    );
    setFoot('<button class="tmq-btn tmq-btn-ghost" type="button" data-act="skip-stage">Пропустить этап</button>');
  }

  function onPvpEnd(outcome) {
    stopWatch();
    clearTimeout(state.pvpWaitTimer);

    restoreQuestAfterBattle();

    /* Итог — из NetDuel, а не из аргумента: см. resolveOutcome() */
    outcome = resolveOutcome(outcome);

    var ND = window.NetDuel;
    if (ND) ND.questHook = null;

    if (outcome === 'win' || outcome === true) {
      state.pvpWins++;
      save();
      Storm.fanfare();

      if (state.pvpWins >= CONFIG.pvpWins) {
        finishStage(3);
        return;
      }

      setBody(
        chapter('IV', 'Вызов', 'победа') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Победы: ' + state.pvpWins + ' / ' + CONFIG.pvpWins + '</div>' +
          '<h2 class="tmq-title">Вызов принят</h2>' +
          '<p class="tmq-done-text">Соперник повержен. Осталось ещё ' +
            (CONFIG.pvpWins - state.pvpWins) + ' — и этап закрыт.</p>' +
        '</div>'
      );

      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="pvp-next">Следующий вызов</button>');
      return;
    }

    if (outcome === 'draw') {
      setBody(
        chapter('IV', 'Вызов', 'ничья') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Боевая ничья</div>' +
          '<h2 class="tmq-title">Никто не уступил</h2>' +
          '<p class="tmq-done-text">Ничья не идёт в зачёт, но и жизни не стоит. ' +
            'Вызовите соперника снова.</p>' +
        '</div>'
      );
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="pvp-next">Попробовать снова</button>');
      return;
    }

    var alive = loseLife('Поражение в вызове на дуэль');
    if (!alive) return;

    setBody(
      chapter('IV', 'Вызов', 'поражение') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge is-bad">✕</div>' +
        '<div class="tmq-kicker">Дуэль проиграна</div>' +
        '<h2 class="tmq-title">Он оказался сильнее</h2>' +
        '<p class="tmq-done-text">Одна жизнь сгорела. Победы в копилке: ' +
          state.pvpWins + ' из ' + CONFIG.pvpWins + '.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="pvp-next">Попробовать снова</button>');
  }

  /* ==========================================================
     ЭТАП V — ТРИ ДУЭЛИ (NetDuel)
     ========================================================== */
  function renderDuelIntro() {
    state.screen = 'duel-intro';
    var duel = CONFIG.duelEnemies[state.duelIdx];
    if (!duel) { finishStage(4); return; }

    setBody(
      chapter('V', 'Три дуэли', (state.duelIdx + 1) + ' / ' + CONFIG.duelEnemies.length) +
      '<div class="tmq-opp-card">' +
        '<div class="tmq-opp-head">' +
          avatarHtml({ name: duel.name, glyph: duel.glyph }, 'is-opp') +
          '<div class="tmq-opp-meta">' +
            '<div class="tmq-opp-role">Соперник эпохи</div>' +
            '<div class="tmq-opp-name">' + esc(duel.name) + '</div>' +
            '<div class="tmq-opp-title">' + esc(duel.years) + '</div>' +
          '</div>' +
        '</div>' +
        '<blockquote class="tmq-opp-quote">' + esc(duel.quote) + '</blockquote>' +
        '<p class="tmq-opp-story">' + esc(duel.why) + '</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="arena">Выйти на арену</button>');
  }

  function beginDuel() {
    if (state.busy || state.inBattle) return;

    var duel = CONFIG.duelEnemies[state.duelIdx];
    if (!duel) return;

    if (!netDuelReady()) {
      pvpUnavailable();
      return;
    }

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
          handleDuelResult(duel, resolveOutcome(outcome));
        }
      });
    } catch (e) {
      started = false;
    }

    if (!started) {
      state.inBattle = false;
      state.busy = false;
      restoreQuestAfterBattle();
      pvpUnavailable();
    }
  }

  function handleDuelResult(duel, outcome) {
    if (outcome === 'win' || outcome === true) {
      Storm.fanfare();

      var last = state.duelIdx >= CONFIG.duelEnemies.length - 1;
      state.duelIdx++;
      save();

      if (last) { finishStage(4); return; }

      setBody(
        chapter('V', 'Три дуэли', 'победа') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Дуэль выиграна</div>' +
          '<h2 class="tmq-title">' + esc(duel.name) + ' повержен</h2>' +
          '<blockquote class="tmq-concede">' + esc(duel.why) +
            '<cite>' + esc(duel.name) + '</cite></blockquote>' +
        '</div>'
      );

      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="duel-next">Следующий соперник</button>');
      return;
    }

    if (outcome === 'draw') {
      setBody(
        chapter('V', 'Три дуэли', 'ничья') +
        '<div class="tmq-done">' +
          '<div class="tmq-done-badge"><i class="tmq-check" aria-hidden="true"></i></div>' +
          '<div class="tmq-kicker">Боевая ничья</div>' +
          '<h2 class="tmq-title">Никто не уступил</h2>' +
          '<p class="tmq-done-text">Ничья не идёт в зачёт, но и жизни не стоит. Соперник остался тот же.</p>' +
        '</div>'
      );
      setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="arena">Попробовать снова</button>');
      return;
    }

    var alive = loseLife('Поражение в дуэли: ' + duel.name);
    if (!alive) return;

    setBody(
      chapter('V', 'Три дуэли', 'поражение') +
      '<div class="tmq-done">' +
        '<div class="tmq-done-badge is-bad">✕</div>' +
        '<div class="tmq-kicker">Дуэль не зачтена</div>' +
        '<h2 class="tmq-title">Он оказался сильнее</h2>' +
        '<p class="tmq-done-text">Одна жизнь сгорела. Соперник остался тот же — попробуйте ещё раз.</p>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="arena">Попробовать снова</button>');
  }

  /* ==========================================================
     ЭТАП VI — ДВОЙНИК
     ========================================================== */
  function renderBossIntro() {
    state.screen = 'boss-intro';

    setBody(
      chapter('VI', 'Двойник', 'последний рубеж') +
      '<div class="tmq-boss-brief">' +
        '<div class="tmq-boss-brief-glow" aria-hidden="true"></div>' +
        '<h2 class="tmq-boss-brief-title">doppel-ganger</h2>' +
        '<p class="tmq-boss-brief-lead">Он — это ты. Только без сомнений.</p>' +
        '<p class="tmq-boss-brief-text">Он знает каждый твой ход, потому что сам их придумал. ' +
          'Он не устаёт, не радуется и не боится проиграть. Шесть задач, двадцать секунд на каждую — ' +
          'и победа над собой.</p>' +
        '<div class="tmq-boss-brief-quote">«Я уже видел, как ты играешь. Удиви меня»</div>' +
      '</div>'
    );

    setFoot('<button class="tmq-cta tmq-foot-cta" type="button" data-act="boss">Выйти на бой</button>');
  }

  function startBossBattle() {
    state.bossEnemyHp = CONFIG.bossHp;
    state.bossPlayerHp = CONFIG.bossHp;
    state.bossTaskIdx = 0;
    renderBossBattle();
  }

  function renderBossBattle() {
    state.screen = 'boss';

    if (state.bossEnemyHp <= 0) { finishStage(5); return; }

    if (state.bossPlayerHp <= 0) {
      var alive = loseLife('Двойник оказался сильнее');
      if (!alive) return;
      startBossBattle();
      return;
    }

    var task = BOSS_TASKS[state.bossTaskIdx % BOSS_TASKS.length];
    var hero = state.hero || {};

    setBody(
      chapter('VI', 'Двойник', 'бой') +
      '<div class="tmq-fighter">' +
        avatarHtml({ name: 'doppel-ganger', glyph: '♛' }, 'is-opp') +
        '<div class="tmq-fighter-body">' +
          '<div class="tmq-fighter-top"><span>doppel-ganger</span>' +
            '<b>' + Math.max(0, state.bossEnemyHp) + '/' + CONFIG.bossHp + '</b></div>' +
          hpBar(state.bossEnemyHp, CONFIG.bossHp, 'is-enemy') +
          '<div class="tmq-fighter-quote">«Я уже видел, как ты играешь»</div>' +
        '</div>' +
      '</div>' +
      '<div class="tmq-fighter">' +
        avatarHtml(hero, 'is-sm') +
        '<div class="tmq-fighter-body">' +
          '<div class="tmq-fighter-top"><span>' + esc(hero.name || 'Вы') + '</span>' +
            '<b>' + Math.max(0, state.bossPlayerHp) + '/' + CONFIG.bossHp + '</b></div>' +
          hpBar(state.bossPlayerHp, CONFIG.bossHp, 'is-player') +
        '</div>' +
      '</div>' +
      timerMarkup(CONFIG.bossSeconds) +
      '<div class="tmq-question">Он повторяет твои ошибки. Найдите ход, который он не ждёт.</div>' +
      '<div class="tmq-board-host"><div class="tmq-board-mount" id="bg-board"></div></div>' +
      '<div id="bg-fb"></div>'
    );

    var host = dom.body.querySelector('#bg-board');

    state.board = mountBoard(host, task.fen, {
      solution: { from: task.from, to: task.to },
      onResult: function (ok) {
        stopTimer();

        if (!ok) {
          Storm.wrong();
          state.bossPlayerHp -= CONFIG.bossHit;
          state.bossTaskIdx++;
          after(400, function () { renderBossBattle(); });
          return;
        }

        Storm.right();
        state.bossEnemyHp -= CONFIG.bossHit;
        state.bossTaskIdx++;

        var fb = dom.body.querySelector('#bg-fb');
        if (fb) {
          fb.innerHTML = '<div class="tmq-feedback is-ok"><b>Двойник не ожидал.</b> ' +
            esc(task.why) + '</div>';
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
     ФИНАЛ: СЛОВО СУДЬИ И ПОБЕДА
     ========================================================== */
  function renderVictory() {
    state.screen = 'victory';
    state.stage = STAGES.length;
    save();
    Storm.fanfare();

    setBody(
      chapter('VI', 'Двойник', 'финал') +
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
        '<p class="tmq-triumph-text">Ты отдал фигуру. Отдал свою игру. Отдал друга. ' +
          'И получил корону. Так работает гамбит: жертвуешь малым — и получаешь больше.</p>' +
        '<div class="tmq-triumph-seal">' +
          avatarHtml(hero, 'is-md') +
          '<div class="tmq-triumph-name">' + esc(hero.name || 'Чемпион') + '</div>' +
          '<div class="tmq-triumph-line">Шесть этапов · ' + state.lives + ' из ' + CONFIG.maxLives + ' жизней</div>' +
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
    } else if (key === 'fork') {
      state.forkFen = GAMES[0].fen;
      state.forkStep = 0;
      state.forkNote = null;
      renderFork();
    } else if (key === 'duels') {
      renderDuelIntro();
    } else if (key === 'coop') {
      state.coopCode = '';
      state.coopRole = '';
      state.coopTest = false;
      state.coopStage = 0;
      state.coopMemIdx = 0;
      state.coopMemPhase = 'show';
      state.coopMemAnswers = [null, null];
      state.coopBeams = [0, 0];
      state.coopBridgeIdx = 0;
      state.coopPending = false;
      state.coopChainIdx = 0;
      state.coopChainStep = 0;
      state.coopChainFen = '';
      renderCoop();
    } else if (key === 'pvp') {
      renderPvpIntro();
    } else {
      renderBossIntro();
    }
  }

  function finishStage(i) {
    /* Вызовы finishStage() остались с прежними номерами механик
       (0 — жертвы, 1 — партия, 2 — товарищ, 3 — вызов,
       4 — дуэли, 5 — двойник). Переводим их в новый порядок. */
    var LEGACY = ['storm', 'fork', 'coop', 'pvp', 'duels', 'boss'];
    var key = LEGACY[i];
    var idx = -1;

    for (var k = 0; k < STAGES.length; k++) {
      if (STAGES[k].key === key) { idx = k; break; }
    }
    if (idx >= 0) i = idx;

    stopFrost();
    stopWatch();
    state.stage = i + 1;
    save();
    renderStageDone(i);
  }

  function resetRun() {
    stopFrost();
    stopWatch();
    clearTimeout(state.pvpWaitTimer);
    state.stage = 0;
    state.lives = CONFIG.maxLives;
    state.resume = false;
    state.cold = 0;
    state.sacIdx = 0;
    state.forkFen = '';
    state.forkStep = 0;
    state.forkNote = null;
    state.coopCode = '';
    state.coopRole = '';
    state.coopTest = false;
    state.coopStage = 0;
    state.coopMemIdx = 0;
    state.coopMemPhase = 'show';
    state.coopMemAnswers = [null, null];
    state.coopBeams = [0, 0];
    state.coopBridgeIdx = 0;
    state.coopPending = false;
    state.coopChainIdx = 0;
    state.coopChainStep = 0;
    state.coopChainFen = '';
    state.pvpWins = 0;
    state.pvpCode = '';
    state.duelIdx = 0;
    state.busy = false;
    state.inBattle = false;
    state.bossEnemyHp = 0;
    state.bossPlayerHp = 0;
    state.bossTaskIdx = 0;
  }

  function save() {
    store.set(CONFIG.storageKey, JSON.stringify({
      stage: state.stage,
      lives: state.lives,
      pvpWins: state.pvpWins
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
    /* Ответы «Памяти на двоих» — отдельный делегированный слушатель,
       чтобы он не дублировался при перерисовке экрана. */
    dom.overlay.addEventListener('click', function (e) {
      var mem = e.target.closest ? e.target.closest('[data-mem]') : null;
      if (!mem || mem.disabled) return;
      handleMemoryAnswer(mem);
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
        else finishStage(0);
        return;
      }

      if (act === 'fork-next') {
        Storm.click();
        var g = GAMES[0];
        var step = g.steps[state.forkStep];
        if (step && step.type === 'auto') {
          state.forkFen = applyUci(state.forkFen, step.from, step.to);
          state.forkNote = null;
          state.forkStep++;
          Storm.move();
        }
        renderFork();
        return;
      }

      if (act === 'coop-role') {
        var inp = dom.body.querySelector('#bg-coop-code');
        var code = inp ? inp.value.replace(/\D/g, '') : '';
        var err = dom.body.querySelector('#bg-coop-err');

        if (code.length !== 4) {
          if (err) { err.hidden = false; err.textContent = 'Код комнаты — ровно четыре цифры.'; }
          Storm.wrong();
          if (inp) inp.focus();
          return;
        }

        Storm.click();
        state.coopCode = code;
        state.coopTest = (code === '0000');
        state.coopRole = btn.getAttribute('data-role') === 'B' ? 'B' : 'A';

        state.coopStage = 0;
        state.coopMemIdx = 0;
        state.coopMemPhase = 'show';
        state.coopMemAnswers = [null, null];
        state.coopBeams = [0, 0];
        state.coopBridgeIdx = 0;
        state.coopPending = false;
        state.coopChainIdx = 0;
        state.coopChainStep = 0;
        state.coopChainFen = '';

        renderCoop();
        return;
      }

      if (act === 'coop-next') {
        Storm.click();
        renderCoop();
        return;
      }

      if (act === 'bridge-secure') {
        Storm.click();
        stopCoopTicks();
        state.coopPending = false;
        say('Пролёт закреплён. Стройте дальше.');
        renderCoopBridge();
        return;
      }

      if (act === 'coop-seal') {
        var sealInp = dom.body.querySelector('#bg-coop-seal');
        var sealErr = dom.body.querySelector('#bg-coop-seal-err');
        var otherRole = state.coopRole === 'A' ? 'B' : 'A';
        var want = sealFor(state.coopCode, otherRole);
        var mine = sealFor(state.coopCode, state.coopRole);
        var v = sealInp ? sealInp.value.replace(/\D/g, '') : '';

        if (v === mine) {
          if (sealErr) {
            sealErr.hidden = false;
            sealErr.textContent = 'Это ваша печать. Нужна печать товарища — с его устройства.';
          }
          Storm.wrong();
          return;
        }

        if (v !== want) {
          if (sealErr) {
            sealErr.hidden = false;
            sealErr.textContent = 'Печать не подошла. Сверьте код комнаты и печать товарища.';
          }
          Storm.wrong();
          return;
        }

        Storm.chime();
        finishStage(2);
        return;
      }

      if (act === 'pvp-create') {
        Storm.click();
        var gen = String(1000 + Math.floor(Math.random() * 9000));
        pvpConnect(gen);
        return;
      }

      if (act === 'pvp-join') {
        var codeInp = dom.body.querySelector('#bg-pvp-code');
        var c = codeInp ? codeInp.value.replace(/\D/g, '') : '';
        var cErr = dom.body.querySelector('#bg-pvp-err');

        if (c.length !== 4) {
          if (cErr) { cErr.hidden = false; cErr.textContent = 'Код стола — ровно четыре цифры.'; }
          Storm.wrong();
          if (codeInp) codeInp.focus();
          return;
        }

        Storm.click();
        pvpConnect(c);
        return;
      }

      if (act === 'pvp-cancel') {
        Storm.click();
        stopWatch();
        clearTimeout(state.pvpWaitTimer);
        try {
          if (window.NetDuel) {
            window.NetDuel.questHook = null;
            if (window.NetDuel.ws) { window.NetDuel.ws.close(); window.NetDuel.ws = null; }
          }
        } catch (e) {}
        renderPvpIntro();
        return;
      }

      if (act === 'pvp-next') {
        Storm.click();
        renderPvpIntro();
        return;
      }

      if (act === 'arena') {
        Storm.click();
        beginDuel();
        return;
      }

      if (act === 'duel-next') {
        Storm.click();
        renderDuelIntro();
        return;
      }

      if (act === 'skip-stage') {
        Storm.click();
        if (state.screen === 'pvp' || state.stage === 3) finishStage(3);
        else finishStage(4);
        return;
      }

      if (act === 'boss') {
        Storm.click();
        startBossBattle();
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
    stopTimer();
    stopFrost();
    stopWatch();
    clearTimeout(state.pvpWaitTimer);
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
      state.stage = Math.min(saved.stage, STAGES.length - 1);
      state.lives = saved.lives;
      state.pvpWins = Math.max(0, Math.min(CONFIG.pvpWins - 1, saved.pvpWins || 0));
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
     .bgs-timer / -label / -track / -sec
     .bg-cold / -label / -track / -num     — термометр «Шторма»
     .bg-frost-host / .bg-frost(.is-low)   — иней на доске
     .bg-ava-glyph
   Метель выше окна: .bgs-blizzard — 9996, .tmq-overlay — 1300.
   ========================================================== */