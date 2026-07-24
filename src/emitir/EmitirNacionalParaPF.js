const { Emitir } = require('./Emitir');
const {
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
} = require('./fluxos-compartilhados');

// Pessoa física nacional: Tomador e Serviço são preenchidos exatamente como
// para PJ (o campo de documento aceita CPF do mesmo jeito que CNPJ). A única
// diferença é a etapa Tributação: não há retenção de PIS/COFINS/CSLL - IRRF
// e Contribuições Sociais continuam calculados normalmente (1,5% e 4,65% do
// valor bruto), só o tipo de retenção muda.
const TIPO_RETENCAO = 'PIS/COFINS/CSLL Não Retidos';

class EmitirNacionalParaPF extends Emitir {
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

module.exports = { EmitirNacionalParaPF };
