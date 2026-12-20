import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  FastForward,
  Fish,
  Gem,
  Hammer,
  Pause,
  RotateCw,
  ScrollText,
  ShoppingBasket,
  Sprout,
  Store,
  Tractor,
  Volume2,
  VolumeX,
  Droplets,
  Pickaxe,
  Sparkles,
  Award,
  Sun,
  CloudRain,
  Snowflake,
} from 'lucide-react';
import {
  CROPS,
  SEASON_META,
  ToolId,
  WEATHER_META,
  Weather,
  type HudSnapshot,
} from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onSelectTool: (tool: ToolId) => void;
  onOpenModal: (modal: 'shop' | 'market' | 'quests') => void;
  onToggleTractor: () => void;
  onRotateCamera: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onFish: () => void;
  onFootAction: () => void;
}

const TOOLS: Array<{
  id: ToolId;
  keyHint: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
}> = [
  { id: ToolId.Hoe, keyHint: '1', label: 'Cuốc đất', icon: Pickaxe, iconColor: 'text-[#8c5a2b]' },
  { id: ToolId.Water, keyHint: '2', label: 'Tưới nước', icon: Droplets, iconColor: 'text-[#1e88e5]' },
  { id: ToolId.Harvest, keyHint: '3', label: 'Thu hoạch', icon: ShoppingBasket, iconColor: 'text-[#d98a12]' },
  { id: ToolId.Seed, keyHint: '4', label: 'Gieo hạt', icon: Sprout, iconColor: 'text-[#2b9946]' },
  { id: ToolId.Fertilize, keyHint: '5', label: 'Bón phân', icon: Sparkles, iconColor: 'text-[#7c4dff]' },
  { id: ToolId.Build, keyHint: '6', label: 'Xây dựng', icon: Hammer, iconColor: 'text-[#546e7a]' },
];

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onSelectTool,
  onOpenModal,
  onToggleTractor,
  onRotateCamera,
  onToggleSpeed,
  onToggleMute,
  onPause,
  onFish,
  onFootAction,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const seasonInfo = SEASON_META[hud.season];
  const weatherInfo = WEATHER_META[hud.weather];
  const WeatherIcon = hud.weather === Weather.Rain ? CloudRain : hud.weather === Weather.Snow ? Snowflake : Sun;
  const xpPct = Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpNext)) * 100));
  const fuelPct = Math.min(100, Math.round((hud.tractorFuel / Math.max(1, hud.maxTractorFuel)) * 100));
  const activeSeedDef = CROPS[hud.selectedSeed];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top perimeter corners */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left: Bright crisp player economy + season/weather badge */}
        <div className="voxel-panel rounded-2xl px-3.5 py-2.5 pointer-events-auto max-w-[66vw] sm:max-w-none">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <div className="flex items-center gap-1.5" title="Xu">
              <span className="w-6 h-6 rounded-lg bg-[#fff0bd] border border-[#e6be58] inline-flex items-center justify-center shrink-0">
                <Coins className="w-3.5 h-3.5 text-[#c7810c]" aria-hidden="true" />
              </span>
              <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#2b1e12]">
                {hud.coins.toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="flex items-center gap-1.5" title="Kim cương">
              <span className="w-6 h-6 rounded-lg bg-[#dcf4ff] border border-[#7ecbe8] inline-flex items-center justify-center shrink-0">
                <Gem className="w-3.5 h-3.5 text-[#0e8db8]" aria-hidden="true" />
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#164a5e]">
                {hud.gems}
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5" title="Huy chương">
              <span className="w-6 h-6 rounded-lg bg-[#ffebd9] border border-[#e8a874] inline-flex items-center justify-center shrink-0">
                <Award className="w-3.5 h-3.5 text-[#c25e1b]" aria-hidden="true" />
              </span>
              <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#613414]">
                {hud.medals}
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#614a35] font-medium">
            <span className="font-bold text-[#1f7d38] bg-[#e2f5e6] px-1.5 py-0.5 rounded-md tabular-nums">
              Cấp {hud.level}
            </span>
            <span>Mùa {seasonInfo.name}</span>
            <span aria-hidden="true" className="text-[#c2af91]">·</span>
            <span className="tabular-nums">Ngày {hud.day}</span>
            <span aria-hidden="true" className="text-[#c2af91]">·</span>
            <span className="inline-flex items-center gap-1 text-[#4f3a26]">
              <WeatherIcon
                className={`w-3.5 h-3.5 ${hud.weather === Weather.Sunny ? 'text-[#e0910b]' : hud.weather === Weather.Rain ? 'text-[#1e88e5]' : 'text-[#5b9bd5]'}`}
                aria-hidden="true"
              />
              {weatherInfo.name}
            </span>
          </div>

          {/* Crisp emerald XP progress bar */}
          <div className="mt-2 h-1.5 w-full min-w-[140px] rounded-full bg-[#e6dac4] overflow-hidden">
            <div
              className="h-full bg-[#2ea44e] rounded-full transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${xpPct / 100})` }}
            />
          </div>
        </div>

        {/* Top-right: Crisp sunlit utility buttons */}
        <div className="flex flex-wrap justify-end items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('shop');
            }}
            className="voxel-btn-wood rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            aria-label="Mở Cửa hàng"
          >
            <Store className="w-4 h-4 text-[#c97e0a]" aria-hidden="true" />
            <span className="hidden sm:inline">Cửa hàng</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('market');
            }}
            className="voxel-btn-wood rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            aria-label="Mở Kho và Chợ"
          >
            <ShoppingBasket className="w-4 h-4 text-[#288f44]" aria-hidden="true" />
            <span className="hidden sm:inline">Kho</span>
            <span className="font-mono tabular-nums text-[#1f6e34] bg-[#dff2e3] px-1.5 rounded-md">
              {hud.inventoryCount}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('quests');
            }}
            className={`rounded-xl px-2.5 sm:px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              hud.readyQuestsCount > 0 ? 'voxel-btn-amber' : 'voxel-btn-wood'
            }`}
            aria-label="Mở Nhiệm vụ"
          >
            <ScrollText className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Nhiệm vụ</span>
            {hud.readyQuestsCount > 0 && (
              <span className="font-mono tabular-nums font-extrabold">({hud.readyQuestsCount})</span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateCamera();
            }}
            className="voxel-btn-wood rounded-xl p-2 shrink-0"
            title="Xoay góc nhìn (Q/R)"
            aria-label="Xoay góc nhìn"
          >
            <RotateCw className="w-4 h-4 text-[#4a3724]" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            className={`rounded-xl px-2.5 py-2 text-xs font-mono font-extrabold inline-flex items-center gap-1 shrink-0 ${
              hud.speedMultiplier === 2 ? 'voxel-btn-amber' : 'voxel-btn-wood'
            }`}
            title="Tốc độ thời gian"
            aria-label={`Tốc độ ${hud.speedMultiplier}x`}
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            {hud.speedMultiplier}x
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="voxel-btn-wood rounded-xl p-2 shrink-0"
            title="Âm thanh (M)"
            aria-label={hud.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4 text-[#c93f32]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#4a3724]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="voxel-btn-wood rounded-xl p-2 shrink-0"
            title="Tạm dừng (Esc)"
            aria-label="Tạm dừng"
          >
            <Pause className="w-4 h-4 text-[#4a3724]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom area: Floating action prompt + modern slot hotbar dock */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 pointer-events-auto min-h-[36px]">
          {hud.fishingActive || hud.fishingBite ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onFish();
              }}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap ${
                hud.fishingBite ? 'voxel-btn-amber' : 'voxel-btn-primary'
              }`}
            >
              <Fish className="w-4 h-4" aria-hidden="true" />
              {hud.fishingBite ? 'Kéo cần ngay! (Space / F)' : 'Đang chờ cá...'}
            </button>
          ) : hud.footActionLabel ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onFootAction();
              }}
              className={`rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap ${
                hud.nearPond ? 'voxel-btn-primary' : 'voxel-panel hover:brightness-105'
              }`}
            >
              {hud.nearPond && <Fish className="w-4 h-4 shrink-0" aria-hidden="true" />}
              <span>{hud.footActionLabel}</span>
            </button>
          ) : null}
        </div>

        {/* Collapse handle + unified sunlit hotbar */}
        <div className="flex flex-col items-center pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setDockCollapsed((v) => !v);
            }}
            className="voxel-panel-soft rounded-t-xl border-b-0 px-3.5 py-0.5 text-[11px] font-bold text-[#614a35] inline-flex items-center gap-1 hover:text-[#2b1e12]"
            aria-expanded={!dockCollapsed}
            aria-label={dockCollapsed ? 'Hiện thanh công cụ' : 'Thu gọn thanh công cụ'}
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{dockCollapsed ? 'Công cụ' : 'Ẩn'}</span>
          </button>

          {!dockCollapsed && (
            <div className="voxel-panel rounded-2xl px-2 py-2 flex items-center gap-1.5 max-w-[97vw]">
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = hud.activeTool === tool.id;
                const subtitle =
                  tool.id === ToolId.Seed
                    ? activeSeedDef.name
                    : tool.id === ToolId.Build
                      ? 'Mở cửa hàng'
                      : undefined;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectTool(tool.id);
                    }}
                    className={`relative rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col items-center justify-center min-w-[42px] sm:min-w-[74px] shrink-0 ${
                      active ? 'voxel-btn-wood-active' : 'voxel-btn-wood'
                    }`}
                    title={subtitle ? `${tool.label} · ${subtitle} (${tool.keyHint})` : `${tool.label} (${tool.keyHint})`}
                    aria-label={tool.label}
                  >
                    <span className="absolute top-0.5 left-1.5 text-[9px] font-mono font-bold text-[#8c7355] hidden sm:inline">
                      {tool.keyHint}
                    </span>
                    <Icon className={`w-4 h-4 sm:w-[18px] sm:h-[18px] sm:mb-0.5 ${tool.iconColor}`} aria-hidden="true" />
                    <span className="hidden sm:inline text-[11px] font-bold leading-tight whitespace-nowrap text-[#332314]">
                      {tool.id === ToolId.Seed ? activeSeedDef.name : tool.label}
                    </span>
                  </button>
                );
              })}

              <div className="h-8 sm:h-10 w-[1.5px] bg-[#d9c6a3] mx-0.5 shrink-0" aria-hidden="true" />

              {/* Tractor 3x3 Toggle */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleTractor();
                }}
                className={`rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col items-center justify-center min-w-[48px] sm:min-w-[82px] shrink-0 ${
                  hud.tractorActive ? 'voxel-btn-amber' : 'voxel-btn-wood'
                }`}
                title="Bật/tắt Máy cày 3×3 (T)"
                aria-label="Máy cày"
              >
                <div className="flex items-center gap-1">
                  <Tractor className={`w-4 h-4 sm:w-[18px] sm:h-[18px] ${hud.tractorActive ? 'text-white' : 'text-[#c9412e]'}`} aria-hidden="true" />
                  <span className={`hidden sm:inline text-[10px] font-mono font-bold ${hud.tractorActive ? 'text-white/90' : 'text-[#8c7355]'}`}>
                    T
                  </span>
                </div>
                <span className={`hidden sm:inline text-[11px] font-bold leading-tight whitespace-nowrap ${hud.tractorActive ? 'text-white' : 'text-[#332314]'}`}>
                  {hud.tractorActive ? 'Đang lái' : 'Máy cày'}
                </span>
                <div className={`mt-1 h-1.5 w-8 sm:w-12 rounded-full overflow-hidden ${hud.tractorActive ? 'bg-black/25' : 'bg-[#ded0b4]'}`}>
                  <div
                    className={`h-full rounded-full origin-left ${hud.tractorActive ? 'bg-white' : 'bg-[#e59a1a]'}`}
                    style={{ transform: `scaleX(${fuelPct / 100})` }}
                  />
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
