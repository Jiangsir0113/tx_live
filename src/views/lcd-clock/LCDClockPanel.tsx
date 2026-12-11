import Box from '@mui/material/Box';
import clsx from 'clsx';
import { connect } from 'react-redux';

import { makeStyles } from '@skybrush/app-theme-mui';

import type { RootState } from '~/store/reducers';

import LCDClockDisplay from './LCDClockDisplay';

const useStyles = makeStyles(() => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
  },
}));

type Props = {
  ids: string[];
};

/**
 * Panel that shows the status of a clock in the style of a classic
 * 7-segment LCD display.
 */
const LCDClockPanel = ({ ids }: Props) => {
  const classes = useStyles();

  return (
    <Box className={clsx(classes.root)}>
      {ids.map((id) => (
        <LCDClockDisplay key={id} id={id} flex={1} />
      ))}
    </Box>
  );
};

export default connect((state: RootState) => ({
  ids: state.lcdClock.order,
}))(LCDClockPanel);
