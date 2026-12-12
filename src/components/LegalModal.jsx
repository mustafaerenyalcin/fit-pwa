import React from 'react';
import { Modal } from './ui.jsx';

const PRIVACY = [
  [
    'Hangi verileri işliyoruz?',
    [
      'Hesap: e-posta adresin, adın ve Google ya da Apple ile girdiysen o hesabın kimlik bilgisi. Hesapsız kullanırsan bunların hiçbiri alınmaz.',
      'Profil: boy, kilo, yaş, cinsiyet, hedef, ekipman ve yazdıysan sakatlık bilgisi.',
      'Kayıtlar: antrenman, öğün, su, uyku, ölçüm ve check-in.',
      'Gelişim fotoğrafların yalnızca telefonunda durur, hiçbir sunucuya gönderilmez.'
    ]
  ],
  [
    'Kimlerle paylaşılıyor?',
    [
      'Cloudflare Turnstile: kayıt, giriş ve misafir AI kullanımında robotları ayırmak için çalışır; IP adresini ve tarayıcı bilgilerini işler.',
      'Supabase: hesap açtıysan kayıtların burada saklanır ve cihazların arasında eşitlenir. Her hesap yalnızca kendi verisini okuyabilir.',
      'Yapay zekâ sağlayıcıları (DeepSeek, Gemini): yalnızca sen izin verdikten sonra, AI özelliğini kullandığında. Sorun, ilgili profil bilgin, son kayıtlarının özeti ve seçtiğin fotoğraf gönderilir.',
      'Open Food Facts: barkod numarası veya aradığın besinin adı.',
      'Aile grubundaki kişiler: adın ve paylaşımı açtıysan günlük beslenme özetin.',
      'Reklam veya izleme şirketleriyle paylaşım yapılmaz, veri satılmaz.'
    ]
  ],
  [
    'Haklarını nasıl kullanırsın? (KVKK)',
    [
      'Ayarlar, Hesap ve veriler bölümünden tüm kayıtlarını indirebilirsin.',
      'Aynı yerden hesabını ve verilerini kalıcı olarak silebilirsin.',
      'AI veri iznini istediğin an geri alabilirsin.'
    ]
  ]
];

const TERMS = [
  ['FIT ne yapar?', ['Antrenman, beslenme ve alışkanlık takibi ile yapay zekâ destekli öneriler sunar. Beta döneminde ücretsizdir.']],
  [
    'Sağlık uyarısı',
    [
      'FIT tıbbi cihaz değildir. Planlar, hesaplar ve AI yanıtları yalnızca bilgi verir, yanlış olabilir.',
      'Bir hastalığın, sakatlığın veya gebeliğin varsa başlamadan önce doktoruna danış.',
      'Antrenmanda baş dönmesi, göğüs ağrısı ya da keskin ağrı hissedersen hemen dur.'
    ]
  ],
  [
    'Hesabın',
    [
      'Şifreni korumak senin sorumluluğunda. Aile grubunda herkes kendi hesabıyla katılır, en fazla 4 kişi olur.',
      'AI özelliklerinde herkes için günlük kullanım sınırı vardır.',
      'Hesabını istediğin an Ayarlar’dan silebilirsin.'
    ]
  ]
];

export default function LegalModal({ type = 'privacy', onClose }) {
  const isPrivacy = type === 'privacy';
  return (
    <Modal title={isPrivacy ? 'Gizlilik ve KVKK' : 'Kullanım koşulları'} subtitle="Son güncelleme: Aralık 2026" onClose={onClose}>
      {(isPrivacy ? PRIVACY : TERMS).map(([title, items]) => (
        <section key={title}>
          <h4 className="dz-h4">{title}</h4>
          <ul className="dz-bullets">
            {items.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      ))}
    </Modal>
  );
}
