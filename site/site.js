// The demos on this page. The pictures are copies of the ones in mod/hooks (atlas.ts, icons.ts, history.ts): change both.
// Without this script the page shows Atlas standing and a handoff written, and nothing is missing.
const POSES = [
  { from: 0, fill: '#4C9A63', page: '#7cc492', globe: [7.4, 6.8], head: [17.2, 4.7], limbs: [['M15.8 8.4 14.6 14.4', 3.6], ['M16 8.6 17.6 12.4 12.4 13.6', 1.8], ['M14.6 15 16 19 15.4 22.8H17.4', 2.1], ['M14.2 15 12.4 19 11 22.8H13', 2.1]], says: 'Atlas is carrying your context. It’s light so far.' },
  { from: 30, fill: '#4A73C4', page: '#92b4f0', globe: [6.9, 6.8], head: [17.8, 9.6], limbs: [['M14.4 11 10 15.4', 3.6], ['M14.6 10.8 16.6 7 13.6 5.2', 1.8], ['M10 15.8 14.8 17.6 13.6 22.8H15.6', 2.1], ['M9.8 15.8 10.8 19.2 7.8 22.8H9.8', 2.1]], says: 'Your context is getting heavy, and Atlas bends over.' },
  { from: 60, fill: '#D9B23A', page: '#f3d163', globe: [10.8, 6.6], head: [17.4, 14.2], limbs: [['M14.2 14.4 8.4 18.4', 3.6], ['M14.4 14 17.6 10.4 16.6 8.6', 1.8], ['M8.6 18.8 14.8 18.6 15.2 22.8H17.2', 2.1], ['M8.2 19 9.4 22.8H3.8', 2.1]], says: 'Atlas is on one knee. Claude rereads all that weight with every request.' },
  { from: 85, fill: '#D9642F', page: '#f48c58', globe: [10.4, 12.6], head: [18.6, 19.6], limbs: [['M7 20.6H14.6', 3.4], ['M6.6 21.4 1.4 22.8', 2.1], ['M14.6 21.4 17.4 22.9H22.4', 1.8]], says: 'Even Atlas has his limits, and his hand is empty. Press the hand in the row.' },
]
const $ = (selector, within = document) => within.querySelector(selector)
const $$ = (selector, within = document) => [...within.querySelectorAll(selector)]
const still = matchMedia('(prefers-reduced-motion: reduce)')
const poseAt = percent => POSES.findLastIndex(p => percent >= p.from)

