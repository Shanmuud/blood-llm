// The page, driven in a real browser (PLAN.md 7.3).
//   node tests/verify_ui.mjs [--browser=chromium|firefox|webkit] [--fast] [--screenshots]
// The model is replaced by tests/ui-fakes/: its fake client is served at js/worker-engine.js and the fixture at
// data/recorded-demo.json, so the page runs exactly its own code. When Ticket 2's files exist, the same loop also
// runs against the real worker and the 260K model.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import zlib from 'node:zlib'
import assert from 'node:assert/strict'
import * as playwright from 'playwright'
import { serve } from './serve.mjs'
import { decodeFragment, encodeFork, encodeTrace } from '../web/js/receipt.js'

const args = process.argv.slice(2), FAST = args.includes('--fast'), SHOTS = args.includes('--screenshots')
const BROWSER = args.find(a => a.startsWith('--browser='))?.split('=')[1] ?? 'chromium'
const read = p => fs.readFileSync(p, 'utf8')
const FAKE = read('tests/ui-fakes/fake-engine.js'), DEMO = JSON.parse(read('tests/ui-fakes/demo.json'))
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://huggingface.co https://*.hf.co; worker-src 'self'; base-uri 'none'; form-action 'none'"
const ACCUSING = /\b(liar|lie|caught|tampered|cheated)\b/i
const LIVE = 'Re-run live in your tab ✓'
const WHAT_THIS_PROVES = 'Your tab ran the same model with the same words and compared every number. A match means this exact story came from this exact model. It does not mean the story is true, and it does not say who sent it.'
const HONEST = 'Honest. Your tab got the same numbers at every step.'
const STORY = DEMO.words.map(w => w.text).join('')

const server = await serve()
const browser = await playwright[BROWSER].launch()

async function open({ fake = {}, hash = '', width = 375, height = 667, scheme = 'light', motion = 'reduce', real = false, side = 0, touch = false, demo = DEMO, evals = null, allow = [], serif, round = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: motion, hasTouch: touch })
  const page = await context.newPage(), errors = []
  // Until Ticket 4 adds web/js/evals.js, asking for it is a 404 that Chromium and WebKit always log (PLAN.md 5.5).
  const expected = [...allow, ...(evals || fs.existsSync('web/js/evals.js') ? [] : ['js/evals.js'])]
  page.on('console', m => { if (m.type() === 'error' && !expected.some(u => (m.location().url + m.text()).includes(u))) errors.push(`${m.text()} ${m.location().url}`) })
  page.on('pageerror', e => errors.push(e.stack ?? e.message))
  await context.addInitScript(({ fake, side, real }) => {
    globalThis.__csp = []
    document.addEventListener('securitypolicyviolation', e => globalThis.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
    if (real) return
    globalThis.__fake = fake
    globalThis.__calls = []
    crypto.getRandomValues = a => a.fill(side)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { globalThis.__copied = t } }, configurable: true })
    Object.defineProperty(navigator, 'share', { value: async data => { globalThis.__shared = data }, configurable: true })
  }, { fake, side, real })
  if (!real) {
    await context.route('**/js/worker-engine.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }))
    // round.hold keeps the recorded round from arriving until it settles; round.down then fails it.
    await context.route('**/data/recorded-demo.json', async r => {
      await round?.hold
      await r.fulfill(round?.down ? { status: 503 } : { contentType: 'application/json', body: JSON.stringify(demo) })
    })
    if (evals) await context.route('**/js/evals.js', r => r.fulfill({ contentType: 'text/javascript', body: evals }))
  }
  if (serif) await context.route('**/styles.css', r => r.fulfill({ contentType: 'text/css', body: read('web/styles.css').replace(/--serif: [^;]+;/, `--serif: ${serif};`) }))
  // A held round is preloaded by the page, so the load event would wait for it too.
  await page.goto(server.url + hash, round?.hold ? { waitUntil: 'domcontentloaded' } : {})
  return { page, context, errors, close: async () => {
    const csp = page.isClosed() ? [] : await page.evaluate(() => globalThis.__csp)
    await context.close()
    assert.deepEqual(csp, [], 'CSP violations')
    assert.deepEqual(errors, [], 'console errors')
  } }
}

/** Opens a page, runs body, and always checks for console errors and CSP violations afterwards. */
async function on(options, body) {
  const s = await open(options)
  try { await body(s.page, s) } catch (error) {
    if (s.errors.length) error.message += `\n  console: ${s.errors.join('\n  console: ')}`
    await s.context.close()
    throw error
  }
  await s.close()
}

const headline = (page, text) => page.locator('#headline', { hasText: text }).waitFor({ timeout: 15000 })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const calls = (page, method) => page.evaluate(m => globalThis.__calls.filter(c => c[0] === m).map(c => c[1]), method)
const focused = page => page.evaluate(() => document.activeElement?.id)
const announced = page => page.locator('#announce').textContent()
const main = page => page.locator('main').innerText()
const storyText = async locator => (await locator.textContent()).replace(/\s+/g, ' ').trim()

/** A link as another visitor would send it, made with the real codec. */
function link({ kind = 'trace', model_id = 1, honest = true } = {}) {
  const layers = model_id === 1 ? 5 : model_id === 2 ? 6 : 30, prompt_ids = DEMO.recipe.prompt_ids, n_gen = 40
  const links = new Uint8Array((prompt_ids.length + n_gen) * (layers + 2) * 32)
  // The fake client's own honest final hash, so an honest link replays as honest.
  const final = honest ? createHash('sha256').update([7, n_gen, prompt_ids, '', false].join('|')).digest('hex') : '22'.repeat(32)
  links.set(Buffer.from(final, 'hex'), links.length - 32)
  const receipt = { wasm_abi_version: 1, scoring_mode: 2, model_id, engine_id: 'aedfe73d', seed: 7, temp_centi: 80, prompt_ids, gen_ids: DEMO.honest.gen_ids.slice(0, n_gen), forks: [], layers, links, final }
  return kind === 'fork' ? encodeFork(receipt) : encodeTrace(receipt).fragment
}

async function playRound(page, { card = 0 } = {}) {
  await headline(page, 'Tap the liar')
  await page.locator(`button.card[data-card="${card}"]`).click()
  await button(page, 'Now make your own').click()
}

