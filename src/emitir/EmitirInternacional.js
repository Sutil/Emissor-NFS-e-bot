const { Emitir } = require('./Emitir');
const {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  AGUARDA_EXPORTACAO_MS,
  AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
} = require('./dom-helpers');

// Perfil fixo de classificação usado para toda exportação de serviço a
// clientes internacionais: sem vínculo societário com o tomador, sem uso de
// mecanismos de apoio/fomento ao Comércio Exterior e sem movimentação de
// bens. Ver docs/superpowers/plans para o contexto da decisão.
const TOMADOR_MOTIVO_NIF = 'Não exigência do NIF';
const EXPORTACAO_MOTIVO_NAO_TRIBUTACAO = 'Exportação de Serviço';
// Confirmado ao vivo contra o dropdown real do portal. Outra opção
// plausível ("Transfronteiriço") foi tentada primeiro e se mostrou incorreta.
const EXPORTACAO_MODO_PRESTACAO = 'Consumo no Exterior';
const EXPORTACAO_VINCULO_PRESTACAO = 'Sem vínculo';
const EXPORTACAO_MECANISMO_APOIO = 'Nenhum';
const EXPORTACAO_MOVIMENTACAO_BENS = 'Não';
// Exportação de serviço para o exterior é isenta de PIS/COFINS, por isso
// difere do valor do fluxo nacional ('Operação Tributável com Alíquota
// Básica') e por isso os campos de alíquota PIS/COFINS e IRRF/CSLL são
// pulados inteiramente em preencherTributacao para esta classe.
const TRIBUTACAO_SITUACAO = 'Operação sem Incidência da Contribuição';
const TRIBUTACAO_TIPO_RETENCAO = 'PIS/COFINS/CSLL Não Retidos';

function camposTomadorInternacional(cliente) {
  return {
    '#Tomador_Nome': cliente.nome,
    '#Tomador_EnderecoExterior_Logradouro': cliente.endereco.logradouro,
    '#Tomador_EnderecoExterior_Numero': cliente.endereco.numero,
    '#Tomador_EnderecoExterior_Complemento': cliente.endereco.complemento || '',
    '#Tomador_EnderecoExterior_Bairro': cliente.endereco.bairro,
    '#Tomador_EnderecoExterior_Cidade': cliente.endereco.cidade,
    '#Tomador_EnderecoExterior_CodigoEnderecamentoPostal': cliente.endereco.codigoPostal,
    '#Tomador_EnderecoExterior_EstadoProvinciaRegiao': cliente.endereco.estadoProvincia,
  };
}

