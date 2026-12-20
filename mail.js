export function signInMail(otp, de, resetOrigin) {
  const link = resetOrigin && resetOrigin + '/#reset=' + encodeURIComponent(otp)
  const label = de ? 'Passwort zurücksetzen' : 'Reset password'

  const title = link ? label : de ? 'Dein Anmeldecode' : 'Your sign-in code'
  const hint = link
    ? de
      ? 'Dieser Link ist 15 Minuten gültig.'
      : 'This link expires in 15 minutes.'
    : de
      ? 'Gib diesen Code innerhalb von 5 Minuten in Quizly ein.'
      : 'Enter this code in Quizly within 5 minutes.'
  const safety = link
    ? de
      ? 'Du hast das nicht angefordert? Ignoriere diese E-Mail. Dein Passwort bleibt unverändert.'
      : 'If you didn’t request this, ignore this email. Your password won’t change.'
    : de
      ? 'Teile den Code mit niemandem. Falls du ihn nicht angefordert hast, ignoriere diese E-Mail.'
      : 'Keep this code private. If you didn’t request it, you can ignore this email.'
  return {
    subject: link
      ? de
        ? 'Dein Quizly-Passwort zurücksetzen'
        : 'Reset your Quizly password'
      : de
        ? 'Dein Quizly-Code'
        : 'Your Quizly code',
    text: `Quizly\n\n${title}\n${link || otp}\n${hint}\n\n${safety}`,
    html: `<!doctype html><html lang="${de ? 'de' : 'en'}"><head>
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@media (prefers-color-scheme:dark){
.page{background:#05051e!important;color:#f2f3ff!important}
.code{background:#20234a!important;color:#c5caff!important}
.note{color:#bbc2da!important}}</style></head>
<body class="page" style="margin:0;background:#fafafa;color:#262c40;font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<div style="max-width:400px;margin:auto;padding:44px 24px;text-align:center">
<img src="https://quizly.at/192.png" width="48" height="48" alt="" style="border-radius:12px">
<div style="font-weight:700;font-size:20px">Quizly</div>
<h1 style="font-size:24px;margin:32px 0 8px">${title}</h1>
<div>${hint}</div>
${link ? `<a href="${link}" style="display:inline-block;margin:24px 0;padding:14px 26px;background:#414bff;color:white;border-radius:16px;text-decoration:none;font-weight:bold">${label}</a>` : `<div class="code" style="margin:24px 0;padding:18px 0 18px 6px;border-radius:20px;background:#eceeff;color:#373eb4;font:bold 34px Menlo,Consolas,'Liberation Mono',monospace;letter-spacing:6px">${otp}</div>`}
<div class="note" style="color:#565d75;font-size:14px">${safety}</div>
</div></body></html>`,
  }
}

export async function sendCode(email, otp, de, resetOrigin) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Quizly <login@quizly.at>',
      to: [email],
      ...signInMail(otp, de, resetOrigin),
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error('Email delivery failed')
}