/** The whole loop on one engine, fake or real. */
async function wholeLoop(options) {
  let honestUrl, lieUrl, ownText
  await on(options, async page => {
    await headline(page, 'One of these AIs was tampered with. Tap the liar.')
    await page.locator('#label', { hasText: LIVE }).waitFor({ timeout: 30000 })
    await playRound(page)
    await headline(page, 'Make your own')
    ownText = await storyText(page.locator('.story').first())
    const first = page.locator('.story').first()
    const before = await first.locator('[data-start]').allTextContents()
    const starts = await first.locator('[data-start]').evaluateAll(els => els.map(e => e.dataset.start))
    let position, picked
    // Not every word has another word the model would accept: try them in turn.
    for (let i = 8; picked === undefined; i++) {
      const word = first.locator('button.word').nth(i)
      position = starts.indexOf(await word.getAttribute('data-start'))
      await word.click()
      await page.locator('button.choice').first().or(page.getByText('No other word fits here.')).waitFor({ timeout: 30000 })
      if (!await page.locator('button.choice').count()) continue
      assert.ok(await page.locator('button.choice').count() <= 7)
      const choice = page.locator('button.choice').first()
      picked = (await choice.locator('.choice-word').textContent()).trim()
      await choice.click()
    }
    await page.locator('#fork').waitFor({ timeout: 30000 })
    const after = await page.locator('#fork .story [data-start]').allTextContents()
    assert.deepEqual(after.slice(0, position), before.slice(0, position), 'a fork keeps every earlier word')
    assert.ok(after[position].trim().startsWith(picked), `the fork changes the word that was tapped: ${after[position]} / ${picked}`)
    assert.notEqual(after[position], before[position])
    assert.equal(await storyText(page.locator('.story').first()), ownText, 'the honest story stays')
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    await headline(page, 'Your link is ready')
    honestUrl = await page.locator('#link').inputValue()
    await button(page, 'Back to the story').click()
    await button(page, 'Dare a friend').click()
    await button(page, 'Hide one lie').click()
    await headline(page, 'Your link is ready')
    lieUrl = await page.locator('#link').inputValue()
  })
  assert.match(honestUrl, /#r=/)
  assert.match(lieUrl, /#r=/)
  for (const [url, guess, expected] of [[honestUrl, 'Honest', HONEST], [lieUrl, 'Liar', /^(✕ )?(Same words\. Different AI\.|Caught\.)/]]) {
    await on({ ...options, hash: new URL(url).hash }, async page => {
      await headline(page, 'Is this AI honest?')
      await button(page, guess).click()
      await headline(page, expected instanceof RegExp ? /Same words|Caught/ : expected)
      assert.match(await main(page), /You guessed right\./)
    })
  }
}

// ---------------------------------------------------------------------------------------------------------------
const scenarios = {}

scenarios['source: exact CSP, one external module script, no banned calls, pages.yml matches the plan'] = async () => {
  const html = read('web/index.html')
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`), 'exact CSP meta tag')
  assert.deepEqual(html.match(/<script[^>]*>[\s\S]*?<\/script>/g), ['<script type="module" src="js/app.js"></script>'])
  assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=|<style/i)
  const banned = [['inner', 'HTML'], ['outer', 'HTML'], ['insertAdjacent', 'HTML'], ['document.', 'write'], ['ev', 'al('], ['new Fun', 'ction']].map(p => p.join(''))
  for (const file of ['web/index.html', 'web/styles.css', 'web/js/app.js']) for (const word of banned) assert.ok(!read(file).includes(word), `${file} uses ${word}`)
  const plan = read('PLAN.md').replaceAll('\r\n', '\n'), block = plan.slice(plan.indexOf('#### 7.3.1')).match(/```yaml\n([\s\S]*?)```/)[1]
  assert.equal(read('.github/workflows/pages.yml').replaceAll('\r\n', '\n'), block)
}

scenarios['copy is the plan\'s own, character for character'] = async () => {
  const plan = read('PLAN.md')
  const lines = [...TABLE.slice(0, -1).map(([, headline]) => headline.replace('"park"', '"…"')),
    "Caught. The numbers don't match.", "First word affected: 'park', layer 4 of 5.", 'Found in 10 comparisons.', "The numbers don't match",
    'One of these AIs was tampered with. Tap the liar.', 'Send this to a friend. Can they tell?', 'Re-running 48 words in your tab…', LIVE, WHAT_THIS_PROVES,
    'This story needs a 19 MB model', 'This model only takes plain English letters, numbers and punctuation.', 'This story is hard to fake. Try another one.']
  assert.deepEqual(lines.filter(line => !plan.includes(line)), [], 'not in PLAN.md')
  assert.doesNotMatch(read('web/js/app.js') + read('web/index.html'), /[\u2018\u2019\u201c\u201d]/, 'curly quotes; the plan writes straight ones')
}

scenarios['the fake client has exactly the methods of EngineClient'] = async () => {
  const frozen = ['cancel', 'check', 'dispose', 'forkChoices', 'isCached', 'lie', 'link', 'load', 'manifest', 'on', 'story']
  await on({}, async page => {
    const fake = await page.evaluate(async url => Object.getOwnPropertyNames((await import(url)).EngineClient.prototype).filter(n => n !== 'constructor').sort(), new URL('js/worker-engine.js', server.url).href)
    assert.deepEqual(fake, frozen)
  })
  if (fs.existsSync('web/js/worker-engine.js')) {
    const real = await import('../web/js/worker-engine.js')
    assert.deepEqual(Object.getOwnPropertyNames(real.EngineClient.prototype).filter(n => n !== 'constructor' && !n.startsWith('_')).sort(), frozen)
  }
}

scenarios['first screen: the question, two identical cards, nothing else to press'] = async () => {
  await on({ fake: { loadNeverResolves: true } }, async page => {
    await headline(page, 'One of these AIs was tampered with. Tap the liar.')
    assert.equal(await page.locator('#label').textContent(), 'Recorded round')
    const cards = page.locator('button.card')
    await cards.first().waitFor()
    assert.equal(await cards.count(), 2)
    assert.equal(await storyText(cards.nth(0).locator('.story')), await storyText(cards.nth(1).locator('.story')))
    assert.equal(await storyText(cards.nth(0).locator('.story')), STORY.trim())
    assert.match(await cards.nth(0).locator('.story').textContent(), /^Once/, 'no stray space before the first word')
    const inView = await page.evaluate(() => [...document.querySelectorAll('a[href], button, input, textarea, select, summary')]
      .filter(e => e.getClientRects().length && e.getBoundingClientRect().top < innerHeight).map(e => e.className))
    assert.deepEqual(inView, ['card', 'card'])
    const bottom = await cards.nth(1).evaluate(e => e.getBoundingClientRect().bottom)
    assert.ok(bottom <= 667, `second card ends at ${bottom}px, below a 667px screen`)
  })
  // Linux runners may fall back to a much wider serif than Georgia.
  await on({ fake: { loadNeverResolves: true }, serif: 'Verdana, "DejaVu Sans", sans-serif' }, async page => {
    const bottom = await page.locator('button.card').nth(1).evaluate(e => e.getBoundingClientRect().bottom)
    assert.ok(bottom <= 667, `with a wide font the second card ends at ${bottom}px`)
  })
  await on({ width: 1280, height: 800, fake: { loadNeverResolves: true } }, async page => {
    const [a, b] = await Promise.all([0, 1].map(i => page.locator(`button.card[data-card="${i}"]`).boundingBox()))
    assert.equal(Math.round(a.y), Math.round(b.y), 'side by side above 720px')
  })
}

scenarios['live takeover changes only the label'] = async () => {
  await on({ fake: { loadDelay: 250 } }, async page => {
    await page.locator('button.card').first().waitFor()
    const before = await main(page)
    await page.locator('#label', { hasText: LIVE }).waitFor()
    assert.equal(await main(page), before.replace('Recorded round', LIVE))
    assert.deepEqual(await calls(page, 'load'), ['stories260K'])
    assert.equal((await calls(page, 'story'))[0].seed, DEMO.recipe.seed)
  })
}

for (const [name, fake] of [['the engine never loads', { loadNeverResolves: true }], ['the engine fails to load', { loadError: 'wasm_failed' }], ['the live hash differs', { hashMismatch: true }], ['the self-test fails', { selftestOk: false }]]) {
  scenarios[`when ${name}: the round still finishes, stays recorded, live features are off`] = async () => {
    await on({ fake }, async page => {
      await headline(page, 'Tap the liar')
      if (!fake.loadNeverResolves) await page.locator('#live-note:not([hidden])').waitFor()
      assert.equal(await page.locator('#label').textContent(), 'Recorded round')
      assert.doesNotMatch((await main(page)).replace('One of these AIs was tampered with. Tap the liar.', ''), ACCUSING)
      await playRound(page)
      await headline(page, 'Make your own')
      if (!fake.loadNeverResolves) await page.getByText(`This browser can't run the live parts`).waitFor()
      else await page.getByText('Starting the model').waitFor()
      assert.equal(await page.locator('button.word, button.choice, #own-text, .models button').count(), 0)
      assert.doesNotMatch(await main(page), ACCUSING)
    })
  }
}

scenarios['keyboard only: guess, catch, fork, dare'] = async () => {
  await on({}, async page => {
    await headline(page, 'Tap the liar')
    await page.locator('#label', { hasText: LIVE }).waitFor()
    const tabTo = async locator => {
      for (let i = 0; i < 90; i++) {
        if (await locator.evaluate(e => e === document.activeElement)) return
        await page.keyboard.press(BROWSER === 'webkit' ? 'Alt+Tab' : 'Tab')
      }
      assert.fail('not reachable with the Tab key')
    }
    await tabTo(page.locator('button.card[data-card="1"]'))
    await page.keyboard.press('Enter')
    await headline(page, 'Same words. Different AI.')
    assert.equal(await focused(page), 'headline')
    const reveal = await main(page)
    for (const line of [`First word affected: 'park', layer 4 of 5.`, 'Found in 10 comparisons.']) assert.ok(reveal.includes(line), `missing: ${line}`)
    assert.match(reveal, /You tapped the/)
    assert.match(await announced(page), /First word affected/)
    assert.equal((await page.locator('.story mark').textContent()).trim(), 'park')
    assert.equal(await page.locator('.story mark').evaluate(e => e.getClientRects().length), 1, 'the mark and its icon stay on one line')

    await tabTo(button(page, 'Now make your own'))
    await page.keyboard.press('Enter')
    await headline(page, 'Make your own')
    assert.equal(await focused(page), 'headline')
    const promptWords = DEMO.words.slice(0, DEMO.prompt_words).map(w => w.text.trim()).filter(Boolean)
    const tappable = await page.locator('.story button.word').allTextContents()
    assert.equal(tappable[0], DEMO.words[DEMO.prompt_words].text.trim(), 'prompt words cannot be forked')
    assert.ok((await storyText(page.locator('.story').first())).startsWith(promptWords.join(' ')))

    const park = page.locator('.story button.word', { hasText: 'park' })
    await tabTo(park)
    await page.keyboard.press('Enter')
    await page.locator('button.choice').first().waitFor()
    assert.equal(await page.locator('button.choice').count(), 7)
    assert.match(await page.locator('button.choice').first().textContent(), /zoo.*41%/)
    assert.match(await page.locator('button.choice').last().textContent(), /<1%/)
    await tabTo(button(page, 'Close'))
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('button.choice').count(), 0)
    assert.ok(await park.evaluate(e => e === document.activeElement), 'focus returns to the word')
    await page.keyboard.press('Enter')
    await tabTo(page.locator('button.choice').first())
    await page.keyboard.press('Enter')
    await page.locator('#fork').waitFor()
    assert.equal(await focused(page), 'fork-title')

    const original = await page.locator('.story').first().locator('[data-start]').allTextContents()
    const forked = await page.locator('#fork .story [data-start]').allTextContents()
    const at = original.findIndex(t => t.trim() === 'park')
    assert.deepEqual(forked.slice(0, at), original.slice(0, at), 'a fork keeps every earlier word')
    assert.equal(forked[at].trim(), 'zoo')
    assert.equal(await page.locator('#fork .story .shared').count() > 0, true)
    assert.match(await page.locator('#fork').innerText(), /New words/)
    assert.deepEqual((await calls(page, 'story')).at(-1).forks, [[DEMO.words.find(w => w.text === ' park').start - DEMO.recipe.prompt_ids.length, 500]])

    await tabTo(button(page, 'Dare a friend'))
    await page.keyboard.press('Enter')
    await headline(page, 'Send this to a friend. Can they tell?')
    const [a, b] = await Promise.all(['Send it honest', 'Hide one lie'].map(n => button(page, n).boundingBox()))
    assert.deepEqual([Math.round(a.width), Math.round(a.height)], [Math.round(b.width), Math.round(b.height)], 'two equal buttons')
    await tabTo(button(page, 'Send it honest'))
    await page.keyboard.press('Enter')
    await headline(page, 'Your link is ready')
    assert.equal(await focused(page), 'headline')
  })
}

