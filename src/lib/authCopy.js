/** Giriş ekranı metinleri. Sıra: tr, en, de, es */
const LANGS = ['tr', 'en', 'de', 'es'];
const ROWS = {
  title: ['Antrenmanını yap, kaydet, geliş', 'Train, log, improve', 'Trainieren, notieren, besser werden', 'Entrena, registra, mejora'],
  lead: [
    'Ev veya salon için hazır programlar, öğün takibi ve yapay zekâ koçu. Beta boyunca ücretsiz.',
    'Home and gym programs, meal tracking and an AI coach. Free during the beta.',
    'Programme für Zuhause und Studio, Ernährungstagebuch und KI-Coach. Während der Beta kostenlos.',
    'Programas para casa y gimnasio, registro de comidas y un entrenador con IA. Gratis durante la beta.'
  ],
  start: ['Hesapsız başla', 'Start without an account', 'Ohne Konto starten', 'Empezar sin cuenta'],
  resume: ['Kayıtlı profilimle devam et', 'Continue with my saved profile', 'Mit gespeichertem Profil weiter', 'Continuar con mi perfil guardado'],
  startHint: [
    'Verilerin yalnızca bu cihazda kalır. İstediğin zaman hesap açabilirsin.',
    'Your data stays on this device. You can create an account any time.',
    'Deine Daten bleiben auf diesem Gerät. Ein Konto kannst du jederzeit anlegen.',
    'Tus datos se quedan en este dispositivo. Puedes crear una cuenta cuando quieras.'
  ],
  signin: ['Giriş yap', 'Sign in', 'Anmelden', 'Iniciar sesión'],
  signup: ['Hesap aç', 'Create account', 'Konto erstellen', 'Crear cuenta'],
  reset: ['Şifreni sıfırla', 'Reset your password', 'Passwort zurücksetzen', 'Restablecer contraseña'],
  resetLead: [
    'E-posta adresine yeni şifre bağlantısı gönderelim.',
    'We will email you a link to set a new password.',
    'Wir senden dir einen Link für ein neues Passwort.',
    'Te enviaremos un enlace para crear una contraseña nueva.'
  ],
  resetSubmit: ['Bağlantıyı gönder', 'Send link', 'Link senden', 'Enviar enlace'],
  resetSent: [
    'Bu adrese kayıtlı bir hesap varsa bağlantıyı gönderdik. Gelen kutuna ve spam klasörüne bak.',
    'If an account exists for this address, the link is on its way. Check your inbox and spam folder.',
    'Falls ein Konto zu dieser Adresse existiert, ist der Link unterwegs. Prüfe Posteingang und Spam.',
    'Si existe una cuenta con esta dirección, hemos enviado el enlace. Revisa la bandeja y el spam.'
  ],
  name: ['Ad', 'Name', 'Name', 'Nombre'],
  email: ['E-posta', 'Email', 'E-Mail', 'Correo electrónico'],
  password: ['Şifre', 'Password', 'Passwort', 'Contraseña'],
  newPassword: ['Yeni şifre', 'New password', 'Neues Passwort', 'Contraseña nueva'],
  pwHint: ['En az 8 karakter', 'At least 8 characters', 'Mindestens 8 Zeichen', 'Al menos 8 caracteres'],
  show: ['Şifreyi göster', 'Show password', 'Passwort anzeigen', 'Mostrar contraseña'],
  hide: ['Şifreyi gizle', 'Hide password', 'Passwort verbergen', 'Ocultar contraseña'],
  forgot: ['Şifremi unuttum', 'Forgot password?', 'Passwort vergessen?', '¿Olvidaste tu contraseña?'],
  back: ['Girişe dön', 'Back to sign in', 'Zurück zur Anmeldung', 'Volver a iniciar sesión'],
  or: ['veya', 'or', 'oder', 'o'],
  google: ['Google ile devam et', 'Continue with Google', 'Weiter mit Google', 'Continuar con Google'],
  apple: ['Apple ile devam et', 'Continue with Apple', 'Weiter mit Apple', 'Continuar con Apple'],
  accept: [
    'Kullanım koşullarını ve gizlilik metnini okudum, kabul ediyorum.',
    'I have read and accept the terms and the privacy policy.',
    'Ich habe Nutzungsbedingungen und Datenschutz gelesen und akzeptiere sie.',
    'He leído y acepto las condiciones y la política de privacidad.'
  ],
  claim: [
    'Yeni hesap açarsam bu cihazdaki misafir kayıtlarını ona taşı ({who}).',
    'If I create an account, move the guest records on this device to it ({who}).',
    'Wenn ich ein Konto erstelle, die Gastdaten dieses Geräts übernehmen ({who}).',
    'Si creo una cuenta, pasar a ella los datos de invitado de este dispositivo ({who}).'
  ],
  privacy: ['Gizlilik ve KVKK', 'Privacy', 'Datenschutz', 'Privacidad'],
  terms: ['Kullanım koşulları', 'Terms', 'Nutzungsbedingungen', 'Condiciones'],
  invite: [
    'Aile grubu davetin var. Girişten sonra Ayarlar’dan onaylayarak katılabilirsin.',
    'You have a family group invite. After signing in, confirm it in Settings.',
    'Du hast eine Einladung zur Familiengruppe. Bestätige sie nach dem Anmelden in den Einstellungen.',
    'Tienes una invitación a un grupo familiar. Confírmala en Ajustes después de entrar.'
  ],
  setTitle: ['Yeni şifreni belirle', 'Set a new password', 'Neues Passwort festlegen', 'Crea una contraseña nueva'],
  save: ['Şifreyi kaydet', 'Save password', 'Passwort speichern', 'Guardar contraseña'],
  skip: ['Şimdi değil', 'Not now', 'Nicht jetzt', 'Ahora no'],
  errName: ['Adını yaz.', 'Enter your name.', 'Gib deinen Namen ein.', 'Escribe tu nombre.'],
  errEmail: ['Geçerli bir e-posta adresi yaz.', 'Enter a valid email address.', 'Gib eine gültige E-Mail-Adresse ein.', 'Escribe un correo válido.'],
  errPw: ['Şifren en az 8 karakter olmalı.', 'Use at least 8 characters.', 'Mindestens 8 Zeichen verwenden.', 'Usa al menos 8 caracteres.'],
  errAccept: ['Devam etmek için onay kutusunu işaretle.', 'Tick the box to continue.', 'Setze das Häkchen, um fortzufahren.', 'Marca la casilla para continuar.'],
  errLogin: ['E-posta veya şifre hatalı.', 'Wrong email or password.', 'E-Mail oder Passwort ist falsch.', 'Correo o contraseña incorrectos.'],
  errConfirm: [
    'E-postan doğrulanmamış. Sana gönderdiğimiz bağlantıya tıkla.',
    'Your email is not confirmed. Click the link we sent you.',
    'Deine E-Mail ist noch nicht bestätigt. Klicke auf den Link in unserer Nachricht.',
    'Tu correo no está confirmado. Pulsa el enlace que te enviamos.'
  ],
  errExists: [
    'Bu e-postayla zaten bir hesap var. Giriş yap veya şifreni sıfırla.',
    'An account with this email already exists. Sign in or reset your password.',
    'Zu dieser E-Mail gibt es schon ein Konto. Melde dich an oder setze das Passwort zurück.',
    'Ya existe una cuenta con este correo. Inicia sesión o restablece la contraseña.'
  ],
  errRate: ['Çok fazla deneme yapıldı. Bir dakika bekle.', 'Too many attempts. Wait a minute.', 'Zu viele Versuche. Warte eine Minute.', 'Demasiados intentos. Espera un minuto.'],
  errProvider: [
    'Bu giriş yöntemi henüz açık değil. E-postayla girebilirsin.',
    'This sign-in method is not available yet. Use your email instead.',
    'Diese Anmeldung ist noch nicht verfügbar. Nutze deine E-Mail.',
    'Este método aún no está disponible. Usa tu correo.'
  ],
  errCaptcha: [
    'Robot doğrulaması tamamlanmadı. Tekrar dene.',
    'The verification did not finish. Try again.',
    'Die Überprüfung wurde nicht abgeschlossen. Versuche es erneut.',
    'La verificación no se completó. Inténtalo de nuevo.'
  ],
  errNet: ['Bağlantı kurulamadı. İnternetini kontrol et.', 'Could not connect. Check your internet.', 'Keine Verbindung. Prüfe dein Internet.', 'Sin conexión. Revisa tu internet.'],
  errSame: ['Yeni şifren eskisinden farklı olmalı.', 'Choose a password different from the old one.', 'Wähle ein anderes Passwort als bisher.', 'Elige una contraseña distinta a la anterior.'],
  errUnknown: ['Bir sorun oldu. Tekrar dene.', 'Something went wrong. Try again.', 'Etwas ist schiefgelaufen. Versuche es erneut.', 'Algo salió mal. Inténtalo de nuevo.']
};

export function authCopy(lang) {
  const i = Math.max(0, LANGS.indexOf(lang));
  return Object.fromEntries(Object.entries(ROWS).map(([k, v]) => [k, v[i]]));
}

/** Supabase hata metnini kullanıcının anlayacağı bir cümleye çevirir. */
export function authErrorKey(message = '') {
  const m = message.toLowerCase();
  if (m.includes('captcha')) return 'errCaptcha';
  if (m.includes('invalid login')) return 'errLogin';
  if (m.includes('not confirmed')) return 'errConfirm';
  if (m.includes('already') && m.includes('registered')) return 'errExists';
  if (m.includes('different from the old')) return 'errSame';
  if (m.includes('password should') || m.includes('weak')) return 'errPw';
  if (m.includes('rate limit') || m.includes('security purposes')) return 'errRate';
  if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return 'errProvider';
  if (m.includes('fetch') || m.includes('network')) return 'errNet';
  return 'errUnknown';
}
