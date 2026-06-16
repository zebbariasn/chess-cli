const readline = require('readline');
const { startGame } = require('./src/game');

const rl = readline.createInterface({
  input:    process.stdin,
  output:   process.stdout,
  terminal: true,
});

rl.on('close', () => {
  process.stdout.write('\n  ¡Hasta luego!\n\n');
  process.exit(0);
});

process.on('SIGINT', () => {
  process.stdout.write('\n  ¡Hasta luego!\n\n');
  process.exit(0);
});

startGame(rl);