class EmitirInternacional extends Emitir {
  static montarServico({ config, valor, valorEstrangeiro, moeda, invoice }) {
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
      throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
    }
    return {
      descricao: config.servicoDescricaoInternacional.replace('{INVOICE}', invoice),
      valor,
      aliquota: config.aliquotaInternacional,
      valorEstrangeiro,
      moeda,
    };
  }

  async preencherTomador(page) {
    const { cliente } = this;
    await page.goto(EMISSAO_COMPLETA_URL);

    await page.waitForLoadState('networkidle');
    
    await page.fill('#DataCompetencia', hojeFormatado());
    await page.locator('#DataCompetencia').blur();
    await page.waitForTimeout(AGUARDA_RADIO_MS);

    // O portal só exibe esta pergunta depois da data de competência preenchida.
    await marcarRadio(page, 'PreencherInfoIBSCBS', '1');
    await page.waitForTimeout(AGUARDA_RADIO_MS);

    // Quem emite é sempre o prestador. Sem isso os campos do tomador ficam desabilitados.
    await marcarRadio(page, 'TipoEmitente', '1');
    await page.waitForTimeout(AGUARDA_RADIO_MS);

    await marcarRadio(page, 'Tomador.LocalDomicilio', '2');
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await marcarRadio(page, 'Tomador.NIFInformado', '0');
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await selecionarChosen(page, 'Tomador_MotivoNaoInformacaoNIF', TOMADOR_MOTIVO_NIF);

    const campos = camposTomadorInternacional(cliente);
    for (const [seletor, valor] of Object.entries(campos)) {
      const locator = page.locator(seletor);
      if ((await locator.count()) === 0) {
        throw new Error(`Campo do Tomador (internacional) não encontrado: ${seletor}`);
      }
      await locator.fill(valor ?? '');
    }
    await selecionarChosen(page, 'Tomador_EnderecoExterior_CodigoPais', cliente.endereco.pais);

    await marcarRadio(page, 'EhCompraGovernamental', '0');
    await page.waitForTimeout(AGUARDA_RADIO_MS);

    await marcarRadio(page, 'DestinatarioEhOAdquirente', '1');
    await page.waitForTimeout(AGUARDA_RADIO_MS);

    await avancar(page, 'Etapa Pessoas');
  }

  async preencherServico(page) {
    const { config, cliente, servico } = this;

    await selecionarSelect2(
      page,
      'LocalPrestacao_CodigoMunicipioPrestacao',
      config.municipioPrestacaoBusca,
      config.municipioPrestacaoNome
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarSelect2(
      page,
      'ServicoPrestado_CodigoTributacaoNacional',
      config.codigoTributacaoBuscaInternacional,
      config.codigoTributacaoNomeInternacional
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarChosen(
      page,
      'ServicoPrestado_CodigoComplementarMunicipal',
      config.codigoComplementarMunicipalNomeInternacional
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await marcarRadio(page, 'ServicoPrestado.HaExportacaoImunidadeNaoIncidencia', '1');
    await page.waitForTimeout(AGUARDA_EXPORTACAO_MS);

    await selecionarChosen(page, 'ServicoPrestado_MotivoNaoTributacao', EXPORTACAO_MOTIVO_NAO_TRIBUTACAO);
    await page.waitForTimeout(AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS);

    await selecionarChosen(page, 'ServicoPrestado_CodigoPaisResultado', cliente.endereco.pais);
    await selecionarChosen(page, 'ServicoPrestado_CodigoNBS', config.codigoNbsNome);
    // Situação e classificação ficam nesta etapa; o indicador de operação só
    // é liberado pelo portal depois delas.
    await selecionarChosen(page, 'ServicoPrestado_CodigoSituacaoTributaria', config.codigoSituacaoTributariaNomeInternacional);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarChosen(page, 'ServicoPrestado_CodigoClassificacaoTributaria', config.codigoClassificacaoTributariaNomeInternacional);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    // Na exportação o portal costuma deixar este campo desabilitado (opcional).
    const indOp = page.locator('#ServicoPrestado_CodigoIndOp_chosen');
    if (!(await indOp.getAttribute('class')).includes('chosen-disabled')) {
      await selecionarChosen(page, 'ServicoPrestado_CodigoIndOp', config.codigoIndOpNomeInternacional);
    }

    await page.fill('#ServicoPrestado_Descricao', servico.descricao);
    await page.locator('#ServicoPrestado_Descricao').blur();

    await selecionarChosen(page, 'ComercioExterior_ModoPrestacao', EXPORTACAO_MODO_PRESTACAO);
    await selecionarChosen(page, 'ComercioExterior_VinculoPrestacao', EXPORTACAO_VINCULO_PRESTACAO);
    // A lista de moedas usa o código do Banco Central (ex: 220 = USD), não o ISO 4217.
    const moeda = page.locator(`#ComercioExterior_TipoMoeda option[value="${servico.moeda}"]`);
    if ((await moeda.count()) === 0) {
      throw new Error(`Moeda "${servico.moeda}" não existe no portal. Use o código do Banco Central, ex: 220 para USD, 978 para EUR`);
    }
    await selecionarChosen(page, 'ComercioExterior_TipoMoeda', (await moeda.textContent()).trim());
    await page.fill('#ComercioExterior_ValorTotalFatura', paraMoeda(servico.valorEstrangeiro));
    await selecionarChosen(page, 'ComercioExterior_MecanismoApoioPrestador', EXPORTACAO_MECANISMO_APOIO);
    await selecionarChosen(page, 'ComercioExterior_MecanismoApoioTomador', EXPORTACAO_MECANISMO_APOIO);
    await selecionarChosen(page, 'ComercioExterior_MovimentacaoTempBens', EXPORTACAO_MOVIMENTACAO_BENS);
    await marcarRadio(page, 'ComercioExterior.CompartilharComMDIC', '0');

    await avancar(page, 'Etapa Serviço');
  }

  async preencherTributacao(page) {
    const { config, servico } = this;

    await page.fill('#Valores_ValorServico', paraMoeda(servico.valor));
    await page.locator('#Valores_ValorServico').blur();
    await page.waitForTimeout(1000);

    for (const nome of ['ISSQN.HaSuspensao', 'ISSQN.HaRetencao', 'ISSQN.HaBeneficioMunicipal']) {
      const jaMarcado = await page.locator(`input[name="${nome}"][value="0"]`).isChecked();
      if (!jaMarcado) {
        await marcarRadio(page, nome, '0');
      }
    }
    await page.waitForTimeout(AGUARDA_RADIOS_TRIBUTACAO_MS);

    await selecionarChosen(page, 'TributacaoFederal_PISCofins_SituacaoTributaria', TRIBUTACAO_SITUACAO);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarChosen(page, 'TributacaoFederal_PISCofins_TipoRetencao', TRIBUTACAO_TIPO_RETENCAO);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await marcarRadio(page, 'ValorTributos.TipoValorTributos', '2');
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await page.fill('#ValorTributos_PercentualTotalFederal', paraMoeda(config.aliquotaInternacional));
    await page.fill('#ValorTributos_PercentualTotalMunicipal', '0');
    await page.fill('#ValorTributos_PercentualTotalEstadual', paraMoeda(config.tributosAproxEstadual));
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await avancar(page, 'Etapa Tributação');
  }
}

module.exports = { EmitirInternacional };
