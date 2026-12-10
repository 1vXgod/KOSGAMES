import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { buttonClass } from '../components/button-class';
import { Alert, Spinner } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { SettingsForm } from '../features/settings/SettingsForm';
import { useT } from '../i18n';
import { useAuthStore } from '../stores/auth';
import { useEffectiveSettings } from '../stores/settings';
import { ChatBox, ConnectionBanner, PlayerList, RoomBar, VoiceControls } from './hud/RoomHud';
import { RoomStatusOverlay } from './hud/RoomStatusOverlay';
import { roomConnection, useRoomStore } from './net/room-store';
import { voice } from './net/voice';
import { NetworkSync, RemotePlayers } from './RemotePlayers';
import { isWebGLAvailable, usePressedKeys } from './input';
import { Plaza } from './Plaza';
import { Player } from './Player';
import { createPlayerSnapshot } from './player-state';
import { QUALITY_PRESETS } from './quality';

/** `ui`: the pointer was released on purpose for the chat or the player list. */
type Mode = 'intro' | 'playing' | 'paused' | 'ui';
type Panel = 'chat' | 'players' | null;

/** Fires once, after the first frame with the physics world and scene in place. */
function ReadySignal({ onReady }: { onReady: () => void }) {
  const fired = useRef(false);
  useFrame(() => {
    if (fired.current) return;
    fired.current = true;
    onReady();
  });
  return null;
}

/**
 * While a menu covers the scene (intro, pause) the canvas renders on demand at a low
 * rate instead of every display frame: it saves battery and CPU, and the blurred
 * background still shows other players moving.
 */
function BackgroundFrameRate({ fps }: { fps: number }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const timer = setInterval(() => invalidate(), 1000 / fps);
    return () => clearInterval(timer);
  }, [fps, invalidate]);
  return null;
}

