<script setup>
import { activityDates } from './activity.js';
import { track, view } from './analytics.js';
import SpeechConsent from './SpeechConsent.vue';
import { resetToken } from './store.js';
import Auth from './Auth.vue';
import Username from './Username.vue';
import LibraryTransfer from './LibraryTransfer.vue';
import { initials, avatarStyle } from './avatar.js';
import { copyText } from './clipboard.js';
import SheetGrip from './SheetGrip.vue';
import { palette } from './theme.js';
import { vibration, setVibration, haptic } from './haptic.js';
import ModePicker from './ModePicker.vue';
import Tap from './Tap.vue';
import { useDrag } from './drag.js';
import { de } from './language.js';
import { t } from './messages.js';
import { computed, ref, watchEffect, watch, nextTick } from 'vue';
import {
  Search,
  Plus,
  Settings2,
  Download,
  CloudOff as RemoveLocal,
  RotateCcw,
  EyeOff,
  Type,
  Folder,
  FolderPlus,
  Layers,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  ArrowDownUp,
  Share,
  Ellipsis,
  Check,
  X,
  Copy,
  Trash2,
  Pencil,
  FilePenLine,
  Volume2,
  Star,
  LogOut,
  BookOpen,
  GraduationCap,
  Globe,
  Lock,
  CloudOff,
} from '@lucide/vue';
import {
  state,
  hasGuestLibrary,
  copyGuestLibrary,
  ready,
  items,
  link,
  init,
  change,
  preference,
  status,
  error,
  logout,
  deleteAccount,
  sync,
} from './store';
import VoicePacks from './VoicePacks.vue';
import Legal from './Legal.vue';
import InstallGuide from './InstallGuide.vue';
import { installed } from './install.js';
import { isDownloaded, toggleDownload } from './store';
import {
  stopPlayback,
  clearAudio,
  speechStatus,
  preparePreview,
  playPreview,
  pronounce,
  stopSpeech,
  unlockAudio,
  packs,
} from './speech';
import { languages } from './packs';
import Editor from './Editor.vue';
import Study from './Study.vue';
const demo = {
  id: 'example',
  termLang: 'it',
  definitionLang: de ? 'de' : 'en',
  kind: 'set',
  author: 'Quizly',
  title: t('Italian essentials'),
  cards: [
    ['Buongiorno', 'Good morning'],
    ['Grazie', 'Thank you'],
    ['Per favore', 'Please'],
    ['A presto', 'See you soon'],
    ['Buonasera', 'Good evening'],
    ['Prego', 'You’re welcome'],
    ['Scusa', 'Sorry'],
    ['Come stai?', 'How are you?'],
  ].map(([term, definition], i) => ({ id: String(i), term, definition: t(definition) })),
};
const page = ref('library'),
  tab = ref('all'),
  sheet = ref(''),
  selected = ref(''),
  draft = ref(),
  parent = ref(''),
  index = ref(0),
  back = ref(false),
  name = ref(''),
  access = ref(''),
  copied = ref(false),
  dialog = ref();
const transferBusy = ref(false);
const user = computed(() => state.value.user);
const current = computed(() =>
  selected.value === 'example' ? demo : items.value.find((i) => i.id === selected.value),
);
const card = computed(() => current.value?.cards?.[index.value] ?? current.value?.cards?.[0]);
const setProgress = computed(() => state.value.prefs[selected.value] ?? {});
const starred = computed(() => Boolean(setProgress.value.cards?.[card.value?.id]?.starred));
const resumable = computed(() => {
  const [item, progress] = items.value
    .filter((i) => !hidden.value.has(i.id) && i.kind === 'set' && i.cards?.length && state.value.prefs[i.id]?.studiedAt)
    .map((i) => [i, state.value.prefs[i.id]])
    .sort((a, b) => b[1].studiedAt - a[1].studiedAt)[0] ?? [];
  if (!item) return null;
  const mode = progress.lastMode === 'flashcards' ? 'flashcards' : 'learn';
  const records = mode === 'learn' ? progress.cards : progress.modes?.[progress.flashcardMode]?.cards;
  const known = item.cards.filter((c) => records?.[c.id]?.status === 'mastered').length;
  return { item, mode, percent: Math.round((known / item.cards.length) * 100) };
});
function resume() {
  const { item, mode } = resumable.value;
  track('resume.clicked', { mode });
  selected.value = item.id;
  index.value = 0;
  back.value = false;
  go(mode);
}
const starredOnly = ref(false);
const starredCards = computed(() =>
  (current.value?.cards ?? []).filter((c) => setProgress.value.cards?.[c.id]?.starred),
);
const visibleCards = computed(() => (starredOnly.value ? starredCards.value : (current.value?.cards ?? [])));
watch(
  () => [selected.value, starredCards.value.length],
  ([, count], [previous] = []) => {
    if (!count || previous !== selected.value) starredOnly.value = false;
  },
);
const pressed = ref(null);
function openCardMenu(event, c) {
  if (!current.value?.mine || event.target.closest('button') || getSelection()?.toString()) return;
  pressed.value = c;
  haptic();
  sheet.value = 'Card options';
}
function toggleStarFor(c, close = true) {
  track('star.toggled');
  const saved = setProgress.value;
  const on = Boolean(saved.cards?.[c.id]?.starred);
  preference(current.value.id, {
    ...saved,
    cards: { ...saved.cards, [c.id]: { ...saved.cards?.[c.id], starred: !on } },
  });
  haptic();
  if (close) sheet.value = '';
}
function toggleStar() {
  track('star.toggled');
  const saved = setProgress.value;
  const id = card.value.id;
  preference(current.value.id, {
    ...saved,
    cards: { ...saved.cards, [id]: { ...saved.cards?.[id], starred: !starred.value } },
  });
}
const folders = computed(() => items.value.filter((i) => i.kind === 'folder' && i.mine));
const query = ref('');
const searchInput = ref();

