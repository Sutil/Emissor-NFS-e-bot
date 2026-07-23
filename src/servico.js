function montarServico({ config, cliente, valor }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }
  const aliquota = cliente.tipo === 'internacional'
    ? config.aliquotaInternacional
    : config.aliquotaNacional;

  return {
    codigo: config.servicoCodigo,
    descricao: config.servicoDescricao,
    valor,
    aliquota,
  };
}

module.exports = { montarServico };