function ControlsHint({ online }: { online: boolean }) {
  const t = useT();
  const rows: [string, string][] = [
    ['W A S D', t('world.controls.move')],
    ['Shift', t('world.controls.sprint')],
    ['Space', t('world.controls.jump')],
    [t('world.controls.mouse'), t('world.controls.look')],
    [t('world.controls.wheel'), t('world.controls.zoom')],
    ['Esc', t('world.controls.pause')],
    ...(online
      ? ([
          ['Enter', t('world.controls.chat')],
          ['Tab', t('world.controls.players')],
          ['V', t('world.controls.talk')],
        ] as [string, string][])
      : []),
  ];
  return (
    <dl className="world-controls">
      {rows.map(([key, action]) => (
        <div key={action}>
          <dt>
            <kbd>{key}</kbd>
          </dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}

export function WorldPage() {
  const t = useT();
  const navigate = useNavigate();
  const settings = useEffectiveSettings();
  const preset = QUALITY_PRESETS[settings.graphicsQuality];
  const [supported] = useState(isWebGLAvailable);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('intro');
  const [showSettings, setShowSettings] = useState(false);
  const [lockError, setLockError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshot = useRef(createPlayerSnapshot());
  const keys = usePressedKeys(mode === 'playing');
  const [params] = useSearchParams();
  const roomCode = params.get('room')?.toUpperCase() ?? null;
  const verified = useAuthStore((s) => s.user?.emailVerified ?? false);
  const online = roomCode !== null && verified;
  const netStatus = useRoomStore((s) => s.status);
  const [panel, setPanel] = useState<Panel>(null);
  /** Set right before we release the pointer ourselves, so it doesn't open the pause menu. */
  const releasing = useRef(false);

  // Join (or restore after a reload) the room in the URL; leave when the page closes.
  useEffect(() => {
    if (!online || !roomCode) return;
    roomConnection.enter(roomCode);
    return () => {
      voice.leave();
      roomConnection.exit();
    };
  }, [online, roomCode]);

  useEffect(() => {
    voice.configure({ openMic: settings.voiceOpenMic, masterVolume: settings.masterVolume });
  }, [settings.voiceOpenMic, settings.masterVolume]);

  const openPanel = useCallback((next: Exclude<Panel, null>) => {
    setPanel(next);
    if (document.pointerLockElement) {
      releasing.current = true;
      document.exitPointerLock();
    } else {
      setMode('ui');
    }
  }, []);

  const requestLock = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLockError(false);
    try {
      // Browsers refuse a re-lock right after Esc; the user can simply click again.
      const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      void result?.catch(() => setLockError(true));
    } catch {
      setLockError(true);
    }
  }, []);

  useEffect(() => {
    const onChange = () => {
      const locked =
        document.pointerLockElement === canvasRef.current && canvasRef.current !== null;
      if (locked) {
        setMode('playing');
        setShowSettings(false);
        setPanel(null);
      } else if (releasing.current) {
        releasing.current = false;
        setMode('ui');
      } else {
        // Esc (or losing focus) releases the pointer: open the pause menu.
        setMode((current) => (current === 'playing' ? 'paused' : current));
      }
    };
    const onError = () => setLockError(true);
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', onError);
    return () => {
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', onError);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  // Full rate while playing or chatting; low rate behind the intro and pause menus.
  const throttled = ready && (mode === 'intro' || mode === 'paused');

  const closePanel = useCallback(() => {
    setPanel(null);
    requestLock();
  }, [requestLock]);

  // Multiplayer keys: Enter = chat, Tab = player list, V = push-to-talk.
  useEffect(() => {
    if (!online) return;
    const down = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Tab' && (mode === 'playing' || (mode === 'ui' && panel === 'players'))) {
        event.preventDefault();
        if (panel === 'players') closePanel();
        else openPanel('players');
        return;
      }
      if (mode !== 'playing') return;
      if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault();
        openPanel('chat');
      } else if (event.code === 'KeyV' && !event.repeat) {
        voice.setPushToTalk(true);
      }
    };
    const up = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'KeyV') voice.setPushToTalk(false);
    };
    const blur = () => voice.setPushToTalk(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [online, mode, panel, openPanel, closePanel]);

  useEffect(() => {
    if (mode !== 'playing') voice.setPushToTalk(false);
  }, [mode]);

  if (!supported) {
    return (
      <div className="screen-center">
        <div className="screen-center__box">
          <Alert tone="error">{t('world.unsupported')}</Alert>
          <Link to="/" className={buttonClass({ variant: 'primary' })}>
            {t('world.exit')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      className="world"
      data-testid="world"
      data-ready={ready ? 'true' : 'false'}
      data-mode={mode}
      data-net={online ? netStatus : 'offline'}
    >
      <Canvas
        // Shadow settings change the renderer, so rebuild it; the player snapshot keeps their place.
        key={`${preset.shadows}-${preset.antialias}`}
        className="world__canvas"
        frameloop={throttled ? 'demand' : 'always'}
        shadows={preset.shadows ? 'percentage' : false}
        dpr={preset.dpr}
        gl={{ antialias: preset.antialias, powerPreference: 'high-performance' }}
        camera={{ fov: 65, near: 0.1, far: 400, position: [0, 4, 18] }}
        onCreated={({ gl }) => {
          canvasRef.current = gl.domElement;
        }}
        onClick={() => {
          if (mode !== 'playing') requestLock();
        }}
      >
        <Suspense fallback={null}>
          <Physics timeStep="vary">
            <Plaza shadows={preset.shadows} shadowMapSize={preset.shadowMapSize} />
            <Player
              keys={keys}
              active={mode === 'playing'}
              mouseSensitivity={settings.mouseSensitivity}
              motionReduced={settings.motionReduced}
              snapshot={snapshot}
            />
            {online && (
              <>
                <NetworkSync snapshot={snapshot} />
                <RemotePlayers />
              </>
            )}
            <ReadySignal onReady={onReady} />
            {throttled && <BackgroundFrameRate fps={10} />}
          </Physics>
        </Suspense>
      </Canvas>

      {!ready && (
        <div className="world__overlay">
          <div className="world__card">
            <Spinner large label={t('world.loading')} />
            <p>{t('world.loading')}</p>
          </div>
        </div>
      )}

      {roomCode && !verified && (
        <div className="hud-banner" role="status">
          {t('lobby.verifyToPlay')}
        </div>
      )}

      {online && roomCode && netStatus !== 'idle' && (
        <>
          <RoomBar />
          <ConnectionBanner />
          <ChatBox open={panel === 'chat' && mode === 'ui'} onClose={closePanel} />
          <VoiceControls code={roomCode} openMic={settings.voiceOpenMic} />
          {panel === 'players' && mode === 'ui' && <PlayerList onClose={closePanel} />}
        </>
      )}

      {ready &&
        mode === 'intro' &&
        (!online || netStatus === 'connected' || netStatus === 'reconnected') && (
          <div className="world__overlay">
            <div className="world__card">
              <Button variant="primary" size="lg" onClick={requestLock} data-testid="click-to-play">
                <Icon name="play" />
                {t('world.clickToPlay')}
              </Button>
              {lockError && <p className="muted">{t('world.relockHint')}</p>}
              <ControlsHint online={online} />
              <Link to="/" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
                {t('world.exit')}
              </Link>
            </div>
          </div>
        )}

      {mode === 'paused' && (
        <div className="world__overlay">
          <div
            className="world__card world__card--menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
          >
            <h2 id="pause-title">{showSettings ? t('world.settings') : t('world.paused')}</h2>
            {showSettings ? (
              <>
                <SettingsForm compact />
                <Button variant="ghost" onClick={() => setShowSettings(false)}>
                  <Icon name="arrowLeft" />
                  {t('common.back')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" size="lg" block onClick={requestLock} autoFocus>
                  {t('world.resume')}
                </Button>
                {lockError && <p className="muted">{t('world.relockHint')}</p>}
                <Button block onClick={() => setShowSettings(true)}>
                  <Icon name="cog" />
                  {t('world.settings')}
                </Button>
                <Button variant="ghost" block onClick={() => void navigate('/')}>
                  <Icon name="arrowLeft" />
                  {t('world.exit')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {mode === 'playing' && <div className="world__crosshair" aria-hidden="true" />}
      {online && roomCode && <RoomStatusOverlay code={roomCode} />}
    </div>
  );
}
