/**
 * @file Manager component that is responsible for connecting to the
 * Skybrush server.
 */

import config from 'config';

import isNil from 'lodash-es/isNil';
import pTimeout from 'p-timeout';
import PropTypes from 'prop-types';
import React, { useEffect } from 'react';
import { connect } from 'react-redux';
import { parse } from 'shell-quote';

import ReactSocket from '@collmot/react-socket';

import handleError from '~/error-handling';
import { clearBeaconList } from '~/features/beacons/slice';
import { clearClockList } from '~/features/clocks/slice';
import { clearConnectionList } from '~/features/connections/slice';
import { clearDockList } from '~/features/docks/slice';
import {
  getLocalServerSearchPath,
  shouldManageLocalServer,
} from '~/features/local-server/selectors';
import { addLogItem } from '~/features/log/slice';
import { resetRTKStatistics } from '~/features/rtk/slice';
import {
  calculateAndStoreClockSkew,
  disconnectFromServer,
} from '~/features/servers/actions';
import { subscribeToServerEvents } from '~/features/servers/subscriptions';
import {
  getClockSkewInMilliseconds,
  getServerConnectionRequestKey,
  getServerPort,
  getServerProtocolWithDefaultWS,
  getServerUrl,
  isClockSkewSignificant,
  isTimeSyncWarningDialogVisible,
} from '~/features/servers/selectors';
import {
  addServerFeatures,
  clearServerFeatures,
  clearServerLicense,
  clearServerPortMapping,
  clearTimeSyncStatistics,
  openTimeSyncWarningDialog,
  setCurrentServerConnectionState,
  setServerLicense,
  setServerPortMapping,
  setServerVersion,
} from '~/features/servers/slice';
import { Protocol } from '~/features/servers/types';
import {
  clearStartTimeAndMethod,
  setShowControlSchedule,
  synchronizeShowSettings,
} from '~/features/show/slice';
import { showError, showNotification } from '~/features/snackbar/actions';
import { MessageSemantics } from '~/features/snackbar/types';
import { clearTasks } from '~/features/tasks/slice';
import { clearWeatherData } from '~/features/weather/slice';
import { ConnectionLostError } from '~/flockwave/messages';
import i18n from '~/i18n';
import messageHub from '~/message-hub';
import {
  handleBeaconInformationMessage,
  handleBeaconPropertiesMessage,
} from '~/model/beacons';
import { handleClockInformationMessage } from '~/model/clocks';
import { handleConnectionInformationMessage } from '~/model/connections';
import { handleDockInformationMessage } from '~/model/docks';
import { ConnectionState } from '~/model/enums';
import { logLevelForLogLevelName } from '~/utils/logging';

const formatClockSkew = (number) => {
  if (isNil(number)) {
    return 'an unknown amount';
  }

  if (Math.abs(number) < 1000) {
    return `${number.toFixed(0)}ms`;
  }

  if (Math.abs(number) <= 30000) {
    return `${(number / 1000).toFixed(1)}s`;
  }

  return 'more than 30s';
};

/**
 * Keeps the presentation subscribed to the main process while a managed local
 * connection is selected. The process itself outlives this subscription.
 */
const LocalServerExecutor = ({
  args,
  isSecure,
  onError,
  onLogMessage,
  onStatus,
  port,
  protocol,
  requestKey,
  searchPaths,
}) => {
  useEffect(() => {
    let attached = true;
    let unsubscribe;
    let wasRunning = false;

    const status = (snapshot) => {
      if (attached) {
        if (snapshot.state === 'failed' && wasRunning) {
          onError(snapshot.error, true);
        }
        wasRunning = snapshot.state === 'running';
        onStatus(requestKey, snapshot);
      }
    };

    Promise.resolve()
      .then(() => {
        if (!attached) {
          return undefined;
        }
        return window.bridge.localServer.ensureRunning({
          args: parse(args ?? ''),
          isSecure,
          port,
          protocol,
          searchPaths,
          callbacks: {
            status,
            log: onLogMessage,
          },
        });
      })
      .then(
        (dispose) => {
          if (!dispose) {
            return;
          }
          if (attached) {
            unsubscribe = dispose;
          } else {
            dispose();
          }
        },
        (error) => {
          if (attached) {
            onError(error.message || String(error), false);
          }
        }
      );

    return () => {
      attached = false;
      unsubscribe?.();
    };
  }, [
    args,
    isSecure,
    onError,
    onLogMessage,
    onStatus,
    port,
    protocol,
    requestKey,
    searchPaths,
  ]);

  return null;
};

