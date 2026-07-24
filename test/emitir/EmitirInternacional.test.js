const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirInternacional } = require('../../src/emitir/EmitirInternacional');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricaoInternacional: 'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice {INVOICE}.',
  aliquotaInternacional: 0,
};

test('montarServico usa o template internacional com o invoice, nao o SERVICO_DESCRICAO', () => {
  const servico = EmitirInternacional.montarServico({
    config,
    valor: 1000,
    valorEstrangeiro: 200,
    moeda: '840',
    invoice: 'INV-2026-001',
  });
  assert.equal(
    servico.descricao,
    'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice INV-2026-001.'
  );
  assert.equal(servico.valorEstrangeiro, 200);
  assert.equal(servico.moeda, '840');
});

test('montarServico usa a aliquota fixa do config', () => {
  const servico = EmitirInternacional.montarServico({
    config: { ...config, aliquotaInternacional: 5 },
    valor: 1000,
    valorEstrangeiro: 200,
    moeda: '840',
    invoice: 'INV-1',
  });
  assert.equal(servico.aliquota, 5);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(
    () => EmitirInternacional.montarServico({ config, valor: 0, invoice: 'X' }),
    /Valor inválido/
  );
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirInternacional({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
