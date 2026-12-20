const locales = require('../locales');

// Keep the original preference keys so existing installations retain their choice.
function resolveLanguage(preferences) {
  for (const tag of preferences) {
    let locale;
    try {
      locale = new Intl.Locale(tag.replaceAll('_', '-'));
    } catch {
      continue;
    }
    const { language } = locale;
    if (language === 'zh') return locale.maximize().script === 'Hant' ? 'zh-TW' : 'zh';
    if (language === 'pt') return 'pt-BR';
    if (language === 'no' || language === 'nn') return 'nb';
    if (Object.hasOwn(locales, language)) return language;
  }
  return 'en';
}

module.exports = { resolveLanguage };
