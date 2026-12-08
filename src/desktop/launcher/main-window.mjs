/**
 * The primary Live window, independent of any other desktop window's focus.
 */
let mainWindow;

export const getMainWindow = () => mainWindow;

export const setMainWindow = (window) => {
  if (mainWindow !== window) {
    mainWindow = window;
    window.once('closed', () => {
      if (mainWindow === window) {
        mainWindow = undefined;
      }
    });
  }
  return window;
};