// Signed-in users start with only their own items. Guests have no filter.
const mineOnly = ref(true);
const onlyMine = computed(() => mineOnly.value && !!user.value);
const needle = computed(() => query.value.trim().toLowerCase());
function matches(item) {
  const q = needle.value;
  return (
    !q ||
    [item.title, item.author].some((v) => v?.toLowerCase().includes(q)) ||
    item.cards?.some((c) => c.term.toLowerCase().includes(q) || c.definition.toLowerCase().includes(q))
  );
}
const activity = computed(() => activityDates(items.value, state.value.prefs));
const dateFormat = new Intl.DateTimeFormat(de ? 'de-AT' : 'en-US', { dateStyle: 'medium' });
const listing = computed(() =>
  items.value.filter((i) =>
    page.value === 'folder'
      ? current.value?.sets.includes(i.id)
      : !hidden.value.has(i.id) && (!onlyMine.value || i.mine) && (tab.value === 'all' || i.kind === tab.value) && matches(i),
  ).sort((a, b) => activity.value.get(b.id) - activity.value.get(a.id)),
);
const speechConsent = ref();
const settings = computed(() => state.value.prefs.settings ?? {});
// Sets and folders of other people can only be hidden, never deleted. Hiding syncs with the account.
const hidden = computed(() => new Set(settings.value.hidden ?? []));
function hideCurrent() {
  const item = current.value;
  track('item.hidden');
  if (item.kind === 'set') clearAudio(item.id);
  if (item.id === 'example') {
    preference('settings', { ...settings.value, exampleDeleted: true });
    preference('example', {});
  } else preference('settings', { ...settings.value, hidden: [...hidden.value, item.id] });
  sheet.value = '';
  home();
}
const media = matchMedia('(prefers-color-scheme: dark)');
const showExample = computed(
  () =>
    page.value === 'library' &&
    tab.value !== 'folder' &&
    !settings.value.exampleDeleted &&
    (needle.value ? matches(demo) : !listing.value.length),
);
const systemDark = ref(media.matches);
media.addEventListener('change', () => (systemDark.value = media.matches));
const appearance = computed(() => settings.value.appearance || 'system');
const scheme = computed(() =>
  appearance.value === 'system' ? (systemDark.value ? 'dark' : 'light') : appearance.value,
);
const legacyBlack = computed(
  () =>
    (settings.value.foreground || settings.value.color) === '#000000' &&
    settings.value.blackBackground == null,
);
const blackBackground = computed(() => settings.value.blackBackground ?? legacyBlack.value);
const foreground = computed(() => (legacyBlack.value ? '#414bff' : settings.value.foreground || '#414bff'));
function toggleBlack(enabled) {
  preference('settings', { ...settings.value, foreground: foreground.value, blackBackground: enabled });
  track(enabled ? 'black.enabled' : 'black.disabled');
}
function theme(value) {
  preference('settings', { ...settings.value, blackBackground: blackBackground.value, foreground: value });
}
watchEffect((onCleanup) => {
  const root = document.documentElement;
  const light = scheme.value === 'light';
  const colors = palette(foreground.value, light, blackBackground.value);
  for (const [key, value] of Object.entries(colors)) root.style.setProperty('--' + key, value);
  root.classList.toggle('light', light);
  // iOS ignores fixed background attachment, so the gradient is a fixed layer (html::before).
  const top = blackBackground.value
    ? colors.bg
    : `color-mix(in srgb, ${colors.bg}, ${colors.accent} ${light ? 18 : 24}%)`;
  root.style.setProperty('--background-top', top);
  document.body.style.background = 'transparent';
  // Safari exposes the root behind its bottom toolbar, beyond the fixed gradient.
  root.style.backgroundColor = colors.bg;
  if (installed.value && !blackBackground.value) {
    // Standalone windows can still match the overscroll tint at either end.
    function updateEdge() {
      const max = root.scrollHeight - innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      root.style.backgroundColor = `color-mix(in srgb, ${top}, ${colors.bg} ${Math.round(progress * 100)}%)`;
    }
    updateEdge();
    addEventListener('scroll', updateEdge, { passive: true });
    onCleanup(() => removeEventListener('scroll', updateEdge));
  }
  root.style.setProperty(
    '--backdrop',
    blackBackground.value
      ? 'none'
      : `radial-gradient(85% 20% at 90% 20%, color-mix(in srgb, ${colors.bg}, ${colors.icon} ${light ? 15 : 17}%), transparent), linear-gradient(180deg, var(--background-top) 0%, ${colors.bg} 75%)`,
  );
  document.querySelector('meta[name=theme-color]').content = colors.bg;
});
function startCards(flashcardMode) {
  preference(current.value.id, { ...setProgress.value, flashcardMode });
  go('flashcards');
}
const studyDeck = ref();
const savingSet = ref(null);
const downloading = computed(() =>
  Object.keys(packs.value).find((code) => packs.value[code] >= 0 && packs.value[code] < 100),
);
const download = computed(
  () =>
    savingSet.value ??
    (downloading.value
      ? { title: languages[downloading.value], percent: packs.value[downloading.value] }
      : null),
);
const deletingAccount = ref(false);
const deletionFailed = ref(false);
async function confirmAccountDeletion() {
  deletingAccount.value = true;
  try {
    await deleteAccount();
  } catch {
    deletionFailed.value = true;
    deletingAccount.value = false;
  }
}
const previousPage = ref('library');
function profile() {
  previousPage.value = page.value;
  go('profile');
}
const welcome = ref(false);
const welcomeImport = ref(false);
const naming = ref(false);
const securing = ref(false);
const signingIn = ref(false);
const connectingQuizlet = new URLSearchParams(location.search).get('connect') === 'quizlet';
function skipSignIn() {
  track('guest.started');
  signingIn.value = false;
}
function finishNaming() {
  track('username.chosen');
  naming.value = false;
  window.scrollTo(0, 0);
}
function finishVoiceSetup() {
  if (connectingQuizlet) finishWelcome();
  else {
    welcomeImport.value = true;
    window.scrollTo(0, 0);
  }
}
function finishWelcome() {
  track('welcome.completed');
  preference('settings', { ...settings.value, welcomed: true });
  welcome.value = false;
  welcomeImport.value = false;
  window.scrollTo(0, 0);
}
function resetProgress() {
  const { flashcardMode, cards } = setProgress.value;
  const stars = Object.entries(cards ?? {}).filter(([, c]) => c.starred);
  preference(current.value.id, {
    flashcardMode,
    cards: Object.fromEntries(stars.map(([id]) => [id, { starred: true }])),
  });
  sheet.value = '';
}
async function localCopy() {
  const item = current.value;
  const keep = !isDownloaded(item);
  if (savingSet.value?.percent < 100) return;
  sheet.value = '';
  const task = { title: item.title, percent: 0 };
  let target = 0;
  if (keep) {
    savingSet.value = task;
    const active = savingSet.value;
    const start = performance.now();
    function animate(now) {
      if (savingSet.value !== active) return;
      active.percent = Math.min(target, Math.floor(Math.max(0, now - start) / 10));
      if (active.percent < 100) requestAnimationFrame(animate);
      else
        setTimeout(() => {
          if (savingSet.value === active) savingSet.value = null;
        }, 500);
    }
    requestAnimationFrame(animate);
  }
  try {
    await toggleDownload(item, () => {
      target = 50;
    });
    if (keep) {
      target = 100;
      track('offline.saved');
    } else {
      savingSet.value = null;
      track('offline.removed');
      if (current.value?.id === item.id && page.value === 'set') home();
    }
  } catch {
    savingSet.value = null;
    error.value = 'Device storage unavailable. Keep this window open.';
  }
}

