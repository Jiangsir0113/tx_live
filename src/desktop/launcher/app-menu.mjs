import { app, dialog, Menu, shell } from 'electron';
import { is } from 'electron-util';
import { aboutMenuItem, appMenu } from 'electron-util/main';

import { showAppSettingsDialog } from './dispatcher.mjs';
import desktopI18n from './localization.mjs';

const createAppMenu = () => {
  const t = desktopI18n.getFixedT(null, null, 'localizedShell.nativeMenu');
  const helpSubmenu = [];

  const preferencesItem = {
    label: t('preferences'),
    accelerator: 'Command+,',
    click: () => showAppSettingsDialog(),
  };

  if (!is.macos) {
    helpSubmenu.push(
      is.windows
        ? {
            label: t('aboutApp', { name: app.name }),
            click() {
              void dialog.showMessageBox({
                title: t('aboutApp', { name: app.name }),
                message: t('version', { version: app.getVersion() }),
                buttons: [desktopI18n.t('general.action.confirm')],
              });
            },
          }
        : aboutMenuItem({
            title: t('about'),
          })
    );
  }

  const template = [
    is.macos
      ? appMenu([preferencesItem])
      : {
          label: t('file'),
          submenu: [
            preferencesItem,
            { type: 'separator' },
            { role: 'quit', label: t('quit') },
          ],
        },
    { role: 'editMenu', label: t('edit') },
    { role: 'windowMenu', label: t('window') },
    ...(helpSubmenu.length > 0
      ? [{ role: 'help', label: t('help'), submenu: helpSubmenu }]
      : []),
  ];

  if (!app.isPackaged) {
    template.push({
      label: t('debug'),
      submenu: [
        { role: 'reload', label: t('reload') },
        { role: 'forcereload', label: t('forceReload') },
        { role: 'toggledevtools', label: t('toggleDeveloperTools') },
        { type: 'separator' },
        {
          label: t('showAppData'),
          async click() {
            await shell.openPath(app.getPath('userData'));
          },
        },
        {
          label: t('deleteAppData'),
          async click() {
            await shell.trashItem(app.getPath('userData'));
            app.relaunch();
            app.quit();
          },
        },
      ],
    });
  }

  return Menu.buildFromTemplate(template);
};

export default createAppMenu;
