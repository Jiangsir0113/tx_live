import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import PropTypes from 'prop-types';

import i18n from '~/i18n';
import AsyncGuard from '~/components/AsyncGuard';
import { selectableListOf } from '~/components/helpers/lists';

const MissionTypeListEntry = ({ name, description, onItemSelected }) => (
  <ListItemButton onClick={onItemSelected}>
    <ListItemText primary={name} secondary={description} />
  </ListItemButton>
);

MissionTypeListEntry.propTypes = {
  name: PropTypes.string,
  description: PropTypes.string,
  onItemSelected: PropTypes.func,
};

const MissionTypeSelectorPresentation = selectableListOf(
  (missionType, props) => (
    <MissionTypeListEntry key={missionType.id} {...missionType} {...props} />
  ),
  {
    dataProvider: 'items',
    displayName: 'MissionTypeSelectorPresentation',
    backgroundHint: i18n.t('localizedWorkflow.noMissionTypes'),
  }
);

const MissionTypeSelector = ({ getTypes, style, ...rest }) => {
  return (
    <AsyncGuard
      func={getTypes}
      errorMessage={i18n.t(
        'localizedWorkflow.errorWhileLoadingMissionTypesFromServer'
      )}
      loadingMessage={i18n.t('localizedWorkflow.retrievingMissionTypes')}
      style={style}
    >
      {(items) => (
        <MissionTypeSelectorPresentation
          items={items}
          style={style}
          {...rest}
        />
      )}
    </AsyncGuard>
  );
};

MissionTypeSelector.propTypes = {
  getTypes: PropTypes.func,
  onChange: PropTypes.func,
  style: PropTypes.object,
  value: PropTypes.any,
};

export default MissionTypeSelector;
