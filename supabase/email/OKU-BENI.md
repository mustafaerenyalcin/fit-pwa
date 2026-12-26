# FIT hesap e-postaları

Supabase'in hazır göndericisi yalnızca proje ekibine, saatte 2 e-posta yollar.
Diğer adreslerde kayıt "Email address not authorized" hatası verir. Bu yüzden özel SMTP gerekir.

Supabase > Authentication > Emails > SMTP Settings:

- Host: `smtp.hostinger.com`, port: `465`
- Username ve Sender email: Hostinger'daki gerçek posta kutusu (aynı adres)
- Sender name: `FIT`
- Password: yalnızca Supabase ekranına yazılır, depoya veya sohbete yazılmaz

Templates:

- Confirm signup: konu "FIT hesabını onayla", gövde `confirm-signup.html`
- Reset password: konu "FIT şifreni yenile", gövde `reset-password.html`
