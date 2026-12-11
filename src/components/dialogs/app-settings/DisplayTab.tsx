import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import config from 'config';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import type { ThemeType } from '@skybrush/app-theme-mui';

import UIScaleSelect from '~/components/UIScaleSelect';
import { getDisplayLanguage } from '~/features/settings/selectors';
import { updateAppSettings } from '~/features/settings/slice';
import { enabledLanguages } from '~/i18n';
import type { RootState } from '~/store/reducers';

type Props = {
  language: string;
  onLanguageChanged: (language: string) => void;
  onThemeChanged: (theme: ThemeType) => void;
  onTouchOptimizationChanged: (enabled: boolean) => void;
  optimizeUIForTouch: boolean;
  theme: ThemeType;
};

const DisplayTab = ({
  language,
  onLanguageChanged,
  onThemeChanged,
  onTouchOptimizationChanged,
  optimizeUIForTouch,
  theme,
}: Props) => {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <FormControl fullWidth variant='filled'>
        <InputLabel id='language-selector-label'>
          {t('settings.display.language')}
        </InputLabel>
        <Select
          labelId='language-selector-label'
          name='language'
          value={language}
          onChange={(event) => onLanguageChanged(event.target.value)}
        >
          {enabledLanguages.map(({ code, label }) => (
            <MenuItem key={code} value={code}>
              {label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl fullWidth variant='filled'>
        <InputLabel id='display-theme-label'>
          {t('localizedShell.theme')}
        </InputLabel>
        <Select<ThemeType>
          labelId='display-theme-label'
          name='theme'
          value={theme}
          onChange={(event) => onThemeChanged(event.target.value)}
        >
          <MenuItem value='auto'>{t('localizedShell.systemTheme')}</MenuItem>
          <MenuItem value='light'>{t('localizedShell.lightMode')}</MenuItem>
          <MenuItem value='dark'>{t('localizedShell.darkMode')}</MenuItem>
        </Select>
      </FormControl>

      {window.bridge?.isElectron && <UIScaleSelect />}

      <FormControlLabel
        label={t('settings.display.optimizeUIForTouch')}
        control={
          <Checkbox
            checked={optimizeUIForTouch}
            disabled={config.optimizeUIForTouch.force}
            name='optimizeUIForTouch'
            onChange={(_event, checked) => onTouchOptimizationChanged(checked)}
          />
        }
      />
    </Stack>
  );
};

export default connect(
  (state: RootState) => ({
    language: getDisplayLanguage(state),
    optimizeUIForTouch: state.settings.display.optimizeUIForTouch,
    theme: state.settings.display.theme,
  }),
  {
    onLanguageChanged: (language: string) =>
      updateAppSettings('display', { language }),
    onThemeChanged: (theme: ThemeType) =>
      updateAppSettings('display', { theme }),
    onTouchOptimizationChanged: (optimizeUIForTouch: boolean) =>
      updateAppSettings('display', { optimizeUIForTouch }),
  }
)(DisplayTab);
