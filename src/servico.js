const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function montarDescricao(template, data = new Date()) {
  return template
    .replace('{MES}', MESES[data.getMonth()])
    .replace('{ANO}', String(data.getFullYear()));
}

function montarServico({ config, cliente, valor, valorEstrangeiro, moeda, data }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }

  // Para clientes nacionais a aliquota do ISSQN e calculada automaticamente
  // pelo proprio site a partir do codigo de tributacao - so sabemos o valor
  // real depois de preencher o formulario (ver wizard.js). Para internacional
  // usamos o valor fixo configurado.
  const aliquota = cliente.tipo === 'internacional' ? config.aliquotaInternacional : null;

  const servico = {
    descricao: montarDescricao(config.servicoDescricao, data),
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