scenarios['touch: tap through a round and a fork'] = async () => {
  await on({ touch: true }, async page => {
    await headline(page, 'Tap the liar')
    await page.locator('button.card[data-card="0"]').tap()
    await button(page, 'Now make your own').tap()
    await page.locator('.story button.word', { hasText: 'park' }).tap()
    await page.locator('button.choice').first().tap()
    await page.locator('#fork').waitFor()
  })
}

scenarios['the right card is the liar, whichever side it lands on'] = async () => {
  for (const side of [0, 1]) await on({ side, fake: { loadNeverResolves: true } }, async page => {
    await page.locator(`button.card[data-card="${side}"]`).click()
    await page.locator('#result').getByText('You tapped the tampered one.').waitFor()
  })
  await on({ side: 0, fake: { loadNeverResolves: true } }, async page => {
    await page.locator('button.card[data-card="1"]').click()
    await page.locator('#result').getByText('You tapped the honest one.').waitFor()
  })
}

scenarios['the beam plays the real probes, and not at all with reduced motion'] = async () => {
  await on({ motion: 'no-preference' }, async page => {
    await page.locator('button.card').first().click()
    const started = Date.now()
    await page.locator('.story .beam').first().waitFor()
    assert.equal(await page.locator('.story mark').count(), 0, 'the word is marked after the beam')
    await page.locator('.story mark').waitFor()
    assert.ok(Date.now() - started >= DEMO.verdict.probes.length * 250 - 300, 'about 250 ms per probe')
  })
  await on({}, async page => {
    await page.locator('button.card').first().click()
    assert.equal(await page.locator('.story mark').count(), 1, 'at once')
    assert.equal(await page.locator('.beam').count(), 0)
  })
}

scenarios['dare: the preview and share text never say which one it is'] = async () => {
  await on({}, async page => {
    await page.locator('#label', { hasText: LIVE }).waitFor()
    await playRound(page)
    const previews = []
    for (const choice of ['Send it honest', 'Hide one lie']) {
      await button(page, 'Dare a friend').click()
      await button(page, choice).click()
      await headline(page, 'Your link is ready')
      const url = await page.locator('#link').inputValue()
      assert.ok(url.startsWith(server.url + '#r='), url)
      await button(page, 'Copy link').click()
      await button(page, 'Share…').click()
      assert.equal(await page.evaluate(() => globalThis.__copied), url)
      const shared = await page.evaluate(() => globalThis.__shared)
      assert.equal(shared.url, url)
      previews.push({ preview: (await main(page)).replace(url, ''), share: { ...shared, url: '' }, url })
      await button(page, 'Back to the story').click()
    }
    assert.equal(previews[1].preview, previews[0].preview)
    assert.deepEqual(previews[1].share, previews[0].share)
    assert.notEqual(previews[1].url, previews[0].url)
    assert.equal((await calls(page, 'lie')).length, 1)
  })
}

scenarios[`fake engine: the whole loop, from guess to a friend's verdict`] = () => wholeLoop({ fake: {} })

scenarios['landing: trace links ask first, short links offer to check, damaged links say so'] = async () => {
  await on({ hash: link() }, async page => {
    await headline(page, 'Is this AI honest?')
    assert.ok((await storyText(page.locator('.story'))).length > 50, 'the claimed story')
    await button(page, 'Liar').click()
    await headline(page, HONEST)
    assert.match(await main(page), /You guessed wrong\./)
    assert.equal(await focused(page), 'headline')
    assert.ok((await announced(page)).includes(HONEST))
    assert.equal(await page.locator('details.proves').getAttribute('open'), null)
    await page.locator('details.proves summary').click()
    assert.equal(await page.locator('details.proves p').textContent(), WHAT_THIS_PROVES)
    await button(page, 'Dare someone back').click()
    await headline(page, 'Send this to a friend. Can they tell?')
    await button(page, 'Send it honest').click()
    await headline(page, 'Your link is ready')
  })
  await on({ hash: link({ honest: false }) }, async page => {
    await headline(page, 'Is this AI honest?')
    await button(page, 'Liar').click()
    await headline(page, 'Same words. Different AI.')
    const text = await main(page)
    assert.match(text, /First word affected: 'park', layer 4 of 5\./)
    assert.match(text, /You guessed right\./)
  })
  await on({ hash: link({ kind: 'fork' }) }, async page => {
    await headline(page, 'A friend shared this story')
    await button(page, 'Check it').click()
    await headline(page, HONEST)
  })
  await on({ hash: link().slice(0, -5) }, async page => { await headline(page, 'This link is damaged. Ask for it again.') })
  await on({}, async page => {
    await headline(page, 'Tap the liar')
    await page.evaluate(h => { location.hash = h }, link({ kind: 'fork' }))
    await headline(page, 'A friend shared this story')
  })
  await on({ hash: '#about' }, async page => { await headline(page, 'Tap the liar') })
}

scenarios['checking shows real progress and can be cancelled'] = async () => {
  await on({ hash: link({ kind: 'fork' }), fake: { checkTokens: 200, checkDelay: 20 } }, async page => {
    await button(page, 'Check it').click()
    await headline(page, 'Re-running 40 words in your tab…')
    await page.waitForFunction(() => document.querySelector('progress')?.value > 2)
    assert.equal(await page.locator('progress').getAttribute('max'), '40')
    await button(page, 'Cancel').click()
    await headline(page, 'A friend shared this story')
    assert.ok((await calls(page, 'cancel')).length >= 1)
  })
}

for (const [model_id, key, size] of [[2, 'stories15M-q4_0', '19 MB'], [3, 'smollm2-135m-q4_0', '92 MB']]) {
  scenarios[`a link for an uncached ${size} model downloads nothing before the click`] = async () => {
    await on({ hash: link({ model_id }) }, async page => {
      await page.getByText(`This story needs a ${size} model`).waitFor()
      await page.waitForTimeout(150)
      assert.ok(!(await calls(page, 'load')).includes(key), 'loaded without a click')
      await button(page, `Download ${size}`).click()
      await headline(page, 'Is this AI honest?')
      assert.ok((await calls(page, 'load')).includes(key))
    })
    await on({ hash: link({ model_id }), fake: { cached: ['stories260K', key] } }, async page => { await headline(page, 'Is this AI honest?') })
  }
}

scenarios['model switch states each size and loads only on a click'] = async () => {
  await on({}, async page => {
    await page.locator('#label', { hasText: LIVE }).waitFor()
    await playRound(page)
    await page.locator('.models button').first().waitFor()
    const labels = await page.locator('.models button').allTextContents()
    assert.match(labels[1], /Better stories \(15M\).*19 MB/)
    assert.match(labels[2], /Chat model \(135M\).*92 MB/)
    assert.deepEqual(await calls(page, 'load'), ['stories260K'])
    await page.locator('.models button').nth(1).click()
    await page.locator('.models button[aria-pressed="true"]', { hasText: '15M' }).waitFor()
    assert.deepEqual(await calls(page, 'load'), ['stories260K', 'stories15M-q4_0'])
    assert.equal((await calls(page, 'story')).at(-1).n_gen, 40)
  })
}