let ids = 0
function atlas(percent, line = '#A0A0A0', back = 'rgba(128,128,128,.28)') {
  const pose = POSES[poseAt(percent)], [x, y] = pose.globe, r = 6.2, height = 2 * r * percent / 100, id = 'g' + ids++
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><circle cx="${x}" cy="${y}" r="${r}" fill="${back}"/>` +
    `<rect clip-path="url(#${id})" x="${x - r}" y="${y + r - height}" width="${2 * r}" height="${height}" fill="${pose.fill}"/><circle cx="${x}" cy="${y}" r="5.75" fill="none" stroke="${line}" stroke-width=".9"/>` +
    `<circle cx="${pose.head[0]}" cy="${pose.head[1]}" r="1.8" fill="${line}"/><g fill="none" stroke="${line}" stroke-linecap="round" stroke-linejoin="round">${pose.limbs.map(([d, w]) => `<path d="${d}" stroke-width="${w}"/>`).join('')}</g></svg>`
}
// The legend already has a hand of each kind, a pie, and both arrows.
const hands = $$('.pic.three svg').map(svg => svg.outerHTML)
const arrows = $$('.pic.two svg').map(svg => svg.outerHTML)
const hand = (isOn, hasPage) => hands[hasPage ? 2 : isOn ? 1 : 0]

function pie(counts) {
  const total = counts.reduce((a, b) => a + b, 0), at = turn => `${(11 + 11 * Math.sin(2 * Math.PI * turn)).toFixed(2)} ${(11 - 11 * Math.cos(2 * Math.PI * turn)).toFixed(2)}`
  let before = 0
  return `<svg viewBox="0 0 22 22" aria-hidden="true">${counts.map((n, i) => { const from = before / total, to = (before += n) / total; return n ? `<path fill="${POSES[i].fill}" d="M11 11L${at(from)}A11 11 0 ${to - from > .5 ? 1 : 0} 1 ${at(to)}Z"/>` : '' }).join('')}</svg>`
}
function setContext(row, percent) {
  $('.r-atlas', row).innerHTML = atlas(percent)
  $('.ctx b', row).textContent = percent + '%'
  $('.ctx em', row).textContent = `${percent * 4}K / 400K`
  $('.ctx .bar i', row).style.width = Math.max(1, percent - 9) + '%'
}

// ── Hero ──
const hero = $('#demo'), stage = $('.stage'), title = $('h1'), row = $('.row.hero'), say = $('.say'), theme = $('meta[name=theme-color]')
const load = { percent: 14, peak: 14, five: 22, week: 41, reserve: 5, isOn: false, isFolded: false }
let busy = false, touched = false

// The letters get wider with the weight, and the size follows so both lines keep filling the page: the headline is pressed flat.
const probe = title.cloneNode(true)
probe.setAttribute('aria-hidden', 'true')
probe.style.cssText = 'position:absolute;visibility:hidden;transition:none;font-size:100px;top:0;left:0'
function press() {
  const width = 57 + load.percent * .93
  probe.style.fontStretch = width + '%'
  stage.append(probe)
  const widest = Math.max(...[...probe.children].map(line => line.getBoundingClientRect().width))
  probe.remove()
  stage.style.setProperty('--fs', (stage.clientWidth / widest * 100).toFixed(2) + 'px')
  stage.style.setProperty('--wd', width + '%')
}
// Flat on the ground with the hand on, Atlas holds out the handoff. The page goes in first, so his arm covers its foot.
const PAGE = '<g class="page"><path d="M20.9 16.9h2.6l1.3 1.3v4.4h-3.9z" fill="#fff" stroke="#1c1b2e" stroke-width=".5" stroke-linejoin="round"/><path d="M21.8 18.6h1M21.8 19.8h2.1M21.8 21h2.1" stroke="#1c1b2e" stroke-width=".4" stroke-linecap="round"/></g>'
let isHeld = false, giving
function give(isNew) {
  isHeld = true
  $('.atlas svg').insertAdjacentHTML('afterbegin', PAGE)
  $('.atlas .page').classList.toggle('given', isNew)
  $('.r-hand', row).innerHTML = hand(true, true)
}
function draw(line) {
  const pose = poseAt(load.percent), counts = [6, 5, 3, 1]
  counts[Math.min(3, Math.floor(load.peak * 4 / 100))]++ // this session counts too, by the most it held
  hero.dataset.pose = pose
  theme.content = POSES[pose].page
  $('.atlas').innerHTML = atlas(load.percent, '#1c1b2e', '#fff')
  setContext(row, load.percent)
  $('.r-pie', row).innerHTML = pie(counts)
  $('.five b', row).textContent = Math.round(load.five) + '%'
  $('.five .bar i', row).style.width = load.five + '%'
  $('.weekly b', row).textContent = Math.round(load.week) + '%'
  $('.weekly .bar i', row).style.width = load.week + '%'
  $('.weekly .bar u', row).style.left = 36 + (64 - load.reserve) / 3 + '%'
  $('.r-pig span', row).textContent = load.reserve + '%'
  $('.r-hand', row).innerHTML = hand(load.isOn, false)
  $('.r-hand', row).classList.toggle('next', pose === 3 && !load.isOn)
  clearTimeout(giving)
  if (pose !== 3 || !load.isOn) isHeld = false
  else if (isHeld) give(false)
  else giving = setTimeout(give, 600, true) // he falls first
  $('.r-hand', row).setAttribute('aria-pressed', load.isOn)
  $('.fold-btn', row).innerHTML = arrows[load.isFolded ? 1 : 0]
  say.textContent = line ?? (pose === 3 && load.isOn ? 'Even Atlas has his limits. With his last strength, he hands you a handoff, so your next task starts light.' : POSES[pose].says)
  press()
}
function compact() {
  load.percent = load.peak = 14
  draw('The session compacted, and Atlas got back up.')
}
// The button's words fly onto the globe, and only then does he feel them.
async function drop(button) {
  if (busy) return
  const weight = +button.dataset.load
  if (!still.matches) {
    const from = button.getBoundingClientRect(), box = $('.atlas').getBoundingClientRect(), [x, y] = POSES[poseAt(load.percent)].globe
    const chip = Object.assign(document.createElement('div'), { className: 'falling', textContent: button.textContent })
    chip.style.cssText = `left:${from.left}px;top:${from.top}px`
    document.body.append(chip)
    const dx = box.left + box.width * x / 24 - from.left - from.width / 2, dy = box.top + box.height * y / 24 - from.top - from.height / 2
    await chip.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy - box.height * .5}px) rotate(-6deg)`, opacity: 1, offset: .6, easing: 'ease-in' }, { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: .5 }], { duration: 560, easing: 'ease-out' }).finished.catch(() => {})
    chip.remove()
  }
  if (busy) return // it landed while the session was compacting
  const isOver = load.percent + weight > 100
  load.percent = Math.min(100, load.percent + weight)
  load.peak = Math.max(load.peak, load.percent)
  load.five = Math.min(97, load.five + weight / 8)
  load.week = Math.min(97, load.week + weight / 40)
  draw(isOver ? 'The context is full, so the session compacts.' : undefined)
  if (!isOver) return
  busy = true
  await new Promise(done => setTimeout(done, 1500))
  busy = false
  compact()
}
for (const button of $$('[data-load]')) button.addEventListener('click', () => { touched = true; $('.hint').style.visibility = 'hidden'; drop(button) })
$('[data-compact]').addEventListener('click', () => { touched = true; if (!busy) compact() })

