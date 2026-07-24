const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirNacionalParaPF } = require('../../src/emitir/EmitirNacionalParaPF');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricao: 'Referente ao mês de {MES} de {ANO}.',
};

test('montarServico usa o mesmo template do nacional PJ e aliquota nula', () => {
  const servico = EmitirNacionalParaPF.montarServico({ config, valor: 1000, data: new Date(2026, 0, 15) });
  assert.equal(servico.descricao, 'Referente ao mês de janeiro de 2026.');
  assert.equal(servico.aliquota, null);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(() => EmitirNacionalParaPF.montarServico({ config, valor: 0 }), /Valor inválido/);
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirNacionalParaPF({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