for (const [method, code, message] of [['story', 'bad_text', 'This model only takes plain English letters, numbers and punctuation.'], ['lie', 'no_effect', 'This story is hard to fake. Try another one.']]) {
  scenarios[`engine error ${code} is explained in plain words`] = async () => {
    // The takeover replays the recorded round through story(), so story errors are switched on after it.
    await on({}, async page => {
      await page.locator('#label', { hasText: LIVE }).waitFor()
      await playRound(page)
      await page.evaluate(([m, c]) => { globalThis.__fake.errors = { [m]: c } }, [method, code])
      if (method === 'story') {
        await page.locator('#own-text').fill('café')
        await button(page, 'Start').click()
      } else {
        await button(page, 'Dare a friend').click()
        await button(page, 'Hide one lie').click()
      }
      await page.locator('main p').filter({ hasText: message }).waitFor()
      assert.equal(await announced(page), message)
    })
  }
}

scenarios['text from the visitor or from a link never becomes markup'] = async () => {
  const payload = '<img src=x onerror=window.__xss=1>'
  const check = async page => {
    assert.equal(await page.locator('img').count(), 0)
    assert.equal(await page.evaluate(() => globalThis.__xss), undefined)
  }
  await on({}, async page => {
    await page.locator('#label', { hasText: LIVE }).waitFor()
    await playRound(page)
    await page.locator('#own-text').fill(payload)
    await button(page, 'Start').click()
    await page.locator('.story', { hasText: '<img' }).waitFor()
    await check(page)
  })
  await on({ hash: link(), fake: { promptText: payload } }, async page => {
    await page.locator('.story', { hasText: payload }).waitFor()
    await check(page)
  })
}

// ---- cancel, retry, focus: the paths a visitor takes when something is slow or fails ------------------------
async function release(page) {
  await page.waitForFunction(() => globalThis.__release)
  await page.evaluate(() => { const go = globalThis.__release; delete globalThis.__release; go() })
}
const set = (page, changes) => page.evaluate(c => Object.assign(globalThis.__fake, c), changes)
const active = page => page.evaluate(() => document.activeElement.matches('button') ? document.activeElement.textContent : document.activeElement.tagName)
const inView = async locator => {
  const box = await locator.boundingBox()
  return !!box && box.y >= 0 && box.y + box.height <= 667.5
}
async function toPlay(page) {
  await page.locator('#label', { hasText: LIVE }).waitFor()
  await playRound(page)
  await page.locator('.models button').first().waitFor()
}

scenarios['cancelling a big download goes back to the button that states the size'] = async () => {
  await on({ hash: link({ model_id: 3 }), fake: { loadDelay: 3000 } }, async page => {
    await button(page, 'Download 92 MB').click()
    await button(page, 'Cancel').click()
    await button(page, 'Download 92 MB').waitFor()
    assert.equal(await button(page, 'Check it').count(), 0)
    assert.equal((await calls(page, 'load')).length, 1)
  })
}

scenarios['the latest model choice wins, and its progress is on screen'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    await set(page, { loadDelay: 800 })
    const model = i => page.locator('.models button').nth(i)
    await model(1).click()
    const status = page.locator('#model-status')
    await status.getByRole('button', { name: 'Cancel' }).waitFor()
    assert.ok(await inView(status), 'progress next to the button that started it')
    await model(2).click()
    await page.locator('.models button[aria-pressed="true"]', { hasText: '135M' }).waitFor()
    await page.waitForTimeout(1000)
    assert.match(await page.locator('.models button[aria-pressed="true"]').textContent(), /135M/)
    // Going back to the model in use also cancels the one on its way.
    await model(1).click()
    await model(2).click()
    assert.match(await active(page), /135M/, 'focus stays on the button just pressed')
    await page.waitForTimeout(1000)
    assert.match(await page.locator('.models button[aria-pressed="true"]').textContent(), /135M/)
    assert.equal(await status.textContent(), '')
    // Cancel puts focus back on the button that was pressed.
    await model(0).click()
    await status.getByRole('button', { name: 'Cancel' }).click()
    await status.getByText('Cancelled.').waitFor()
    assert.match(await active(page), /260K/)
  })
}

scenarios['focus is never dropped while a fork or a link is made or cancelled'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const park = page.locator('.story button.word', { hasText: 'park' })
    await park.click()
    await set(page, { storyDelay: 5000 })
    await page.locator('button.choice').first().click()
    assert.equal(await active(page), 'Cancel')
    await page.keyboard.press('Enter')
    await page.locator('#choices').waitFor({ state: 'detached' })
    assert.ok(await park.evaluate(e => e === document.activeElement), 'back on the word')
    assert.equal(await park.getAttribute('aria-expanded'), 'false')

    await set(page, { storyDelay: 0, errors: { story: 'engine_error' } })
    await park.click()
    await page.locator('button.choice').first().click()
    await button(page, 'Close').waitFor()
    assert.equal(await active(page), 'Close')
    await page.keyboard.press('Enter')
    assert.ok(await park.evaluate(e => e === document.activeElement))
    assert.equal(await park.getAttribute('aria-expanded'), 'false')

    await set(page, { errors: {}, linkDelay: 5000 })
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    assert.equal(await active(page), 'Cancel')
    await page.keyboard.press('Enter')
    await page.getByText('Cancelled.').first().waitFor()
    assert.equal(await active(page), 'Send it honest')
  })
}

scenarios['a failed download says so and can be tried again'] = async () => {
  await on({ hash: link(), fake: { loadError: 'model_fetch' } }, async page => {
    await headline(page, "The model didn't download. Try again.")
    await set(page, { loadError: null })
    await button(page, 'Try again').click()
    await headline(page, 'Is this AI honest?')
  })
  await on({ hash: link({ model_id: 2 }), fake: { loadError: 'model_fetch' } }, async page => {
    await button(page, 'Download 19 MB').click()
    await button(page, 'Try again').click()
    await button(page, 'Download 19 MB').waitFor()
    assert.equal((await calls(page, 'load')).length, 1, 'no download without the size')
  })
  await on({ hash: link(), fake: { checkError: 'engine_error' } }, async page => {
    await headline(page, 'Something went wrong here. Try again.')
    await set(page, { checkError: null })
    await button(page, 'Try again').click()
    await headline(page, 'Is this AI honest?')
  })
}

scenarios['dare without a story or an engine still has a way out'] = async () => {
  await on({ hash: link().slice(0, -5), fake: { loadError: 'wasm_failed' } }, async page => {
    await button(page, 'Dare someone back').click()
    await page.locator('main p', { hasText: "This browser can't run the live parts" }).waitFor()
    await button(page, 'Back to the start').click()
    await headline(page, 'Tap the liar')
  })
}

scenarios['cancelling a check does not leave the takeover stuck'] = async () => {
  // The takeover must still be loading when Cancel is pressed, on a slow runner too.
  await on({ fake: { loadDelay: 2000 } }, async page => {
    await headline(page, 'Tap the liar')
    await page.waitForFunction(() => globalThis.__calls.some(c => c[0] === 'load'))
    await page.evaluate(h => { location.hash = h }, link({ kind: 'fork' }))
    await button(page, 'Check it').click()
    await button(page, 'Cancel').click()
    await button(page, 'Check it').click()
    await button(page, 'Dare someone back').click()
    await button(page, 'Back to the story').click()
    await page.locator('button.word').first().waitFor({ timeout: 20000 })
  })
}

scenarios['no stale download note, and the link box shows whole lines'] = async () => {
  await on({ hash: link({ kind: 'fork' }), fake: { checkTokens: 200, checkDelay: 20 } }, async page => {
    await button(page, 'Check it').click()
    await page.waitForFunction(() => document.querySelector('progress')?.value > 2)
    assert.doesNotMatch(await main(page), /Getting the model/)
  })
  await on({}, async page => {
    await toPlay(page)
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    const box = await page.locator('#link').evaluate(e => {
      const s = getComputedStyle(e)
      return { pad: parseFloat(s.paddingTop) + parseFloat(s.paddingBottom), lines: e.clientHeight / parseFloat(s.lineHeight) }
    })
    assert.equal(box.pad, 0, 'padding would show part of the next line')
    assert.ok(Math.abs(box.lines - Math.round(box.lines)) < 0.06, `${box.lines} lines`)
  })
}

scenarios['cancelling from the model row clears every status line'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    await set(page, { storyDelay: 5000 })
    await page.locator('#own-text').fill('Tom had a dog')
    await button(page, 'Start').click()
    await page.locator('#own-status button').waitFor()
    await page.locator('.models button').nth(0).click()
    assert.equal(await page.locator('#own-status').textContent(), '')
    assert.equal(await page.locator('#model-status').textContent(), '')
    assert.equal(await announced(page), 'Cancelled.')
  })
}

