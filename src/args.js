const { parseArgs } = require('node:util');

function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      cliente: { type: 'string' },
      valor: { type: 'string' },
      'valor-estrangeiro': { type: 'string' },
      moeda: { type: 'string' },
      invoice: { type: 'string' },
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

  let valorEstrangeiro;
  if (values['valor-estrangeiro'] !== undefined) {
    valorEstrangeiro = Number(values['valor-estrangeiro'].replace(',', '.'));
    if (!Number.isFinite(valorEstrangeiro) || valorEstrangeiro <= 0) {
      throw new Error(
        `--valor-estrangeiro inválido: "${values['valor-estrangeiro']}". Use um número maior que zero, ex: 100.00`
      );
    }
  }

  if (values.moeda !== undefined && !/^\d{3}$/.test(values.moeda)) {
    throw new Error(
      `--moeda inválida: "${values.moeda}". Use o código numérico ISO 4217 com 3 dígitos, ex: 840 para USD`
    );
  }

  return { clienteId: values.cliente, valor, valorEstrangeiro, moeda: values.moeda, invoice: values.invoice };
}

module.exports = { parseCliArgs };