LocalServerExecutor.propTypes = {
  args: PropTypes.string,
  isSecure: PropTypes.bool,
  onError: PropTypes.func.isRequired,
  onLogMessage: PropTypes.func.isRequired,
  onStatus: PropTypes.func.isRequired,
  port: PropTypes.number,
  protocol: PropTypes.oneOf(Object.values(Protocol)),
  requestKey: PropTypes.string.isRequired,
  searchPaths: PropTypes.arrayOf(PropTypes.string).isRequired,
};

/**
 * WebSocket and TCP based connection components that handle the communication
 * with the server over their respective channels.
 */

const connectionPropTypes = {
  bindSocketToHub: PropTypes.func,
  connectTimeout: PropTypes.number,
  onConnected: PropTypes.func,
  onConnecting: PropTypes.func,
  onConnectionError: PropTypes.func,
  onConnectionTimeout: PropTypes.func,
  onDisconnected: PropTypes.func,
  onMessage: PropTypes.func,
  pingInterval: PropTypes.number,
  pingTimeout: PropTypes.number,
  url: PropTypes.string,
};

const defaultConnectionProps = {
  connectTimeout: 5000,
  pingInterval: 5000,
  pingTimeout: 5000,
};

class WebSocketConnection extends React.Component {
  static propTypes = connectionPropTypes;
  static defaultProps = defaultConnectionProps;

  render() {
    const {
      bindSocketToHub,
      connectTimeout,
      onConnected,
      onConnecting,
      onConnectionError,
      onConnectionTimeout,
      onDisconnected,
      onMessage,
      pingInterval,
      pingTimeout,
      url,
    } = this.props;
    return (
      <>
        <ReactSocket.Socket
          ref={bindSocketToHub}
          name='serverSocket'
          url={url}
          options={{
            connectTimeout,
            pingInterval,
            pingTimeout,
            transports: ['websocket'],
          }}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='connect'
          callback={() => onConnected({ url })}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='connect_error'
          callback={() => onConnectionError({ url, willReconnect: true })}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='connect_timeout'
          callback={() => onConnectionTimeout({ url, willReconnect: true })}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='disconnect'
          callback={(reason) => {
            const willReconnect =
              reason === 'ping timeout' || reason === 'transport close';
            onDisconnected({ url, reason, willReconnect });
          }}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='fw'
          callback={onMessage}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='reconnecting'
          callback={() => onConnecting({ url })}
        />
        <ReactSocket.Listener
          socket='serverSocket'
          event='reconnect_attempt'
          callback={() => onConnecting({ url })}
        />
      </>
    );
  }
}

class TCPSocketConnection extends React.Component {
  static propTypes = connectionPropTypes;
  static defaultProps = defaultConnectionProps;
  #heartbeatIntervalId = undefined;
  #socket;

  componentDidMount() {
    const {
      bindSocketToHub,
      connectTimeout,
      onConnected,
      onConnecting,
      onConnectionError,
      onConnectionTimeout,
      onDisconnected,
      onMessage,
      pingInterval,
      pingTimeout,
      url,
    } = this.props;

    this.#socket = window.bridge.createTCPSocket(
      this.props.url.match('.*://(?<address>.*):(?<port>.*)').groups,
      {
        connectTimeout,
        reconnecting: true,
        url,
      },
      {
        onConnected,
        onConnecting,
        onConnectionError,
        onConnectionTimeout,
        onDisconnected,
        onMessage,
      }
    );

