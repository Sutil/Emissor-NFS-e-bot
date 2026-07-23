const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

function formatarResumo({ cliente, servico }) {
  return [
    '--- Resumo da NFS-e a emitir ---',
    `Cliente: ${cliente.nome} (${cliente.cpfCnpj})`,
    `Tipo: ${cliente.tipo}`,
    `Valor: R$ ${servico.valor.toFixed(2)}`,
    `Alíquota: ${servico.aliquota}%`,
    `Serviço: ${servico.codigo} - ${servico.descricao}`,
    '---------------------------------',
  ].join('\n');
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
