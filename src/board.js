const RESET       = '\x1b[0m';
const BG_DARK     = '\x1b[48;5;94m';
const BG_LIGHT    = '\x1b[48;5;230m';
const BG_LAST     = '\x1b[48;5;148m';
const BG_SOURCE   = '\x1b[48;5;20m';
const BG_HINT     = '\x1b[48;5;22m';
const FG_WHITE    = '\x1b[34;1m';
const FG_BLACK    = '\x1b[30;1m';
const FG_RED      = '\x1b[31;1m';
const FG_YELLOW   = '\x1b[33;1m';
const FG_CYAN     = '\x1b[36;1m';
const FG_DIM      = '\x1b[2m';

const PIECES = {
  w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕', k: '♔' },
  b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' },
};

function clearScreen() {
  process.stdout.write('\x1b[2J\x1b[H');
}

function renderBoard(chess, { flipped = false, lastMove = null, hints = null, hintSource = null } = {}) {
  const board = chess.board();
  const lastSquares = lastMove ? new Set([lastMove.from, lastMove.to]) : new Set();

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const rankOrder = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];
  const fileOrder = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];

  let out = '\n';

  out += `   `;
  for (const fi of fileOrder) out += `  ${FG_DIM}${files[fi]}${RESET}  `;
  out += '\n';

  for (const ri of rankOrder) {
    const rank = 8 - ri;
    out += ` ${FG_DIM}${rank}${RESET} `;

    for (const fi of fileOrder) {
      const square  = files[fi] + rank;
      const isLight = (ri + fi) % 2 === 0;
      const cell    = board[ri][fi];

      let bg;
      if (square === hintSource)              bg = BG_SOURCE;
      else if (hints && hints.has(square))    bg = BG_HINT;
      else if (lastSquares.has(square))       bg = BG_LAST;
      else                                    bg = isLight ? BG_LIGHT : BG_DARK;

      if (cell) {
        const fg = cell.color === 'w' ? FG_WHITE : FG_BLACK;
        out += `${bg}${fg}  ${PIECES[cell.color][cell.type]}  ${RESET}`;
      } else {
        // Show a dot on hint squares to make them easier to spot
        const dot = (hints && hints.has(square)) ? `${bg}\x1b[97m  ·  ${RESET}` : `${bg}     ${RESET}`;
        out += dot;
      }
    }

    out += ` ${FG_DIM}${rank}${RESET}\n`;
  }

  out += `   `;
  for (const fi of fileOrder) out += `  ${FG_DIM}${files[fi]}${RESET}  `;
  out += '\n';

  process.stdout.write(out);
}

function renderStatus(chess, capturedWhite, capturedBlack, { hints = null, hintSource = null, difficulty = null } = {}) {
  const turn = chess.turn() === 'w' ? `${FG_WHITE}Blancas${RESET}` : `${FG_BLACK}Negras${RESET}`;
  let status = `\n  Turno: ${turn}`;

  if (difficulty) {
    const labels = { 1: 'Fácil', 2: 'Normal', 3: 'Difícil' };
    status += `  ${FG_DIM}[${labels[difficulty] || difficulty}]${RESET}`;
  }

  if (chess.inCheck()) {
    status += `  ${FG_RED}¡JAQUE!${RESET}`;
  }

  if (hintSource && hints) {
    status += `\n  ${FG_CYAN}Movimientos de ${hintSource}: ${hints.size} posibles${RESET}`;
  }

  const history = chess.history();
  if (history.length > 0) {
    status += `\n  Último: ${FG_CYAN}${history.slice(-4).join(' ')}${RESET}`;
  }

  if (capturedWhite.length > 0) {
    const pieces = capturedWhite.map(p => PIECES['b'][p.type]).join(' ');
    status += `\n  Capturadas por Blancas: ${pieces}`;
  }
  if (capturedBlack.length > 0) {
    const pieces = capturedBlack.map(p => PIECES['w'][p.type]).join(' ');
    status += `\n  Capturadas por Negras:  ${pieces}`;
  }

  status += `\n\n  ${FG_DIM}Movimiento: e2e4 | e4 | Nf3   Pista: ?e2   Comandos: undo, new, help, quit${RESET}\n`;
  process.stdout.write(status);
}

function printBanner() {
  const banner = `
${FG_YELLOW}╔═══════════════════════════════════════╗
║         ♔  AJEDREZ TERMINAL  ♚         ║
╚═══════════════════════════════════════╝${RESET}
`;
  process.stdout.write(banner);
}

function printGameOver(chess) {
  let msg;
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'Negras' : 'Blancas';
    msg = `${FG_RED}¡JAQUE MATE! Ganan las ${winner}.${RESET}`;
  } else if (chess.isStalemate()) {
    msg = `${FG_YELLOW}TABLAS por ahogado.${RESET}`;
  } else if (chess.isThreefoldRepetition()) {
    msg = `${FG_YELLOW}TABLAS por repetición triple.${RESET}`;
  } else if (chess.isInsufficientMaterial()) {
    msg = `${FG_YELLOW}TABLAS por material insuficiente.${RESET}`;
  } else if (chess.isDraw()) {
    msg = `${FG_YELLOW}TABLAS (regla de 50 movimientos).${RESET}`;
  } else {
    msg = `${FG_YELLOW}Partida terminada.${RESET}`;
  }
  process.stdout.write(`\n  ${msg}\n`);
}

function printHelp() {
  process.stdout.write(`
  ${FG_CYAN}AYUDA — Comandos disponibles:${RESET}
  ${FG_DIM}──────────────────────────────────────${RESET}
  Movimiento:   e2e4  (origen-destino)
                e4    (notación algebraica)
                Nf3   (notación algebraica)
                O-O   (enroque corto)
                O-O-O (enroque largo)
  Promoción:    e7e8q (añadir q/r/b/n al final)
  Pista:        ?e2   (muestra a dónde puede ir esa pieza)
  undo          Deshacer último movimiento
  new           Nueva partida
  help          Mostrar esta ayuda
  quit / q      Salir del juego
  ${FG_DIM}──────────────────────────────────────${RESET}\n
`);
}

module.exports = { clearScreen, renderBoard, renderStatus, printBanner, printGameOver, printHelp };
