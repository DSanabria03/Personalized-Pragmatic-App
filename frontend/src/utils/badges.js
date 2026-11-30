// The icon of each badge (the ids are the ones of BADGES in backend/services/progress.py).
// Used on the therapist's child page.
const BADGE_ICONS = { first_steps: '👣', secret_seeker: '🔍', sharp_ears: '👂', every_day: '🌱' };

export function badgeIcon(id) {
  return BADGE_ICONS[id] || '⭐';
}
