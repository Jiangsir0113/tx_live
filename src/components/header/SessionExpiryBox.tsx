import Box from '@mui/material/Box';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';
import TimeAgo from 'react-timeago';

import type { RootState } from '~/store/reducers';

type Props = {
  expiresAt?: number;
};

const SessionExpiryBox = ({ expiresAt }: Props) => {
  const { t, i18n } = useTranslation();
  const dateFormatter = new Intl.RelativeTimeFormat(i18n.language);
  return expiresAt ? (
    <Box
      style={{ color: 'white', fontSize: '0.875rem', textAlign: 'right' }}
      sx={{ alignSelf: 'center', px: 1 }}
    >
      <div style={{ color: 'rgba(255, 255, 255, 0.54)' }}>
        <TimeAgo
          date={expiresAt}
          formatter={(_value: number, _unit: string, suffix: string) =>
            suffix === 'ago'
              ? t('localizedShell.sessionExpired')
              : t('localizedShell.sessionExpires')
          }
        />
      </div>
      <div>
        <b>
          <TimeAgo
            date={expiresAt}
            formatter={(
              value: number,
              unit: Intl.RelativeTimeFormatUnit,
              suffix: string
            ) => dateFormatter.format(suffix === 'ago' ? -value : value, unit)}
          />
        </b>
      </div>
    </Box>
  ) : null;
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    expiresAt: state.session.expiresAt,
  })
)(SessionExpiryBox);