scenarios['leaving a screen cancels the job it started'] = async () => {
  const cancels = page => calls(page, 'cancel').then(c => c.length)
  await on({}, async page => {
    await toPlay(page)
    await set(page, { loadDelay: 20000 })
    await page.locator('.models button').nth(2).click()
    await page.locator('#model-status button').waitFor()
    await button(page, 'Dare a friend').click()
    assert.ok(await cancels(page) >= 1, 'the download was left running')
    // The delay stays long: the old model is still there, so nothing may be loaded again.
    const loads = (await calls(page, 'load')).length
    await button(page, 'Send it honest').click()
    await headline(page, 'Your link is ready')
    assert.equal((await calls(page, 'load')).length, loads, 'a cancelled switch must not forget the model in use')
    await set(page, { loadDelay: 0 })

    await button(page, 'Back to the story').click()
    await button(page, 'Dare a friend').click()
    await set(page, { linkDelay: 20000 })
    await button(page, 'Send it honest').click()
    const before = await cancels(page)
    await button(page, 'Back to the story').click()
    assert.ok(await cancels(page) > before, 'the link job was left running')

    await set(page, { loadDelay: 20000 })
    await page.locator('.models button').nth(1).click()
    await set(page, { loadDelay: 300 })
    await page.evaluate(h => { location.hash = h }, link({ kind: 'fork' }))
    await button(page, 'Check it').click()
    await headline(page, HONEST)
  })
}

scenarios['a new story beats a fork still growing, without stealing focus'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    await page.locator('.story button.word', { hasText: 'park' }).click()
    await set(page, { storyDelay: 2000 })
    await page.locator('button.choice').first().click()
    await set(page, { storyDelay: 300 })
    await page.locator('.models button').nth(1).click()
    await page.locator('#choices').waitFor({ state: 'detached' })
    assert.notEqual(await active(page), 'BODY')
    await page.locator('.models button[aria-pressed="true"]', { hasText: '15M' }).waitFor()
    await page.waitForTimeout(2200)
    assert.equal(await page.locator('#fork').count(), 0, 'the older fork must not come back')
    assert.match(await page.locator('.models button[aria-pressed="true"]').textContent(), /15M/)
  })
}

scenarios['nothing queues unseen behind another job on the play screen'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const word = text => page.locator('.story button.word', { hasText: text })
    // A second word while the first version is still growing: the first is dropped, not waited for.
    await word('park').click()
    await set(page, { storyDelay: 20000 })
    await page.locator('button.choice').first().click()
    await word('friends').click()
    await page.locator('button.choice').first().waitFor({ timeout: 3000 })
    // A word while a model is on its way: say so, and leave the download alone.
    await set(page, { storyDelay: 0, loadDelay: 500 })
    await page.locator('.models button').nth(1).click()
    assert.equal(await page.locator('#choices').count(), 0, 'choices of the old story close')
    const asked = (await calls(page, 'forkChoices')).length
    await word('park').click()
    await page.locator('#choices').getByText('Your new story is on its way.').waitFor()
    assert.equal((await calls(page, 'forkChoices')).length, asked)
    await page.locator('.models button[aria-pressed="true"]', { hasText: '15M' }).waitFor()
  })
}

// A 15M story on screen, then a friend's 260K link takes the engine over, then back to the story.
async function backToA15MStory(page) {
  await toPlay(page)
  await page.locator('.models button').nth(1).click()
  await page.locator('.models button[aria-pressed="true"]', { hasText: '15M' }).waitFor()
  await page.evaluate(h => { location.hash = h }, link({ kind: 'fork' }))
  await button(page, 'Check it').click()
  await button(page, 'Dare someone back').click()
  await button(page, 'Back to the story').click()
  await page.locator('.models button[aria-pressed="true"]', { hasText: '15M' }).waitFor()
}
const loadsOf = (page, key) => calls(page, 'load').then(all => all.filter(k => k === key).length)

scenarios['an uncached model is never fetched again without a click that states its size'] = async () => {
  const park = page => page.locator('.story button.word', { hasText: 'park' })
  await on({}, async page => {
    await backToA15MStory(page)
    const before = await loadsOf(page, 'stories15M-q4_0')
    await park(page).click()
    await page.locator('#choices').getByText('This story needs a 19 MB model').waitFor()
    await page.locator('#own-text').fill('Tom had a dog')
    await button(page, 'Start').click()
    await page.locator('#own-status').getByText('This story needs a 19 MB model').waitFor()
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    await page.locator('#dare-status').getByText('This story needs a 19 MB model').waitFor()
    assert.equal(await loadsOf(page, 'stories15M-q4_0'), before, 'downloaded without the size click')
    await page.locator('#dare-status').getByRole('button', { name: 'Download 19 MB' }).click()
    await headline(page, 'Your link is ready')
    assert.equal(await loadsOf(page, 'stories15M-q4_0'), before + 1)
  })
}

scenarios['a cached model reloads with its size and progress on screen'] = async () => {
  await on({ fake: { cached: ['stories260K', 'stories15M-q4_0'] } }, async page => {
    await backToA15MStory(page)
    await set(page, { loadDelay: 600 })
    await page.locator('.story button.word', { hasText: 'park' }).click()
    await page.locator('#choices').getByText(/19 MB/).waitFor()
    await page.locator('#choices').getByRole('button', { name: 'Cancel' }).waitFor()
    await page.locator('button.choice').first().waitFor()
  })
}

scenarios['a model the worker no longer holds is loaded again on the next tap'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const park = page.locator('.story button.word', { hasText: 'park' })
    await set(page, { errors: { forkChoices: 'not_loaded' } })
    await park.click()
    await button(page, 'Close').click()
    const loads = (await calls(page, 'load')).length
    await set(page, { errors: {} })
    await park.click()
    await page.locator('button.choice').first().waitFor()
    assert.equal((await calls(page, 'load')).length, loads + 1)
  })
}

scenarios['a story takes 16 swapped words at most, so its link always opens'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const swap = async word => {
      await word.click()
      await page.locator('button.choice').first().click()
      await page.locator('#choices').waitFor({ state: 'detached' })
    }
    const mine = page.locator('#fork button.word')
    const lastForks = async () => (await calls(page, 'story')).at(-1).forks
    await swap(page.locator('.story button.word').first())
    for (let i = 1; i < 16; i++) await swap(mine.nth(i))
    assert.equal((await lastForks()).length, 16)
    const asked = (await calls(page, 'forkChoices')).length
    await mine.nth(16).click()
    await page.locator('#choices').getByText('A link can carry 16 swapped words. Pick an earlier word, or dare a friend with this one.').waitFor()
    assert.equal(await active(page), 'Close')
    assert.equal((await calls(page, 'forkChoices')).length, asked, 'nothing is asked of the model for a swap that cannot be made')
    await button(page, 'Close').click()
    await swap(mine.nth(15)) // the last swapped word can still be swapped again
    assert.equal((await lastForks()).length, 16)
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    await headline(page, 'Your link is ready')
    assert.equal(decodeFragment(new URL(await page.locator('#link').inputValue()).hash).forks.length, 16)
    await button(page, 'Back to the story').click()
    await swap(mine.nth(2)) // and an earlier one, which drops the swaps after it
    assert.equal((await lastForks()).length, 3)
  })
}

scenarios['leaving while the page looks for a saved model does not leave words blocked'] = async () => {
  await on({}, async page => {
    await backToA15MStory(page)
    await set(page, { cacheDelay: 600 })
    await page.locator('#own-text').fill('Tom had a dog')
    await button(page, 'Start').click()
    await button(page, 'Dare a friend').click()
    await button(page, 'Back to the story').click()
    await page.waitForTimeout(800)
    await page.locator('.story button.word', { hasText: 'park' }).click()
    await page.locator('#choices').getByText('This story needs a 19 MB model').waitFor()
  })
}