function go(view) {
  stopSpeech();
  if (view === 'learn' || view === 'flashcards') {
    unlockAudio();
    studyDeck.value = starredOnly.value ? { ...current.value, cards: visibleCards.value } : current.value;
  }
  page.value = view;
  sheet.value = '';
  window.scrollTo(0, 0);
}
function open(item) {
  parent.value = page.value === 'folder' ? selected.value : '';
  selected.value = item.id;
  index.value = 0;
  back.value = false;
  go(item.kind);
}
function home() {
  sessionStorage.removeItem('link');
  history.replaceState(null, '', '/');
  parent.value = '';
  selected.value = '';
  go('library');
}
function leave() {
  if (parent.value) {
    selected.value = parent.value;
    parent.value = '';
    go('folder');
  } else home();
}
function create(kind) {
  return {
    kind,
    id: crypto.randomUUID(),
    title: '',
    author: user.value?.name ?? (de ? 'Gast' : 'Guest'),
    version: 0,
    mine: true,
    access: 'private',
    names: [],
    ...(kind === 'set' ? { cards: [] } : { sets: [] }),
  };
}
const allDrafts = computed(() =>
  Object.entries(state.value.prefs)
    .filter(([key, value]) => key.startsWith('draft:') && value?.fields)
    .map(([key, value]) => ({ ...value, key }))
    .sort((a, b) => b.updated - a.updated),
);
const drafts = computed(() => allDrafts.value.filter((saved) => matches(saved.fields)));
const recovery = ref();
let destination, activeDraft, sessionKey;
const editorFocus = ref('');
function edit(item, saved = allDrafts.value.find((d) => d.base.id === item.id), focusId = '') {
  editorFocus.value = focusId;
  previousPage.value = page.value;
  destination = saved
    ? saved.folder
    : page.value === 'folder'
      ? selected.value
      : page.value === 'set'
        ? parent.value
        : '';
  activeDraft = saved;
  sessionKey = 'draft:' + crypto.randomUUID();
  recovery.value = saved?.fields;
  draft.value = saved ? { ...item, version: saved.base.version } : item;
  go('editor');
  track(item.version ? 'set.edited' : 'set.created');
}
// Each editing session writes its own key so concurrent edits survive independently.
function autosave(fields) {
  const { id, version, author, kind, access, names, mine } = draft.value;
  const old = activeDraft;
  const value = {
    base: { id, version, author, kind, access, names, mine },
    folder: destination,
    fields,
    updated: Date.now(),
    revision: crypto.randomUUID(),
  };
  activeDraft = { ...value, key: sessionKey };
  preference(sessionKey, value);
  if (old && old.key !== sessionKey) preference(old.key, null, old.revision);
}
function resumeDraft(saved) {
  const existing = items.value.find((i) => i.id === saved.base.id && i.mine);
  selected.value = existing?.id ?? '';
  edit(existing || { ...saved.base, title: '', cards: [], access: 'private', names: [] }, saved);
}
const discard = ref();
function discardDraft() {
  preference(discard.value.key, null, discard.value.revision);
  sheet.value = '';
}
async function finishSet(item) {
  const saved = activeDraft;
  if (!(await change(item))) return;
  track('set.saved');
  if (saved) preference(saved.key, null, saved.key === sessionKey ? undefined : saved.revision);
  parent.value = destination || '';
  save(item, true);
}
function save(item, alreadySaved = false) {
  if (!alreadySaved) change(item);
  if (item.kind === 'set' && item.version === 0 && parent.value) {
    const folder = folders.value.find((i) => i.id === parent.value);
    if (folder && !folder.sets.includes(item.id)) toggle(folder, item.id);
  }
  selected.value = item.id;
  index.value = 0;
  back.value = false;
  go(item.kind);
}
function toggle(folder, id) {
  change({
    ...folder,
    sets: folder.sets.includes(id) ? folder.sets.filter((i) => i !== id) : [...folder.sets, id],
  });
}
function newFolder() {
  const folder = create('folder');
  folder.title = name.value.trim();
  if (!folder.title) return;
  if (page.value === 'set' && current.value.mine) {
    folder.sets = [selected.value];
    change(folder);
    sheet.value = 'folders';
  } else {
    tab.value = 'folder';
    save(folder);
  }
}
function deleteCurrent() {
  if (page.value === 'editor' && activeDraft) preference(activeDraft.key, null, activeDraft.revision);
  if (current.value.kind === 'set') clearAudio(current.value.id);
  if (current.value.id === 'example') {
    preference('settings', { ...settings.value, exampleDeleted: true });
    preference('example', {});
  } else if (current.value.mine) {
    change({ ...current.value, deleted: true });
  }
  home();
}
function share() {
  access.value = current.value.access;
  copied.value = false;
  sheet.value = 'Share';
}
// Named sharing is no longer offered. Existing grants stay until access changes.
function saveAccess() {
  if (access.value === current.value.access) return;
  track('share.updated');
  change({ ...current.value, access: access.value, names: [] });
}
function apply() {
  saveAccess();
  sheet.value = '';
}
async function copyLink() {
  const url = location.origin + '/#' + current.value.id;
  try {
    // Copy first so the browser still sees the tap, then save so the link works.
    await copyText(url);
    saveAccess();
    copied.value = true;
    track('share.copied');
  } catch {
    error.value = 'Could not copy link';
  }
}
const previewElement = ref();
watch(
  [
    previewElement,
    () => card.value?.id,
    () => settings.value.prepareAudio,
    () => settings.value.flashcards?.speed,
    () => packs.value[current.value?.termLang || (de ? 'de' : 'en')] === 100,
    () => packs.value[current.value?.definitionLang || (de ? 'de' : 'en')] === 100,
  ],
  () => {
    if (settings.value.prepareAudio && previewElement.value && page.value === 'set' && card.value) {
      preparePreview(current.value, card.value, settings.value.flashcards?.speed ?? 1);
    }
  },
  { flush: 'post' },
);
function slide(by) {
  stopPlayback();
  const n = current.value.cards.length;
  index.value = (index.value + by + n) % n;
  back.value = false;
}
const {
  events,
  style: dragStyle,
  click: guardClick,
  x: offset,
} = useDrag(
  (fraction) => (Math.abs(fraction) < 0.16 ? null : fraction < 0 ? 1 : -1),
  slide,
  () => card.value?.id,
  true,
);
function neighbor(by) {
  const cards = current.value.cards;
  return cards[(index.value + by + cards.length) % cards.length].term;
}
watch(sheet, async (value) => {
  await nextTick();
  if (value) dialog.value.showModal();
  else dialog.value.close();
});
function dismissSheet(event) {
  if (transferBusy.value) event?.preventDefault();
  else sheet.value = '';
}
document.addEventListener('quizly-imported', sync);
const initialized = ref(false);
watch([initialized, page, signingIn, securing, naming, welcome], () => {
  if (initialized.value && !signingIn.value && !securing.value && !naming.value && !welcome.value && page.value === 'set')
    nextTick(() => track('set.opened'));
});
watch(current, (v) => {
  if (!v && ['set', 'folder', 'learn', 'flashcards'].includes(page.value)) home();
});