    // Wrap socket in an extra object to conform with `@collmot/react-socket`
    bindSocketToHub({ socket: this.#socket });

    const heartbeat = async () => {
      let success = true;

      try {
        await pTimeout(messageHub.sendMessage('SYS-PING'), {
          milliseconds: pingTimeout,
        });
      } catch {
        success = false;
      }

      if (this.#socket) {
        this.#socket.notifyPing(success);
      }
    };

    heartbeat();
    this.#heartbeatIntervalId = setInterval(heartbeat, pingInterval);
  }

  componentWillUnmount() {
    if (this.#socket) {
      this.#socket.end();
    }

    if (this.#heartbeatIntervalId) {
      clearInterval(this.#heartbeatIntervalId);
    }
  }

  // The `render` method must be defined (as per v18 docs), even if it's useless
  render() {
    return null;
  }
}

/**
 * Presentation component that contains a Socket.io socket and handles
 * its events.
 *
 * It may also contain a LocalServerExecutor that launches a local server
 * instance when mounted.
 */
class ServerConnectionManagerPresentation extends React.Component {
  static propTypes = {
    active: PropTypes.bool,
    cliArguments: PropTypes.string,
    needsLocalServer: PropTypes.bool,
    localServerSearchPaths: PropTypes.arrayOf(PropTypes.string).isRequired,
    port: PropTypes.number,
    protocol: PropTypes.oneOf(Object.values(Protocol)),
    onConnected: PropTypes.func,
    onConnecting: PropTypes.func,
    onConnectionError: PropTypes.func,
    onConnectionTimeout: PropTypes.func,
    onDisconnected: PropTypes.func,
    onLocalServerError: PropTypes.func,
    onLogMessageReceivedFromLocalServer: PropTypes.func,
    onMessage: PropTypes.func,
    requestKey: PropTypes.string,
    url: PropTypes.string,
  };

  state = { localEndpoint: null };

  _onLocalServerStatus = (requestKey, status) => {
    const previous = this.state.localEndpoint;
    if (
      previous?.requestKey === requestKey &&
      previous.status.state === 'running' &&
      status.state !== 'running'
    ) {
      this.props.onDisconnected?.({
        url: this.props.url,
        reason: 'managed server stopped',
        willReconnect: true,
      });
    }
    if (status.state === 'starting') {
      this.props.onConnecting?.();
    }
    this.setState({ localEndpoint: { requestKey, status } });
  };

  _bindSocketToHub = (socket) => {
    const wrappedSocket = socket ? socket.socket : null;
    messageHub.emitter = wrappedSocket
      ? wrappedSocket.emit.bind(wrappedSocket)
      : undefined;

    if (this.props.onConnecting && socket) {
      this.props.onConnecting(this.props.url);
    }
  };

  componentDidUpdate(previousProps) {
    const { active, needsLocalServer, onDisconnected } = this.props;
    if (previousProps.active && !active && onDisconnected) {
      onDisconnected({
        url: previousProps.url,
        reason: 'io client disconnect',
      });
    }
    if ((!active || !needsLocalServer) && this.state.localEndpoint) {
      this.setState({ localEndpoint: null });
    }
  }

  render() {
    const {
      active,
      cliArguments,
      localServerSearchPaths,
      needsLocalServer,
      port,
      protocol,
      onConnected,
      onConnecting,
      onConnectionError,
      onConnectionTimeout,
      onDisconnected,
      onLocalServerError,
      onLogMessageReceivedFromLocalServer,
      onMessage,
      requestKey,
      url,
    } = this.props;

    // The 'key' property of the wrapping <div> is set to the URL as well;
    // this is to force the socket component and the event objects to unmount
    // themselves and then remount when the URL changes -- otherwise the
    // underlying Socket.io connection would not be reconstructed to point
    // to the new URL.
    //
    // Putting the key on the <ReactSocket.Socket> tag is not enough because
    // we also need the events to remount themselves.

    const Connection = {
      [Protocol.TCP]: TCPSocketConnection,
      [Protocol.WS]: WebSocketConnection,
    }[protocol];

    const { localEndpoint } = this.state;
    const managedStatus =
      localEndpoint && localEndpoint.requestKey === requestKey
        ? localEndpoint.status
        : null;
    let socketUrl = url;
    if (needsLocalServer) {
      socketUrl =
        managedStatus?.state === 'running'
          ? protocol === Protocol.TCP
            ? 'tcp://' + managedStatus.host + ':' + managedStatus.tcpPort
            : managedStatus.httpUrl
          : null;
    }

    const isCurrentManagedEndpoint = () => {
      const endpoint = this.state.localEndpoint;
      return (
        this.props.active &&
        this.props.url === url &&
        endpoint &&
        endpoint.requestKey === requestKey &&
        endpoint.status.state === 'running' &&
        endpoint.status.pid === managedStatus?.pid
      );
    };

    // Report transport errors against the selected connection even if a
    // managed server supplied a different actual host or port.
    const forSelectedConnection = (handler) =>
      handler &&
      ((event) => {
        if (!needsLocalServer || isCurrentManagedEndpoint()) {
          handler({ ...event, url });
        }
      });

    const onSocketConnected = ({ url: connectedUrl }) => {
      if (
        this.props.active &&
        this.props.requestKey === requestKey &&
        connectedUrl === socketUrl &&
        (!needsLocalServer || isCurrentManagedEndpoint())
      ) {
        const managedInstance = managedStatus?.pid
          ? { pid: managedStatus.pid, profile: managedStatus.profile }
          : undefined;
        onConnected({ url: connectedUrl, requestKey, managedInstance });
      }
    };

    return url && active ? (
      <div key={requestKey}>
        {needsLocalServer && (
          <LocalServerExecutor
            args={cliArguments}
            isSecure={protocol === Protocol.WS && url.startsWith('https://')}
            port={port}
            protocol={protocol}
            requestKey={requestKey}
            searchPaths={localServerSearchPaths}
            onError={onLocalServerError}
            onLogMessage={onLogMessageReceivedFromLocalServer}
            onStatus={this._onLocalServerStatus}
          />
        )}
        {socketUrl && (
          <Connection
            key={JSON.stringify([socketUrl, managedStatus?.pid])}
            bindSocketToHub={this._bindSocketToHub}
            url={socketUrl}
            onConnected={onSocketConnected}
            onConnecting={onConnecting}
            onConnectionError={forSelectedConnection(onConnectionError)}
            onConnectionTimeout={forSelectedConnection(onConnectionTimeout)}
            onDisconnected={forSelectedConnection(onDisconnected)}
            onMessage={onMessage}
          />
        )}
      </div>
    ) : (
      <div />
    );
  }
}

/**
 * Thunk action that executes all the tasks that should be executed after
 * establishing a new connection to a server.
 *
 * TODO(ntamas): this should eventually be refactored such that we only
 * dispatch an event, and the slices in ~/features/.../slice can subscribe
 * to this event if they want to update themselves when the server connects
 */
async function executeTasksAfterConnection(dispatch, getState) {
  let response;

  // Clear the collective RTH schedule if it exists. We can not be sure
  // it is synchronized with the state of server we connected to.
  dispatch(setShowControlSchedule(undefined));

  try {
    const {
      body: { version },
    } = await messageHub.sendMessage('SYS-VER');
    dispatch(setServerVersion(version));

    // Subscribe to server-side events before retrieving any state from the
    // server so we do not miss changes that happen in the meanwhile
    await dispatch(subscribeToServerEvents());

    // Send a CONN-LIST message to the server to get an up-to-date
    // list of connections
    response = await messageHub.sendMessage('CONN-LIST');
    const connectionIds = response.body.ids || [];

    // For each connection ID that we have received, get its status
    // via a CONN-INF message
    response = await messageHub.sendMessage({
      type: 'CONN-INF',
      ids: connectionIds,
    });
    handleConnectionInformationMessage(response.body, dispatch);

    // Send a CLK-LIST message to the server to get an up-to-date
    // list of clocks
    response = await messageHub.sendMessage('CLK-LIST');
    const clockIds = response.body.ids || [];

    // For each clock ID that we have received, get its status
    // via a CLK-INF message
    response = await messageHub.sendMessage({ type: 'CLK-INF', ids: clockIds });
    handleClockInformationMessage(response.body, dispatch);

    // Send an OBJ-LIST message to the server to get an up-to-date
    // list of docking stations
    response = await messageHub.sendMessage({
      type: 'OBJ-LIST',
      filter: ['dock'],
    });
    const dockIds = response.body.ids || [];

    // For each dock ID that we have received, get its status
    // via a DOCK-INF message
    if (dockIds.length > 0) {
      response = await messageHub.sendMessage({
        type: 'DOCK-INF',
        ids: dockIds,
      });
      handleDockInformationMessage(response.body, dispatch);
    }

    // Send an OBJ-LIST message to the server to get an up-to-date
    // list of beacons
    response = await messageHub.sendMessage({
      type: 'OBJ-LIST',
      filter: ['beacon'],
    });
    const beaconIds = response.body.ids || [];

    // For each beacon ID that we have received, get its status
    // via a BCN-INF message and its basic properties via a BCN-PROPS
    // message
    if (beaconIds.length > 0) {
      response = await messageHub.sendMessage({
        type: 'BCN-INF',
        ids: beaconIds,
      });
      handleBeaconInformationMessage(response.body, dispatch);

      response = await messageHub.sendMessage({
        type: 'BCN-PROPS',
        ids: beaconIds,
      });
      handleBeaconPropertiesMessage(response.body, dispatch);
    }

    // Check whether the server supports the following optional features
    const OPTIONAL_FEATURES = [
      'virtual_uavs',
      'map_cache',
      'studio',
      'show_pro',
    ];
    dispatch(
      addServerFeatures(
        await Promise.all(
          OPTIONAL_FEATURES.map(async (name) => ({
            name,
            data: await messageHub.query.isExtensionLoaded(name),
          }))
        )
      )
    );

    // Retrieve the mapping of services to ports on the server -- used by the
    // offline maps feature when it needs to connect back to the server via
    // HTTP even if the primary connection protocol is different
    try {
      const portMapping = await messageHub.query.getServerPortMapping();
      dispatch(setServerPortMapping(portMapping ?? {}));
    } catch {
      /* Not supported, server is too old */
    }

    // Set the license received in the response from the server.
    dispatch(setServerLicense(await messageHub.query.getLicenseInformation()));

    // Check if the server supports drone show execution, and if so,
    // synchronize the show settings
    const supportsDroneShows = await messageHub.query.isExtensionLoaded('show');
    if (supportsDroneShows) {
      // Synchronize the start time, the start method and the mapping of the
      // show _from_ the server _to_ the local client.
      dispatch(synchronizeShowSettings('fromServer'));
    }

    // Update device tree subscriptions
    // TODO(ntamas): this is not nice, we are reaching into the internals of
    // the messageHub here, probably indicating that the device tree
    // subscriptions do not even belong there?
    messageHub._deviceTreeSubscriptionManager.requestSubscriptionUpdates();

    // Get the server time to have a quick estimate of the clock skew.
    // We do this late in the connection process; doing it early results in
    // overly high skew estimates when the browser loads the JS page and the
    // connection is established right at startup. (We get >500ms skew
    // frequently).
    await dispatch(
      calculateAndStoreClockSkew(messageHub, { method: 'threshold' })
    );

    // If the clock skew is significant, show a warning message
    if (
      config.server.warnClockSkew &&
      isClockSkewSignificant(getState()) &&
      !isTimeSyncWarningDialogVisible(getState())
    ) {
      const clockSkew = getClockSkewInMilliseconds(getState());
      const formattedClockSkew = formatClockSkew(Math.abs(clockSkew));
      showNotification({
        message: i18n.t(
          clockSkew > 0
            ? 'localizedShell.serverClockAhead'
            : 'localizedShell.serverClockBehind',
          { duration: formattedClockSkew }
        ),
        buttons: [
          {
            label: i18n.t('mapContextMenu.details'),
            action: openTimeSyncWarningDialog(),
          },
        ],
        semantics: MessageSemantics.WARNING,
        permanent: true,
      });
    }
  } catch (error) {
    handleError(error);
  }
}

/**
 * Thunk action that executes all the tasks that should be executed after
 * disconnecting from a server.
 *
 * TODO(ntamas): this should eventually be refactored such that we only
 * dispatch an event, and the slices in ~/features/.../slice can subscribe
 * to this event if they want to update themselves when the server disconnects
 *
 * @param {function} dispatch  the dispatcher function of the Redux store
 */
async function executeTasksAfterDisconnection(dispatch) {
  dispatch(clearBeaconList());
  dispatch(clearClockList());
  dispatch(clearConnectionList());
  dispatch(clearDockList());
  dispatch(resetRTKStatistics());
  dispatch(clearServerFeatures());
  dispatch(clearServerLicense());
  dispatch(clearServerPortMapping());
  dispatch(clearStartTimeAndMethod());
  dispatch(clearTimeSyncStatistics());
  dispatch(clearWeatherData());
  dispatch(clearTasks());
}

const createCommonDisconnectionAndErrorHandlerThunk =
  (event) => (dispatch, getState) => {
    const { url, reason, wasConnected, willReconnect } = event;

    dispatch(setCurrentServerConnectionState(ConnectionState.DISCONNECTED));

    // With the server gone, in-flight operations can no longer complete.
    // We must reject all pending operations, so promises don't need to
    // wait until the timeout is reached.
    messageHub.cancelAllPendingOperationsAndResponses(
      new ConnectionLostError()
    );

    switch (reason) {
      case 'connection error':
        if (!willReconnect) {
          showError(i18n.t('localizedShell.serverConnectionError'));
        }

        break;

      case 'connection timeout':
        if (!willReconnect) {
          showError(i18n.t('localizedShell.serverConnectionTimeout'));
        }

        break;

      case 'io client disconnect':
        showNotification(i18n.t('localizedShell.serverDisconnected'));
        break;

      case 'io server disconnect':
        // Server does not close the connection without sending a SYS-CLOSE
        // message so there is no need to show another
        break;

      case 'transport close':
        showError(i18n.t('localizedShell.serverClosedConnection'));
        break;

      case 'ping timeout':
        showError(i18n.t('localizedShell.serverConnectionLost'));
        break;

      default:
        // Nothing to do
        break;
    }

    if (!willReconnect) {
      // Make sure that our side is notified that the connection mechanism
      // is not active any more. This has to be done only if we are not
      // disconnecting due to switching to another server, so we need to
      // compare the URL we received in the event with the current URL that
      // we are trying to connect to.
      const isSwitchingServers = url !== getServerUrl(getState());
      if (!isSwitchingServers) {
        dispatch(disconnectFromServer());
      }
    }

    // Execute all the tasks that should be executed after disconnecting from
    // the server
    if (wasConnected) {
      dispatch(executeTasksAfterDisconnection);
    }
  };

const ServerConnectionManager = connect(
  // mapStateToProps
  (state) => ({
    active: state.dialogs.serverSettings.active && !state.session.isExpired,
    cliArguments: state.settings.localServer.cliArguments,
    localServerSearchPaths: getLocalServerSearchPath(state),
    needsLocalServer: shouldManageLocalServer(state),
    port: getServerPort(state),
    protocol: getServerProtocolWithDefaultWS(state),
    requestKey: getServerConnectionRequestKey(state),
    url: getServerUrl(state),
  }),
  // mapDispatchToProps
  (dispatch) => ({
    onConnecting() {
      dispatch(setCurrentServerConnectionState(ConnectionState.CONNECTING));
    },

    onConnected(connection) {
      // Let the user know that we are connected
      showNotification({
        message: i18n.t('notifications.connectedToSkybrushServer'),
        semantics: 'info',
      });
      dispatch(
        setCurrentServerConnectionState(ConnectionState.CONNECTED, connection)
      );

      // Execute all the tasks that should be executed after establishing a
      // connection to the server
      dispatch(executeTasksAfterConnection);
    },

    onConnectionError(event) {
      dispatch(
        createCommonDisconnectionAndErrorHandlerThunk({
          ...event,
          reason: 'connection error',
        })
      );
    },

    onConnectionTimeout(event) {
      dispatch(
        createCommonDisconnectionAndErrorHandlerThunk({
          ...event,
          reason: 'connection timeout',
        })
      );
    },

    onDisconnected(event) {
      dispatch(
        createCommonDisconnectionAndErrorHandlerThunk({
          ...event,
          wasConnected: true,
        })
      );
    },

    onLocalServerError(message, wasRunning) {
      const baseMessage = wasRunning
        ? i18n.t('localizedShell.localServerUnexpectedExit')
        : i18n.t('localizedShell.localServerLaunchFailed');
      dispatch(setCurrentServerConnectionState(ConnectionState.DISCONNECTED));
      showError(
        message
          ? i18n.t('localizedShell.serverErrorDetails', {
              summary: baseMessage,
              message,
            })
          : baseMessage
      );
    },

    onLogMessageReceivedFromLocalServer({ id, levelname, name, message }) {
      name = typeof name === 'string' ? name : '';

      const lastDot = name.lastIndexOf('.');
      const module = lastDot >= 0 ? name.slice(lastDot + 1) : name;
      const item = {
        level: logLevelForLogLevelName(levelname),
        module,
        message,
      };

      if (!isNil(id)) {
        item.auxiliaryId = id;
      }

      dispatch(addLogItem(item));
    },

    onMessage(data) {
      messageHub.processIncomingMessage(data);
    },
  })
)(ServerConnectionManagerPresentation);

export default ServerConnectionManager;