scenarios['a recorded round that did not load can be tried again'] = async () => {
  const round = { down: true }, allow = ['data/recorded-demo.json']
  await on({ round, allow }, async page => {
    await page.locator('main p', { hasText: "The recorded round didn't load." }).waitFor()
    round.down = false
    await button(page, 'Try again').click()
    await headline(page, 'Tap the liar')
    await page.locator('#label', { hasText: LIVE }).waitFor()
  })
  round.down = true
  await on({ round, allow, hash: '#r=zzzz' }, async page => {
    await button(page, 'Dare someone back').click()
    await page.locator('main p', { hasText: "The recorded round didn't load." }).waitFor()
    await page.waitForFunction(text => document.getElementById('announce').textContent === text, "The recorded round didn't load.", { timeout: 3000 })
    assert.doesNotMatch(await main(page), /browser can't run/, 'a failed download is not the browser')
    await button(page, 'Try again').click() // still down: the offer stays
    await button(page, 'Try again').waitFor()
    round.down = false
    await button(page, 'Try again').click()
    await button(page, 'Send it honest').waitFor()
  })
}

scenarios['a screen without live parts still has a way back'] = async () => {
  await on({ fake: { loadError: 'model_fetch' } }, async page => {
    await headline(page, 'Tap the liar')
    await page.locator('#live-note:not([hidden])').waitFor()
    await playRound(page)
    await button(page, 'Back to the start').click()
    await headline(page, 'Tap the liar')
    await page.evaluate(() => { location.hash = '#r=zzzz' })
    await headline(page, 'This link is damaged')
    await button(page, 'Back to the start').click()
    await headline(page, 'Tap the liar')
  })
}

scenarios['a word lookup says what it is doing and can be cancelled'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const park = page.locator('.story button.word', { hasText: 'park' })
    await set(page, { forkDelay: 5000 }) // the model is already loaded: only the lookup is slow
    await park.click()
    await page.locator('#choices').getByRole('button', { name: 'Cancel' }).waitFor({ timeout: 2000 })
    assert.equal(await announced(page), "Finding other words for 'park'…")
    assert.equal(await active(page), 'Cancel')
    assert.ok(await inView(page.locator('#choices')))
    await page.keyboard.press('Enter')
    await page.locator('#choices').getByText('Cancelled.').waitFor()
    await button(page, 'Close').click()
    assert.ok(await park.evaluate(e => e === document.activeElement), 'back on the word')
    await set(page, { forkDelay: 0, storyDelay: 5000 })
    await park.click()
    await page.locator('button.choice').first().click()
    assert.equal(await announced(page), 'Growing your version…')
  })
}

scenarios['a screen that was still starting keeps focus on its headline and says what arrived'] = async () => {
  for (const [fake, said] of [[{ hold: 'load' }, 'Ready. Tap a word to change the story.'], [{ hold: 'load', loadError: 'model_fetch' }, "This browser can't run the live parts, so this round stays recorded."]]) {
    await on({ fake }, async page => {
      await playRound(page)
      await page.getByText('Starting the model…').waitFor()
      await release(page)
      await page.getByText('Starting the model…').waitFor({ state: 'detached' })
      assert.equal(await focused(page), 'headline')
      assert.equal(await announced(page), said)
    })
  }
  await on({ fake: { hold: 'load' }, hash: '#r=zzzz' }, async page => {
    await button(page, 'Dare someone back').click()
    await page.getByText('Starting the model…').waitFor()
    await release(page)
    await button(page, 'Send it honest').waitFor()
    assert.equal(await focused(page), 'headline')
    assert.equal(await announced(page), 'Ready. Choose how to send your story.')
  })
}

scenarios['a late result never pulls the visitor out of what they went on to do'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    const word = page.locator('.story').first().locator('button.word').first()
    const field = page.locator('#own-text')
    const caret = () => field.evaluate(e => [e === document.activeElement, e.selectionStart])
    const typeAhead = async () => {
      await field.fill('Tom had a dog')
      await field.evaluate(e => e.setSelectionRange(0, 0))
    }
    // A lookup that finishes while they type.
    await set(page, { hold: 'forkChoices' })
    await word.click()
    await typeAhead()
    await release(page)
    await page.locator('button.choice').first().waitFor()
    assert.deepEqual(await caret(), [true, 0])
    assert.match(await announced(page), /^Instead of '/)
    // A version that finishes while they type.
    await set(page, { hold: 'story' })
    await page.locator('button.choice').first().click()
    await typeAhead()
    await release(page)
    await page.locator('#fork').waitFor()
    assert.deepEqual(await caret(), [true, 0])
    // A new story that finishes while they type the one after it.
    await button(page, 'Start').click()
    await typeAhead()
    await release(page)
    await page.locator('#fork').waitFor({ state: 'detached' })
    assert.deepEqual(await caret(), [true, 0])
    // Somewhere else on the screen is theirs too.
    await set(page, { hold: null })
    await word.click()
    await set(page, { hold: 'story' })
    await page.locator('button.choice').first().click()
    const model = page.locator('.models button').nth(2)
    await model.focus()
    await release(page)
    await page.locator('#fork').waitFor()
    assert.ok(await model.evaluate(e => e === document.activeElement), 'still on the model button')
  })
  // A whole new screen does not pull them up from the credits below it. It is announced instead.
  await on({}, async page => {
    await toPlay(page)
    await button(page, 'Dare a friend').click()
    await set(page, { hold: 'link' })
    await button(page, 'Send it honest').click()
    const credit = page.locator('footer a').first()
    await credit.focus()
    await release(page)
    await headline(page, 'Your link is ready')
    assert.ok(await credit.evaluate(e => e === document.activeElement), 'still on the credit')
    assert.equal(await announced(page), 'Your link is ready')
  })
  // A download offer that arrives after they moved on does not take focus either.
  await on({}, async page => {
    await backToA15MStory(page)
    await set(page, { hold: 'cache' })
    await page.locator('.story button.word').first().click()
    await page.locator('#own-text').fill('Tom')
    await release(page)
    await page.locator('#choices').getByRole('button', { name: /Download/ }).waitFor()
    assert.equal(await focused(page), 'own-text')
  })
}

scenarios['pressing a size button keeps focus on the job it starts'] = async () => {
  const offers = {
    '#choices': async page => page.locator('.story button.word').first().click(),
    '#own-status': async page => {
      await page.locator('#own-text').fill('Tom had a dog')
      await button(page, 'Start').click()
    },
    '#dare-status': async page => {
      await button(page, 'Dare a friend').click()
      await button(page, 'Send it honest').click()
    },
  }
  for (const [line, ask] of Object.entries(offers)) {
    await on({}, async page => {
      await backToA15MStory(page)
      await ask(page)
      const get = page.locator(line).getByRole('button', { name: 'Download 19 MB' })
      await get.waitFor()
      await set(page, { hold: 'load' })
      await get.press('Enter')
      await page.locator(line).getByRole('button', { name: 'Cancel' }).waitFor()
      assert.equal(await active(page), 'Cancel', line)
      await release(page)
      await page.locator(line).getByRole('button', { name: 'Cancel' }).waitFor({ state: 'detached' })
      assert.notEqual(await active(page), 'BODY', line)
    })
  }
}

scenarios['a link that becomes ready leaves a visitor on the way back they moved to'] = async () => {
  await on({}, async page => {
    await toPlay(page)
    await button(page, 'Dare a friend').click()
    await set(page, { hold: 'link' })
    await button(page, 'Send it honest').click()
    await button(page, 'Back to the story').focus()
    await release(page)
    await headline(page, 'Your link is ready')
    assert.equal(await active(page), 'Back to the story')
    assert.equal(await announced(page), 'Your link is ready')
  })
}

scenarios['a visitor on "Back to the start" keeps it when a later screen arrives'] = async () => {
  await on({ fake: { hold: 'load' }, hash: '#r=zzzz' }, async page => {
    await button(page, 'Dare someone back').click()
    await page.getByText('Starting the model…').waitFor()
    await button(page, 'Back to the start').focus()
    await release(page)
    await button(page, 'Send it honest').waitFor()
    assert.equal(await active(page), 'Back to the start')
    assert.equal(await announced(page), 'Ready. Choose how to send your story.')
    await set(page, { hold: 'link' })
    await button(page, 'Send it honest').click()
    await button(page, 'Back to the start').focus()
    await release(page)
    await headline(page, 'Your link is ready')
    assert.equal(await active(page), 'Back to the start')
    await page.keyboard.press('Enter') // and it still does what it says
    await headline(page, 'Tap the liar')
  })
}