watchEffect(() => {
  if (!initialized.value) return;
  view(
    signingIn.value
      ? 'signin'
      : securing.value
        ? 'secure'
        : naming.value
          ? 'username'
          : welcome.value
            ? 'welcome'
            : page.value,
  );
});
if (!resetToken)
  init()
    .then(() => {
      initialized.value = true;
      welcome.value = !!user.value && !settings.value.welcomed;
      securing.value = user.value?.secured === false && status.value !== 'Offline';
      naming.value = !!user.value && /^Q[0-9a-f]{12}$/.test(user.value.name) && status.value !== 'Offline';
      signingIn.value = !user.value && connectingQuizlet;
      const item = items.value.find((i) => i.id === link);
      if (item) open(item);
      else if (!user.value && !link && !items.value.length && !allDrafts.value.length && !settings.value.exampleDeleted) open(demo);
    })
    .catch(() => (error.value = 'Could not open device storage.'));
function count(item) {
  const set = item.kind === 'set';
  const n = set ? item.cards.length : items.value.filter((i) => item.sets.includes(i.id)).length;
  const unit = set ? (de ? 'Begriff' : 'term') : (de ? 'Lernset' : 'set');
  return n + ' ' + unit + (n === 1 ? '' : set && de ? 'e' : 's');
}
</script>
<template>
  <main>
    <div v-if="!installed" class="browser-top-background" aria-hidden="true"></div>
    <div v-if="error" class="notice" role="alert" @click="error = ''">{{ t(error) }} <X :size="16" /></div>
    <div v-if="download || speechStatus" class="voice-status" role="status">
      <template v-if="download">
        <span class="download-title">{{ download.title }}</span> {{ download.percent }}%
        <span class="voice-track" aria-hidden="true"><i :style="{ width: download.percent + '%' }"></i></span>
      </template>
      <template v-else>{{ speechStatus }}</template>
    </div>
    <section v-if="resetToken" class="signin">
      <img src="/icon.svg" width="56" alt="" />
      <h1>{{ de ? 'Passwort zurücksetzen' : 'Reset password' }}</h1>
      <Auth :reset-token="resetToken" />
    </section>
    <template v-else-if="ready">
      <div v-if="state.failed.length" class="notice">
        {{
          de
            ? 'Nur lokal gespeichert. Bitte bearbeiten und erneut speichern.'
            : 'Saved locally only. Edit and save again.'
        }}
        {{ state.failed.map((e) => e.item.title).join(', ') }}
      </div>
      <div v-if="status === 'Sign in again' || status === 'Offline'" class="notice">
        <CloudOff :size="16" />{{ status === 'Offline' ? 'Offline' : t('Session expired')
        }}<button v-if="status !== 'Offline'" @click="sheet = 'Sign in'">{{ t('Sign in again') }}</button
        ><button v-else @click="sync">{{ t('Retry') }}</button>
      </div>
      <Transition name="screen" mode="out-in">
        <section v-if="signingIn" class="signin">
          <img src="/icon.svg" width="56" alt="" />
          <h1>{{ de ? 'Willkommen bei Quizly' : 'Welcome to Quizly' }}</h1>
          <Auth onboarding @skip="skipSignIn" />
        </section>
        <section v-else-if="securing" class="signin" key="secure">
          <img src="/icon.svg" width="56" alt="" />
          <h1>{{ de ? 'Konto sichern' : 'Secure your account' }}</h1>
          <Auth :account="user" secure />
        </section>
        <section v-else-if="naming" class="signin" key="username">
          <Username :account="user" onboarding @done="finishNaming" />
        </section>
        <div v-else-if="welcome && welcomeImport" class="onboarding-step onboarding-transfer" key="welcome-import">
          <img src="/icon.svg" width="56" alt="" />
          <LibraryTransfer :user="user" import-only @continue="finishWelcome" />
        </div>
        <VoicePacks v-else-if="welcome" class="onboarding-step" onboarding @done="finishVoiceSetup" />
        <section v-else-if="page === 'profile'" key="profile">
          <header class="bar">
            <button class="circle" :aria-label="t('Back')" @click="go(previousPage)"><ArrowLeft /></button>
            <h1>{{ t('Settings') }}</h1>
          </header>

          <template v-if="!user">
            <p>{{ de ? 'Deine Lernsets bleiben in diesem Browser. Melde dich zum Synchronisieren und Teilen an.' : 'Your sets stay in this browser. Sign in to sync and share.' }}</p>
            <button class="action primary" @click="sheet = 'Sign in'">{{ t('Sign in') }}</button>
          </template>
          <button v-if="!installed" class="action install-reminder" @click="sheet = 'Install as App'">
            <Download />{{ de ? 'Als App installieren' : 'Install as App' }}<ChevronRight />
          </button>
          <h3>{{ de ? 'Erscheinungsbild' : 'Appearance' }}</h3>
          <div class="appearance">
            <button
              v-for="[value, label] in [
                ['system', 'System'],
                ['light', de ? 'Hell' : 'Light'],
                ['dark', de ? 'Dunkel' : 'Dark'],
              ]"
              :aria-pressed="appearance === value"
              @click="preference('settings', { ...settings, appearance: value })"
            >
              {{ label }}
            </button>
          </div>
          <h3>{{ de ? 'Vordergrundfarbe' : 'Foreground color' }}</h3>
          <div class="swatches">
            <button
              v-for="[label, hex] in [
                [de ? 'Blau' : 'Blue', '#414bff'],
                [de ? 'Grün' : 'Green', '#008363'],
                [de ? 'Orange' : 'Orange', '#cb5300'],
              ]"
              @click="theme(hex)"
              :aria-pressed="foreground === hex"
            >
              <i :style="{ background: hex }"><Check v-if="foreground === hex" /></i>{{ label }}
            </button>
            <label
              ><input type="color" :value="foreground" @change="theme($event.target.value)" />{{
                t('Custom')
              }}</label
            >
          </div>
          <label class="action haptics black-background">
            {{
              scheme === 'light'
                ? de
                  ? 'Reinweißer Hintergrund'
                  : 'Pure white background'
                : de
                  ? 'Tiefschwarzer Hintergrund'
                  : 'Pure black background'
            }}
            <i aria-hidden="true"></i>
            <input
              type="checkbox"
              switch
              :checked="blackBackground"
              @change="toggleBlack($event.target.checked)"
            />
          </label>
          <label class="action haptics"
            >{{ t('Haptics') }}<i aria-hidden="true"></i
            ><input type="checkbox" switch :checked="vibration" @change="setVibration"
          /></label>
          <label class="action haptics audio-preparation">
            <span>{{ de ? 'Aussprache vorbereiten' : 'Prepare audio in advance' }}</span>
            <i aria-hidden="true"></i>
            <input
              type="checkbox"
              switch
              :checked="!!settings.prepareAudio"
              @change="speechConsent.request($event)"
            />
          </label>
          <VoicePacks />
          <template v-if="user">
            <button class="action account-entry" @click="sheet = 'Account'">
              <span class="avatar" :style="avatarStyle(user.hue)">{{ initials(user.name) }}</span
              >{{ t('Account') }}<small>{{ user.name }}</small><ChevronRight />
            </button></template
          >
          <button class="action" @click="sheet = 'Import / Export'">
            <ArrowDownUp />{{ t('Import / Export') }}<ChevronRight />
          </button>
          <footer class="legal-links">
            <button @click="go('privacy')">{{ t('Privacy') }}</button>
            <button @click="go('imprint')">{{ t('Legal notice') }}</button>
          </footer>
        </section>
        <Legal
          v-else-if="page === 'privacy' || page === 'imprint'"
          :key="page"
          :page="page"
          @back="go('profile')"
          @imprint="go('imprint')"
        />
        <div v-else-if="page === 'editor'" key="editor">
          <Editor
            @delete="sheet = 'Confirm deletion'"
            :can-delete="!!current?.mine && current.id === draft.id"
            :local-only="!user"
            :deck="draft"
            :focus-card="editorFocus"
            :recovered="recovery"
            @draft="autosave"
            @close="go(previousPage)"
            @save="finishSet"
          />
        </div>
        <Study
          :key="selected + page"
          v-else-if="page === 'learn' || page === 'flashcards'"
          :deck="studyDeck"
          :mode="page"
          :progress="state.prefs[current.id]"
          :settings="settings[page] ?? {}"
          :prepare-audio="settings.prepareAudio"
          @progress="preference(current.id, $event)"
          @settings="preference('settings', { ...settings, [page]: $event })"
          @close="go('set')"
        />
        <section v-else-if="page === 'library' || page === 'folder'" :key="page">
          <header class="bar" :class="{ 'folder-controls': page === 'folder' }">
            <button v-if="page === 'folder'" class="circle" :aria-label="t('Back')" @click="home">
              <ArrowLeft />
            </button>
            <div v-if="page === 'library'" class="search">
              <Search :size="20" /><input
                ref="searchInput"
                v-model="query"
                type="search"
                :placeholder="de ? 'Suchen' : 'Search'"
                :aria-label="de ? 'Suchen' : 'Search'"
              />
              <button
                v-if="query"
                type="button"
                :aria-label="de ? 'Suche löschen' : 'Clear search'"
                @pointerdown.prevent
                @click="
                  query = '';
                  searchInput.focus();
                "
              >
                <X :size="19" />
              </button>
            </div>
            <button v-if="page === 'library'" class="circle" :aria-label="t('Settings')" @click="profile">
              <span v-if="user" class="avatar fill" :style="avatarStyle(user.hue)">{{
                initials(user.name)
              }}</span><Settings2 v-else />
            </button>
            <button v-else-if="user && current.mine" class="circle" :aria-label="t('Share')" @click="share">
              <Share />
            </button>
            <button
              v-if="page === 'folder'"
              class="circle"
              :aria-label="t('More')"
              @click="sheet = 'Options'"
            >
              <Ellipsis />
            </button>
            <button
              v-if="page === 'library' || current.mine"
              class="circle primary"
              :aria-label="t('Create')"
              @click="sheet = page === 'folder' ? 'Add sets' : 'Create'"
            >
              <Plus />
            </button>
          </header>
          <h1 v-if="page === 'folder'" class="folder-title">{{ current.title }}</h1>
          <nav v-else class="tabs">
            <button v-if="user" :aria-pressed="mineOnly" @click="mineOnly = !mineOnly">
              {{ de ? 'Nur meine' : 'Mine only' }}
            </button>
            <button
              v-for="k in ['set', 'folder']"
              :key="k"
              :aria-pressed="tab === k"
              @click="tab = tab === k ? 'all' : k"
            >
              {{ k === 'set' ? t('Study sets') : t('Folders') }}
            </button>
          </nav>
          <button v-if="page === 'library' && user && hasGuestLibrary" class="action" @click="sheet = 'Guest sets'">
            <Copy />{{ de ? 'Gast-Lernsets ins Konto kopieren' : 'Copy guest sets to account' }}
          </button>
          <section v-if="page === 'library' && resumable && !needle" class="resume">
            <h3>{{ de ? 'Mach da weiter, wo du aufgehört hast' : 'Pick up where you left off' }}</h3>
            <div class="resume-card">
              <strong>{{ resumable.item.title }}</strong>
              <div class="resume-bar" role="progressbar" :aria-valuenow="resumable.percent" aria-valuemin="0" aria-valuemax="100">
                <i :style="{ width: resumable.percent + '%' }"></i>
              </div>
              <small>{{
                de ? `${resumable.percent} % gelernt` : `${resumable.percent}% learned`
              }}</small>
              <button class="action primary" @click="resume">{{ de ? 'Weiter' : 'Continue' }}</button>
            </div>
          </section>
          <template v-if="page === 'library' && tab !== 'folder' && drafts.length">
            <h3>{{ de ? 'Entwürfe' : 'Drafts' }}</h3>
            <div class="draft-row" v-for="saved in drafts" :key="saved.key">
              <button class="entry" @click="resumeDraft(saved)">
                <span class="tile"><FilePenLine /></span>
                <span
                  >{{ saved.fields.title.trim() || (de ? 'Lernset ohne Titel' : 'Untitled study set')
                  }}<small>{{ de ? 'Weiter bearbeiten' : 'Resume editing' }}</small></span
                >
              </button>
              <button
                class="circle"
                :aria-label="de ? 'Entwurf verwerfen' : 'Discard draft'"
                @click="
                  discard = saved;
                  sheet = 'Discard draft';
                "
              >
                <Trash2 />
              </button>
            </div>
          </template>
          <template v-if="!user && page === 'library' && link && !items.some(i => i.id === link)">
            <p>{{ t('This link is private or unavailable.') }}</p>
            <button class="action primary" @click="sheet = 'Sign in'">{{ t('Sign in') }}</button>
          </template>
          <div
            v-else-if="
              !(needle && showExample) &&
              !listing.length &&
              !(page === 'library' && tab !== 'folder' && drafts.length)
            "
            class="empty"
          >
            <h2 v-if="page === 'library' && needle">{{ de ? 'Keine Treffer' : 'No results' }}</h2>
            <template v-else
              ><div class="symbol">
                <component :is="page === 'library' && tab === 'folder' ? Folder : Layers" :size="42" />
              </div>
              <h2>
                {{
                  page === 'folder'
                    ? t('No sets in this folder')
                    : tab !== 'folder'
                      ? t('Your first study set')
                      : t('Organize your sets')
                }}
              </h2>
              <p>
                {{
                  page === 'folder'
                    ? t('Add study sets to keep them together.')
                    : tab !== 'folder'
                      ? t('Write your own flashcards or create them with ChatGPT.')
                      : t('Group related study sets in a folder.')
                }}
              </p>
              <button
                v-if="page === 'library' || current.mine"
                class="action primary"
                @click="
                  page === 'folder'
                    ? (sheet = 'Add sets')
                    : tab !== 'folder'
                      ? edit(create('set'))
                      : ((name = ''), (sheet = 'New folder'))
                "
              >
                <Plus />{{
                  page === 'folder'
                    ? t('Add sets')
                    : tab !== 'folder'
                      ? t('Create study set')
                      : t('New folder')
                }}
              </button>
            </template>
          </div>
          <h3 v-if="listing.length && page === 'library'">
            {{ needle ? (de ? 'Ergebnisse' : 'Results') : t('Recent') }}
          </h3>
          <button v-for="i in listing" :key="i.id" class="entry" @click="open(i)">
            <span class="tile"><component :is="i.kind === 'set' ? Layers : Folder" /></span>
            <span>
              <span class="entry-title" :title="i.title">{{ i.title }}</span>
              <small class="entry-details">
                {{ count(i) }}
                <span v-if="activity.get(i.id)" class="by">{{ dateFormat.format(activity.get(i.id)) }}</span>
                <span v-else class="by">{{ de ? 'von' : 'by' }} {{ i.mine ? t('you') : i.author }}</span>
              </small>
            </span>
            <ChevronRight />
          </button>
          <button v-if="showExample" class="entry sample" @click="open(demo)">
            <span class="tile"><BookOpen /></span
            ><span
              >{{ demo.title }}<small>{{ t('Example set') }}</small></span
            ><ChevronRight />
          </button>
        </section>
        <section v-else-if="page === 'set'" key="overview">
          <header class="bar">
            <button class="circle" :aria-label="t('Back')" @click="leave">
              <ArrowLeft />
            </button>
            <div v-if="!user" class="brand"><img src="/icon.svg" width="32" alt="" />Quizly</div>
            <div class="grow"></div>
            <button v-if="!user" class="circle" :aria-label="t('Settings')" @click="profile">
              <Settings2 />
            </button>
            <button v-if="!user && !current.mine" class="circle primary" :aria-label="t('Create')" @click="sheet = 'Create'">
              <Plus />
            </button>
            <template v-if="current.mine"
              ><button class="circle" :aria-label="t('Add to folder')" @click="sheet = 'folders'">
                <FolderPlus /></button
              ><button v-if="user" class="circle" :aria-label="t('Share')" @click="share"><Share /></button
            ></template>
            <button class="circle" :aria-label="t('More')" @click="sheet = 'Options'"><Ellipsis /></button>
          </header>
          <div ref="previewElement" class="preview" v-on="events" @click.capture="guardClick">
            <div class="rail" :key="index" :style="dragStyle">
              <span
                v-if="offset"
                class="face adjacent"
                :style="{ left: offset < 0 ? 'calc(100% + 16px)' : 'calc(-100% - 16px)' }"
                >{{ neighbor(offset < 0 ? 1 : -1) }}</span
              >
              <button
                class="preview-speaker"
                :aria-label="t('Read aloud')"
                @pointerdown.stop
                @click="
                  playPreview(
                    current,
                    card,
                    back ? 'definition' : 'term',
                    settings.flashcards?.speed ?? 1,
                    settings.prepareAudio,
                  )
                "
              >
                <Volume2 :size="23" />
              </button>
              <button
                class="preview-star"
                :aria-label="de ? 'Karte markieren' : 'Star card'"
                :aria-pressed="starred"
                @pointerdown.stop
                @click="toggleStar"
              >
                <Star :size="23" :fill="starred ? 'currentColor' : 'none'" />
              </button>
              <button class="turn" :class="{ turned: back }" @click="back = !back">
                <span :key="back" class="face" :class="back ? 'definition' : 'term'">
                  <span :class="{ long: card[back ? 'definition' : 'term'].length > 70 }">{{
                    back ? card.definition : card.term
                  }}</span>
                </span>
              </button>
            </div>
          </div>
          <div class="pagination">
            <button :aria-label="t('Previous card')" @click="slide(-1)"><ChevronLeft /></button>
            <div class="dots">
              <i
                v-for="n in Math.min(current.cards.length, 10)"
                :class="{ active: n - 1 === index % 10 }"
              ></i>
            </div>
            <button :aria-label="t('Next card')" @click="slide(1)"><ChevronRight /></button>
          </div>
          <h1>{{ current.title }}</h1>
          <div class="meta">
            <span class="avatar" :style="avatarStyle(current.authorHue)">{{
              initials(current.author)
            }}</span>{{ current.author
            }}<span class="by">{{ count(current) }}</span
            ><small v-if="current === demo || current.id === 'example'">{{ t('Example') }}</small>
          </div>
          <div class="modes">
            <Tap @click="setProgress.flashcardMode ? go('flashcards') : (sheet = 'modes')">
              <svg viewBox="0 0 32 32">
                <rect x="7" y="9" width="24" height="20" rx="4" fill="var(--icon)" />
                <rect x="1" y="3" width="24" height="20" rx="4" fill="var(--accent)" /></svg
              >{{ t('Flashcards') }}<ChevronRight />
            </Tap>
            <Tap @click="go('learn')">
              <GraduationCap
                color="var(--icon)"
                fill="var(--accent)"
                :stroke-width="1.8"
                aria-hidden="true"
              />
              {{ t('Learn') }}<ChevronRight />
            </Tap>
          </div>
          <div class="terms-head">
            <h2>{{ t('Terms') }}</h2>
            <button
              v-if="starredCards.length"
              class="starred-filter"
              :aria-pressed="starredOnly"
              @click="starredOnly = !starredOnly"
            >
              <Star :size="16" :fill="starredOnly ? 'currentColor' : 'none'" />{{
                de ? 'Nur markierte' : 'Starred only'
              }}
            </button>
          </div>
          <article
            class="termrow"
            v-for="c in visibleCards"
            :key="c.id"
            @click="openCardMenu($event, c)"
          >
            <button
              :aria-label="de ? 'Karte markieren' : 'Star card'"
              :aria-pressed="Boolean(setProgress.cards?.[c.id]?.starred)"
              @click="toggleStarFor(c, false)"
            >
              <Star :size="19" :fill="setProgress.cards?.[c.id]?.starred ? 'currentColor' : 'none'" /></button
            ><button :aria-label="t('Read aloud')" @click="pronounce(current, c, ['term', 'definition'])">
              <Volume2 :size="19" /></button
            ><strong>{{ c.term }}</strong>
            <p>{{ c.definition }}</p>
          </article>
          <p v-if="!user && current.id === 'example'">
            {{ de
              ? 'Erstelle eigene Karteikarten mit + und lerne offline ohne Konto. Deine Lernsets bleiben in diesem Browser.'
              : 'Use + to create your own flashcards and study offline without an account. Your sets stay in this browser.' }}
          </p>
        </section>
      </Transition>
    </template>
    <dialog
      ref="dialog"
      :aria-labelledby="sheet === 'Import / Export' ? 'sheet-heading' : undefined"
      @cancel="dismissSheet"
      @click.self="dismissSheet"
    >
      <ModePicker v-if="sheet === 'modes'" @start="startCards" @dismiss="sheet = ''" />
      <div v-else class="inside" :key="sheet">
        <SheetGrip v-if="!transferBusy" @dismiss="dismissSheet()" />
        <InstallGuide v-if="sheet === 'Install as App'" @done="sheet = ''" />
        <header v-else class="bar">
          <h2 id="sheet-heading">{{ t(sheet === 'folders' ? 'Add to folder' : sheet) }}</h2>
        </header>
        <Auth
          v-if="sheet === 'Sign in' || sheet === 'Account'"
          :account="sheet === 'Account' ? user : undefined"
        />
        <LibraryTransfer
          v-if="sheet === 'Import / Export'"
          :user="user"
          @busy="transferBusy = $event"
          @sign-in="sheet = 'Sign in'"
        />
        <div v-if="sheet === 'Account'" class="account-actions">
          <button class="action" @click="logout"><LogOut />{{ t('Sign out') }}</button>
          <button
            class="action danger delete-account"
            @click="
              deletionFailed = false;
              sheet = 'Delete account';
            "
          >
            <Trash2 />{{ t('Delete account') }}
          </button>
        </div>
        <template v-if="sheet === 'Guest sets'">
          <p>{{ de ? 'Neue Gast-Lernsets und Ordner mit Lernfortschritt aus diesem Browser als private Kopien in dein Konto übernehmen? Die Originale bleiben im Browser.' : 'Copy new guest sets and folders with study progress from this browser into your account as private copies? The originals stay in this browser.' }}</p>
          <button class="action primary" @click="sheet = ''; copyGuestLibrary()">{{ de ? 'Ins Konto kopieren' : 'Copy to account' }}</button>
        </template>
        <template v-if="sheet === 'Create' || sheet === 'Add sets'">
          <p v-if="!user">{{ de ? 'Nur in diesem Browser gespeichert. Beim Löschen der Websitedaten gehen deine Lernsets verloren.' : 'Saved only in this browser. Clearing site data deletes your sets.' }}</p>
          <button class="action" @click="edit(create('set'))"><Layers />{{ t('New study set') }}</button>
          <button
            v-if="sheet === 'Create'"
            class="action"
            @click="
              name = '';
              sheet = 'New folder';
            "
          >
            <FolderPlus />{{ t('New folder') }}
          </button>
          <template v-else
            ><p v-if="current.access !== 'private'">
              {{ t('Everyone with folder access can study these sets.') }}
            </p>
            <button
              v-for="i in items.filter((i) => i.mine && i.kind === 'set')"
              class="action"
              @click="toggle(current, i.id)"
            >
              {{ i.title }}<Check v-if="current.sets.includes(i.id)" /></button
          ></template>
        </template>
        <template v-if="sheet === 'folders'"
          ><button
            class="action"
            @click="
              name = '';
              sheet = 'New folder';
            "
          >
            <Plus />{{ t('New folder') }}</button
          ><button v-for="f in folders" class="action" @click="toggle(f, selected)">
            <Folder />{{ f.title }} {{ f.access === 'private' ? '' : t('(shared)')
            }}<Check v-if="f.sets.includes(selected)" /></button
        ></template>
        <form
          v-if="sheet === 'New folder' || sheet === 'Rename'"
          @submit.prevent="sheet === 'Rename' ? save({ ...current, title: name.trim() }) : newFolder()"
        >
          <input
            class="field"
            :placeholder="
              current?.kind === 'set' && sheet === 'Rename' ? (de ? 'Titel' : 'Title') : t('Folder name')
            "
            v-model="name"
            required
          /><button class="action primary" :disabled="!name.trim()">
            {{ sheet === 'Rename' ? (de ? 'Speichern' : 'Save') : t('Save folder') }}
          </button>
        </form>
        <template v-if="sheet === 'Card options' && pressed">
          <button class="action" @click="edit(current, undefined, pressed.id)">
            <Pencil />{{ de ? 'Karte bearbeiten' : 'Edit card' }}
          </button>
        </template>
        <template v-if="sheet === 'Options'">
          <button
            v-if="current.mine"
            class="action"
            @click="current.kind === 'set' ? edit(current) : ((name = current.title), (sheet = 'Rename'))"
          >
            <Pencil />{{ t('Edit ' + current.kind) }}
          </button>
          <template v-if="current.kind === 'set'">
            <button
              v-if="current.mine"
              class="action"
              @click="
                name = current.title;
                sheet = 'Rename';
              "
            >
              <Type />{{ t('Rename') }}
            </button>
            <button v-if="current.id !== 'example' && (user || !current.mine)" class="action" @click="localCopy">
              <template v-if="isDownloaded(current)"
                ><RemoveLocal />{{ de ? 'Lokale Kopie löschen' : 'Remove local copy' }}</template
              >
              <template v-else><Download />{{ de ? 'Herunterladen' : 'Download' }}</template>
            </button>
            <button class="action" @click="sheet = 'Reset progress'">
              <RotateCcw />{{ t('Reset progress') }}
            </button>
          </template>
          <button v-if="!current.mine" class="action" @click="hideCurrent">
            <EyeOff />{{ de ? 'Ausblenden' : 'Hide' }}
          </button>
          <button
            v-if="current.mine"
            class="action danger"
            @click="sheet = 'Confirm deletion'"
          >
            <Trash2 />{{ t('Delete ' + current.kind) }}
          </button>
        </template>
        <template v-if="sheet === 'Delete account'">
          <p>
            {{
              de
                ? 'Dein Quizly-Konto, alle deine Lernsets, Ordner, Entwürfe und Lernfortschritte werden dauerhaft gelöscht. Du wirst überall abgemeldet.'
                : 'This permanently deletes your Quizly account, study sets, folders, drafts and progress. You will be signed out everywhere.'
            }}
          </p>
          <p v-if="deletionFailed" role="alert">
            {{
              de
                ? 'Löschung nicht bestätigt. Prüfe deine Verbindung und melde dich erneut an.'
                : 'Deletion could not be confirmed. Check your connection and sign in again.'
            }}
          </p>
          <button
            class="action danger confirm-account"
            :disabled="deletingAccount"
            @click="confirmAccountDeletion"
          >
            {{ de ? 'Konto endgültig löschen' : 'Permanently delete account' }}
          </button>
          <button class="action" :disabled="deletingAccount" @click="sheet = ''">{{ t('Cancel') }}</button>
        </template>
        <template v-if="sheet === 'Discard draft'"
          ><p>{{ de ? 'Diesen Entwurf endgültig verwerfen?' : 'Permanently discard this draft?' }}</p>
          <button class="action danger" @click="discardDraft">
            {{ de ? 'Verwerfen' : 'Discard' }}
          </button></template
        >
        <template v-if="sheet === 'Reset progress'">
          <p>
            {{
              de
                ? 'Lernfortschritt und Wiederholungszeiten für dieses Lernset zurücksetzen?'
                : 'Reset your learning progress and review schedule for this set?'
            }}
          </p>
          <button class="action danger" @click="resetProgress">{{ t('Reset progress') }}</button>
        </template>
        <template v-if="sheet === 'Confirm deletion'"
          ><p>
            {{ de ? '„' + current.title + '“ löschen?' : 'Delete “' + current.title + '”?' }}
            {{
              current.kind === 'folder'
                ? t('Your sets will stay in your library.')
                : t('This cannot be undone.')
            }}
          </p>
          <button class="action danger" @click="deleteCurrent()">
            {{ t('Delete') }}
          </button></template
        >
        <template v-if="sheet === 'Share'">
          <button
            v-for="[key, label, icon] in [
              ['private', 'Only me', Lock],
              ['public', 'Anyone with the link', Globe],
              ['listed', 'Public in search', Search],
            ]"
            class="action"
            @click="
              access = key;
              copied = false;
            "
          >
            <component :is="icon" />{{ t(label) }}<Check v-if="access === key" />
          </button>
          <p>{{ t('Only you can edit.') }}</p>
          <button v-if="access !== 'private'" class="action" @click="copyLink">
            <Check v-if="copied" /><Copy v-else />{{ copied ? t('Link copied') : t('Copy link') }}
          </button>
          <button class="action primary" @click="apply">{{ t('Save access') }}</button>
        </template>
      </div>
    </dialog>
    <SpeechConsent
      ref="speechConsent"
      prepare
      @change="preference('settings', { ...settings, prepareAudio: $event })"
    />
  </main>
</template>
