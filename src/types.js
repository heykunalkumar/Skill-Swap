/**
 * Validation limits synced verbatim with firebase-blueprint.json
 */
export const LIMITS = {
  NAME_MIN: 1,
  NAME_MAX: 80,
  BIO_MAX: 300,
  SKILL_MIN: 1,
  SKILL_MAX: 60,
  SKILLS_ARRAY_MAX: 15,
  MESSAGE_MAX: 300,
  CHAT_MESSAGE_MAX: 500,
  REVIEW_COMMENT_MAX: 300,
  EMAIL_MIN: 3,
  EMAIL_MAX: 160,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
};

export const STARTING_CREDITS = 2;
