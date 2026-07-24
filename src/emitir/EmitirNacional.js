const { Emitir } = require('./Emitir');
const {
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
} = require('./fluxos-compartilhados');

const TIPO_RETENCAO = 'PIS/COFINS/CSLL Retidos';

class EmitirNacional extends Emitir {
  static montarServico({ config, valor, data }) {
    return montarServicoNacional({ config, valor, data });
  }

  async preencherTomador(page) {
    return preencherTomadorNacional(page, this.cliente);
  }

  async preencherServico(page) {
    return preencherServicoNacional(page, this.config, this.servico);
  }

  async preencherTributacao(page) {
    return preencherTributacaoNacional(page, this.config, this.servico, { tipoRetencao: TIPO_RETENCAO });
  }
}

module.exports = { EmitirNacional };
