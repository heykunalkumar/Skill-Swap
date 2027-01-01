import { LIMITS } from '../types';

export function normalizeSkill(raw) {
  return raw.trim().replace(/\s+/g, ' ').slice(0, LIMITS.SKILL_MAX);
}

export function skillKey(raw) {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function sanitizeSkillList(skills) {
  const seen = new Set();
  const cleaned = [];

  for (const item of skills) {
    const normalized = normalizeSkill(item);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(normalized);
    if (cleaned.length >= LIMITS.SKILLS_ARRAY_MAX) break;
  }

  return cleaned;
}

export function computeSkillMatch(me, other) {
  if (!me || me.userId === other.userId) {
    return {
      isMutual: false,
      theyTeachYouWant: [],
      youTeachTheyWant: [],
    };
  }

  const myTeachKeys = new Set(me.skillsToTeach.map(skillKey));
  const myLearnKeys = new Set(me.skillsToLearn.map(skillKey));

  const theyTeachYouWant = other.skillsToTeach.filter((skill) =>
    myLearnKeys.has(skillKey(skill))
  );
  const youTeachTheyWant = other.skillsToLearn.filter((skill) =>
    myTeachKeys.has(skillKey(skill))
  );

  return {
    isMutual: theyTeachYouWant.length > 0 && youTeachTheyWant.length > 0,
    theyTeachYouWant,
    youTeachTheyWant,
  };
}

export function formatTimestamp(ts) {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

export function getInitials(name) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
