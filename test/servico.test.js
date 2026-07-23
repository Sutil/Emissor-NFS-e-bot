const test = require('node:test');
const assert = require('node:assert/strict');
const { montarServico, montarDescricao } = require('../src/servico');

const config = {
  servicoDescricao: 'Referente ao mês de {MES} de {ANO}.',
  aliquotaInternacional: 0,
};

test('nacional: aliquota nao e pre-definida (calculada pelo site)', () => {
  const servico = montarServico({ config, cliente: { tipo: 'nacional' }, valor: 1000 });
  assert.equal(servico.aliquota, null);
  assert.equal(servico.valor, 1000);
});

test('internacional: usa aliquota fixa do config', () => {
  const servico = montarServico({ config: { ...config, aliquotaInternacional: 5 }, cliente: { tipo: 'internacional' }, valor: 1000 });
  assert.equal(servico.aliquota, 5);
});

test('internacional: descricao usa o template fixo com o invoice, nao o SERVICO_DESCRICAO', () => {
  const servico = montarServico({
    config,
    cliente: { tipo: 'internacional' },
    valor: 1000,
    invoice: 'INV-2026-001',
  });
  assert.equal(
    servico.descricao,
    'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice INV-2026-001'
  );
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

test('montarDescricao substitui mes e ano', () => {
  const descricao = montarDescricao('Serviço de {MES} de {ANO}.', new Date(2026, 6, 23));
  assert.equal(descricao, 'Serviço de julho de 2026.');
});

test('montarServico aplica o template de descricao usando a data informada', () => {
  const servico = montarServico({ config, cliente: { tipo: 'nacional' }, valor: 100, data: new Date(2026, 0, 15) });
  assert.equal(servico.descricao, 'Referente ao mês de janeiro de 2026.');
});
