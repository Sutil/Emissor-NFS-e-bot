const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarResumo } = require('../src/review');

test('formatarResumo inclui todos os dados relevantes (aliquota internacional)', () => {
  const resumo = formatarResumo({
    cliente: { nome: 'Acme Ltda', cpfCnpj: '00000000000191', tipo: 'internacional' },
    servico: { valor: 1500.5, valorEstrangeiro: 300, moeda: '840', aliquota: 2.5, descricao: 'Consultoria' },
  });
  assert.match(resumo, /Acme Ltda/);
  assert.match(resumo, /00000000000191/);
  assert.match(resumo, /internacional/);
  assert.match(resumo, /1500\.50/);
  assert.match(resumo, /300\.00/);
  assert.match(resumo, /840/);
  assert.match(resumo, /2\.5%/);
  assert.match(resumo, /Consultoria/);
});

test('formatarResumo indica que a aliquota nacional e calculada pelo site', () => {
  const resumo = formatarResumo({
    cliente: { nome: 'Acme Ltda', cpfCnpj: '00000000000191', tipo: 'nacional' },
    servico: { valor: 1500.5, aliquota: null, descricao: 'Consultoria' },
  });
  assert.match(resumo, /calculada automaticamente pelo site/);
});