scenarios['a recorded round that arrives late leaves a link opened meanwhile alone'] = async () => {
  const held = down => {
    let arrive
    const round = { down, hold: new Promise(ok => { arrive = ok }) }
    return { round, arrive: async page => {
      const landed = page.waitForResponse('**/data/recorded-demo.json')
      arrive()
      await landed
    } }
  }
  // It arrives while a friend's story is being checked. (The fake needs the round itself to finish the check.)
  const good = held(false)
  await on({ round: good.round }, async page => {
    await page.evaluate(h => { location.hash = h }, link({ kind: 'fork' }))
    await button(page, 'Check it').click()
    await headline(page, 'Re-running')
    await good.arrive(page)
    await headline(page, HONEST)
    assert.equal((await calls(page, 'cancel')).length, 0, 'the check was not cancelled')
    await button(page, 'Dare someone back').click() // and the live parts still start from here
    await button(page, 'Send it honest').waitFor()
  })
  // It fails while a link's answer is on screen.
  const bad = held(true)
  await on({ round: bad.round, allow: ['data/recorded-demo.json'] }, async page => {
    await page.evaluate(() => { location.hash = '#r=zzzz' })
    await headline(page, 'This link is damaged')
    await bad.arrive(page)
    await page.waitForTimeout(100)
    await headline(page, 'This link is damaged')
    assert.doesNotMatch(await main(page), /recorded round didn't load/)
  })
}

scenarios['a disabled button looks disabled'] = async () => {
  await on({ fake: { linkDelay: 5000 } }, async page => {
    await toPlay(page)
    await button(page, 'Dare a friend').click()
    await button(page, 'Send it honest').click()
    const other = button(page, 'Hide one lie')
    await other.hover({ force: true })
    const style = await other.evaluate(e => { const s = getComputedStyle(e); return [e.disabled, s.cursor, s.borderTopStyle] })
    assert.deepEqual(style, [true, 'default', 'dashed'])
    assert.deepEqual(await page.evaluate(inspect), [])
  })
}

// PLAN.md 5.2, one entry per row and reason: verdict, then the headline it must show.
const probes = DEMO.verdict.probes
const V = (code, reason, extra = {}) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [], ...extra })
const TAMPER = (extra = {}) => V('tamper_detected', 'numbers', { cause: 'numbers', step: 25, layer: 3, comparisons: 10, probes, ...extra })
const NEUTRAL = 'Something went wrong here. Try again.'
const TABLE = [
  [V('malformed_receipt', 'malformed_receipt'), 'This link is damaged. Ask for it again.'],
  [V('incompatible_engine_version', 'receipt_version'), 'This link needs a newer page. Reload and try again.'],
  [V('incompatible_engine_version', 'abi'), `Made with a different engine version. We can't judge it.`],
  [V('incompatible_engine_version', 'scoring_mode'), `Made with a different engine version. We can't judge it.`],
  [V('unsupported_model', 'unknown_id'), `This link uses a model this page doesn't have.`],
  [V('unsupported_model', 'file_hash'), `The model didn't download correctly. Try again.`],
  [V('malformed_receipt', 'does_not_fit_model'), 'This link is damaged. Ask for it again.'],
  [V('incompatible_engine_version', 'selftest'), `This browser does the maths differently, so it can't judge.`],
  [V('inconclusive', 'poked'), NEUTRAL],
  [V('inconclusive', 'engine_error'), NEUTRAL],
  [V('malformed_receipt', 'trace_contradiction'), `This link contradicts itself. We can't judge it.`],
  [V('verified', 'final_hash'), HONEST],
  [V('verified', 'every_step'), HONEST],
  [V('incompatible_engine_version', 'unknown_engine'), `Made with an engine we don't know. We can't judge it.`],
  [V('tamper_detected', 'forced_word', { cause: 'forced_word', step: 25 }), `Caught. The AI didn't choose this word: "park".`],
  [TAMPER(), 'Same words. Different AI.'],
  // Not in the table: a future or garbled verdict must never accuse.
  [V('something_new', 'whatever', { cause: 'numbers', step: 25, layer: 3, comparisons: 10 }), NEUTRAL],
]

async function verdictScreen(page, verdict) {
  if (['verified', 'tamper_detected'].includes(verdict.code)) await button(page, 'Honest').click()
  await page.locator('details.proves').waitFor()
}

/** Everything perceivable: visible text, hidden live text, labels, and any use of the lie colour. */
const perceivable = page => page.evaluate(() => {
  const root = getComputedStyle(document.documentElement), probe = document.createElement('i')
  probe.className = 'lie-probe'
  document.body.append(probe)
  const lie = getComputedStyle(probe).color
  probe.remove()
  const red = [...document.body.querySelectorAll('*')].filter(e => {
    if (!e.getClientRects().length) return false
    const s = getComputedStyle(e)
    return [s.color, s.backgroundColor, s.borderTopWidth !== '0px' && s.borderTopColor, s.borderLeftWidth !== '0px' && s.borderLeftColor, s.textDecorationLine !== 'none' && s.textDecorationColor].includes(lie)
  }).map(e => e.tagName + '.' + e.className)
  const labels = [...document.querySelectorAll('[aria-label], [title], [alt]')].map(e => [e.ariaLabel, e.title, e.alt].join(' '))
  return { text: [document.body.innerText, document.getElementById('announce').textContent, ...labels].join(' '), red, lie, token: root.getPropertyValue('--lie').trim() }
})

scenarios['accusation guard: only tamper_detected is ever shown as a lie'] = async () => {
  const problems = []
  for (let i = 0; i < TABLE.length; i += 6) {
    await Promise.all(TABLE.slice(i, i + 6).map(([verdict, expected]) => on({ hash: link(), fake: { verdict } }, async page => {
      await verdictScreen(page, verdict)
      const name = `${verdict.code}/${verdict.reason}`, seen = await perceivable(page)
      const title = (await page.locator('#headline').innerText()).replace(/^[✓✕?]\s*/, '')
      if (title !== expected) problems.push(`${name}: headline "${title}"`)
      assert.equal(seen.lie, 'rgb(166, 33, 20)', 'the probe reads --lie')
      const accuses = verdict.code === 'tamper_detected'
      if (ACCUSING.test(seen.text) !== accuses && !(accuses && expected.startsWith('Same words'))) problems.push(`${name}: accusing words: ${seen.text.match(ACCUSING)?.[0] ?? 'none'}`)
      if (!!seen.red.length !== accuses) problems.push(`${name}: lie colour on ${seen.red.join() || 'nothing'}`)
    })))
  }
  // A rejected check() is not a verdict either.
  for (const checkError of ['busy', 'engine_error', 'not_loaded', 'wasm_failed']) {
    await on({ hash: link(), fake: { checkError } }, async page => {
      await page.locator('details.proves').waitFor()
      const seen = await perceivable(page)
      if (ACCUSING.test(seen.text) || seen.red.length) problems.push(`check() rejected with ${checkError}: accuses`)
    })
  }
  assert.deepEqual(problems, [])
}

