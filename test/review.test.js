const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarResumo } = require('../src/review');

test('formatarResumo inclui todos os dados relevantes', () => {
  const resumo = formatarResumo({
    cliente: { nome: 'Acme Ltda', cpfCnpj: '00000000000191', tipo: 'nacional' },
    servico: { valor: 1500.5, aliquota: 2.5, codigo: '0000', descricao: 'Consultoria' },
  });
  assert.match(resumo, /Acme Ltda/);
  assert.match(resumo, /00000000000191/);
  assert.match(resumo, /nacional/);
  assert.match(resumo, /1500\.50/);
  assert.match(resumo, /2\.5%/);
  assert.match(resumo, /0000 - Consultoria/);
});
