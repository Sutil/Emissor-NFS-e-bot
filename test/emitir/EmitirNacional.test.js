const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirNacional } = require('../../src/emitir/EmitirNacional');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricao: 'Referente ao mês de {MES} de {ANO}.',
};

test('montarServico usa o template SERVICO_DESCRICAO e aliquota nula', () => {
  const servico = EmitirNacional.montarServico({ config, valor: 1000, data: new Date(2026, 0, 15) });
  assert.equal(servico.descricao, 'Referente ao mês de janeiro de 2026.');
  assert.equal(servico.valor, 1000);
  assert.equal(servico.aliquota, null);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(() => EmitirNacional.montarServico({ config, valor: 0 }), /Valor inválido/);
  assert.throws(() => EmitirNacional.montarServico({ config, valor: -5 }), /Valor inválido/);
  assert.throws(() => EmitirNacional.montarServico({ config, valor: NaN }), /Valor inválido/);
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirNacional({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
