/**
 * @file Theme setup for Material-UI.
 */

import { blue, blueGrey, lightBlue, orange } from '@mui/material/colors';
import { zhCN } from '@mui/material/locale';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import { createElement, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import type { ThemeType } from '@skybrush/app-theme-mui';
import {
  createThemeProvider,
  isThemeDark,
  useConditionalCSS,
} from '@skybrush/app-theme-mui';

import type { RootState } from './store/reducers';

import darkModeExtraCSS from '!!raw-loader!~/../assets/css/dark-mode.css';

/**
 * Specialized Material-UI theme provider that is aware about the user's
 * preference about whether to use a dark or a light theme.
 */
const DarkModeAwareThemeProvider = createThemeProvider({
  primaryColor: (dark) => (dark ? orange : blue),
  secondaryColor: (dark) => (dark ? lightBlue : blueGrey),
});

const LocalizedTheme = ({ children }: { children: ReactNode }) => {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const isSimplifiedChinese = i18n.resolvedLanguage === 'zh-Hans';
  const localizedTheme = useMemo(
    () => (isSimplifiedChinese ? createTheme(theme, zhCN) : theme),
    [isSimplifiedChinese, theme]
  );

  return createElement(ThemeProvider, { theme: localizedTheme }, children);
};

const AppThemeProvider = ({
  children,
  type,
}: {
  children: ReactNode;
  type: ThemeType;
}) =>
  createElement(DarkModeAwareThemeProvider, {
    type,
    children: createElement(LocalizedTheme, { children }),
  });

/**
 * Specialized theme provider that dynamically loads a CSS file to update the
 * theme of the workbench to fit dark mode.
 */
export const DarkModeExtraCSSProvider = () => {
  const isDark = isThemeDark(useTheme());
  useConditionalCSS(darkModeExtraCSS as string, isDark);
  return null;
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    type: state.settings.display.theme,
  })
)(AppThemeProvider);
