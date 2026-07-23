const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// Descricao de clientes internacionais nao usa o template configuravel em
// SERVICO_DESCRICAO (esse e' especifico do servico prestado a clientes
// nacionais) - e' sempre este texto fixo, com o numero do invoice do contrato.
const DESCRICAO_INTERNACIONAL_TEMPLATE =
  'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice {INVOICE}';

function montarDescricao(template, data = new Date()) {
  return template
    .replace('{MES}', MESES[data.getMonth()])
    .replace('{ANO}', String(data.getFullYear()));
}

function montarDescricaoInternacional(invoice) {
  return DESCRICAO_INTERNACIONAL_TEMPLATE.replace('{INVOICE}', invoice);
}

function montarServico({ config, cliente, valor, valorEstrangeiro, moeda, invoice, data }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }

  // Para clientes nacionais a aliquota do ISSQN e calculada automaticamente
  // pelo proprio site a partir do codigo de tributacao - so sabemos o valor
  // real depois de preencher o formulario (ver wizard.js). Para internacional
  // usamos o valor fixo configurado.
  const aliquota = cliente.tipo === 'internacional' ? config.aliquotaInternacional : null;

  const descricao = cliente.tipo === 'internacional'
    ? montarDescricaoInternacional(invoice)
    : montarDescricao(config.servicoDescricao, data);

  const servico = {
    descricao,
    valor,
    aliquota,
  };

  if (cliente.tipo === 'internacional') {
    servico.valorEstrangeiro = valorEstrangeiro;
    servico.moeda = moeda;
  }

  return servico;
}

module.exports = { montarServico, montarDescricao };
