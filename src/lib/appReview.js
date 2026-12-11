/**
 * Mağaza puanlama isteği (iOS SKStoreReviewController / Android In-App Review).
 * Yalnızca olumlu bir anda (antrenman tamamlandıktan sonra) ve belirli kilometre taşlarında,
 * her biri için en fazla bir kez istenir. İşletim sistemi gösterim sıklığını ayrıca sınırlar.
 */
import { Capacitor } from '@capacitor/core';

const KEY = 'fit-review-milestones-v1';
const MILESTONES = [3, 12, 40];

export async function maybeRequestReview(completedWorkoutCount) {
  try {
    if (!Capacitor?.isNativePlatform?.()) return false;
    const milestone = MILESTONES.find((m) => completedWorkoutCount === m);
    if (!milestone) return false;
    const done = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (done.includes(milestone)) return false;
    localStorage.setItem(KEY, JSON.stringify([...done, milestone]));
    const { InAppReview } = await import('@capacitor-community/in-app-review');
    // Kutlama animasyonu bitsin diye kısa bekleme
    await new Promise((r) => setTimeout(r, 1800));
    await InAppReview.requestReview();
    return true;
  } catch {
    return false;
  }
}
