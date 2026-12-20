(() => {
  if (globalThis.quizlyContentLoaded) return
  globalThis.quizlyContentLoaded = true
  const t = (key, value) => chrome.i18n.getMessage(key, value)
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const main = () => document.querySelector('main,[role="main"]') || document.body
  const label = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') ||
    el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
  const visible = (el) => el.getClientRects().length > 0
  const controls = (root) => [...root.querySelectorAll('button,[role="button"],[role="menuitem"],a')]
    .filter(visible)

  class Blocked extends Error {}

  function checkPage() {
    if (/just a moment|access to this page has been denied|too many requests/i.test(document.title) ||
        document.querySelector('#challenge-form,#cf-challenge-running') ||
        /we[’']re running a quick security check|completing the challenge below/i.test(document.body.innerText.slice(-2500))) {
      throw new Blocked('Quizlet requests a security check. Complete it in the Quizlet tab, then resume.')
    }
    if (/\/(login|log-in|signup)\/?$/i.test(location.pathname) ||
        controls(document).some((el) => /^(log in|sign in|anmelden|einloggen)$/i.test(label(el)))) {
      throw new Blocked('Sign in to Quizlet in the Quizlet tab, then resume.')
    }
  }

  async function until(read, timeout = 8000, interval = 180) {
    const end = Date.now() + timeout
    do {
      checkPage()
      const value = read()
      if (value) return value
      await wait(interval)
    } while (Date.now() < end)
    return null
  }

  function itemId(path, type) {
    const route = path.replace(/\/$/, '')
    if (type === 'folder') {
      return route.match(/^\/(?:[\w.-]+\/){0,2}(?:folders|folder|ordner)\/([\w%.-]+)(?:\/(?:sets|study))?$/i)?.[1]
    }
    return route.match(/^\/(?:[a-z-]+\/)?(\d+)(?:\/[^/]*(?:flash-cards|flashcards|karteikarten))?$/i)?.[1] ||
      route.match(/^\/(?:[a-z-]+\/)?(?:karteikarten|flashcards|flash-cards)\/[^/]+-(\d+)$/i)?.[1]
  }

  function activityDate(text) {
    const date = text.match(/(?:letzte aktivität(?: auf| am)?|last activity(?: on)?)[\s:]+([^\n]+)/i)?.[1]
    if (!date) return null
    const german = date.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\b/)
    if (german) return [german[3], german[2].padStart(2, '0'), german[1].padStart(2, '0')].join('-')
    const english = date.match(/^(?:[a-z]{3,9} \d{1,2},? \d{4}|\d{1,2} [a-z]{3,9} \d{4}|\d{4}-\d{2}-\d{2})\b/i)?.[0]
    if (!english) return null
    if (/^\d{4}-/.test(english)) return english
    const parsed = new Date(english)
    if (Number.isNaN(parsed.getTime())) return null
    return [parsed.getFullYear(), String(parsed.getMonth() + 1).padStart(2, '0'),
      String(parsed.getDate()).padStart(2, '0')].join('-')
  }

  function rowData(link, type) {
    let count = null
    let lastActivity = null
    let owner = null
    for (let row = link, depth = 0; row && depth < 6; row = row.parentElement, depth++) {
      if (row !== link && [...row.querySelectorAll('a[href]')].some((other) =>
        itemId(other.pathname, type) && itemId(other.pathname, type) !== itemId(link.pathname, type))) break
      const text = row.innerText || ''
      const found = type === 'folder'
        ? text.match(/\b(\d[\d.,]*)\s+(?:items?|elements?|elemente?)\b/i)
        : text.match(/\b(\d[\d.,]*)\s+(?:terms?|cards?|begriffe?|karteikarten)\b/i)
      if (found) count ??= Number(found[1].replace(/[.,]/g, ''))
      lastActivity ??= activityDate(text)
      if (/\b(?:von dir|by you|created by you)\b/i.test(text)) owner = true
      if (row !== link && /^\s*(?:entwurf|draft)\s*[\u2022\u00b7|]/im.test(text)) owner = false
    }
    return { count, lastActivity, owner }
  }

  function catalogueLinks(type) {
    return [...main().querySelectorAll('a[href]')].filter((link) =>
      ['https://quizlet.com', 'https://www.quizlet.com'].includes(link.origin) && itemId(link.pathname, type))
  }

  function listing(type) {
    const entries = new Map()
    for (const link of catalogueLinks(type)) {
      const id = itemId(link.pathname, type)
      const { count, lastActivity, owner } = rowData(link, type)
      const previous = entries.get(id)
      entries.set(id, {
        id, path: link.pathname, title: previous?.title || label(link),
        count: count ?? previous?.count ?? null,
        lastActivity: lastActivity ?? previous?.lastActivity ?? null,
        owner: owner ?? previous?.owner ?? null,
      })
    }
    return [...entries.values()].filter((item) => item.owner !== false)
  }

  const emptyList = () => /empty folder|ordner ist leer|keine elemente|noch keine (?:lernsets|ordner)|no (?:sets|folders) yet/i
    .test(main().innerText)

  function scrollContainer(links) {
    for (const link of links) {
      for (let element = link.parentElement; element && element !== document.body; element = element.parentElement) {
        if (element.clientHeight > 0 && element.scrollHeight - element.clientHeight > 2 &&
            /^(auto|scroll|overlay)$/.test(getComputedStyle(element).overflowY)) return element
      }
    }
    return document.scrollingElement
  }

  async function collect(type, emit, expectedCount, strictFolder, restoreScroll) {
    const links = await until(() => {
      const found = catalogueLinks(type)
      return found.length || emptyList() ? found : null
    })
    if (!links) throw new Error(t(type === 'folder' ? 'noFolderLinks' : 'noSetLinks'))

    const scroller = scrollContainer(links)
    const scrollTo = (top) => scroller.scrollTo({ top, behavior: 'instant' })
    const originalScroll = scroller.scrollTop
    if (originalScroll > 1) {
      scrollTo(0)
      await wait(300)
    }

    try {
      const items = new Map()
      let lastBottom = ''
      let stable = 0
      let loadingSince
      for (let pass = 0; pass < 1000; pass++) {
        checkPage()
        const changes = []
        for (const item of listing(type)) {
          const previous = items.get(item.id)
          const merged = {
            ...item,
            count: item.count ?? previous?.count ?? null,
            lastActivity: previous?.lastActivity ?? item.lastActivity,
          }
          if (!previous || previous.count !== merged.count || previous.lastActivity !== merged.lastActivity) {
            items.set(item.id, merged)
            changes.push(merged)
          }
        }
        if (changes.length) await emit(changes)
        if (!strictFolder && expectedCount > 0 && items.size === expectedCount) return [...items.values()]

        const end = scroller.scrollHeight - scroller.clientHeight
        if (scroller.scrollTop < end - 2) {
          const step = Math.max(1, Math.floor(scroller.clientHeight * 0.65))
          const next = Math.min(scroller.scrollTop + step, end)
          const mounted = catalogueLinks(type)
          const last = mounted.at(-1)
          const viewportTop = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top
          const windowChanges = last && last.getBoundingClientRect().bottom - viewportTop + scroller.scrollTop
            < next + scroller.clientHeight
          const signature = (links) => links.map((link) => itemId(link.pathname, type)).join(',')
          const before = windowChanges && signature(mounted)
          scrollTo(next)
          if (windowChanges) {
            await until(() => signature(catalogueLinks(type)) !== before, 2500)
          } else {
            await wait(180)
          }
          lastBottom = ''
          stable = 0
          continue
        }

        const more = controls(main()).find((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
          el.matches('button,[role="button"]') &&
          (/^(?:(?:load|show|see) more(?: (?:flashcards|flashcard sets|sets|folders))?|(?:mehr|weitere)(?: (?:karteikarten|lernsets|ordner))? (?:laden|anzeigen))$/i.test(label(el)) ||
            /^(?:load|show)[-_]more(?:[-_](?:sets|folders))?$/i.test(el.getAttribute('data-testid') || '')))
        const loading = main().matches('[aria-busy="true"]') || main().querySelector('[aria-busy="true"]')
        if (loading) {
          loadingSince ??= Date.now()
          if (Date.now() - loadingSince > 15000) throw new Error(t('paginationStopped'))
          stable = 0
          await wait(500)
          continue
        }
        loadingSince = undefined
        const bottom = items.size + ':' + end + ':' + Boolean(more)
        stable = bottom === lastBottom ? stable + 1 : 0
        if (stable >= 5) {
          if (more) throw new Error(t('paginationStopped'))
          const countMismatch = expectedCount != null && items.size !== expectedCount
          if (countMismatch || (strictFolder && expectedCount == null && !items.size && !emptyList())) {
            throw new Error(t('syncFolderIncomplete'))
          }
          return [...items.values()]
        }
        if (more && stable === 0) more.click()
        lastBottom = bottom
        await wait(500)
      }
      throw new Error(t('paginationStopped'))
    } finally {
      if (restoreScroll) scrollTo(originalScroll)
    }
  }

  function separatorOptions(dialog, pattern) {
    const choices = [...dialog.querySelectorAll('label,[role="radio"]')].filter((option) =>
      visible(option) && pattern.test(label(option)))
    return choices.filter((option) => !choices.some((other) => option !== other && option.contains(other)))
  }

  function separatorInput(option, dialog) {
    for (let group = option; group && group !== dialog; group = group.parentElement) {
      const editable = [...group.querySelectorAll('input:not([type]),input[type="text"]')]
        .filter((input) => visible(input) && !input.disabled && !input.readOnly)
      if (editable.length === 1) return editable[0]
      if (editable.length > 1) break
    }
    return null
  }

  async function readExport(field) {
    const original = field.value
    const dialog = field.closest('[role="dialog"],dialog,[aria-modal="true"]')
    if (!dialog) return { rawExport: original }
    const custom = separatorOptions(dialog, /^(?:custom|benutzerdefiniert|individuell)$/i)
    if (custom.length === 2) {
      const token = (suffix) => 'QLY' + crypto.randomUUID().replace(/-/g, '') + suffix
      const separators = { term: token('TERM'), row: token('ROW') }
      let configured = true
      for (const [index, separator] of [separators.term, separators.row].entries()) {
        custom[index].click()
        const input = await until(() => separatorInput(custom[index], dialog), 500, 60)
        if (!input) {
          configured = false
          break
        }
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, separator)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
      }
      if (configured) {
        const rawExport = await until(() => {
          const value = field.value
          const rows = value.split(separators.row)
          if (rows.at(-1) === '') rows.pop()
          if (rows.length && rows.every((row) => {
            const pair = row.split(separators.term)
            return pair.length === 2 && pair.every((side) => side.trim())
          })) return value
          return null
        }, 500, 60)
        if (rawExport) return { rawExport, separators }
      }
    }

    const tab = separatorOptions(dialog, /^(?:tab|tabulator|tabstopp)$/i)[0]
    const newline = separatorOptions(dialog, /^(?:new line|newline|zeilenumbruch|neue zeile)$/i)[0]
    if (tab && newline) {
      tab.click()
      newline.click()
      const rawExport = await until(() => field.value.includes('\t') && !/QLY[a-f0-9]{32}(?:TERM|ROW)/.test(field.value) && field.value, 500, 60)
      if (rawExport) return { rawExport }
    }
    return { rawExport: original }
  }

  async function exportSet(source) {
    const isExport = (name) => /^(?:export(?: set| cards)?|(?:lernset |karteikarten )?exportieren)$/i.test(name)
    const exportAction = () => [...controls(document), ...document.querySelectorAll('[role="menu"] li')]
      .find((el) => visible(el) && (isExport(label(el)) || isExport(el.innerText?.trim())))
    const menus = () => {
      const buttons = controls(main()).filter((el) => el.matches('button,[role="button"]'))
      const candidates = buttons.filter((el) =>
        el.getAttribute('aria-haspopup') === 'menu' ||
        /^(more(?: options| actions| set actions| menu)?|weitere(?: optionen| aktionen)?|mehr(?: optionen)?|optionen|\.\.\.|…|⋯)$/i.test(label(el)) ||
        /ellipsis|more[-_ ]?options|set[-_ ]?actions/i.test(el.getAttribute('data-testid') || '') ||
        el.querySelector('svg[class*="ellipsis" i],svg[data-testid*="ellipsis" i],use[href*="ellipsis" i]'))
      const share = buttons.findIndex((el) => /^(?:share(?: set)?|teilen|lernset teilen)$/i.test(label(el)))
      const afterShare = share >= 0 ? buttons[share + 1] : null
      if (afterShare && !label(afterShare) && afterShare.querySelector('svg') && !candidates.includes(afterShare)) {
        candidates.unshift(afterShare)
      }
      return candidates
    }
    await until(() => exportAction() || menus().length)
    let action = exportAction()
    for (const button of menus().slice(0, 7)) {
      if (action) break
      button.click()
      await wait(100)
      action = await until(exportAction, 1400, 100)
      if (!action && button.getAttribute('aria-expanded') === 'true') button.click()
    }
    if (!action) throw new Error(t('noExportAction'))
    action.click()
    await wait(100)
    const field = await until(() => {
      const dialog = document.querySelector('[role="dialog"],dialog[open],[aria-modal="true"]')
      const fields = [...(dialog || document).querySelectorAll('textarea,input[readonly]')]
        .filter((el) => visible(el) && el.value)
      return fields.find((el) => /[\t\n]/.test(el.value)) || (dialog && fields[0])
    }, 8000, 100)
    if (!field) throw new Error(t('noExportText'))
    return { ...source, title: main().querySelector('h1')?.innerText.trim() || source.title, ...await readExport(field) }
  }

  const isUsername = (name) => typeof name === 'string' && /^[a-z0-9][a-z0-9_.-]{0,63}$/i.test(name)

  function accountFromPage() {
    const authenticatedKeys = /^(?:currentUser|loggedInUser|authenticatedUser|sessionUser|viewer)$/i
    const script = document.getElementById('__NEXT_DATA__')
    if (script?.textContent.length < 3000000) {
      try {
        const queue = [JSON.parse(script.textContent).props]
        for (let index = 0; index < queue.length && index < 5000; index++) {
          const object = queue[index]
          if (!object || typeof object !== 'object') continue
          for (const [field, value] of Object.entries(object)) {
            if (!value || typeof value !== 'object') continue
            if (authenticatedKeys.test(field)) {
              const username = value.username ?? value.userName ?? value.user?.username
              if (isUsername(username)) return username
            }
            queue.push(value)
          }
        }
      } catch {
        // The signed-in account menu is also available on pages without Next.js data.
      }
    }

    for (const link of document.querySelectorAll('header a[href],nav a[href],aside a[href],[role="navigation"] a[href]')) {
      const library = /^\/user\/([a-z0-9][a-z0-9_.-]{0,63})\/(?:sets|folders)\/?$/i.exec(link.pathname)
      const personal = /^(?:my library|your library|deine bibliothek|meine bibliothek|my profile|mein profil|dein profil)$/i.test(label(link))
      if (library && personal && /^(?:[a-z0-9-]+\.)*quizlet\.com$/i.test(link.hostname)) return library[1]
    }
    return null
  }

  function accountMenu() {
    const signOut = controls(document).find(el =>
      /^(?:log out|sign out|abmelden|ausloggen|cerrar sesión|déconnexion|esci)$/i.test(el.innerText?.trim() || label(el)) ||
      el.matches('a[href="/logout"],a[href="/log-out"]'))
    if (!signOut) return null

    for (let menu = signOut.parentElement; menu && menu !== document.body; menu = menu.parentElement) {
      if (menu.matches('main,[role="main"]')) break
      const username = menu.innerText.match(/^\s*@?([a-z0-9][a-z0-9_.-]{0,63})\s+(?=[^\s@]+@[^\s@]+\.[^\s@]+)/im)?.[1]
      if (username) return { menu, username }
      // Inline name and email elements sometimes have no whitespace between them.
      for (const email of menu.querySelectorAll('span,p,div,a')) {
        if (email.childElementCount || !visible(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.innerText.trim())) continue
        const name = email.previousElementSibling?.innerText.trim().replace(/^@/, '')
        if (isUsername(name)) return { menu, username: name }
      }
      if (menu.matches('header,nav,[role="banner"]')) break
    }
    return null
  }

  async function detectAccount() {
    checkPage()
    const existing = accountFromPage() || accountMenu()?.username
    if (existing) return existing

    const profileName = /^(?:profile(?: picture| image| photo| menu)?|account menu|user menu|profile dropdown|profil(?:bild|foto|menü)?|kontomenü|benutzermenü|konto|foto de perfil|photo de profil|immagine del profilo)$/i
    const avatar = await until(() => {
      const named = [...document.querySelectorAll('button,[role="button"],[aria-haspopup],[aria-label],[title],img[alt]')]
        .find((el) => visible(el) && profileName.test(el.getAttribute('alt') || label(el)))
      const menuButton = document.querySelector(
        'header button[data-testid*="avatar" i], header button[data-testid*="profile" i], [role="banner"] button[data-testid*="avatar" i]')
      return named?.closest('button,[role="button"],[aria-haspopup]') || named || (menuButton && visible(menuButton) && menuButton)
    }, 1400)
    if (!avatar || avatar.getAttribute('aria-expanded') === 'true') return accountMenu()?.username ?? null

    avatar.click()
    let found
    try {
      found = await until(accountMenu, 2200)
      return found?.username ?? null
    } finally {
      if (avatar.isConnected && (found || avatar.getAttribute('aria-expanded') === 'true')) avatar.click()
    }
  }

  let detectingAccount
  let taskRunning = false
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return
    if (message.type === 'quizly-account') {
      // Both popup sections request identity. Opening the avatar twice closes it again.
      detectingAccount ??= detectAccount().finally(() => { detectingAccount = null })
      detectingAccount.then((username) => reply({ username }), () => reply({ username: null }))
      return true
    }
    if (message.type !== 'read-quizlet') return
    const expected = new URL(message.path, location.origin)
    const folder = message.operation === 'members'
    const set = message.operation === 'set'
    const sameItem = (folder || set) &&
      itemId(location.pathname, folder ? 'folder' : 'set') === message.item.id
    try {
      checkPage()
    } catch (error) {
      reply({ blocked: error.message })
      return
    }
    if (!sameItem && location.pathname.replace(/\/$/, '') !== expected.pathname.replace(/\/$/, '')) {
      reply({ ready: false })
      return
    }
    if (taskRunning) {
      reply({ ready: false })
      return
    }
    taskRunning = true
    const emit = async (items) => {
      const answer = await chrome.runtime.sendMessage({ type: 'quizlet-batch', ticket: message.ticket, items })
      if (answer?.error) throw new Error(answer.error)
    }
    const run = async () => {
      if (message.visibleScan && [...main().querySelectorAll('input[type="search"],[role="searchbox"],input[placeholder*="such" i],input[placeholder*="search" i]')]
        .some((field) => field.value?.trim())) return { unavailable: true }
      if (message.username && (await detectAccount())?.toLowerCase() !== message.username) return null
      if (set) return exportSet(message.item)
      const items = await collect(message.operation === 'folders' ? 'folder' : 'set', emit,
        folder ? message.item.count : undefined, folder && Boolean(message.username), message.visibleScan)
      const membershipVerified = folder && (message.item.count != null
        ? items.length === message.item.count : !items.length && emptyList())
      return { title: main().querySelector('h1')?.innerText.trim(), items, membershipVerified }
    }
    run().then((result) => reply(result?.unavailable ? { ready: false } : result ? { result } : { accountChanged: true }), (error) =>
      reply(error instanceof Blocked ? { blocked: error.message } : { error: error.message }))
      .finally(() => { taskRunning = false })
    return true
  })

})()
