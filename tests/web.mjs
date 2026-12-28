// Browser test of the web edition with a mocked platform (`claude.use`) that behaves like sample() with tools.
import { chromium } from 'playwright'
import path from 'node:path'; import assert from 'node:assert/strict'
const root = path.resolve(import.meta.dirname, '../web'); const shots = process.env.SHOTS || '/tmp'
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 1, isMobile: process.env.NOMOBILE ? false : true, hasTouch: true }); const page = await ctx.newPage()
const errs = []; page.on('pageerror', e => errs.push(String(e)))
await page.route('https://cdnjs.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.JSZip=class{constructor(){this.f={}}file(n,c){this.f[n]=c}async generateAsync(){return new Blob([JSON.stringify(this.f)])}}' }))
await page.addInitScript(() => {
  window.__saved = []
  window.claude = { use: async n => n === 'downloads' ? { save: async o => { window.__saved.push(o.filename); return { status: 'saved' } } } : n === 'sample' ? Object.assign(async (input, o) => {
    const tools = Object.fromEntries((o.tools || []).map(t => [t.name, t]))
    if (tools.write_file) { await tools.write_file.execute({ path: 'about.html', content: '<h1>About PIX</h1>' }); await tools.edit_file.execute({ path: 'style.css', old_text: '#0b0b10', new_text: '#123456' }); try { await tools.delete_file.execute({ path: 'script.js' }) } catch (e) { window.__delErr = e.message } }
    o.onText?.({ text: 'Done: **created** about.html' }); return { text: 'Done: created `about.html`', truncated: false } }, { limits: async () => ({}) }) : null }
})
await page.goto('file://' + root + '/index.html'); await page.waitForSelector('#tabs')
await page.screenshot({ path: shots + '/web-01.png' })
await page.click('text=＋ New project'); await page.click('text=Static website (HTML/CSS/JS)'); await page.waitForSelector('.file')
assert.equal((await page.$$('.file')).length, 3)
await page.click('#tabs [data-t=chat]'); await page.fill('#composer textarea', 'add an about page'); await page.click('#sendBtn')
await page.waitForSelector('#modal:not([hidden]) >> text=delete script.js')
await page.screenshot({ path: shots + '/web-02-approval.png' })
await page.click('text=Reject'); await page.waitForFunction(() => window.__delErr); await page.waitForSelector('text=Done: created')
assert.equal(await page.evaluate(() => window.__delErr), 'The user rejected the deletion.')
await page.click('#tabs [data-t=files]'); await page.waitForSelector('text=about.html'); await page.waitForSelector('text=AI changes this session')
await page.click('#tabs [data-t=preview]'); await page.waitForSelector('iframe')
const frame = page.frameLocator('iframe'); await frame.locator('h1').first().waitFor()
await page.waitForTimeout(500); await page.screenshot({ path: shots + '/web-03-preview' + (process.env.NOMOBILE ? '-nm' : '') + '.png' })
await page.click('#tabs [data-t=files]'); await page.click('text=Revert >> nth=0'); await page.waitForTimeout(200)
await page.click('#tabs [data-t=more]'); await page.click('text=⬇ Export ZIP'); await page.waitForFunction(() => window.__saved.length)
assert.equal((await page.evaluate(() => window.__saved))[0], 'my-project.zip')
await page.screenshot({ path: shots + '/web-04-more.png' })
await page.reload(); await page.waitForSelector('#projSel option', { state: 'attached' }); assert.equal(await page.inputValue('#projSel'), 'my-project', 'project persists')
assert.deepEqual(errs, []); console.log('WEB OK'); await b.close()
