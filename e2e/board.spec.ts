import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

async function login(page: Page) {
  const [email, password] = (await readFile('ACESSOS-TESTE.txt', 'utf8')).split(/\r?\n/)[0].split('\t')
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption({ label: 'Oficina Aurora' })
  await page.getByRole('button', { name: 'Experiência de cadastro', exact: true }).click()
}

async function demo(page: Page) {
  await page.goto('/demo')
  await expect(page.getByRole('heading', { name: 'Planejamento de entregas' })).toBeVisible()
}

async function drag(page: Page, handle: Locator, target: Locator, cancel = false) {
  await target.scrollIntoViewIfNeeded()
  const from = await handle.boundingBox()
  const to = await target.boundingBox()
  if (!from || !to) throw new Error('Origem ou destino fora do quadro')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2)
  await expect(page.locator('.drag-preview')).toBeVisible()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 14 })
  await expect(target).toHaveAttribute('data-over', 'true')
  if (cancel) await page.keyboard.press('Escape')
  await page.mouse.up()
}

test('demonstração, tour, arraste cancelável, reordenação por teclado e simulação isolada', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await demo(page)
  const apiCalls: string[] = []
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url()) })
  const sockets: string[] = []
  page.on('websocket', socket => { if (socket.url().includes('/socket.io/')) sockets.push(socket.url()) })
  await expect(page.getByRole('button', { name: /^Arrastar / })).toHaveCount(0)
  await page.getByRole('button', { name: 'Conheça o sistema' }).click()
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Próximo' }).click()
  await page.getByRole('button', { name: 'Experimentar o quadro' }).click()
  await expect(page.getByText('Simulação interativa', { exact: true })).toBeVisible()
  const backlog = page.getByRole('region', { name: 'Backlog', exact: true })
  const done = page.getByRole('region', { name: 'Concluído', exact: true })
  const progress = page.getByRole('progressbar', { name: 'Conclusão do projeto' })
  const originalDone = done.getByRole('article')
  const initialDone = await originalDone.count()
  expect(initialDone).toBeGreaterThan(0)
  await expect(progress).toHaveAttribute('value', String(initialDone))
  const handle = backlog.getByRole('button', { name: /^Arrastar / }).first()
  const title = (await handle.getAttribute('aria-label'))!.replace('Arrastar ', '')
  const namedHandle = page.getByRole('button', { name: 'Arrastar ' + title, exact: true })
  await drag(page, namedHandle, done.getByRole('article').first(), true)
  await expect(backlog.getByRole('button', { name: 'Arrastar ' + title, exact: true })).toBeVisible()
  await namedHandle.focus()
  await page.keyboard.press('Space')
  await expect(page.locator('.drag-preview')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(backlog.getByRole('article').nth(1)).toHaveAttribute('data-insert-after', 'true')
  await page.keyboard.press('Space')
  await expect(backlog.getByRole('button', { name: /^Arrastar / }).nth(1)).toHaveAccessibleName('Arrastar ' + title)
  await drag(page, namedHandle, done.getByRole('article').first())
  await expect(done.getByRole('button', { name: 'Arrastar ' + title, exact: true })).toBeVisible()
  await expect(progress).toHaveAttribute('value', String(initialDone + 1))
  await page.getByRole('button', { name: 'Continuar tour' }).click()
  await page.getByRole('button', { name: 'Abrir visão geral' }).click()
  await expect(page.getByRole('heading', { name: 'Tarefas por status' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Produtividade da equipe' })).toBeVisible()
  expect(apiCalls).toEqual([])
  expect(sockets).toEqual([])
  await page.getByRole('button', { name: 'Restaurar cenário' }).click()
  await page.getByRole('button', { name: 'Quadro Kanban', exact: true }).click()
  await expect(backlog.getByRole('button', { name: /^Arrastar / }).first()).toHaveAccessibleName('Arrastar ' + title)
  await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption({ label: 'Produto' })
  await page.getByRole('button', { name: 'Evolução do produto', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Evolução do produto' })).toBeVisible()
  await page.reload()
  await expect(backlog.getByRole('button', { name: title, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Arrastar / })).toHaveCount(0)
})

test('quadro responsivo em cinco larguras e detalhes da tarefa', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await demo(page)
  await page.getByRole('button', { name: 'Experimentar Kanban' }).click()
  for (const [width, height] of [[1920,1080],[1366,900],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({ width, height })
    if (width <= 820 && await page.getByRole('button', { name: 'Recolher navegação' }).isVisible()) {
      await page.getByRole('button', { name: 'Recolher navegação' }).click()
    }
    await expect(page.getByRole('heading', { name: 'Planejamento de entregas' })).toBeVisible()
    const region = page.getByRole('region', { name: 'Quadro Kanban' })
    await expect(region.getByRole('article').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
    const filename = 'quadro-' + width + '.png'
    const path = testInfo.outputPath(filename)
    await page.screenshot({ path, fullPage: true })
  }
  const article = page.getByRole('region', { name: 'Backlog', exact: true }).getByRole('article').first()
  await article.getByRole('button', { name: /^(?!Arrastar)/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Comentários' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await article.locator('summary').click()
  await expect(article.getByRole('combobox')).toBeVisible()
  const name = await article.locator('.task-title').textContent()
  await article.getByRole('combobox').selectOption('fazer')
  await expect(page.getByRole('region', { name: 'A fazer', exact: true }).getByRole('button', { name: name!, exact: true })).toBeVisible()
})

test('operação persiste após recarregar e reverte se a API rejeitar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  const title = 'Revisar acessibilidade dos formulários'
  const task = page.getByRole('article').filter({ has: page.getByRole('button', { name: title, exact: true }) })
  await task.locator('summary').click()
  const control = page.getByRole('combobox', { name: 'Status de ' + title, exact: true })
  const original = await control.inputValue()
  const target = original === 'fazer' ? 'backlog' : 'fazer'
  const targetName = target === 'fazer' ? 'A fazer' : 'Backlog'
  const destination = page.getByRole('region', { name: targetName, exact: true })
  try {
    const saved = page.waitForResponse(response => response.url().endsWith('/ordem') && response.request().method() === 'PATCH', { timeout: 8000 })
    await drag(page, task.getByRole('button', { name: 'Arrastar ' + title }), destination.getByRole('article').first())
    expect((await saved).ok()).toBe(true)
    await expect(destination.getByRole('button', { name: title, exact: true })).toBeVisible()
    await page.reload()
    await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption({ label: 'Oficina Aurora' })
    await page.getByRole('button', { name: 'Experiência de cadastro', exact: true }).click()
    await expect(destination.getByRole('button', { name: title, exact: true })).toBeVisible()
    await page.route('**/ordem', route => route.fulfill({ status: 409, json: { mensagem: 'A tarefa foi atualizada por outra pessoa.' } }), { times: 1 })
    await task.locator('summary').click()
    await control.selectOption(original)
    await expect(page.getByRole('alert')).toContainText('A tarefa foi atualizada por outra pessoa.')
    await expect(destination.getByRole('button', { name: title, exact: true })).toBeVisible()
  } finally {
    if (await task.count()) {
      if (!await control.isVisible()) await task.locator('summary').click()
      if (await control.inputValue() !== original) {
        const restored = page.waitForResponse(response => response.url().endsWith('/ordem') && response.request().method() === 'PATCH', { timeout: 8000 })
        await control.selectOption(original)
        expect((await restored).ok()).toBe(true)
      }
    }
  }
})
