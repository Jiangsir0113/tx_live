import DialogContent from '@mui/material/DialogContent';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { DraggableDialog } from '@skybrush/mui-components';

import { closeEnvironmentEditorDialog } from '~/features/show/slice';
import type { RootState } from '~/store/reducers';

import OutdoorEnvironmentEditor from './OutdoorEnvironmentEditor';

type Props = {
  editing: boolean;
  onClose: () => void;
};

/**
 * Presentation component for the dialog that shows the form that the user
 * can use to edit the environment settings of a drone show.
 */
const EnvironmentEditorDialog = ({ editing = false, onClose }: Props) => {
  const { t } = useTranslation();

  return (
    <DraggableDialog
      fullWidth
      open={editing}
      maxWidth='sm'
      title={t('environmentEditorDialog.environmentSettings')}
      onClose={onClose}
    >
      <DialogContent>
        <Typography variant='body1'>
          {t('environmentEditorDialog.outdoor')}
        </Typography>
        <OutdoorEnvironmentEditor />
      </DialogContent>
    </DraggableDialog>
  );
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    editing: state.show.environment.editing,
  }),

  // mapDispatchToProps
  {
    onClose: closeEnvironmentEditorDialog,
  }
)(EnvironmentEditorDialog);