// Every part of the row says what it is. The piggy bank, the hand and the arrows also do what they do.
const parts = {
  '.r-atlas': () => 'Atlas carries your context, and he sinks as it fills up.',
  '.r-pie': () => 'The pie shows how heavy your sessions of the last 7 days got.',
  '.ctx': () => 'Your context, split up by what fills it.',
  '.five': () => 'Your 5-hour limit. The white mark is how much of the 5 hours has passed.',
  '.weekly': () => 'Your weekly limit. The white mark is where today’s share ends.',
  '.r-pig': () => { load.reserve = (load.reserve + 5) % 15; return `The piggy bank keeps ${load.reserve}% of your week in reserve. The white mark on the weekly limit moved.` },
  '.r-hand': () => { load.isOn = !load.isOn; return !load.isOn ? 'Automatic handoffs are off.' : load.percent >= 85 ? undefined : 'Automatic handoffs are on. When Atlas drops, Claude writes one.' },
  '.fold-btn': () => { load.isFolded = !load.isFolded; return `This button just ${load.isFolded ? 'collapsed' : 'expanded'} every project in your sidebar.` },
}
for (const part in parts) $(part, row).addEventListener('click', () => { touched = true; draw(parts[part]()) })

document.fonts.load('850 100px Anybody').then(press, press)
new ResizeObserver(press).observe(stage)
// One drop on arrival, so it's clear the buttons do something.
if (!still.matches) setTimeout(() => { if (!touched && scrollY < 200) drop($('[data-load="16"]')) }, 1400)

// ── Handoffs: the visitor sends, starts the new session, and sends again ──
const story = $('.handoffs'), storyRow = $('.row', story), draft = $('.draft', story), send = $('.send', story), fresh = $('.new', story), told = $('.under [role=status]'), again = $('.again')
const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms))
let step
function scene(name, percent, hasPage, line, typed) {
  step = story.dataset.step = name
  setContext(storyRow, percent)
  $('.r-hand', storyRow).innerHTML = hand(true, hasPage)
  told.textContent = line
  draft.textContent = typed ?? 'Type a message'
  draft.style.opacity = typed ? 1 : .5
  send.classList.toggle('next', !!typed)
  send.setAttribute('aria-disabled', !typed)
  fresh.classList.toggle('next', name === 'written')
  again.hidden = name !== 'light'
}
const reveal = (on, ...names) => names.forEach(name => $('.' + name, story).classList.toggle('off', !on))
function restart() {
  reveal(false, 's1', 's2', 's3', 's4', 't1', 't2', 't3')
  scene('heavy', 82, false, 'The hand is on, and Atlas is close to dropping. Send the message.', 'Add tests for it.')
}
send.addEventListener('click', async () => {
  if (step === 'heavy') {
    reveal(true, 's1')
    scene('sent', 82, false, 'Claude is working.')
    await wait(900); reveal(true, 's2')
    scene('sent', 86, false, 'Atlas dropped, so Claude writes a handoff.'); story.dataset.step = 'written'
    await wait(1400); reveal(true, 's3')
    await wait(700); reveal(true, 's4')
    scene('written', 86, true, 'The hand is holding your handoff. Start a new session.')
  } else if (step === 'fresh') {
    reveal(true, 't1')
    scene('light', 8, false, 'Claude is reading the handoff.')
    again.hidden = true
    await wait(900); reveal(true, 't2')
    await wait(900); reveal(true, 't3')
    scene('light', 22, false, 'Claude knows where you left off, and Atlas is standing again.')
  }
})
fresh.addEventListener('click', () => {
  if (step === 'written') scene('fresh', 6, false, 'A light session. Point Claude at the handoff.', 'Read the checkout handoff, then build the refund page.')
})
again.addEventListener('click', () => { restart(); send.focus({ preventScroll: true }) })
restart()

// ── The week ──
for (const button of $$('[data-keep]')) button.addEventListener('click', () => {
  $('.bank').style.setProperty('--r', button.dataset.keep)
  for (const other of $$('[data-keep]')) other.setAttribute('aria-pressed', other === button)
})

// ── The sidebar: if any project is open the button closes them all, otherwise it opens them all ──
const groups = $$('.fold .group'), fold = $('.fold .fold-btn')
function open(group, isOpen) { group.classList.toggle('open', isOpen); $('.proj', group).setAttribute('aria-expanded', isOpen) }
function pointArrows() {
  const isAnyOpen = groups.some(g => g.classList.contains('open'))
  fold.innerHTML = arrows[isAnyOpen ? 0 : 1]
  fold.setAttribute('aria-label', isAnyOpen ? 'Collapse all projects' : 'Expand all projects')
}
fold.classList.add('next')
fold.addEventListener('click', () => {
  fold.classList.remove('next')
  const isAnyOpen = groups.some(g => g.classList.contains('open'))
  groups.forEach(g => open(g, !isAnyOpen))
  pointArrows()
})
for (const group of groups) $('.proj', group).addEventListener('click', () => { open(group, !group.classList.contains('open')); pointArrows() })

for (const button of $$('.copy')) button.addEventListener('click', async () => {
  const code = $('code', button.parentElement)
  let said = 'Copied'
  try { await navigator.clipboard.writeText(code.innerText.trim()) } catch { getSelection().selectAllChildren(code); said = 'Now copy it' }
  button.textContent = said
  setTimeout(() => { button.textContent = 'Copy' }, 2000)
})
