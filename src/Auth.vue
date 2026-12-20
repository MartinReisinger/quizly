<script setup>
import { track } from './analytics.js';
import { onMounted, onUnmounted, ref, nextTick } from 'vue';
import { Fingerprint, Trash2 } from '@lucide/vue';
import { createAuthClient } from 'better-auth/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { de } from './language.js';
import Username from './Username.vue';

// secure: a signed-in account without passkey or password must add one before continuing.
const props = defineProps({ account: Object, onboarding: Boolean, resetToken: String, secure: Boolean });
defineEmits(['skip']);
const enroll = ref(!!props.resetToken || props.secure);
const failedEmail = ref('');
const resetSent = ref(false);
function reset() {
  run(async () => {
    await request('request-password-reset', { email: email.value });
    resetSent.value = true;
  });
}
const password = ref('');
const byCode = ref(false);
const settingPassword = ref(!!props.resetToken);
function login() {
  run(async () => {
    try {
      await request('sign-in/email', { email: email.value, password: password.value });
    } catch (e) {
      if (e.status === 401) {
        track('login.failed');
        failedEmail.value = email.value;
        resetSent.value = false;
        e.hint = de ? 'E-Mail oder Passwort falsch.' : 'Incorrect email or password.';
      }
      throw e;
    }
    finish();
  });
}
function savePassword() {
  run(async () => {
    try {
      if (props.resetToken)
        await request('reset-password', { token: props.resetToken, newPassword: password.value });
      else await request('password', { password: password.value });
    } catch (e) {
      if (props.resetToken) e.hint = de ? 'Link ungültig oder abgelaufen.' : 'Invalid or expired link.';
      else if (e.status === 403) {
        enroll.value = false;
        sent.value = false;
        if (!props.account) return finish();
        recheck.value = true;
        e.hint = de ? 'Bitte fordere einen neuen Code an.' : 'Please request a new code.';
      }
      throw e;
    }
    finish();
  });
}
function finish() {
  track('account.ready');
  sessionStorage.removeItem('guest');
  location.reload();
}
const auth = createAuthClient({ plugins: [passkeyClient()] });
const supported = window.isSecureContext && !!window.PublicKeyCredential;
const email = ref(props.account?.email || '');
const code = ref('');
const position = ref(0);
function trackPosition(event) {
  position.value = Math.min(5, event.target.selectionStart ?? code.value.length);
}
const input = ref();
const sent = ref(false);
const busy = ref(false);
const error = ref('');
const remaining = ref(0);
const keys = ref([]);
const recheck = ref(false);
let timer;

