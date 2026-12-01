// Display filters never rewrite the stored portfolio, identifiers, links or media paths.
const emojiCluster = /(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{1,2}|(?:\p{Extended_Pictographic}|\p{Emoji_Presentation})(?:[\uFE0E\uFE0F]|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:[\uFE0E\uFE0F]|\p{Emoji_Modifier})*)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?)/gu;
const emojiPresentation = /[\uFE0F\u20E3\u200D]|\p{Emoji_Presentation}|\p{Emoji_Modifier}/u;

export function publicText(value) {
  return value.replace(emojiCluster, cluster => emojiPresentation.test(cluster) ? '' : cluster);
}

const displayKeys = new Set([
  'zh', 'en', 'name', 'brand', 'title', 'label', 'buttonLabel', 'text', 'tech',
  'headline', 'role', 'intro', 'availability', 'tagline', 'summary', 'problem',
  'solution', 'outcome', 'status', 'evidence', 'caption', 'alt', 'wechat'
]);

export function publicPortfolio(value, key = '') {
  if (typeof value === 'string') return displayKeys.has(key) ? publicText(value) : value;
  if (Array.isArray(value)) return value.map(item => publicPortfolio(item, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([field, item]) => [field, publicPortfolio(item, field)]));
  }
  return value;
}
