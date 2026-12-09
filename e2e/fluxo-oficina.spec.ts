import { expect, test, devices, type Page } from "@playwright/test";
import { ADMIN, MECANICO } from "./dados";

// Imagem pequena (quadriculado 48×48) usada como "foto do serviço".
const FOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAU0lEQVR42u3WsQ0AIAgEQAZwQPcvncAYCxfA0lhwCSUJVz0fc+10Rm/pvN4PICCgcqBfh2/7QEBA9UCSGggISB/yOoCA9CFJDQQEpA95HUBApUEHbqcPHpLOWXsAAAAASUVORK5CYII=", "base64");

async function entrar(page: Page, email: string, senha: string) {
  await page.goto("/entrar");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=senha]", senha);
  await Promise.all([page.waitForURL((u) => u.pathname === "/"), page.click("button[type=submit]")]);
}

test("fluxo completo: atendimento, orçamento, OS, avisos, entrega e indicadores", async ({ page: p, browser }) => {
  // Links do WhatsApp não saem do teste.
  await p.context().route("https://wa.me/**", (r) => r.fulfill({ status: 200, body: "ok" }));
  p.on("dialog", (d) => d.accept());

  let atendimento = "";
  let linkAcompanhamento = "";

  await test.step("balcão cadastra cliente, veículo e abre o atendimento", async () => {
    await entrar(p, ADMIN.email, ADMIN.senha);
    await p.goto("/clientes/novo");
    await p.fill("input[name=nome]", "Maria Cliente");
    await p.fill("input[name=telefone]", "(11) 98888-7777");
    await Promise.all([p.waitForURL(/\/clientes\/[0-9a-f-]{36}$/), p.click('button:has-text("Cadastrar cliente")')]);
    await Promise.all([p.waitForURL(/veiculos\/novo/), p.click('a:has-text("Adicionar veículo")')]);
    await p.fill("input[name=placa]", "BRA2E19");
    await p.fill("input[name=marca]", "VW");
    await p.fill("input[name=modelo]", "Gol");
    await Promise.all([p.waitForURL(/\/veiculos\/[0-9a-f-]{36}$/), p.click('button:has-text("Cadastrar veículo")')]);
    await Promise.all([p.waitForURL(/atendimentos\/novo\?veiculo=/), p.click('a:has-text("Novo atendimento")')]);
    await p.fill("textarea[name=relato_cliente]", "Óleo vencido");
    await Promise.all([p.waitForURL(/\/checklist$/), p.click('button:has-text("Abrir atendimento")')]);
    atendimento = new URL(p.url()).pathname.replace(/\/checklist$/, "");
  });

  await test.step("orçamento enviado e aprovado pelo cliente no link", async () => {
    await p.goto(atendimento);
    await Promise.all([p.waitForURL(/\/orcamento\/[0-9a-f-]{36}$/), p.click('button:has-text("Novo orçamento")')]);
    await p.click('button:has-text("+ Serviço")');
    await p.fill('input[aria-label="Buscar serviço"]', "Troca de óleo");
    await p.keyboard.press("Enter");
    await p.locator("li", { has: p.locator('input[aria-label="Descrição do item 1"]') }).getByLabel("Preço unitário").fill("100");
    await p.click('button:has-text("+ Peça")');
    await p.fill('input[aria-label="Buscar peça"]', "Filtro de óleo");
    await p.keyboard.press("Enter");
    await p.locator("li", { has: p.locator('input[aria-label="Descrição do item 2"]') }).getByLabel("Preço unitário").fill("40");
    await expect(p.getByText("Total R$ 140,00")).toBeVisible();
    await expect(p.getByText("Salvo", { exact: true })).toBeVisible();
    await Promise.all([p.waitForURL(/enviado=1/, { timeout: 30_000 }), p.click('button:has-text("Enviar ao cliente")')]);
    const linkOrcamento = await p.getByRole("link", { name: "Abrir / imprimir PDF" }).getAttribute("href");

    const cliente = await (await browser.newContext(devices["iPhone 13"])).newPage();
    cliente.on("dialog", (d) => d.accept());
    await cliente.goto(linkOrcamento!);
    await cliente.getByRole("button", { name: /^Aprovar orçamento/ }).click();
    await expect(cliente.getByText(/Orçamento aprovado/)).toBeVisible();
    await cliente.context().close();
  });

  await test.step("aprovação gera a OS; balcão define responsável e previsão", async () => {
    await p.goto(atendimento);
    await expect(p.getByRole("heading", { name: "Ordem de serviço" })).toBeVisible();
    await expect(p.getByText("Troca de óleo").first()).toBeVisible();
    await expect(p.getByText("Aguardando peças").first()).toBeVisible();
    await p.getByText("Responsável, box e previsão de entrega").click();
    await p.getByLabel("Mecânico responsável").selectOption({ label: MECANICO.nome });
    await p.getByLabel("Box / elevador").fill("2");
    await p.getByLabel("Previsão de entrega").fill("2030-01-10T17:00");
    await p.getByRole("button", { name: "Salvar" }).click();
    await expect(p.getByText("Dados da OS salvos.")).toBeVisible();
    await p.getByText("Link de acompanhamento para o cliente").click();
    linkAcompanhamento = (await p.getByRole("link", { name: "Abrir página do cliente" }).getAttribute("href"))!;
    await p.goto("/patio");
    await expect(p.locator('section[aria-label="Aguardando peças"]').getByText("BRA2E19")).toBeVisible();
  });

  const celular = await (await browser.newContext(devices["iPhone 13"])).newPage();
  celular.on("dialog", (d) => d.accept());

  await test.step("mecânico no celular recebe a peça e inicia o cronômetro; pátio atualiza sozinho", async () => {
    await entrar(celular, MECANICO.email, MECANICO.senha);
    await celular.getByRole("link", { name: "Minhas OS" }).first().click();
    await expect(celular.getByText("VW Gol")).toBeVisible();
    await expect(celular.getByRole("link", { name: "Clientes" })).toHaveCount(0);
    await celular.getByRole("button", { name: "Peça recebida" }).click();
    await expect(celular.getByText("Em execução").first()).toBeVisible();
    await celular.getByRole("button", { name: "Iniciar" }).click();
    await expect(celular.getByText(/Cronômetro rodando/)).toBeVisible();
    // Sem recarregar: o pátio do balcão recebe a mudança em tempo real.
    await expect(p.locator('section[aria-label="Em execução"]').getByText("● em andamento")).toBeVisible();
  });

  await test.step("mecânico registra foto pública e comentário interno, e conclui", async () => {
    await celular.getByRole("link", { name: "Fotos e comentários →" }).click();
    await celular.getByLabel("Comentário ou legenda da foto").fill("Filtro novo instalado");
    await celular.getByLabel("Mostrar para o cliente na página de acompanhamento").check();
    await celular.locator("input[type=file]").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: FOTO });
    await expect(celular.getByRole("img", { name: "Filtro novo instalado" })).toBeVisible({ timeout: 30_000 });
    // Depois de uma foto pública, o próximo registro volta a ser interno.
    await expect(celular.getByLabel("Mostrar para o cliente na página de acompanhamento")).not.toBeChecked();
    await celular.getByLabel("Comentário ou legenda da foto").fill("Cliente pediu para conferir pneus");
    await celular.getByRole("button", { name: "Registrar comentário" }).click();
    await expect(celular.getByText("Cliente pediu para conferir pneus")).toBeVisible();
    await celular.getByRole("button", { name: "Concluir" }).click();
    await expect(celular.getByText("Controle de qualidade").first()).toBeVisible();
    await celular.context().close();
  });

  await test.step("revisão final obrigatória: o pátio recusa Pronto sem check-list de saída", async () => {
    await p.goto("/patio");
    const cartao = p.locator('section[aria-label="Controle de qualidade"] li', { hasText: "BRA2E19" });
    await cartao.dragTo(p.locator('section[aria-label="Pronto para retirada"]'));
    await expect(p.getByText(/Faça a revisão final \(check-list de saída assinado\)/)).toBeVisible();
    await p.goto(`${atendimento}?aba=entrega`);
    await p.getByText("Liberar sem revisão final (administrador)").click();
    await p.getByLabel("Motivo (obrigatório)").fill("Revisão conferida no papel (teste)");
    await p.getByRole("button", { name: "Autorizar" }).click();
    await expect(p.getByText("Liberado pelo administrador sem revisão final.")).toBeVisible();
  });

  await test.step("balcão arrasta o carro para Pronto e avisa o cliente pelo WhatsApp", async () => {
    await p.goto("/patio");
    const cartao = p.locator('section[aria-label="Controle de qualidade"] li', { hasText: "BRA2E19" });
    await expect(cartao).toBeVisible();
    const salvo = p.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/patio"));
    await cartao.dragTo(p.locator('section[aria-label="Pronto para retirada"]'));
    await salvo;
    await p.goto("/");
    const aviso = p.locator("li", { hasText: "Pronto para retirada" }).filter({ hasText: "avisar Maria" }).last();
    await expect(aviso).toBeVisible();
    const link = aviso.getByRole("link", { name: "Enviar aviso para Maria pelo WhatsApp" });
    const href = decodeURIComponent((await link.getAttribute("href"))!);
    expect(href).toContain("https://wa.me/5511988887777?text=");
    expect(href).toContain("está pronto para retirada");
    expect(href).toContain("/a/");
    const popup = p.waitForEvent("popup");
    await link.click();
    await (await popup).close();
    await expect(aviso).toHaveCount(0);
    await p.goto(atendimento);
    await expect(p.getByText(/WhatsApp · Pronto para retirada · enviado em/)).toBeVisible();
  });

  await test.step("cliente acompanha sem ver o comentário interno", async () => {
    const cliente = await (await browser.newContext(devices["iPhone 13"])).newPage();
    await cliente.goto(linkAcompanhamento);
    await expect(cliente.getByRole("heading", { name: "Pronto para retirada" })).toBeVisible();
    await expect(cliente.getByRole("img", { name: "Filtro novo instalado" })).toBeVisible();
    await expect(cliente.getByText("Cliente pediu para conferir pneus")).toHaveCount(0);
    await cliente.context().close();
  });

  await test.step("pagamento, entrega com garantia e aviso de entrega descartado", async () => {
    await Promise.all([p.waitForURL(/checklist\?tipo=saida/), p.click('button:has-text("Fazer check-list de saída")')]);
    await p.goto(atendimento);
    await p.getByRole("button", { name: "Registrar entrega" }).click();
    await expect(p.getByText(/Finalize \(ou exclua\) o check-list de saída/)).toBeVisible();
    await p.getByRole("button", { name: "Excluir rascunho" }).click();
    await expect(p.getByRole("button", { name: "Fazer check-list de saída" })).toBeVisible();
    await p.getByLabel("Forma de pagamento").selectOption("credito");
    await p.getByLabel("Parcelas").selectOption("3");
    await expect(p.getByLabel("Valor (R$)")).toHaveValue("140,00");
    await p.getByRole("button", { name: "Registrar pagamento" }).click();
    await expect(p.getByText("em 3x")).toBeVisible();
    await p.getByRole("button", { name: "Registrar entrega" }).click();
    await expect(p.getByText(/Garantia até/)).toBeVisible();
    await expect(p.getByText("Retirado pelo cliente (Maria Cliente)")).toBeVisible();
    await expect(p.getByText("OS encerrada", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Não avisar" }).click();
    await expect(p.getByRole("button", { name: "Não avisar" })).toHaveCount(0);
  });

  await test.step("indicadores refletem o atendimento", async () => {
    await p.goto("/relatorios?periodo=7d");
    const numero = (rotulo: string) => p.locator("div", { has: p.getByText(rotulo, { exact: true }) }).last();
    await expect(numero("Faturamento")).toContainText("R$ 140,00");
    await expect(numero("Veículos entregues")).toContainText("1");
    await expect(numero("Aprovação de orçamentos")).toContainText("100%");
    await expect(p.getByText("Troca de óleo")).toBeVisible();
    await expect(p.getByRole("cell", { name: MECANICO.nome })).toBeVisible();
    await expect(p.getByText("Cartão de crédito")).toBeVisible();
  });

  await test.step("OS para impressão e preferências de aviso", async () => {
    await p.goto(atendimento.replace("/atendimentos/", "/os/"));
    await expect(p.getByRole("heading", { name: "Ordem de serviço nº 1" })).toBeVisible();
    await p.goto("/ajustes/oficina");
    await expect(p.getByRole("checkbox", { name: "Pronto para retirada" })).toBeChecked();
  });
});
