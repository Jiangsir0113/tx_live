import { layer, source } from '@collmot/ol-react';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import Input from '@mui/material/Input';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import PropTypes from 'prop-types';
import React from 'react';
import { Trans } from 'react-i18next';

import { showNotification } from '~/features/snackbar/actions';
import i18n from '~/i18n';
import { TileServerType, TileServerTypes } from '~/model/layers';

// === Settings for this particular layer type ===

export class TileServerLayerSettings extends React.Component {
  static propTypes = {
    layer: PropTypes.object.isRequired,

    changeTileServerType: PropTypes.func,
    setLayerParameters: PropTypes.func,
  };

  constructor(props) {
    super(props);

    const { layers, url } = props.layer.parameters;
    this.state = {
      layers: layers || '',
      url: url || '',
    };
  }

  render() {
    const t = i18n.t.bind(i18n);
    const serverTypeMenuItems = TileServerTypes.map((type) => (
      <MenuItem key={type} value={type}>
        {type.toUpperCase()}
      </MenuItem>
    ));
    const { changeTileServerType, layer } = this.props;
    const { url, layers } = this.state;
    const { parameters } = layer;

    return (
      <div>
        <FormControl fullWidth variant='filled'>
          <InputLabel htmlFor='tile-server-type'>
            {t('localizedShell.tileServerType')}
          </InputLabel>
          <Select
            value={parameters.type}
            input={<Input id='tile-server-type' />}
            onChange={changeTileServerType}
          >
            {serverTypeMenuItems}
          </Select>
        </FormControl>

        <TextField
          fullWidth
          label={t('localizedShell.tileServerURL')}
          variant='filled'
          margin='normal'
          value={url}
          onChange={this._onUrlChanged}
        />

        {parameters.type === TileServerType.XYZ ? (
          <div>
            <small>
              <Trans
                i18nKey='localizedShell.tileServerURLInfo'
                values={{
                  x: '{x}',
                  y: '{y}',
                  negativeY: '{-y}',
                  z: '{z}',
                  servers: '{a-c}',
                }}
                components={{ code: <code /> }}
              />
            </small>
          </div>
        ) : (
          <TextField
            fullWidth
            label={t('localizedShell.layers')}
            margin='normal'
            placeholder={t('localizedShell.tileServerLayersPlaceholder')}
            value={layers}
            variant='filled'
            onChange={this._onLayersChanged}
          />
        )}

        <div style={{ textAlign: 'center', paddingTop: '1em' }}>
          <Button onClick={this._handleClick}>
            {t('localizedShell.saveSettings')}
          </Button>
        </div>
      </div>
    );
  }

  _onLayersChanged = (event) => {
    this.setState({ layers: event.target.value });
  };

  _onUrlChanged = (event) => {
    this.setState({ url: event.target.value });
  };

  _handleClick = () => {
    const { layers, url } = this.state;
    this.props.setLayerParameters({ layers, url });
    showNotification(i18n.t('localizedShell.layerSettingsSaved'));
  };
}

// === The actual layer to be rendered ===

export class TileServerLayer extends React.Component {
  static propTypes = {
    layer: PropTypes.object,
    zIndex: PropTypes.number,
  };

  render() {
    const mapSource = this._sourceFromParameters(this.props.layer.parameters);
    return (
      <div>
        <layer.Tile zIndex={this.props.zIndex}>{mapSource}</layer.Tile>
      </div>
    );
  }

  _sourceFromParameters(parameters) {
    const { type, url, layers } = parameters;
    switch (type) {
      case TileServerType.WMS:
        return (
          <source.TileWMS
            url={url}
            params={{
              LAYERS: layers,
              TILED: true,
            }}
          />
        );

      case TileServerType.XYZ:
        return <source.XYZ url={url} />;

      case TileServerType.TILE_CACHE: {
        const urlRoot =
          url && url.length > 0 && url.charAt(url.length - 1) === '/'
            ? url
            : url + '/';
        const tmsUrl = urlRoot + '1.0.0/' + layers + '/{z}/{x}/{-y}.png';
        return <source.XYZ url={tmsUrl} />;
      }

      default:
        return [];
    }
  }
}