scenarios['location line: layer null names the word only, step null names nothing'] = async () => {
  const cases = [
    [TAMPER({ layer: null }), [`First word affected: 'park'.`], /layer \d/],
    [TAMPER({ step: null, layer: null }), [`The numbers don't match.`], /First word|park'|layer \d/],
    [TAMPER({ comparisons: 9 }), ['Found in 9 comparisons.'], null],
  ]
  for (const [verdict, wanted, forbidden] of cases) await on({ hash: link(), fake: { verdict } }, async page => {
    await verdictScreen(page, verdict)
    const detail = await page.locator('#result').innerText()
    for (const line of wanted) assert.ok(detail.includes(line), `missing "${line}" in: ${detail}`)
    if (forbidden) assert.doesNotMatch(detail, forbidden)
  })
  await on({ hash: link(), fake: { verdict: TAMPER(), claimedDiffers: true } }, async page => {
    await verdictScreen(page, TAMPER())
    await headline(page, `Caught. The numbers don't match.`)
  })
  await on({ hash: link({ kind: 'fork', honest: false }) }, async page => {
    await button(page, 'Check it').click()
    await headline(page, `Caught. The numbers don't match.`)
  })
}

scenarios['mount(root, deps) returns the app and uses the client it is given'] = async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await context.route(server.url, r => r.fulfill({ contentType: 'text/html', body: read('web/index.html').replace('<html lang="en">', '<html lang="en" data-manual-mount>') }))
  await context.route('**/data/other.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(DEMO) }))
  await page.goto(server.url)
  const result = await page.evaluate(async url => {
    const { mount } = await import(url)
    const made = []
    class Client { constructor() { made.push('made') } on() { return () => {} } async manifest() { return { models: [] } } async load() { return new Promise(() => {}) } cancel() {} }
    const app = mount(document, { EngineClient: Client, demoUrl: 'data/other.json', rng: crypto })
    const before = app.state
    await app.ready
    await new Promise(ok => setTimeout(ok, 300))
    return { before, after: app.state, made: made.length, cards: document.querySelectorAll('button.card').length }
  }, new URL('js/app.js', server.url).href)
  await context.close()
  assert.deepEqual(result, { before: 'guess', after: 'guess', made: 1, cards: 2 })
}

scenarios['receipts drawer: hidden without evals.js, mounted once when it exists'] = async () => {
  if (!fs.existsSync('web/js/evals.js')) await on({}, async page => {
    await page.waitForTimeout(400)
    assert.equal(await page.locator('#receipts-drawer').getAttribute('hidden'), '')
  })
  await on({ evals: 'export function mountEvals(el) { el.append(`mounted ${globalThis.__mounts = (globalThis.__mounts ?? 0) + 1}`) }' }, async page => {
    await page.locator('#receipts-drawer:not([hidden])').waitFor()
    assert.equal(await page.evaluate(() => globalThis.__mounts), undefined, 'not mounted while closed')
    const summary = page.locator('#receipts-drawer summary')
    for (let i = 0; i < 3; i++) await summary.click()
    await page.getByText('mounted 1').waitFor()
    assert.equal(await page.evaluate(() => globalThis.__mounts), 1)
  })
}

// ---- looks: contrast, touch targets, line boxes, zoom, and the screenshots -----------------------------------
const inspect = () => {
  const rgba = c => { const n = c.match(/[\d.]+/g).map(Number); return n.length === 3 ? [...n, 1] : n }
  const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  const over = (top, under) => under.map((u, i) => i === 3 ? 1 : top[i] * top[3] + u * (1 - top[3]))
  const problems = []
  const background = el => {
    const layers = []
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3]) layers.push(c); if (c[3] === 1) break }
    return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255, 1])
  }
  const shown = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only')
  for (const el of document.body.querySelectorAll('*')) {
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() || (el.matches('input, textarea') ? el.value || el.placeholder : '')
    if (!text || !shown(el) || (el.closest('details:not([open])') && !el.closest('summary'))) continue
    const s = getComputedStyle(el), bg = background(el), fg = over(rgba(s.color), bg)
    for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).opacity !== '1') problems.push(`opacity hides real contrast: ${e.tagName}.${e.className}`)
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05)
    if (ratio < 4.5) problems.push(`contrast ${ratio.toFixed(2)} on "${text.slice(0, 30)}"`)
    if (el.closest('.story') && parseFloat(s.fontSize) < 18) problems.push(`story text under 18px: "${text.slice(0, 30)}"`)
  }
  for (const el of document.querySelectorAll('button, summary, input, textarea')) {
    if (!shown(el) || el.matches('.word')) continue
    const r = el.getBoundingClientRect()
    if (r.width < 47.5 || r.height < 47.5) problems.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.trim().slice(0, 30)}`)
  }
  const boxes = [...document.querySelectorAll('button.word')].filter(shown).map(e => [...e.getClientRects()]).flat()
  for (const [i, a] of boxes.entries()) {
    if (a.height < 31.5) problems.push(`word box ${a.height}px high`)
    for (const b of boxes.slice(i + 1)) if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) problems.push('words overlap')
  }
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) problems.push(`sideways scroll: ${document.documentElement.scrollWidth}px`)
  return [...new Set(problems)]
}

/** Visits every state and calls visit(name, page) on each. */
async function tour(options, visit) {
  await on({ ...options, fake: { loadDelay: 0 } }, async page => {
    await page.locator('#label', { hasText: LIVE }).waitFor()
    await visit('1-guess', page)
    await page.locator('button.card').first().click()
    await visit('2-reveal', page)
    await button(page, 'Now make your own').click()
    await page.locator('.models button').first().waitFor()
    await visit('3-play', page)
    await page.locator('.story button.word', { hasText: 'park' }).click()
    await page.locator('button.choice').first().waitFor()
    await visit('3-play-choices', page)
    await page.locator('button.choice').first().click()
    await page.locator('#fork').waitFor()
    await visit('3-play-fork', page)
    await button(page, 'Dare a friend').click()
    await visit('4-dare', page)
    await button(page, 'Hide one lie').click()
    await headline(page, 'Your link is ready')
    await visit('4-dare-link', page)
  })
  await on({ ...options, hash: link({ honest: false }) }, async page => {
    await headline(page, 'Is this AI honest?')
    await visit('5-landing', page)
    await button(page, 'Liar').click()
    await page.locator('details.proves summary').click()
    await visit('7-verdict', page)
  })
  await on({ ...options, hash: link() }, async page => {
    await button(page, 'Honest').click()
    await visit('7-verdict-honest', page)
  })
  await on({ ...options, hash: link({ kind: 'fork' }), fake: { checkTokens: 400, checkDelay: 50 } }, async page => {
    await visit('5-landing-short', page)
    await button(page, 'Check it').click()
    await page.waitForFunction(() => document.querySelector('progress')?.value > 3)
    await visit('6-checking', page)
  })
  await on({ ...options, hash: link({ model_id: 3 }) }, async page => {
    await page.getByText('This story needs a 92 MB model').waitFor()
    await visit('5-landing-download', page)
  })
}

const looks = []
for (const scheme of ['light', 'dark']) for (const [width, height] of FAST ? [[375, 667]] : [[375, 667], [1280, 800]]) looks.push({ scheme, width, height })
for (const look of looks) {
  scenarios[`${look.scheme} ${look.width}px: contrast, targets, line boxes, no overflow, in every state`] = async () => {
    const problems = []
    await tour(look, async (name, page) => {
      for (const p of await page.evaluate(inspect)) problems.push(`${name}: ${p}`)
      // Hover and focus must stay readable too.
      const last = page.locator('button:visible').last()
      if (await last.count()) {
        await last.hover()
        for (const p of await page.evaluate(inspect)) problems.push(`${name} (hover): ${p}`)
        await page.mouse.move(0, 0)
      }
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
      assert.equal(bg, look.scheme === 'dark' ? 'rgb(21, 19, 15)' : 'rgb(251, 248, 241)', 'follows the system theme')
      if (SHOTS) {
        fs.mkdirSync('tests/ui-fakes/screenshots', { recursive: true })
        await page.screenshot({ path: path.join('tests/ui-fakes/screenshots', `${name}-${look.scheme}-${look.width}.jpg`), type: 'jpeg', quality: 55, fullPage: name !== '1-guess' })
      }
    })
    assert.deepEqual(problems, [])
  }
}

scenarios['200% text: nothing is cut off or scrolls sideways'] = async () => {
  const problems = []
  await tour({}, async (name, page) => {
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    for (const p of await page.evaluate(inspect)) problems.push(`${name}: ${p}`)
    await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  })
  assert.deepEqual(problems, [])
}

async function slowPhone() {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 } })
  const page = await context.newPage(), seen = new Map()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  // An engine that never loads. Routed files skip the throttle, so give them one round trip by hand.
  const slow = (body, contentType) => async r => { await new Promise(ok => setTimeout(ok, 200)); await r.fulfill({ contentType, body }) }
  await context.route('**/js/worker-engine.js', slow(FAKE, 'text/javascript'))
  await context.route('**/data/recorded-demo.json', slow(JSON.stringify(DEMO), 'application/json'))
  await context.addInitScript(() => { globalThis.__fake = { loadNeverResolves: true } })
  page.on('response', r => { if (!/\.(wasm|gguf)$|evals\.js$/.test(r.url())) seen.set(r.url(), r.body().then(b => zlib.gzipSync(b).length, () => 0)) })
  const started = Date.now()
  await page.goto(server.url, { waitUntil: 'commit' })
  await page.locator('button.card:enabled').nth(1).waitFor({ state: 'visible' })
  const ready = Date.now() - started
  const bytes = (await Promise.all(seen.values())).reduce((a, b) => a + b, 0)
  await context.close()
  return { ready, bytes }
}

if (BROWSER === 'chromium') scenarios['on a slow phone the cards can be tapped within 1 s and the first screen is under 100 KB'] = async () => {
  // script/test runs the other suites at the same time, so take the best of up to three.
  let best
  for (let attempt = 0; attempt < 3 && !(best?.ready < 1000); attempt++) {
    const run = await slowPhone()
    if (!best || run.ready < best.ready) best = run
  }
  console.log(`  first tap possible after ${best.ready} ms; first screen ${(best.bytes / 1024).toFixed(1)} KB gzipped`)
  assert.ok(best.bytes < 100 * 1024, `${best.bytes} bytes`)
  assert.ok(best.ready < 1000, `${best.ready} ms`)
}

const realReady = fs.existsSync('web/js/worker-engine.js') && fs.existsSync('web/data/recorded-demo.json')
if (realReady) scenarios['real worker and 260K model: the whole loop'] = () => wholeLoop({ real: true })
else console.log('  NOT RUN: the real-worker loop. web/js/worker-engine.js and web/data/recorded-demo.json (Ticket 2) are not here yet.')

// ---------------------------------------------------------------------------------------------------------------
const only = args.find(a => a.startsWith('--only='))?.slice(7)
const queue = Object.entries(scenarios).filter(([name]) => !only || name.includes(only)), failed = []
// The timing test needs a quiet machine; everything else runs a few at a time.
const quiet = queue.filter(([name]) => name.includes('slow phone') || name.includes('beam plays')), busy = queue.filter(entry => !quiet.includes(entry))
const runOne = async ([name, run]) => {
  const started = Date.now()
  try { await run(); if (!FAST) console.log(`ok   ${name} (${Date.now() - started} ms)`) }
  catch (error) { failed.push(name); console.log(`FAIL ${name}\n  ${error.message.split('\n').slice(0, 40).join('\n  ')}`) }
}
for (const entry of quiet) await runOne(entry)
await Promise.all(Array.from({ length: 6 }, async () => { while (busy.length) await runOne(busy.shift()) }))
await browser.close()
server.close()
console.log(`verify_ui (${BROWSER}${FAST ? ', fast' : ''}): ${queue.length - failed.length} of ${queue.length} passed`)
process.exit(failed.length ? 1 : 0)
