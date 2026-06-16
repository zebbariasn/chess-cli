const { Chess } = require('chess.js');
const { clearScreen, renderBoard, renderStatus, printBanner, printGameOver, printHelp } = require('./board');
const { getBestMove } = require('./ai');

const FG_RED  = '\x1b[31;1m';
const FG_DIM  = '\x1b[2m';
const RESET   = '\x1b[0m';

const DIFFICULTY_DEPTH = { 1: 1, 2: 2, 3: 3 };
const DIFFICULTY_LABEL = { 1: 'Fácil', 2: 'Normal', 3: 'Difícil' };

function question(rl, prompt) {
  return new Promise(resolve => rl.question(prompt, resolve));
}

function createGameState(mode, aiDepth) {
  return {
    chess:          new Chess(),
    mode,
    aiColor:        'b',
    aiDepth:        aiDepth || 3,
    capturedWhite:  [],
    capturedBlack:  [],
    lastMove:       null,
    hints:          null,
    hintSource:     null,
    running:        true,
  };
}

function clearHints(state) {
  state.hints      = null;
  state.hintSource = null;
}

function parseAndApplyMove(input, state) {
  const { chess } = state;
  let result;

  try {
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(input)) {
      result = chess.move({
        from:      input.slice(0, 2),
        to:        input.slice(2, 4),
        promotion: input[4] || 'q',
      });
    } else {
      result = chess.move(input);
    }
  } catch {
    process.stdout.write(`\n  ${FG_RED}Movimiento ilegal: "${input}". Inténtalo de nuevo.${RESET}\n`);
    return false;
  }

  if (result.captured) {
    const piece = { type: result.captured };
    if (result.color === 'w') state.capturedWhite.push(piece);
    else                      state.capturedBlack.push(piece);
  }

  state.lastMove = { from: result.from, to: result.to };
  clearHints(state);
  return true;
}

function handleHint(sq, state) {
  const { chess } = state;

  // Validate square format
  if (!/^[a-h][1-8]$/.test(sq)) {
    process.stdout.write(`\n  ${FG_RED}Casilla inválida: "${sq}". Usa formato como e2.${RESET}\n`);
    return;
  }

  const moves = chess.moves({ square: sq, verbose: true });
  if (moves.length === 0) {
    state.hintSource = null;
    state.hints      = null;
  } else {
    state.hintSource = sq;
    state.hints      = new Set(moves.map(m => m.to));
  }
}

function handleUndo(state) {
  const times = state.mode === 'ai' ? 2 : 1;
  for (let i = 0; i < times; i++) {
    const undone = state.chess.undo();
    if (!undone) break;
    const list = undone.color === 'w' ? state.capturedWhite : state.capturedBlack;
    if (undone.captured) list.pop();
  }
  state.lastMove = null;
  clearHints(state);
}

async function aiTurn(state) {
  process.stdout.write(`\n  ${FG_DIM}IA pensando...${RESET}\n`);
  await new Promise(resolve => setImmediate(resolve));

  const depth = DIFFICULTY_DEPTH[state.aiDepth] || 3;
  const best  = getBestMove(state.chess, depth);
  if (!best) return;

  const result = state.chess.move(best);
  if (result.captured) state.capturedBlack.push({ type: result.captured });
  state.lastMove = { from: result.from, to: result.to };
}

async function gameLoop(rl, state) {
  while (state.running) {
    const { chess } = state;

    clearScreen();
    renderBoard(chess, { lastMove: state.lastMove, hints: state.hints, hintSource: state.hintSource });
    renderStatus(chess, state.capturedWhite, state.capturedBlack, {
      hints:      state.hints,
      hintSource: state.hintSource,
      difficulty: state.mode === 'ai' ? state.aiDepth : null,
    });

    if (chess.isGameOver()) {
      printGameOver(chess);
      const ans = await question(rl, '  ¿Jugar de nuevo? (s/n): ');
      if (ans.trim().toLowerCase() === 's') {
        const { mode, aiDepth } = state;
        Object.assign(state, createGameState(mode, aiDepth));
        continue;
      }
      state.running = false;
      break;
    }

    if (state.mode === 'ai' && chess.turn() === state.aiColor) {
      await aiTurn(state);
      continue;
    }

    const turnLabel = chess.turn() === 'w' ? 'Blancas' : 'Negras';
    const input = await question(rl, `  ${turnLabel} > `);
    const cmd   = input.trim().toLowerCase();

    if (!cmd) continue;
    if (cmd === 'quit' || cmd === 'q') { state.running = false; break; }
    if (cmd === 'new')  { const { mode, aiDepth } = state; Object.assign(state, createGameState(mode, aiDepth)); continue; }
    if (cmd === 'undo') { handleUndo(state); continue; }
    if (cmd === 'help') { printHelp(); await question(rl, '  Pulsa Enter para continuar...'); continue; }

    // Hint: ?e2
    if (cmd.startsWith('?')) {
      handleHint(cmd.slice(1).trim(), state);
      continue;
    }

    const moved = parseAndApplyMove(input.trim(), state);
    if (!moved) {
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  process.stdout.write('\n  ¡Hasta luego!\n\n');
  rl.close();
  process.exit(0);
}

async function startGame(rl) {
  clearScreen();
  printBanner();

  process.stdout.write('  Modos de juego:\n');
  process.stdout.write('    1) Jugador vs Jugador\n');
  process.stdout.write('    2) Jugador vs IA\n\n');

  let mode;
  while (!mode) {
    const ans = await question(rl, '  Elige modo (1 o 2): ');
    if (ans.trim() === '1')      mode = 'pvp';
    else if (ans.trim() === '2') mode = 'ai';
    else process.stdout.write('  Opción inválida. Escribe 1 o 2.\n');
  }

  let aiDepth = 3;
  if (mode === 'ai') {
    process.stdout.write('\n  Dificultad:\n');
    process.stdout.write('    1) Fácil   (IA comete errores)\n');
    process.stdout.write('    2) Normal  (IA decente)\n');
    process.stdout.write('    3) Difícil (IA fuerte)\n\n');

    let diff;
    while (!diff) {
      const ans = await question(rl, '  Elige dificultad (1, 2 o 3): ');
      if (['1','2','3'].includes(ans.trim())) diff = Number(ans.trim());
      else process.stdout.write('  Opción inválida. Escribe 1, 2 o 3.\n');
    }
    aiDepth = diff;
    process.stdout.write(`\n  Dificultad: ${DIFFICULTY_LABEL[aiDepth]}. ¡Buena suerte!\n`);
    await new Promise(r => setTimeout(r, 800));
  }

  const state = createGameState(mode, aiDepth);
  await gameLoop(rl, state);
}

module.exports = { startGame };
