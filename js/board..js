/* ==========================================================
   BOARDKIT — шахматная доска и движок ходов
   Один модуль для всех квестов проекта: «Машина времени»,
   «Байкальский гамбит» и любых будущих.

   Подключать ПОСЛЕ chess.js и chessboard.js, ДО остальных
   скриптов квестов:

     <script src="js/chess.min.js"></script>
     <script src="js/chessboard-1.0.0.min.js"></script>
     <script src="js/board.js"></script>
     <script src="js/time-machine.js"></script>
     <script src="js/baikal.js"></script>

   API:
     BoardKit.create(host, fen, opts)  — доска, возвращает объект
        { el, getFen(), setFen(), resize(), destroy() }
     BoardKit.chess                     — движок ходов
     BoardKit.isSolvable(fen, from, to) — есть ли такой ход
     BoardKit.preloadPieces(theme)      — прогреть картинки фигур

   opts:
     solution     { from, to } — единственный верный ход
     orientation  'white' | 'black' — жёстко зафиксировать сторону
                  (без него доска повёрнута к тому, чей ход)
     onResult(ok, from, to) — колбэк после попытки хода

   Если chessboard.js недоступен, включается встроенная CSS-доска:
   квест не ломается, просто выглядит иначе.
   ========================================================== */
(function () {
  'use strict';

  var DEFAULT_THEME = 'https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png';

  /* ==========================================================
     МИНИ-ДВИЖОК (резерв, если нет chess.js)
     ========================================================== */
  var MiniChess = (function () {
    var FILES = 'abcdefgh';

    function parse(fen) {
      var board = {};
      var rows = String(fen).split(' ')[0].split('/');
      for (var r = 0; r < 8; r++) {
        var rank = 8 - r;
        var file = 0;
        var row = rows[r] || '8';
        for (var i = 0; i < row.length; i++) {
          var ch = row[i];
          if (ch >= '1' && ch <= '8') {
            file += Number(ch);
          } else {
            if (file < 8) board[FILES.charAt(file) + rank] = ch;
            file++;
          }
        }
      }
      var parts = String(fen).split(' ');
      return { board: board, turn: parts[1] === 'b' ? 'b' : 'w' };
    }

    function colorOf(p) { return p === p.toUpperCase() ? 'w' : 'b'; }
    function inside(f, r) { return f >= 0 && f < 8 && r >= 1 && r <= 8; }
    function sq(f, r) { return FILES.charAt(f) + r; }

    function push(out, from, f, r, board, me) {
      if (!inside(f, r)) return;
      var target = board[sq(f, r)];
      if (target && colorOf(target) === me) return;
      out.push({ from: from, to: sq(f, r), capture: !!target });
    }

    function moves(fen, from) {
      var pos = parse(fen);
      var board = pos.board;
      var piece = board[from];
      var out = [];
      if (!piece) return out;
      var me = colorOf(piece);
      var t = piece.toLowerCase();
      var f = FILES.indexOf(from.charAt(0));
      var r = Number(from.charAt(1));

      if (t === 'p') {
        var dir = me === 'w' ? 1 : -1;
        var startRank = me === 'w' ? 2 : 7;
        if (inside(f, r + dir) && !board[sq(f, r + dir)]) {
          out.push({ from: from, to: sq(f, r + dir), capture: false });
          if (r === startRank && !board[sq(f, r + 2 * dir)]) {
            out.push({ from: from, to: sq(f, r + 2 * dir), capture: false });
          }
        }
        [-1, 1].forEach(function (d) {
          var ff = f + d, rr = r + dir;
          if (!inside(ff, rr)) return;
          var target = board[sq(ff, rr)];
          if (target && colorOf(target) !== me) out.push({ from: from, to: sq(ff, rr), capture: true });
        });
        return out;
      }

      if (t === 'n') {
        [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
          .forEach(function (d) { push(out, from, f + d[0], r + d[1], board, me); });
        return out;
      }

      if (t === 'k') {
        [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
          .forEach(function (d) { push(out, from, f + d[0], r + d[1], board, me); });
        return out;
      }

      var dirs = [];
      if (t === 'r' || t === 'q') dirs = dirs.concat([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (t === 'b' || t === 'q') dirs = dirs.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);

      dirs.forEach(function (d) {
        var ff = f + d[0], rr = r + d[1];
        while (inside(ff, rr)) {
          var target = board[sq(ff, rr)];
          if (!target) {
            out.push({ from: from, to: sq(ff, rr), capture: false });
          } else {
            if (colorOf(target) !== me) out.push({ from: from, to: sq(ff, rr), capture: true });
            break;
          }
          ff += d[0];
          rr += d[1];
        }
      });
      return out;
    }

    function apply(fen, from, to) {
      var parts = String(fen).split(' ');
      var pos = parse(fen);
      var board = pos.board;
      var piece = board[from];
      if (!piece) return fen;
      delete board[from];
      board[to] = piece;
      if (piece === 'P' && to.charAt(1) === '8') board[to] = 'Q';
      if (piece === 'p' && to.charAt(1) === '1') board[to] = 'q';

      var rows = [];
      for (var r = 8; r >= 1; r--) {
        var row = '';
        var empty = 0;
        for (var f = 0; f < 8; f++) {
          var p = board[FILES.charAt(f) + r];
          if (p) {
            if (empty) { row += empty; empty = 0; }
            row += p;
          } else {
            empty++;
          }
        }
        if (empty) row += empty;
        rows.push(row);
      }
      parts[0] = rows.join('/');
      parts[1] = pos.turn === 'w' ? 'b' : 'w';
      return parts.join(' ');
    }

    return { parse: parse, moves: moves, apply: apply, colorOf: colorOf };
  })();

  /* ==========================================================
     АДАПТЕР НАД chess.js
     ========================================================== */
  var ChessJsAdapter = (function () {
    var Ctor = window.Chess;
    if (typeof Ctor !== 'function') return null;

    function game(fen) { return new Ctor(fen); }

    try {
      var probe = game('8/8/8/8/8/8/8/K6k w - - 0 1');
      if (!probe || typeof probe.moves !== 'function') return null;
    } catch (e) {
      return null;
    }

    return {
      parse: function (fen) {
        try {
          var g = game(fen);
          var rows = g.board();
          var out = {};
          for (var r = 0; r < 8; r++) {
            for (var f = 0; f < 8; f++) {
              var cell = rows[r][f];
              if (!cell) continue;
              var sq = 'abcdefgh'.charAt(f) + (8 - r);
              out[sq] = cell.color === 'w' ? String(cell.type).toUpperCase() : String(cell.type);
            }
          }
          return { board: out, turn: g.turn() };
        } catch (e) {
          return MiniChess.parse(fen);
        }
      },

      moves: function (fen, from) {
        try {
          var g = game(fen);
          var list = g.moves({ square: from, verbose: true }) || [];
          return list.map(function (m) {
            var flags = String(m.flags || '');
            return {
              from: m.from,
              to: m.to,
              capture: flags.indexOf('c') !== -1 || flags.indexOf('e') !== -1
            };
          });
        } catch (e) {
          return MiniChess.moves(fen, from);
        }
      },

      apply: function (fen, from, to) {
        try {
          var g = game(fen);
          var made = g.move({ from: from, to: to, promotion: 'q' });
          if (!made) return fen;
          return g.fen();
        } catch (e) {
          return MiniChess.apply(fen, from, to);
        }
      },

      colorOf: function (p) { return p === p.toUpperCase() ? 'w' : 'b'; }
    };
  })();

  var Chess = (typeof ChessLite !== 'undefined' && ChessLite && ChessLite.parse)
    ? ChessLite
    : (ChessJsAdapter || MiniChess);

  /* ==========================================================
     ЗВУК (необязательный: доска стучит фигурой при выборе)
     ========================================================== */
  function play(name) {
    try {
      if (typeof sfx === 'undefined' || !sfx) return;
      if (sfx.enabled === false) return;
      if (typeof sfx.init === 'function' && !sfx.ctx) sfx.init();
      if (typeof sfx[name] === 'function') sfx[name]();
    } catch (e) {}
  }

  /* ==========================================================
     ПРОВЕРКА ХОДА
     ========================================================== */
  function isSolvable(fen, from, to) {
    if (!fen || !from || !to) return false;
    try {
      var list = Chess.moves(fen, from);
      for (var i = 0; i < list.length; i++) {
        if (list[i].to === to) return true;
      }
    } catch (e) {}
    return false;
  }

  /* ==========================================================
     ПРЕДЗАГРУЗКА ФИГУР
     ========================================================== */
  var piecesWarmed = false;

  function preloadPieces(theme) {
    if (piecesWarmed) return;
    piecesWarmed = true;

    var t = theme || window.DUEL_BOARD_THEME || DEFAULT_THEME;
    if (!t || t.indexOf('{piece}') === -1) return;

    ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].forEach(function (p) {
      var img = new Image();
      img.decoding = 'async';
      img.src = t.replace('{piece}', p);
    });
  }

  /* ==========================================================
     ДОСКА НА chessboard.js — как в дуэли
     ========================================================== */
  var GLYPH = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
  };

  function createDuelBoard(host, fen, opts) {
    opts = opts || {};
    var $ = window.jQuery;
    var Ctor = window.Chess;

    if (!host) return null;
    if (typeof window.Chessboard !== 'function' || !$ || typeof Ctor !== 'function') return null;

    if (!host.id) host.id = 'bk-board-' + Math.random().toString(36).slice(2, 7);
    host.classList.add('tmq-strike');
    host.innerHTML = '';

    var game;
    try { game = new Ctor(fen); } catch (e) { return null; }
    if (!game || typeof game.moves !== 'function' || typeof game.get !== 'function') return null;

    var theme = window.DUEL_BOARD_THEME || DEFAULT_THEME;
    var board;
    try {
      board = window.Chessboard(host.id, {
        position: fen,
        draggable: false,
        showNotation: true,
        /* opts.orientation фиксирует сторону. Без него доска
           повёрнута к тому, чей ход. */
        orientation: opts.orientation || (game.turn() === 'w' ? 'white' : 'black'),
        pieceTheme: theme
      });
    } catch (e) {
      return null;
    }
    if (!board) return null;

    var $host = $(host);
    var selected = null;
    var locked = false;
    var HINT = 'tmq-hint-sel tmq-hint-sq tmq-hint-cap';

    function cell(square) {
      return $host.find('[data-square="' + square + '"]');
    }

    function clearHints() {
      $host.find('.tmq-hint-sel, .tmq-hint-sq, .tmq-hint-cap').removeClass(HINT);
      selected = null;
    }

    function shake() {
      host.classList.remove('is-shake');
      void host.offsetWidth;
      host.classList.add('is-shake');
      setTimeout(function () { host.classList.remove('is-shake'); }, 460);
    }

    function select(square) {
      clearHints();
      var piece = game.get(square);
      if (!piece || piece.color !== game.turn()) return false;

      selected = square;
      cell(square).addClass('tmq-hint-sel');
      game.moves({ square: square, verbose: true }).forEach(function (m) {
        cell(m.to).addClass(game.get(m.to) ? 'tmq-hint-cap' : 'tmq-hint-sq');
      });
      play('playMove');
      return true;
    }

    function commit(from, to) {
      var ok = !opts.solution || (from === opts.solution.from && to === opts.solution.to);
      var made;
      try { made = game.move({ from: from, to: to, promotion: 'q' }); } catch (e) { made = null; }
      if (!made) { clearHints(); return; }

      board.position(game.fen(), false);
      clearHints();

      if (ok) {
        locked = true;
        if (opts.onResult) setTimeout(function () { opts.onResult(true, from, to); }, 200);
        return;
      }

      locked = true;
      shake();
      if (opts.onResult) opts.onResult(false, from, to);
      setTimeout(function () {
        try { game.undo(); } catch (e) {}
        board.position(game.fen(), false);
        locked = false;
      }, 620);
    }

    function onSquare(ev) {
      if (locked) return;
      var square = $(ev.currentTarget).attr('data-square');
      if (!square) return;
      if (ev.preventDefault) ev.preventDefault();

      if (selected) {
        if (square === selected) { clearHints(); return; }
        var legal = game.moves({ square: selected, verbose: true })
          .some(function (m) { return m.to === square; });
        if (legal) { commit(selected, square); return; }
      }

      var piece = game.get(square);
      if (piece && piece.color === game.turn()) { select(square); return; }
      clearHints();
    }

    $host.off('click.bkBoard', '.square-55d63');
    $host.on('click.bkBoard', '.square-55d63', onSquare);

    function resize() { try { board.resize(); } catch (e) {} }
    setTimeout(resize, 60);
    setTimeout(resize, 220);

    return {
      el: host,
      getFen: function () { return game.fen(); },
      setFen: function (f) {
        try { game.load(f); } catch (e) {}
        try { board.position(f, false); } catch (e) {}
        clearHints();
        locked = false;
        resize();
      },
      resize: resize,
      destroy: function () {
        $host.off('click.bkBoard');
        try { board.destroy(); } catch (e) {}
        host.innerHTML = '';
      }
    };
  }

  /* ==========================================================
     ВСТРОЕННАЯ CSS-ДОСКА — если chessboard.js недоступен
     ========================================================== */
  function createCssBoard(host, fen, opts) {
    opts = opts || {};
    var files = 'abcdefgh';
    var curFen = fen;
    var pos = Chess.parse(curFen);
    var selected = null;
    var locked = false;
    var cells = {};

    var grid = document.createElement('div');
    grid.className = 'tmq-board';
    host.innerHTML = '';
    host.appendChild(grid);

    function mkLabel(cls, text) {
      var i = document.createElement('i');
      i.className = 'tmq-lbl ' + cls;
      i.textContent = text;
      return i;
    }

    function paint() {
      grid.innerHTML = '';
      cells = {};

      /* opts.orientation фиксирует сторону, иначе — по ходу */
      var flipped = opts.orientation
        ? (opts.orientation === 'black')
        : (pos.turn === 'b');

      for (var row = 0; row < 8; row++) {
        for (var col = 0; col < 8; col++) {
          var rank = flipped ? (row + 1) : (8 - row);
          var fileIdx = flipped ? (7 - col) : col;
          var sq = files.charAt(fileIdx) + rank;

          var cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'tmq-sq ' + (((fileIdx + rank) % 2 === 1) ? 'is-dark' : 'is-light');
          cell.setAttribute('data-sq', sq);
          cell.setAttribute('aria-label', 'Поле ' + sq);

          var piece = pos.board[sq];
          if (piece) {
            var span = document.createElement('span');
            span.className = 'tmq-pc ' + (piece === piece.toUpperCase() ? 'is-w' : 'is-b');
            span.textContent = GLYPH[piece] || '';
            cell.appendChild(span);
          }
          if (col === 0) cell.appendChild(mkLabel('tmq-lbl-rank', String(rank)));
          if (row === 7) cell.appendChild(mkLabel('tmq-lbl-file', files.charAt(fileIdx)));

          cells[sq] = cell;
          grid.appendChild(cell);
        }
      }
    }

    function clearMarks() {
      for (var sq in cells) {
        if (!Object.prototype.hasOwnProperty.call(cells, sq)) continue;
        cells[sq].classList.remove('is-sel');
        var dots = cells[sq].querySelectorAll('.tmq-dot, .tmq-ring');
        for (var i = 0; i < dots.length; i++) dots[i].parentNode.removeChild(dots[i]);
      }
      selected = null;
    }

    function select(sq) {
      clearMarks();
      selected = sq;
      cells[sq].classList.add('is-sel');
      var list = Chess.moves(curFen, sq);
      for (var i = 0; i < list.length; i++) {
        var target = cells[list[i].to];
        if (!target) continue;
        var mark = document.createElement('i');
        mark.className = list[i].capture ? 'tmq-ring' : 'tmq-dot';
        target.appendChild(mark);
      }
      play('playMove');
    }

    function commit(from, to) {
      locked = true;
      clearMarks();
      var correct = !opts.solution || (from === opts.solution.from && to === opts.solution.to);

      if (correct) {
        if (cells[from]) cells[from].classList.add('is-ok-from');
        if (cells[to]) cells[to].classList.add('is-ok-to');
        var next = Chess.apply(curFen, from, to);
        setTimeout(function () {
          curFen = next;
          pos = Chess.parse(curFen);
          paint();
          if (cells[from]) cells[from].classList.add('is-ok-from');
          if (cells[to]) cells[to].classList.add('is-ok-to');
          if (opts.onResult) opts.onResult(true, from, to);
        }, 220);
      } else {
        if (cells[from]) cells[from].classList.add('is-bad-from');
        if (cells[to]) cells[to].classList.add('is-bad-to');
        host.classList.remove('is-shake');
        void host.offsetWidth;
        host.classList.add('is-shake');
        if (opts.onResult) opts.onResult(false, from, to);
        setTimeout(function () {
          for (var sq in cells) {
            if (!Object.prototype.hasOwnProperty.call(cells, sq)) continue;
            cells[sq].classList.remove('is-bad-from', 'is-bad-to');
          }
          locked = false;
        }, 780);
      }
    }

    grid.addEventListener('click', function (e) {
      var cell = e.target.closest ? e.target.closest('.tmq-sq') : null;
      if (!cell || locked) return;
      var sq = cell.getAttribute('data-sq');
      var piece = pos.board[sq];

      if (selected && sq === selected) { clearMarks(); return; }
      if (selected) {
        var list = Chess.moves(curFen, selected);
        for (var i = 0; i < list.length; i++) {
          if (list[i].to === sq) { commit(selected, sq); return; }
        }
      }
      if (piece && Chess.colorOf(piece) === pos.turn) { select(sq); return; }
      clearMarks();
    });

    var sizeTries = 0;
    function syncSize() {
      var w = host.clientWidth || grid.getBoundingClientRect().width;
      if (!w) {
        if (sizeTries++ < 40) requestAnimationFrame(syncSize);
        return;
      }
      grid.style.height = Math.round(w) + 'px';
    }

    paint();
    syncSize();

    if (typeof ResizeObserver !== 'undefined') {
      try {
        var ro = new ResizeObserver(syncSize);
        ro.observe(host);
      } catch (e) {}
    }
    window.addEventListener('resize', syncSize);
    setTimeout(syncSize, 60);

    return {
      el: grid,
      getFen: function () { return curFen; },
      setFen: function (f) {
        curFen = f;
        pos = Chess.parse(f);
        locked = false;
        clearMarks();
        paint();
        syncSize();
      },
      resize: syncSize,
      destroy: function () { host.innerHTML = ''; }
    };
  }

  /* ==========================================================
     ТОЧКА ВХОДА
     ========================================================== */
  function create(host, fen, opts) {
    opts = opts || {};
    if (!host) return null;

    try {
      var made = createDuelBoard(host, fen, opts);
      if (made && host.querySelector('.board-b72b1')) return made;
      if (made) {
        try { made.destroy(); } catch (e) {}
        host.innerHTML = '';
      }
    } catch (e) {
      host.innerHTML = '';
    }

    return createCssBoard(host, fen, opts);
  }

  window.BoardKit = {
    create: create,
    chess: Chess,
    isSolvable: isSolvable,
    preloadPieces: preloadPieces,
    glyph: GLYPH
  };
})();