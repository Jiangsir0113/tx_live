import i18next from 'i18next';

import en from '../../i18n/en.json' with { type: 'json' };
import zhHans from '../../i18n/zh-Hans.json' with { type: 'json' };

const desktopI18n = i18next.createInstance();
void desktopI18n.init({
  fallbackLng: 'en',
  initAsync: false,
  interpolation: { escapeValue: false },
  lng: 'zh-Hans',
  resources: {
    en: { translation: en },
    'zh-Hans': { translation: zhHans },
  },
});

export default desktopI18n;
