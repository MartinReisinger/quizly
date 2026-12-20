<script setup>
import { de } from './language.js';
import {
  ArrowDown,
  ArrowRight,
  BatteryFull,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  FileSearch,
  Glasses,
  Globe,
  History,
  House,
  Languages,
  LogIn,
  Monitor,
  MonitorDown,
  Plus,
  RotateCw,
  Share,
  Share2,
  SlidersHorizontal,
  PanelTop,
  SquarePlus,
  Star,
  Wifi,
  X,
} from '@lucide/vue';
defineProps({ guide: Object });
const app = { name: 'Quizly', icon: '/icon.svg' };
const host = location.hostname;
const t = (en, german) => (de ? german : en);
</script>

<template>
  <div class="install-preview">
    <div
      class="install-motion"
      :data-mobile="guide.mobile"
      :data-ios="guide.mobile && guide.browser === 'Safari'"
      aria-hidden="true"
    >
      <div class="install-stage">
        <div class="install-device">
          <div class="install-browser">
            <div v-if="guide.mobile" class="install-status-bar">
              <span>9:41</span>
              <component class="iconify" :is="Wifi" />
              <component class="iconify" :is="BatteryFull" />
            </div>
            <div class="install-toolbar">
              <span v-if="guide.mobile" class="install-back">
                <component class="iconify" :is="guide.browser === 'Safari' ? ChevronLeft : House" />
              </span>
              <span :class="{ 'install-address': guide.mobile }">
                <component class="iconify" v-if="guide.mobile" :is="guide.browser === 'Safari' ? PanelTop : SlidersHorizontal" />
                {{ guide.mobile ? host : guide.browser }}
                <RotateCw v-if="guide.mobile && guide.browser === 'Safari'" class="iconify" />
              </span>
              <span v-if="guide.mobile && guide.browser === 'Chrome'" class="install-tab-count">2</span>
              <span class="install-trigger"><component class="iconify" :is="guide.mobile && guide.browser === 'Safari' ? Copy : guide.trigger" /></span>
            </div>
            <div class="install-website">
              <img :src="app.icon" alt="" />
              <strong>{{ app.name }}</strong>
              <i /><i />
            </div>
          </div>

          <div v-if="guide.mobile" class="install-scrim" />
          <template v-if="guide.mobile && guide.browser === 'Safari'">
            <div class="install-menu safari-menu">
              <div class="install-menu-row">
                <component class="iconify" :is="Share" /> {{ t('Share', 'Teilen') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="Bookmark" /> {{ t('Bookmarks', 'Lesezeichen') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="Plus" /> {{ t('New Tab', 'Neuer Tab') }}
              </div>
            </div>
            <div class="install-sheet safari-share">
              <div class="install-app">
                <img :src="app.icon" alt="" />
                <div>
                  <strong>{{ app.name }}</strong><small>{{ host }}</small>
                </div>
                <component class="iconify" :is="X" />
              </div>
              <div class="safari-share-actions">
                <span><component class="iconify" :is="Copy" /></span>
                <span><component class="iconify" :is="Bookmark" /></span>
                <span><component class="iconify" :is="Glasses" /></span>
                <span><component class="iconify" :is="ChevronUp" /></span>
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="FileSearch" /> {{ t('Find on Page', 'Auf der Seite suchen') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="SquarePlus" /> {{ guide.menu }}
              </div>
            </div>
            <div class="install-confirm safari-confirm">
              <div class="safari-confirm-header">
                <component class="iconify" :is="X" />
                <strong>{{ t('Home Screen', 'Home-Bildschirm') }}</strong>
                <span>{{ guide.confirm }}</span>
              </div>
              <div class="install-app">
                <img :src="app.icon" alt="" />
                <div>
                  <strong>{{ app.name }}</strong><small>{{ host }}</small>
                </div>
              </div>
              <div class="install-web-app">{{ t('Open as Web App', 'Als Web-App öffnen') }} <span /></div>
            </div>
          </template>

          <template v-else-if="guide.mobile">
            <div class="install-menu chrome-menu">
              <div class="chrome-menu-tools">
                <component class="iconify" :is="ArrowRight" />
                <component class="iconify" :is="Star" />
                <component class="iconify" :is="Download" />
                <component class="iconify" :is="RotateCw" />
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="SquarePlus" /> {{ t('New Tab', 'Neuer Tab') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="History" /> {{ t('History', 'Verlauf') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="Share2" /> {{ t('Share…', 'Teilen…') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="Languages" /> {{ t('Translate…', 'Übersetzen…') }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="LogIn" /> {{ guide.section }}
              </div>
              <div class="install-menu-row">
                <component class="iconify" :is="Monitor" /> {{ t('Desktop site', 'Desktopwebsite') }}
              </div>
            </div>
            <div class="install-sheet chrome-sheet">
              <strong>{{ guide.section }}</strong>
              <div class="install-menu-row">
                <span class="chrome-sheet-app"
                  ><img :src="app.icon" alt="" /><component class="iconify" :is="ArrowDown"
                /></span>
                <span>{{ guide.menu }}</span>
                <component class="iconify" :is="ChevronRight" />
              </div>
              <div class="install-menu-row">
                <span class="chrome-sheet-app"
                  ><img :src="app.icon" alt="" /><component class="iconify" :is="Globe"
                /></span>
                <span>{{ t('Create shortcut', 'Verknüpfung erstellen') }}</span>
                <component class="iconify" :is="ChevronRight" />
              </div>
            </div>
            <div class="install-confirm chrome-confirm">
              <strong>{{ t('Install app', 'App installieren') }}</strong>
              <div class="install-app">
                <img :src="app.icon" alt="" />
                <div>
                  <strong>{{ app.name }}</strong><small>{{ host }}</small>
                </div>
              </div>
              <div class="chrome-confirm-actions">
                <span>{{ t('Cancel', 'Abbrechen') }}</span><strong>{{ guide.confirm }}</strong>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="install-menu desktop-menu">
              <div v-if="'section' in guide" class="install-menu-section">{{ guide.section }}</div>
              <div class="install-menu-choice">
                <component class="iconify" :is="MonitorDown" />
                <span>{{ guide.menu }}</span>
              </div>
            </div>
            <div class="install-confirm desktop-confirm">
              <div class="install-app">
                <img :src="app.icon" alt="" />
                <strong>{{ app.name }}</strong>
              </div>
              <div class="install-confirm-action">{{ guide.confirm }}</div>
            </div>
          </template>

          <div class="install-home">
            <div class="install-launcher">
              <i /><i />
              <span class="install-landed">
                <img :src="app.icon" alt="" />
                <strong v-if="guide.mobile">{{ app.launcherName ?? app.name }}</strong>
              </span>
              <i />
            </div>
            <strong v-if="!guide.mobile">{{ app.launcherName ?? app.name }}</strong>
          </div>

          <div class="install-pointer"><i /></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.iconify {
  height: 1em;
  width: 1em;
  flex: none;
  vertical-align: middle;
}
.install-preview {
  --subtle: var(--panel);
  --selected: color-mix(in srgb, var(--accent) 18%, var(--surface));
  --rule: var(--line);
  --secondary: var(--muted);
  --radius: 22px;
  position: relative;
  margin-block-start: 1rem;
}
.install-motion {
  --duration: 8.6s;
  --ease: cubic-bezier(0.36, 0, 0.22, 1);
}
.install-stage {
  display: grid;
  place-items: center;
  height: 264px;
  overflow: hidden;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  background: var(--subtle);
}
.install-device {
  position: relative;
  isolation: isolate;
  width: min(292px, 100% - 24px);
  height: 190px;
  overflow: hidden;
  border: 3px solid var(--muted);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 4px 14px #102e4c26;
  font-size: 11px;
  line-height: 1.25;
}
[data-mobile='true'] .install-device {
  width: min(176px, 100% - 24px);
  height: 244px;
  border-width: 4px;
  border-radius: 22px;
}
.install-browser,
.install-home {
  position: absolute;
  inset: 0;
}
.install-browser {
  animation: browser var(--duration) var(--ease) infinite both;
}
.install-toolbar {
  display: flex;
  height: 40px;
  align-items: center;
  justify-content: space-between;
  padding-inline: 14px 0;
  background: var(--subtle);
  border-bottom: 1px solid var(--rule);
  font-weight: 600;
}
.install-trigger {
  width: 40px;
  height: 23px;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 15px;
}
.install-status-bar {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 2px 9px 0;
  font-size: 9px;
}
.install-status-bar > :first-child {
  margin-inline-end: auto;
}
[data-mobile='true'] .install-toolbar {
  height: 32px;
  gap: 5px;
  padding-inline: 8px 4px;
  font-size: 12px;
}
.install-address {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border-radius: 20px;
  background: var(--surface);
  overflow: hidden;
  white-space: nowrap;
  font-size: 9px;
}
[data-mobile='true'] .install-trigger {
  width: 21px;
}
.install-tab-count {
  padding-inline: 2px;
  border: 1px solid;
  border-radius: 3px;
  font-size: 8px;
}
[data-ios='true'] .install-toolbar {
  position: absolute;
  inset: auto 4px 8px;
  padding-inline: 0;
  border: 0;
  background: transparent;
}
[data-ios='true'] .install-back,
[data-ios='true'] .install-trigger {
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  padding: 5px;
  border-radius: 50%;
  background: var(--subtle);
}
[data-ios='true'] .install-address {
  background: var(--subtle);
}
.install-website {
  display: grid;
  justify-items: center;
  gap: 7px;
  margin-top: 21px;
  font-size: 13px;
}
.install-website img {
  width: 34px;
}
.install-website i {
  width: 43%;
  height: 4px;
  border-radius: 4px;
  background: var(--rule);
}
.install-website i:last-child {
  width: 32%;
}
.install-menu,
.install-confirm,
.install-sheet {
  position: absolute;
  inset-inline: 9px;
  max-width: 215px;
  margin-inline-start: auto;
  padding: 5px;
  border: 1px solid var(--rule);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 5px 16px #13284938;
}
.install-menu {
  top: 45px;
  transform-origin: calc(100% - 15px) top;
  animation: menu var(--duration) var(--ease) infinite both;
}
.safari-menu {
  inset: auto 5px 13px 38px;
  transform-origin: 12px bottom;
}
.chrome-menu {
  inset: 20px 4px auto 43px;
  padding: 4px;
}
.chrome-menu-tools {
  display: flex;
  justify-content: space-around;
  padding-block: 4px;
  background: var(--subtle);
}
.install-menu-row {
  display: flex;
  align-items: center;
  min-height: 22px;
  gap: 6px;
  padding: 3px 4px;
  font-size: 9px;
}
.install-menu-row > :first-child {
  flex: none;
}
.install-menu-row + .install-menu-row {
  border-top: 1px solid var(--rule);
}
[data-mobile='true'] .install-toolbar .iconify,
.safari-share-actions > *,
.install-menu-row .iconify {
  color: var(--secondary);
}
.install-scrim {
  position: absolute;
  inset: 0;
  background: #070b1266;
  animation: scrim var(--duration) var(--ease) infinite both;
}
.install-sheet {
  inset: auto 0 0;
  padding: 8px;
  border-radius: 14px 14px 0 0;
  animation: sheet var(--duration) var(--ease) infinite both;
}
.safari-share .install-app > :last-child {
  margin-inline-start: auto;
}
.safari-share-actions {
  display: flex;
  justify-content: space-between;
  margin-block: 8px;
  padding: 5px 3px;
  border-block: 1px solid var(--rule);
}
.safari-share-actions > * {
  display: grid;
  place-items: center;
  padding: 5px;
  border-radius: 50%;
  background: var(--subtle);
}
.chrome-sheet > strong {
  display: block;
  margin-block-end: 4px;
  font-size: 10px;
}
.chrome-sheet .install-menu-row {
  background: var(--subtle);
}
.chrome-sheet .install-menu-row > :last-child {
  margin-inline-start: auto;
}
.chrome-sheet-app {
  position: relative;
}
.chrome-sheet-app img {
  width: 19px;
  border-radius: 50%;
}
.chrome-sheet-app > :last-child {
  position: absolute;
  inset: auto -2px -1px auto;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.install-menu-section {
  display: grid;
  align-items: center;
  height: 32px;
  padding-inline: 5px;
  color: var(--secondary);
  font-size: 10px;
}
.install-menu-choice {
  display: flex;
  align-items: center;
  min-height: 30px;
  gap: 6px;
  padding-inline: 5px;
  border-radius: 5px;
  background: var(--selected);
  font-weight: 600;
}
.install-menu:has(.install-menu-section) .install-menu-choice {
  animation: submenu var(--duration) var(--ease) infinite both;
}
.install-menu-choice :first-child {
  flex: none;
}
.install-confirm {
  top: 57px;
  inset-inline: 10px;
  margin-inline: auto;
  width: min(190px, 100% - 20px);
  padding: 8px;
  animation: confirm var(--duration) var(--ease) infinite both;
}
.install-app {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 25px;
}
.install-app img {
  width: 23px;
  flex: none;
  border-radius: 5px;
}
.install-app small {
  display: block;
  color: var(--secondary);
  font-size: 9px;
}
.safari-confirm {
  inset: 20px 0 0;
  width: auto;
  border-radius: 12px 12px 0 0;
  font-size: 10px;
}
.safari-confirm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  margin-block-end: 12px;
  font-size: 8px;
}
.safari-confirm-header > :first-child {
  flex: none;
}
.safari-confirm-header > :last-child {
  padding: 5px;
  border-radius: 12px;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
  white-space: nowrap;
}
.safari-confirm .install-app,
.safari-confirm .install-web-app {
  padding: 5px;
  background: var(--subtle);
}
.safari-confirm .install-web-app {
  margin-block-start: 9px;
}
.chrome-confirm {
  top: 77px;
  width: calc(100% - 12px);
  min-height: 92px;
}
.chrome-confirm .install-app {
  margin-block: 6px;
}
.chrome-confirm .install-app img {
  border-radius: 50%;
}
.chrome-confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  padding-block-start: 5px;
  color: var(--link, var(--text));
  font-size: 9px;
}
.install-web-app {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 23px;
  font-size: 9px;
}
.install-web-app span {
  position: relative;
  width: 21px;
  height: 12px;
  border-radius: 12px;
  background: #197556;
}
.install-web-app span::after {
  content: '';
  position: absolute;
  inset: 2px 2px auto auto;
  width: 8px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: white;
}
.install-confirm-action {
  margin-block-start: 7px;
  padding: 6px;
  border-radius: 5px;
  background: var(--accent);
  color: var(--on-accent);
  text-align: center;
  font-weight: 600;
}
.install-home {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 7px;
  background:
    radial-gradient(ellipse at 84% 90%, var(--icon), transparent 85%),
    linear-gradient(140deg, var(--bg), var(--accent));
  color: var(--on-accent);
  animation: home var(--duration) var(--ease) infinite both;
}
.install-launcher {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px;
  border: 1px solid #d5faff55;
  border-radius: 13px;
  background: #e4faff20;
}
.install-launcher i,
.install-landed {
  display: block;
  width: 21px;
  aspect-ratio: 1;
  border-radius: 5px;
  background: #ecf8ff45;
}
.install-landed {
  width: 36px;
  background: var(--accent);
  box-shadow: 0 3px 9px #0e233a8c;
  animation: land var(--duration) var(--ease) infinite both;
}
.install-landed img {
  display: block;
  width: 100%;
}
[data-mobile='true'] .install-home {
  align-content: start;
  padding-block-start: 52px;
}
[data-mobile='true'] .install-launcher {
  gap: 7px;
  align-items: start;
  padding: 0;
  border: 0;
  background: none;
}
[data-mobile='true'] .install-launcher i,
[data-mobile='true'] .install-landed {
  position: relative;
  width: 31px;
  border-radius: 7px;
}
[data-mobile='true'] .install-landed img {
  border-radius: inherit;
}
[data-mobile='true'][data-ios='false'] .install-launcher i,
[data-mobile='true'][data-ios='false'] .install-landed {
  border-radius: 50%;
}
.install-landed strong {
  position: absolute;
  top: 100%;
  left: 50%;
  margin-block-start: 3px;
  transform: translateX(-50%);
  font-size: 8px;
  white-space: nowrap;
}
.install-pointer {
  position: absolute;
  top: 0;
  left: 0;
  inset: 0;
  animation: travel var(--duration) var(--ease) infinite both;
  --menu-x: 68%;
  --section-x: 81%;
  --choice-y: 98px;
  --confirm-x: 51%;
  --confirm-y: 110px;
  --trigger-y: 20px;
  --trigger-x: 20px;
}
[data-mobile='true'] .install-pointer {
  --trigger-x: 15px;
  --trigger-y: 36px;
  --section-x: 70%;
  --section-y: 139px;
  --menu-x: 44%;
  --choice-y: 194px;
  --confirm-x: 82%;
  --confirm-y: 150px;
}
[data-ios='true'] .install-pointer {
  --trigger-x: calc(100% - 46px);
  --trigger-y: 212px;
  --section-y: 162px;
  --choice-y: 211px;
  --confirm-x: 83%;
  --confirm-y: 39px;
}
.desktop-menu:not(:has(.install-menu-section)) ~ .install-pointer {
  --choice-y: 66px;
  --section-x: var(--menu-x);
}
.desktop-menu:not(:has(.install-menu-section)) ~ .install-pointer i {
  animation-name: tap-direct;
}
.install-pointer i {
  position: absolute;
  width: 16px;
  height: 16px;
  margin: -8px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: color-mix(in srgb, var(--accent) 50%, transparent);
  box-shadow:
    0 0 0 2px var(--link),
    0 2px 5px #14375866;
  animation: tap var(--duration) ease infinite both;
}
@keyframes browser {
  0%,
  69% {
    opacity: 1;
    transform: scale(1);
  }
  82%,
  100% {
    opacity: 0;
    transform: scale(0.9);
  }
}
@keyframes menu {
  0%,
  18% {
    opacity: 0;
    transform: translateY(-9px) scale(0.9);
  }
  24%,
  49% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  57%,
  100% {
    opacity: 0;
    transform: translateY(6px) scale(0.96);
  }
}
.safari-menu,
.chrome-menu {
  animation-name: mobile-menu;
}
@keyframes mobile-menu {
  0%,
  18% {
    opacity: 0;
    transform: scale(0.9);
  }
  24%,
  35% {
    opacity: 1;
    transform: scale(1);
  }
  42%,
  100% {
    opacity: 0;
    transform: scale(0.96);
  }
}
@keyframes scrim {
  0%,
  34%,
  78%,
  100% {
    opacity: 0;
  }
  42%,
  72% {
    opacity: 1;
  }
}
@keyframes sheet {
  0%,
  34% {
    opacity: 0;
    transform: translateY(28px);
  }
  42%,
  50% {
    opacity: 1;
    transform: translateY(0);
  }
  57%,
  100% {
    opacity: 0;
    transform: translateY(22px);
  }
}
@keyframes submenu {
  0%,
  34% {
    opacity: 0;
    transform: translateX(12px);
  }
  43%,
  100% {
    opacity: 1;
    transform: translateX(0);
  }
}
@keyframes confirm {
  0%,
  50% {
    opacity: 0;
    transform: translateY(12px) scale(0.94);
  }
  57%,
  69% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  79%,
  100% {
    opacity: 0;
    transform: translateY(-6px) scale(0.88);
  }
}
@keyframes home {
  0%,
  71% {
    opacity: 0;
    transform: scale(1.09);
  }
  85%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes land {
  0%,
  75% {
    opacity: 0;
    transform: translateY(-32px) scale(0.65);
  }
  88% {
    opacity: 1;
    transform: translateY(2px) scale(1.08);
  }
  94%,
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes travel {
  0% {
    opacity: 0;
    transform: translate(calc(100% - 42px), min(calc(var(--trigger-y) + 41px), 100% - 10px));
  }
  6% {
    opacity: 1;
  }
  15%,
  20% {
    transform: translate(calc(100% - var(--trigger-x)), var(--trigger-y));
  }
  31%,
  35% {
    transform: translate(var(--section-x), var(--section-y, 66px));
  }
  47%,
  51% {
    transform: translate(var(--menu-x), var(--choice-y));
  }
  65%,
  71% {
    opacity: 1;
    transform: translate(var(--confirm-x), var(--confirm-y));
  }
  79%,
  100% {
    opacity: 0;
    transform: translate(calc(var(--confirm-x) - 4%), calc(var(--confirm-y) - 16px));
  }
}
@keyframes tap {
  0%,
  15%,
  21%,
  31%,
  36%,
  47%,
  53%,
  65%,
  72%,
  100% {
    transform: scale(1);
  }
  18%,
  34%,
  50%,
  68% {
    transform: scale(0.55);
  }
}
@keyframes tap-direct {
  0%,
  15%,
  21%,
  47%,
  53%,
  65%,
  72%,
  100% {
    transform: scale(1);
  }
  18%,
  50%,
  68% {
    transform: scale(0.55);
  }
}
</style>
