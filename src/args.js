const { parseArgs } = require('node:util');

function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      cliente: { type: 'string' },
      valor: { type: 'string' },
    },
    strict: false,
  });

  if (!values.cliente) {
    throw new Error('Uso: node emitir.js --cliente <id> --valor <valor>\nFaltando: --cliente');
  }
  if (!values.valor) {
    throw new Error('Uso: node emitir.js --cliente <id> --valor <valor>\nFaltando: --valor');
  }

  const valorNormalizado = values.valor.replace(',', '.');
  const valor = Number(valorNormalizado);
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new Error(`--valor inválido: "${values.valor}". Use um número maior que zero, ex: 1500.00`);
  }

  return { clienteId: values.cliente, valor };
}

module.exports = { parseCliArgs };
