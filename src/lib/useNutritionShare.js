import { useEffect } from 'react';
import { getGroupMembership } from './aiQuota.js';
import { publishFamilyNutritionSnapshot } from './familyPlan.js';
import { buildNutritionBuddySnapshot, getNutritionProgram } from './nutritionPlan.js';

/** Gruba gönderilecek özet. Serbest metin istekleri (ör. sağlık bilgisi) asla paylaşılmaz. */
export function buildGroupSnapshot({ program, entries, profile, target }) {
  const snapshot = buildNutritionBuddySnapshot(program, entries, profile, target);
  if (!snapshot.shareWithBuddy) {
    return { hasProgram: false, shareWithBuddy: false, userName: profile?.name || 'Sporcu', updatedAt: snapshot.updatedAt };
  }
  return { ...snapshot, userRequest: '' };
}

/** Grup üyesiyse beslenme özetini, art arda kayıtlarda tek istek gidecek şekilde günceller. */
export function useNutritionShare({ user, entries, profile, target }) {
  const program = getNutritionProgram();
  const signature = JSON.stringify([program?.updatedAt, program?.shareWithBuddy, entries?.meal?.length, entries?.meal?.[0]?.id, profile?.name]);
  useEffect(() => {
    if (!user?.id || !getGroupMembership()) return undefined;
    const id = setTimeout(() => {
      publishFamilyNutritionSnapshot(user, buildGroupSnapshot({ program, entries, profile, target })).catch(() => {});
    }, 4000);
    return () => clearTimeout(id);
  }, [user?.id, signature]);
}
