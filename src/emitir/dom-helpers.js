const EMISSAO_COMPLETA_URL = 'https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas';

// Tempos de espera empiricos, necessarios porque varios campos deste
// formulario disparam lookups/validacoes assincronas sem nenhum sinal de
// "carregando" que o Playwright possa aguardar diretamente.
const AGUARDA_RADIO_MS = 300;
const AGUARDA_LOOKUP_CNPJ_MS = 4000;
const AGUARDA_WIDGET_MS = 500;
const AGUARDA_RADIOS_TRIBUTACAO_MS = 1500;
const AGUARDA_AVANCAR_MS = 500;
const AGUARDA_CHOSEN_TENTATIVA_MS = 250;
const AGUARDA_EXPORTACAO_MS = 1000;
const AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS = 1000;

function hojeFormatado() {
  const hoje = new Date();
  const dia = String(hoje.getDate()).padStart(2, '0');
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${hoje.getFullYear()}`;
}

function paraMoeda(valor) {
  return valor.toFixed(2).replace('.', ',');
}

// Assume-se que qualquer mensagem com uma dessas classes visiveis na pagina
// significa que o formulario rejeitou o que foi preenchido. Verificado ao
// vivo em varias execucoes; se o site passar a usar essas classes para outro
// tipo de aviso permanente, isso passaria a bloquear o fluxo incorretamente.
async function lerErrosValidacao(page) {
  try {
    return await page.$$eval(
      '.field-validation-error, .alert-danger, .text-danger',
      (els) => els.map((e) => e.textContent.trim()).filter(Boolean)
    );
  } catch (err) {
    // Se a pagina estava navegando exatamente nesse instante (ex: o clique em
    // "Avançar" de fato funcionou e a proxima etapa ja estava carregando), o
    // contexto JS e destruido e o $$eval falha - isso significa sucesso, nao
    // erro de validacao, entao trata como "sem erros".
    if (err.message.includes('Execution context was destroyed')) {
      return [];
    }
    throw err;
  }
}

// Widget "Select2": input real fica com display:none, um <span class="select2-container">
// estilizado aparece ao lado. Clicar nesse span abre uma busca; digita-se o termo e
// clica-se no resultado. A busca e' assincrona (AJAX) e mostra um placeholder
// "Buscando..." enquanto carrega - e' preciso esperar esse placeholder sumir antes
// de procurar a opcao real, ou o match falha mesmo com a opcao certa a caminho.
async function selecionarSelect2(page, selectId, textoBusca, textoOpcao) {
  await page.locator(`#${selectId}`).locator('xpath=following-sibling::span[contains(@class,"select2-container")]').first().click();
  await page.locator('.select2-search__field').fill(textoBusca);
  await page.locator('.select2-results__option', { hasNotText: 'Buscando' }).first().waitFor({ state: 'visible', timeout: 8000 });
  const opcao = page.locator('.select2-results__option', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} buscando "${textoBusca}" (esperado: "${textoOpcao}")`);
  }
  try {
    await opcao.first().click({ timeout: 5000 });
  } catch (err) {
    // Quando o campo já vem preenchido com esse mesmo valor (ex: rascunho
    // retomado), a opção já está com aria-selected="true" antes do clique e o
    // Select2 não fecha o dropdown normalmente - o clique trava até o timeout.
    // Confirma pelo <select> real (mais estável que reconsultar a opção do
    // dropdown, que a essa altura pode já ter sido desmontada/re-renderizada)
    // se o valor desejado já está aplicado; se sim, só fecha o dropdown.
    const valorAtual = await page.locator(`#${selectId}`).locator('option:checked').textContent().catch(() => null);
    if (!valorAtual || !valorAtual.includes(textoOpcao)) {
      throw err;
    }
    await page.keyboard.press('Escape');
  }
}

// Widget "Chosen" (jQuery Chosen): mesma ideia do Select2, mas classes diferentes
// (div.chosen-container em vez de span.select2-container) e sem busca assíncrona -
// a lista de opções já vem pronta, só filtra pelo texto.
//
// Campos que só aparecem apos um toggle condicional (ex: um radio button) as vezes
// precisam de dois cliques - o primeiro so ativa o campo, o segundo de fato abre o
// dropdown (classe "chosen-with-drop"). Por isso o retry. A busca pela opcao e'
// escopada ao container "#id_chosen" especifico: a pagina pode ter mais de um
// widget Chosen com o mesmo texto de opcao (ex: Tomador e Intermediario), e um
// seletor global ".chosen-results li" acaba escolhendo o widget errado (fechado,
// fora da tela).
async function selecionarChosen(page, selectId, textoOpcao) {
  const container = page.locator(`#${selectId}_chosen`);
  const single = container.locator('a.chosen-single');
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    await single.click();
    await page.waitForTimeout(AGUARDA_CHOSEN_TENTATIVA_MS);
    const classe = await container.getAttribute('class');
    if (classe && classe.includes('chosen-with-drop')) break;
  }
  const opcao = container.locator('.chosen-results li', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} contendo "${textoOpcao}"`);
  }
  await opcao.first().click({ timeout: 5000 });
}

async function marcarRadio(page, name, value) {
  const label = page.locator(`label:has(input[name="${name}"][value="${value}"])`);
  if ((await label.count()) === 0) {
    throw new Error(`Radio "${name}" com valor "${value}" não encontrado`);
  }
  await label.first().click({ timeout: 10000 });
}

async function avancar(page, contexto) {
  const botao = page.locator('button:has-text("Avançar"), a:has-text("Avançar")').first();
  try {
    await botao.click({ timeout: 10000 });
  } catch (err) {
    const mensagens = await lerErrosValidacao(page);
    if (mensagens.length > 0) {
      throw new Error(`${contexto}: formulário rejeitado pelo site: ${mensagens.join('; ')}`);
    }
    throw new Error(`${contexto}: não foi possível clicar em "Avançar": ${err.message}`);
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(AGUARDA_AVANCAR_MS);
  const erros = await lerErrosValidacao(page);
  if (erros.length > 0) {
    throw new Error(`${contexto}: formulário rejeitado pelo site: ${erros.join('; ')}`);
  }
}

module.exports = {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_LOOKUP_CNPJ_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  AGUARDA_EXPORTACAO_MS,
  AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  lerErrosValidacao,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
};
