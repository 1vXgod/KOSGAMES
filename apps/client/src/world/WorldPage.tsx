import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { buttonClass } from '../components/button-class';
import { Alert, Spinner } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { SettingsForm } from '../features/settings/SettingsForm';
import { useT } from '../i18n';
import { useEffectiveSettings } from '../stores/settings';
import { isWebGLAvailable, usePressedKeys } from './input';
import { Plaza } from './Plaza';
import { Player } from './Player';
import { createPlayerSnapshot } from './player-state';
import { QUALITY_PRESETS } from './quality';

type Mode = 'intro' | 'playing' | 'paused';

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

function ControlsHint() {
  const t = useT();
  const rows: [string, string][] = [
    ['W A S D', t('world.controls.move')],
    ['Shift', t('world.controls.sprint')],
    ['Space', t('world.controls.jump')],
    [t('world.controls.mouse'), t('world.controls.look')],
    [t('world.controls.wheel'), t('world.controls.zoom')],
    ['Esc', t('world.controls.pause')],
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
    >
      <Canvas
        // Shadow settings change the renderer, so rebuild it; the player snapshot keeps their place.
        key={`${preset.shadows}-${preset.antialias}`}
        className="world__canvas"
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
            <ReadySignal onReady={onReady} />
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

      {ready && mode === 'intro' && (
        <div className="world__overlay">
          <div className="world__card">
            <Button variant="primary" size="lg" onClick={requestLock} data-testid="click-to-play">
              <Icon name="play" />
              {t('world.clickToPlay')}
            </Button>
            {lockError && <p className="muted">{t('world.relockHint')}</p>}
            <ControlsHint />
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
    </div>
  );
}
