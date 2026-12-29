const test = require('node:test');
const assert = require('node:assert/strict');
const { preencherTomadorNacional } = require('../../src/emitir/fluxos-compartilhados');
const { EmitirInternacional } = require('../../src/emitir/EmitirInternacional');

// O portal so exibe a pergunta "Preencher as informacoes IBS/CBS?" depois que a
// data de competencia e preenchida. O fluxo e interrompido no passo seguinte.
function paginaFalsa() {
  let dataPreenchida = false;
  let emitenteInformado = false;
  const nada = async () => {};
  return {
    goto: nada,
    waitForLoadState: nada,
    waitForTimeout: nada,
    async fill(seletor) {
      if (seletor === '#DataCompetencia') dataPreenchida = true;
    },
    locator(seletor) {
      const click = async () => {
        if (seletor.includes('PreencherInfoIBSCBS') && !dataPreenchida) throw new Error('radio oculto');
        if (seletor.includes('TipoEmitente"][value="1"')) emitenteInformado = true;
        if (seletor.includes('Tomador.LocalDomicilio')) {
          // Os campos do tomador ficam desabilitados ate o tipo de emitente ser informado.
          throw new Error(emitenteInformado ? 'fim do trecho' : 'tomador desabilitado');
        }
      };
      return { count: async () => 1, blur: nada, first: () => ({ click }) };
    },
  };
}

test('nacional preenche a data de competencia antes do radio IBS/CBS', async () => {
  await assert.rejects(preencherTomadorNacional(paginaFalsa(), {}), /fim do trecho/);
});

test('internacional preenche a data de competencia antes do radio IBS/CBS', async () => {
  const emissao = new EmitirInternacional({ config: {}, cliente: {}, servico: {} });
  await assert.rejects(emissao.preencherTomador(paginaFalsa()), /fim do trecho/);
});
