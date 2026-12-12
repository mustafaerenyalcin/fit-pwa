/** Paylaşım görselleri: 1080×1920, düz zemin, uygulamanın kendi yazı tipleri. */
const DISPLAY = "'Barlow Condensed', sans-serif";
const BODY = "'Plus Jakarta Sans', sans-serif";
const INK = '#f2f4f7';
const MUTED = '#a3abb8';
const ACCENT = '#ff4d3b';
const X = 96;
const WIDTH = 888;

/** Metni genişliğe göre satırlara böler, altındaki boş satırın konumunu döndürür. */
function paragraph(ctx, text, y, lineHeight) {
  let line = '';
  for (const word of String(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > WIDTH) {
      ctx.fillText(line, X, y);
      line = word;
      y += lineHeight;
    } else line = next;
  }
  ctx.fillText(line, X, y);
  return y + lineHeight;
}

function write(ctx, text, y, { size, color = INK, weight = 600, font = BODY }) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  return paragraph(ctx, text, y, Math.round(size * (font === DISPLAY ? 1.02 : 1.35)));
}

async function canvasToBlob(draw) {
  await Promise.all([document.fonts?.load(`700 100px ${DISPLAY}`), document.fonts?.load(`600 40px ${BODY}`)]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.textBaseline = 'top';
  write(ctx, 'FIT.', 120, { size: 72, color: ACCENT, weight: 700, font: DISPLAY });
  draw(ctx);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Görsel hazırlanamadı.'))), 'image/png')
  );
}

export const workoutCard = ({ userName, workout, streak, dateText }) =>
  canvasToBlob((ctx) => {
    const exercises = Object.entries(workout.sets || {}).slice(0, 6);
    write(ctx, [userName, dateText].filter(Boolean).join(', '), 330, { size: 42, color: MUTED });
    let y = write(ctx, workout.name || 'Antrenman', 400, { size: 150, weight: 700, font: DISPLAY }) + 50;
    const minutes = Math.round((workout.durationSeconds || 0) / 60);
    const stats = [
      minutes > 0 && [`${minutes} dk`, 'süre'],
      workout.totalVolume > 0 && [`${Math.round(workout.totalVolume).toLocaleString('tr-TR')} kg`, 'toplam'],
      streak > 1 && [`${streak} gün`, 'seri']
    ].filter(Boolean);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(X, y, 120, 8);
    y += 50;
    stats.forEach(([value, label], i) => {
      const x = X + i * 300;
      ctx.fillStyle = INK;
      ctx.font = `700 92px ${DISPLAY}`;
      ctx.fillText(value, x, y);
      ctx.fillStyle = MUTED;
      ctx.font = `600 36px ${BODY}`;
      ctx.fillText(label, x, y + 100);
    });
    y += stats.length ? 220 : 0;
    for (const [name, set] of exercises) {
      ctx.fillStyle = INK;
      ctx.font = `600 40px ${BODY}`;
      let short = name;
      while (ctx.measureText(short).width > 600) short = `${short.slice(0, -2).trimEnd()}…`.replace('……', '…');
      ctx.fillText(short, X, y);
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'right';
      ctx.fillText(set.kg > 0 ? `${set.kg} kg × ${set.reps}` : `${set.reps} ${set.unit || 'tekrar'}`, X + WIDTH, y);
      ctx.textAlign = 'left';
      y += 78;
    }
  });

export const wagerCard = ({ me, friend, stake }) =>
  canvasToBlob((ctx) => {
    let y = write(ctx, me, 420, { size: 150, weight: 700, font: DISPLAY });
    y = write(ctx, 'karşısında', y + 16, { size: 56, color: MUTED });
    y = write(ctx, friend, y + 20, { size: 150, weight: 700, font: DISPLAY });
    ctx.fillStyle = ACCENT;
    ctx.fillRect(X, y + 60, 120, 8);
    y = write(ctx, stake.title, y + 120, { size: 64 });
    write(ctx, stake.rule, y + 20, { size: 44, color: MUTED, weight: 400 });
  });
