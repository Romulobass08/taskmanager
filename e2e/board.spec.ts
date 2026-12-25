import { mkdir, readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

async function login(page: Page, index: number) {
  const lines = (await readFile('ACESSOS-TESTE.txt', 'utf8')).trimEnd().split(/\r?\n/)
  const [email, password] = lines[index].split('\t')
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Oficina Aurora', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Oficina Aurora', exact: true }).click()
  await page.getByRole('button', { name: 'Experiência de cadastro', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Quadro Kanban' })).toBeVisible()
}

test('interface, formulários, acessibilidade da movimentação e cinco larguras', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await login(page, 0)
  await mkdir('docs/capturas', { recursive: true })
  for (const [width, height] of [[1920,1080],[1366,768],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('heading', { name: 'Oficina Aurora' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
    if (width === 1366 || width === 390) await page.screenshot({ path: 'docs/capturas/quadro-' + width + '.png', fullPage: true })
  }
  await page.getByRole('button', { name: 'Nova tarefa', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Status de Revisar acessibilidade dos formulários', { exact: true })).toBeVisible()
})
