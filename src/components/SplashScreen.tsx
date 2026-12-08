import config from 'config';

import { CoverPagePresentation as CoverPage } from 'react-cover-page';

import 'react-cover-page/themes/default.css';

type Props = {
  loading?: boolean;
  visible?: boolean;
};

const SplashScreen = ({ loading, visible }: Props) => {
  let iconWidth = 96;
  let iconHeight = 96;
  let srcSet = '';

  if (config.branding.splashIcon.width) {
    iconWidth = config.branding.splashIcon.width;
  }
  if (config.branding.splashIcon.height) {
    iconHeight = config.branding.splashIcon.height;
  }

  if (config.branding.splashIcon.srcSet.twoX) {
    srcSet = config.branding.splashIcon.srcSet.twoX + ' 2x';
  }

  return (
    <CoverPage
      loading={loading}
      icon={
        <img
          src={config.branding.splashIcon.srcSet.default}
          srcSet={srcSet}
          alt=''
          width={iconWidth}
          height={iconHeight}
        />
      }
      title={config.branding.splashTitle}
      visible={visible}
    />
  );
};

export default SplashScreen;