async function run(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (e) {
    if (e.status === 429)
      error.value = de ? 'Bitte warte und versuche es später erneut.' : 'Please wait before trying again.';
    else if (
      e.code === 'SESSION_NOT_FRESH' ||
      (e.status === 403 && props.account && !settingPassword.value)
    ) {
      recheck.value = true;
      enroll.value = sent.value = false;
      error.value = de ? 'Bestätige zuerst deine E-Mail-Adresse.' : 'Verify your email first.';
    } else
      error.value =
        e.hint ||
        (de ? 'Bitte versuche es erneut.' : 'Please try again.');
  } finally {
    busy.value = false;
  }
}
async function request(path, body) {
  const response = await fetch(
    '/api/auth/' + path,
    body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw { status: response.status, ...(await response.json()) };
  return response.json();
}
function send() {
  run(async () => {
    await request('email-otp/send-verification-otp', { email: email.value, type: 'sign-in' });
    if (!props.account) track('signup.requested');
    sent.value = true;
    code.value = '';
    position.value = 0;
    const until = Date.now() + 60000;
    remaining.value = 60;
    clearInterval(timer);
    timer = setInterval(() => {
      remaining.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      if (!remaining.value) clearInterval(timer);
    }, 500);
    await nextTick();
    input.value.focus();
  });
}
function verify() {
  run(async () => {
    try {
      await request('sign-in/email-otp', { email: email.value, otp: code.value });
    } catch (e) {
      if (e.status === 400 || e.status === 401)
        e.hint = de ? 'Code ungültig oder abgelaufen.' : 'Invalid or expired code.';
      code.value = '';
      position.value = 0;
      throw e;
    }
    if (!props.account) track('signup.verified');
    if (!props.account || props.secure || settingPassword.value) {
      password.value = '';
      enroll.value = true;
      return;
    }
    sent.value = recheck.value = false;
    await loadKeys();
  });
}
function setCode(text) {
  code.value = text.replace(/\D/g, '').slice(0, 6);
  if (input.value) input.value.value = code.value;
  position.value = Math.min(5, code.value.length);
  if (code.value.length === 6) verify();
}
function fill(event) {
  setCode(event.target.value);
  trackPosition(event);
}
function pasted(event) {
  event.preventDefault();
  setCode(event.clipboardData?.getData('text') ?? '');
}

async function loadKeys() {
  keys.value = await request('passkey/list-user-passkeys');
}
function usePasskey() {
  run(async () => {
    const result =
      props.account || enroll.value
        ? await auth.passkey.addPasskey({ name: 'Quizly' })
        : await auth.signIn.passkey();
    if (result.error) throw result.error;
    track(props.account || enroll.value ? 'passkey.added' : 'passkey.login');
    if (!props.account || props.secure) return finish();
    await loadKeys();
  });
}
function manage(key, remove) {
  const name = remove ? null : prompt(de ? 'Name des Passkeys' : 'Passkey name', key.name)?.trim();
  if (remove ? !confirm(de ? 'Passkey entfernen?' : 'Remove passkey?') : !name) return;
  run(async () => {
    await request(
      remove ? 'passkey/delete-passkey' : 'passkey/update-passkey',
      remove ? { id: key.id } : { id: key.id, name },
    );
    await loadKeys();
  });
}
onMounted(() => {
  if (props.account) run(loadKeys);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <template v-if="enroll">
    <form v-if="settingPassword" @submit.prevent="savePassword">
      <input type="email" autocomplete="username" :value="email" hidden />
      <label
        >{{ de ? 'Neues Passwort' : 'New password' }}
        <input
          v-model="password"
          class="field"
          type="password"
          autocomplete="new-password"
          minlength="15"
          maxlength="128"
          required
        />
      </label>
      <small>{{
        de
          ? 'Mindestens 15 Zeichen. Andere Sitzungen werden beendet.'
          : 'At least 15 characters. Other sessions will be signed out.'
      }}</small>
      <button class="action primary" :disabled="busy">
        {{ de ? 'Passwort speichern' : 'Save password' }}
      </button>
    </form>
    <template v-else>
      <p v-if="supported">{{ de ? 'Wähle deine Anmeldemethode' : 'Choose how to sign in' }}</p>
      <p v-else-if="onboarding || secure">{{ de ? 'Lege ein Passwort fest' : 'Set a password to sign in' }}</p>
      <button v-if="supported" class="action primary" :disabled="busy" @click="usePasskey">
        <Fingerprint />{{ de ? 'Passkey hinzufügen' : 'Add passkey' }}
      </button>
      <button class="action passkey" :disabled="busy" @click="settingPassword = true">
        {{ de ? 'Passwort festlegen' : 'Set password' }}
      </button>
    </template>
    <button v-if="resetToken || (account && !secure)" class="action passkey" :disabled="busy" @click="finish">
      {{ resetToken ? (de ? 'Zurück' : 'Back') : de ? 'Jetzt nicht' : 'Not now' }}
    </button>
  </template>
  <form v-else-if="sent" @submit.prevent="verify">
    <p>
      <template v-if="de">Code an <strong>{{ email }}</strong> gesendet.</template>
      <template v-else>Code sent to <strong>{{ email }}</strong>.</template>
    </p>
    <div class="otp">
      <span v-for="digit in 6" :key="digit" aria-hidden="true" :class="{ active: digit === position + 1 }">{{
        code[digit - 1]
      }}</span>
      <input
        ref="input"
        name="verification-code"
        type="text"
        inputmode="numeric"
        autocomplete="one-time-code"
        :aria-label="de ? 'Bestätigungscode' : 'Verification code'"
        enterkeyhint="done"
        pattern="[0-9]{6}"
        required
        :value="code"
        :readonly="busy"
        @input="fill"
        @paste="pasted"
        @focus="trackPosition"
        @click="trackPosition"
        @keyup="trackPosition"
        @select="trackPosition"
      />
    </div>
    <button class="action primary" :disabled="busy">{{ de ? 'Bestätigen' : 'Verify' }}</button>
    <div class="options">
      <button
        v-if="!account"
        type="button"
        :disabled="busy"
        @click="
          sent = false;
          error = '';
        "
      >
        {{ de ? 'E-Mail ändern' : 'Change email' }}
      </button>
      <button type="button" :disabled="busy || remaining > 0" @click="send">
        {{ de ? 'Erneut senden' : 'Resend code' }} {{ remaining ? '(' + remaining + 's)' : '' }}
      </button>
    </div>
  </form>
  <template v-else>
    <template v-if="account && !secure">
      <p>{{ email }}</p>
      <h3>{{ de ? 'Benutzername' : 'Username' }}</h3>
      <Username :account="account" />
      <h3>{{ de ? 'Anmeldung' : 'Sign-in' }}</h3>
      <div v-for="key in keys" :key="key.id" class="action">
        <button :disabled="busy" @click="manage(key, false)">
          {{ key.name || 'Passkey' }} ({{ new Date(key.createdAt).toLocaleDateString() }})
        </button>
        <button
          class="remove"
          :disabled="busy"
          :aria-label="de ? 'Passkey entfernen' : 'Remove passkey'"
          @click="manage(key, true)"
        >
          <Trash2 />
        </button>
      </div>
    </template>
    <form v-if="!account || recheck" @submit.prevent="byCode || recheck ? send() : login()">
      <p v-if="onboarding">
        {{ byCode ? (de ? 'Erstelle dein Konto' : 'Create your account') : (de ? 'Melde dich an' : 'Sign in to your account') }}
      </p>
      <input
        v-if="!account"
        :key="byCode ? 'register' : 'login'"
        v-model.trim="email"
        :name="byCode ? 'email' : 'username'"
        :id="byCode ? 'registration-email' : 'login-email'"
        inputmode="email"
        autocorrect="off"
        spellcheck="false"
        class="field"
        type="email"
        :autocomplete="byCode ? 'email' : 'username'"
        autocapitalize="none"
        :placeholder="de ? 'E-Mail-Adresse' : 'Email address'"
        :aria-label="de ? 'E-Mail-Adresse' : 'Email address'"
        required
        :readonly="busy"
      />
      <template v-if="!byCode && !recheck">
        <input
          v-model="password"
          class="field"
          type="password"
          autocomplete="current-password"
          maxlength="128"
          :placeholder="de ? 'Passwort' : 'Password'"
          :aria-label="de ? 'Passwort' : 'Password'"
          required
        />
        <button class="action primary" :disabled="busy">{{ de ? 'Anmelden' : 'Sign in' }}</button>
      </template>
      <button v-else class="action primary" :disabled="busy">{{ de ? 'Code senden' : 'Send code' }}</button>
    </form>
    <template v-if="!account && !byCode && failedEmail && failedEmail === email">
      <p v-if="resetSent" role="status">
        {{
          de
            ? 'Falls dein Konto existiert, erhältst du einen Link per E-Mail.'
            : 'If your account exists, check your email for a reset link.'
        }}
      </p>
      <button v-else class="switch" :disabled="busy" @click="reset">
        {{ de ? 'Passwort zurücksetzen' : 'Reset password' }}
      </button>
    </template>
    <button
      v-if="supported && !recheck && !byCode"
      class="action passkey"
      :disabled="busy"
      @click="usePasskey"
    >
      <Fingerprint />{{
        account
          ? de
            ? 'Passkey hinzufügen'
            : 'Add passkey'
          : de
            ? 'Mit Passkey anmelden'
            : 'Sign in with passkey'
      }}
    </button>
    <button
      v-if="!account"
      class="switch"
      :disabled="busy"
      @click="
        byCode = !byCode;
        password = '';
        error = '';
      "
    >
      {{ byCode ? (de ? 'Zur Anmeldung' : 'Back to sign in') : de ? 'Registrieren' : 'Sign up' }}
    </button>
    <button
      v-if="account && !recheck"
      class="action passkey"
      :disabled="busy"
      @click="
        settingPassword = true;
        recheck = true;
      "
    >
      {{ de ? 'Passwort ändern' : 'Change password' }}
    </button>
    <button v-if="onboarding" class="skip" :disabled="busy" @click="$emit('skip')">
      {{ de ? 'Ohne Konto ausprobieren' : 'Try without an account' }}
    </button>
  </template>
  <p v-if="error" role="alert">{{ error }}</p>
</template>

<style scoped>
.otp {
  position: relative;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: clamp(5px, 2vw, 10px);
  max-width: 350px;
  margin: 16px auto 18px;
}
.otp span {
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 5;
  background: var(--surface);
  border-radius: 14px;
  font-size: 26px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.otp:focus-within .active {
  box-shadow: inset 0 0 0 2px var(--link);
}
.otp input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* Visible to iOS so long-press offers Paste, but drawn by the boxes behind it. */
  color: transparent;
  caret-color: transparent;
  background: transparent;
  border: 0;
  outline: none;
  -webkit-text-fill-color: transparent;
  font-size: 24px;
  letter-spacing: 0.9em;
  cursor: text;
}
.options {
  display: flex;
  justify-content: space-between;
  margin-top: 20px;
  color: var(--link);
}
.passkey {
  justify-content: center;
}
.switch {
  display: block;
  margin: 22px auto 0;
  color: var(--link);
  font-weight: 600;
}
.skip {
  margin-top: 24px;
  color: var(--link);
}
.remove {
  margin-left: auto;
}
button:disabled {
  opacity: 0.55;
}
</style>
