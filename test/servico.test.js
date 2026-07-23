const test = require('node:test');
const assert = require('node:assert/strict');
const { montarServico } = require('../src/servico');

const config = {
  servicoCodigo: '0000',
  servicoDescricao: 'Consultoria',
  aliquotaNacional: 2.5,
  aliquotaInternacional: 0,
};

test('usa aliquota nacional para cliente nacional', () => {
  const servico = montarServico({ config, cliente: { tipo: 'nacional' }, valor: 1000 });
  assert.equal(servico.aliquota, 2.5);
  assert.equal(servico.valor, 1000);
  assert.equal(servico.codigo, '0000');
  assert.equal(servico.descricao, 'Consultoria');
});

test('usa aliquota internacional para cliente internacional', () => {
  const servico = montarServico({ config, cliente: { tipo: 'internacional' }, valor: 1000 });
  assert.equal(servico.aliquota, 0);
});

test('rejeita valor zero', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: 0 }),
    /Valor inválido/
  );
});

test('rejeita valor negativo', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: -5 }),
    /Valor inválido/
  );
});

test('rejeita valor nao numerico', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: NaN }),
    /Valor inválido/
  );
});
