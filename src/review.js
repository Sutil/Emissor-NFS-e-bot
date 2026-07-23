const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

function formatarResumo({ cliente, servico }) {
  const aliquota = servico.aliquota === null
    ? 'calculada automaticamente pelo site'
    : `${servico.aliquota}%`;
  const linhas = [
    '--- Resumo da NFS-e a emitir ---',
    `Cliente: ${cliente.nome} (${cliente.cpfCnpj})`,
    `Tipo: ${cliente.tipo}`,
    `Valor: R$ ${servico.valor.toFixed(2)}`,
  ];
  if (cliente.tipo === 'internacional') {
    linhas.push(`Valor em moeda estrangeira: ${servico.valorEstrangeiro.toFixed(2)} (código ${servico.moeda})`);
  }
  linhas.push(`Alíquota: ${aliquota}`, `Serviço: ${servico.descricao}`, '---------------------------------');
  return linhas.join('\n');
}

async function confirmarEmissao({ cliente, servico, screenshotPath }) {
  console.log(formatarResumo({ cliente, servico }));
  console.log(`Screenshot da revisão salvo em: ${screenshotPath}`);
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const resposta = await rl.question('Confirma a emissão? (s/N) ');
  rl.close();
  return resposta.trim().toLowerCase() === 's';
}

module.exports = { formatarResumo, confirmarEmissao };
