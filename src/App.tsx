import { useCallback, useEffect, useRef, useState } from 'react';
import { VoxelFarmEngine } from './game/engine';
import { Season, ToolId, Weather, type HudSnapshot } from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { GameModals, type ActiveModal } from './components/GameModals';

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warn';
}

const DEFAULT_HUD: HudSnapshot = {
  mode: 'title',
  coins: 420,
  gems: 8,
  medals: 2,
  level: 1,
  xp: 0,
  xpNext: 90,
  day: 1,
  season: Season.Spring,
  weather: Weather.Sunny,
  dayTime: 0.36,
  activeTool: ToolId.Harvest,
  selectedSeed: 'wheat',
  selectedBuild: { kind: 'structure', id: 'sprinkler' },
  tractorActive: false,
  tractorFuel: 100,
  maxTractorFuel: 100,
  inventoryCount: 2,
  inventory: {},
  readyQuestsCount: 0,
  quests: [],
  unlockedQuadrants: [],
  farmhandHired: false,
  animalCount: 4,
  maxAnimals: 14,
  speedMultiplier: 1,
  muted: false,
  nearPond: false,
  fishingActive: false,
  fishingBite: false,
  hoveredInfo: null,
  footActionLabel: null,
  stats: {
    totalHarvests: 0,
    totalPlanted: 0,
    totalFish: 0,
    totalCoinsEarned: 0,
    totalQuestsDone: 0,
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoxelFarmEngine | null>(null);
  const toastIdRef = useRef(1);

  const [hud, setHud] = useState<HudSnapshot>(DEFAULT_HUD);
  const [hasSave, setHasSave] = useState(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new VoxelFarmEngine(
      mountRef.current,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onToast: pushToast,
      },
      autoStart,
    );
    engineRef.current = engine;
    setHasSave(engine.hasSavedGame());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushToast]);

  // Shell-level hotkeys: Title Enter/Space, Pause Esc/P, Shop E, Market B
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const engine = engineRef.current;
      if (!engine) return;

      if (hud.mode === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          engine.startGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (modal && modal !== 'pause') {
          setModal(null);
          engine.setPaused(false);
        } else if (modal === 'pause') {
          setModal(null);
          engine.setPaused(false);
        } else {
          setModal('pause');
          engine.setPaused(true);
        }
        return;
      }

      if (e.code === 'KeyE') {
        e.preventDefault();
        setModal((m) => (m === 'shop' ? null : 'shop'));
        return;
      }
      if (e.code === 'KeyB') {
        e.preventDefault();
        setModal((m) => (m === 'market' ? null : 'market'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.mode, modal]);

  const handleOpenModal = (next: 'shop' | 'market' | 'quests' | 'pause') => {
    setModal(next);
    if (next === 'pause') {
      engineRef.current?.setPaused(true);
    }
  };

  const handleCloseModal = () => {
    const wasPause = modal === 'pause';
    setModal(null);
    if (wasPause) {
      engineRef.current?.setPaused(false);
    }
  };

  const sellBonusPct = engineRef.current?.getSellBonusPct() ?? 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#231a12]">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen */}
      {hud.mode === 'title' && (
        <TitleOverlay
          hasSave={hasSave}
          onStart={() => engineRef.current?.startGame()}
          onNewGame={() => {
            engineRef.current?.resetFarm();
            setHasSave(true);
          }}
        />
      )}

      {/* Playing HUD */}
      {hud.mode !== 'title' && (
        <HudOverlay
          hud={hud}
          onSelectTool={(tool) => {
            engineRef.current?.setTool(tool);
            if (tool === ToolId.Build) {
              setModal('shop');
            }
          }}
          onOpenModal={handleOpenModal}
          onToggleTractor={() => engineRef.current?.toggleTractor()}
          onRotateCamera={() => engineRef.current?.rotateCamera(1)}
          onToggleSpeed={() => engineRef.current?.toggleSpeed()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => handleOpenModal('pause')}
          onFish={() => engineRef.current?.handleFishingAction()}
          onFootAction={() => engineRef.current?.triggerFootAction()}
        />
      )}

      {/* Modals */}
      <GameModals
        modal={modal}
        hud={hud}
        sellBonusPct={sellBonusPct}
        onClose={handleCloseModal}
        onSelectSeed={(seed) => engineRef.current?.selectSeed(seed)}
        onSelectBuild={(build) => engineRef.current?.selectBuild(build)}
        onUnlockQuadrant={(id) => engineRef.current?.unlockQuadrant(id)}
        onHireFarmhand={() => engineRef.current?.hireFarmhand()}
        onRefillFuel={() => engineRef.current?.refillFuel()}
        onSellItem={(key) => engineRef.current?.sellItem(key)}
        onSellAll={() => engineRef.current?.sellAllInventory()}
        onClaimQuest={(id) => engineRef.current?.claimQuest(id)}
        onResume={handleCloseModal}
        onSave={() => {
          engineRef.current?.saveState();
          pushToast('Đã lưu nông trại thành công!', 'success');
        }}
        onAdvanceSeason={() => engineRef.current?.advanceSeason()}
        onReset={() => {
          engineRef.current?.resetFarm();
          setModal(null);
        }}
        onTitle={() => {
          setModal(null);
          engineRef.current?.returnToTitle();
        }}
      />

      {/* Lightweight Toast Feed (top-center, pointer-events-none) */}
      {toasts.length > 0 && hud.mode !== 'title' && (
        <div className="fixed top-32 sm:top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center gap-1.5 w-full max-w-md px-4">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`voxel-panel-soft rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold text-center ${
                t.tone === 'success'
                  ? 'text-[#1b7a35]'
                  : t.tone === 'warn'
                    ? 'text-[#b36207]'
                    : 'text-[#3a2818]'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
