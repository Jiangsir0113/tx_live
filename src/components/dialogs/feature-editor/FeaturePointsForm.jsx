import PropTypes from 'prop-types';
import { connect } from 'react-redux';

import { useTranslation } from 'react-i18next';

const FeaturePointsForm = () => {
  const { t } = useTranslation();
  return <div>{t('localizedShell.notImplemented')}</div>;
};

FeaturePointsForm.propTypes = {
  feature: PropTypes.object.isRequired,
  featureId: PropTypes.string.isRequired,
};

export default connect(
  // mapStateToProps
  null,
  // mapDispatchToProps
  {}
)(FeaturePointsForm);
