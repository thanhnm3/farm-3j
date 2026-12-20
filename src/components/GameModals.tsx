import React, { useState } from 'react';
import {
  Award,
  Coins,
  Fuel,
  Gem,
  Lock,
  Moon,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ANIMAL_LIST,
  CROP_LIST,
  FARMHAND_COST,
  FUEL_REFILL_COST,
  QUADRANTS,
  SEASON_META,
  STRUCTURE_LIST,
  TREE_LIST,
  type BuildSelection,
  type CropId,
  type HudSnapshot,
} from '../game/types';
import { getItemLabel } from '../game/rules';

export type ActiveModal = null | 'shop' | 'market' | 'quests' | 'pause';

interface GameModalsProps {
  modal: ActiveModal;
  hud: HudSnapshot;
  sellBonusPct: number;
  onClose: () => void;
  onSelectSeed: (seed: CropId) => void;
  onSelectBuild: (build: BuildSelection) => void;
  onUnlockQuadrant: (id: 'nw' | 'ne' | 'sw' | 'se') => void;
  onHireFarmhand: () => void;
  onRefillFuel: () => void;
  onSellItem: (key: string) => void;
  onSellAll: () => void;
  onClaimQuest: (questId: string) => void;
  onResume: () => void;
  onSave: () => void;
  onAdvanceSeason: () => void;
  onReset: () => void;
  onTitle: () => void;
}

type ShopTab = 'seeds' | 'trees' | 'animals' | 'build' | 'expand';

export const GameModals: React.FC<GameModalsProps> = ({
  modal,
  hud,
  sellBonusPct,
  onClose,
  onSelectSeed,
  onSelectBuild,
  onUnlockQuadrant,
  onHireFarmhand,
  onRefillFuel,
  onSellItem,
  onSellAll,
  onClaimQuest,
  onResume,
  onSave,
  onAdvanceSeason,
  onReset,
  onTitle,
}) => {
  const [shopTab, setShopTab] = useState<ShopTab>('seeds');

  if (!modal) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#1a222b]/45"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`voxel-panel rounded-2xl w-full text-[#2b1e12] overflow-hidden flex flex-col max-h-[86vh] ${
          modal === 'pause' ? 'max-w-sm' : 'max-w-3xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#e0d0b2] bg-[#f4ecdb]">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#2b1e12]" style={{ fontFamily: 'var(--font-display)' }}>
            {modal === 'shop' && 'Cửa hàng Nông trại'}
            {modal === 'market' && 'Kho hàng & Chợ'}
            {modal === 'quests' && 'Nhiệm vụ & Đơn hàng'}
            {modal === 'pause' && 'Tạm dừng'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="voxel-btn-wood rounded-xl p-1.5"
            aria-label="Đóng cửa sổ"
          >
            <X className="w-4 h-4 text-[#4a3622]" aria-hidden="true" />
          </button>
        </div>

        {/* SHOP MODAL */}
        {modal === 'shop' && (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[#e6d7bb] bg-[#faf4e8] overflow-x-auto">
              {(
                [
                  ['seeds', 'Hạt giống'],
                  ['trees', 'Cây ăn quả'],
                  ['animals', 'Vật nuôi'],
                  ['build', 'Xây dựng'],
                  ['expand', 'Mở rộng đất'],
                ] as Array<[ShopTab, string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setShopTab(tab)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                    shopTab === tab ? 'voxel-btn-primary' : 'voxel-btn-wood'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-4 overflow-y-auto voxel-scroll grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#fbf6ec]">
              {shopTab === 'seeds' &&
                CROP_LIST.map((crop) => {
                  const locked = hud.level < crop.unlockLevel;
                  const favored = crop.favoredSeasons.includes(hud.season);
                  const selected = hud.selectedSeed === crop.id;
                  return (
                    <div
                      key={crop.id}
                      className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                            style={{ backgroundColor: crop.color }}
                            aria-hidden="true"
                          />
                          <span className="font-bold text-sm truncate text-[#2b1e12]">{crop.name}</span>
                          {crop.lunar && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#3f5fb8] bg-[#e8f0ff] border border-[#bfd3ff] rounded-md px-1.5 py-0.5 shrink-0">
                              <Moon className="w-2.5 h-2.5" aria-hidden="true" />
                              Trăng
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-[#69523b] font-medium">
                          Mua {crop.cost} Xu · Bán {crop.sellPrice} Xu · {crop.growSeconds}s
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#856d54]">
                          {crop.lunar ? 'Quanh năm · Hợp khí hậu Mặt Trăng (+35%)' : (
                            <>
                              Mùa hợp: {crop.favoredSeasons.map((s) => SEASON_META[s].name).join(', ')}
                              {favored && <span className="text-[#1e853b] font-bold"> · Hợp mùa (+35%)</span>}
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          onSelectSeed(crop.id);
                          onClose();
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                          locked
                            ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                            : selected
                              ? 'voxel-btn-amber'
                              : 'voxel-btn-primary'
                        }`}
                      >
                        {locked ? `Cấp ${crop.unlockLevel}` : selected ? 'Đang chọn' : 'Chọn gieo'}
                      </button>
                    </div>
                  );
                })}

              {shopTab === 'trees' &&
                TREE_LIST.map((tree) => {
                  const locked = hud.level < tree.unlockLevel;
                  return (
                    <div
                      key={tree.id}
                      className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                            style={{ backgroundColor: tree.fruitColor }}
                            aria-hidden="true"
                          />
                          <span className="font-bold text-sm text-[#2b1e12]">{tree.name}</span>
                          {tree.lunar && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#3f5fb8] bg-[#e8f0ff] border border-[#bfd3ff] rounded-md px-1.5 py-0.5 shrink-0">
                              <Moon className="w-2.5 h-2.5" aria-hidden="true" />
                              Trăng
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-[#69523b] font-medium">
                          Giá {tree.cost} Xu · Thu {tree.productName} ({tree.sellPrice} Xu)
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#856d54]">
                          {tree.lunar ? `Tự ra quả mỗi ${tree.regrowSeconds}s · Tỏa bụi sao quanh năm` : `Tự ra quả mỗi ${tree.regrowSeconds}s`}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          onSelectBuild({ kind: 'tree', id: tree.id });
                          onClose();
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                          locked
                            ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                            : 'voxel-btn-primary'
                        }`}
                      >
                        {locked ? `Cấp ${tree.unlockLevel}` : 'Trồng'}
                      </button>
                    </div>
                  );
                })}

              {shopTab === 'animals' && (
                <>
                  <div className="sm:col-span-2 text-xs text-[#69523b] px-1 font-medium">
                    Vật nuôi hiện tại: <strong className="font-mono tabular-nums text-[#b8760b]">{hud.animalCount}/{hud.maxAnimals}</strong> (Mở rộng thêm đất để tăng sức chứa)
                  </div>
                  {ANIMAL_LIST.map((animal) => {
                    const locked = hud.level < animal.unlockLevel;
                    return (
                      <div
                        key={animal.id}
                        className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                              style={{ backgroundColor: animal.bodyColor }}
                              aria-hidden="true"
                            />
                            <span className="font-bold text-sm text-[#2b1e12]">{animal.name}</span>
                          </div>
                          <div className="mt-1 text-xs text-[#69523b] font-medium">
                            Giá {animal.cost} Xu · Ăn {animal.feedCost} Xu · {animal.productName} ({animal.sellPrice} Xu)
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            onSelectBuild({ kind: 'animal', id: animal.id });
                            onClose();
                          }}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                            locked
                              ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                              : 'voxel-btn-primary'
                          }`}
                        >
                          {locked ? `Cấp ${animal.unlockLevel}` : 'Thả nuôi'}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}

              {shopTab === 'build' && (
                <>
                  {STRUCTURE_LIST.map((st) => {
                    const locked = hud.level < st.unlockLevel;
                    return (
                      <div
                        key={st.id}
                        className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                              style={{ backgroundColor: st.color }}
                              aria-hidden="true"
                            />
                            <span className="font-bold text-sm text-[#2b1e12]">{st.name}</span>
                          </div>
                          <div className="mt-1 text-xs text-[#69523b]">{st.cost} Xu · {st.description}</div>
                        </div>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            onSelectBuild({ kind: 'structure', id: st.id });
                            onClose();
                          }}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                            locked
                              ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                              : 'voxel-btn-primary'
                          }`}
                        >
                          {locked ? `Cấp ${st.unlockLevel}` : 'Đặt'}
                        </button>
                      </div>
                    );
                  })}

                  <div className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]">
                    <div>
                      <div className="font-bold text-sm inline-flex items-center gap-1.5 text-[#2b1e12]">
                        <Trash2 className="w-4 h-4 text-[#c93f32]" aria-hidden="true" />
                        Dỡ bỏ / Dọn ô
                      </div>
                      <div className="mt-1 text-xs text-[#69523b]">Xóa cây, hàng rào hoặc công trình dưới chân</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectBuild({ kind: 'remove', id: 'remove' });
                        onClose();
                      }}
                      className="voxel-btn-wood rounded-xl px-3.5 py-2 text-xs font-bold shrink-0"
                    >
                      Chọn dỡ
                    </button>
                  </div>

                  <div className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]">
                    <div>
                      <div className="font-bold text-sm inline-flex items-center gap-1.5 text-[#2b1e12]">
                        <Fuel className="w-4 h-4 text-[#d68910]" aria-hidden="true" />
                        Đổ đầy xăng Máy cày
                      </div>
                      <div className="mt-1 text-xs text-[#69523b]">
                        Hiện có {hud.tractorFuel}/{hud.maxTractorFuel} · Giá {FUEL_REFILL_COST} Xu
                      </div>
                    </div>
                    <button type="button" onClick={onRefillFuel} className="voxel-btn-amber rounded-xl px-3.5 py-2 text-xs font-bold shrink-0">
                      Đổ xăng
                    </button>
                  </div>
                </>
              )}

              {shopTab === 'expand' && (
                <>
                  <div className="sm:col-span-2 rounded-xl p-4 bg-[#eef7fc] border border-[#b5d9eb] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm inline-flex items-center gap-1.5 text-[#174661]">
                        <UserPlus className="w-4 h-4 text-[#1e88e5]" aria-hidden="true" />
                        Trợ lý Nông dân (Tự động hóa)
                      </div>
                      <div className="mt-1 text-xs text-[#3b637a]">
                        Tự đi tưới nước cho đất khô và thu hoạch nông sản chín giúp bạn liên tục.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={hud.farmhandHired}
                      onClick={onHireFarmhand}
                      className={`rounded-xl px-4 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                        hud.farmhandHired
                          ? 'bg-[#dcf2e2] text-[#1d7031] border border-[#9fd4ad]'
                          : 'voxel-btn-primary'
                      }`}
                    >
                      {hud.farmhandHired ? 'Đã thuê' : `Thuê (${FARMHAND_COST} Xu)`}
                    </button>
                  </div>

                  {QUADRANTS.map((q) => {
                    const owned = hud.unlockedQuadrants.includes(q.id);
                    const locked = hud.level < q.unlockLevel;
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                      >
                        <div>
                          <div className="font-bold text-sm inline-flex items-center gap-1.5 text-[#2b1e12]">
                            {!owned && <Lock className="w-3.5 h-3.5 text-[#c7810c]" aria-hidden="true" />}
                            {q.name}
                          </div>
                          <div className="mt-1 text-xs text-[#69523b]">
                            {q.cost} Xu{q.gemCost > 0 ? ` · ${q.gemCost} Kim cương` : ''} · Cần cấp {q.unlockLevel}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={owned || locked}
                          onClick={() => onUnlockQuadrant(q.id)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold shrink-0 whitespace-nowrap ${
                            owned
                              ? 'bg-[#dcf2e2] text-[#1d7031] border border-[#9fd4ad]'
                              : locked
                                ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                                : 'voxel-btn-amber'
                          }`}
                        >
                          {owned ? 'Đã mở' : 'Mở khóa'}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* MARKET & STORAGE MODAL */}
        {modal === 'market' && (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-5 py-3 border-b border-[#e6d7bb] bg-[#faf4e8] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-[#5c452e] font-medium">
                Tổng số: <strong className="font-mono tabular-nums text-[#2b1e12]">{hud.inventoryCount}</strong> món
                {sellBonusPct > 0 && <span className="text-[#1f7d38] font-bold"> · Bonus Quầy chợ +{sellBonusPct}%</span>}
              </div>
              <button
                type="button"
                disabled={hud.inventoryCount === 0}
                onClick={onSellAll}
                className={`rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap ${
                  hud.inventoryCount === 0
                    ? 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                    : 'voxel-btn-amber'
                }`}
              >
                Bán tất cả
              </button>
            </div>

            <div className="p-4 overflow-y-auto voxel-scroll flex-1 bg-[#fbf6ec]">
              {hud.inventoryCount === 0 ? (
                <div className="py-12 text-center text-sm text-[#7a634c]">
                  Kho hàng đang trống. Hãy thu hoạch cây trồng, trái cây, sản phẩm chăn nuôi hoặc câu cá tại ao!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Object.entries(hud.inventory)
                    .filter(([, qty]) => qty > 0)
                    .map(([key, qty]) => {
                      const meta = getItemLabel(key);
                      const unit = Math.round(meta.sellPrice * (1 + sellBonusPct / 100));
                      return (
                        <div
                          key={key}
                          className="rounded-xl p-3.5 bg-white border border-[#e3d5ba] flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="w-4 h-4 rounded-md border border-black/15"
                                style={{ backgroundColor: meta.color }}
                                aria-hidden="true"
                              />
                              <span className="font-bold text-sm text-[#2b1e12]">{meta.name}</span>
                              {meta.lunar && (
                                <Moon className="w-3.5 h-3.5 text-[#3f5fb8] shrink-0" aria-hidden="true" />
                              )}
                              <span className="font-mono tabular-nums text-xs font-bold text-[#c7810c]">×{qty}</span>
                            </div>
                            <div className="mt-1 text-xs text-[#735b43]">
                              {meta.category} · {unit} Xu/món
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSellItem(key)}
                            className="voxel-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
                          >
                            Bán +{unit * qty} Xu
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-[#e3d5ba] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#69523b] font-medium">
                <span>Thu hoạch: <strong className="font-mono tabular-nums text-[#2b1e12]">{hud.stats.totalHarvests}</strong></span>
                <span>Đã gieo: <strong className="font-mono tabular-nums text-[#2b1e12]">{hud.stats.totalPlanted}</strong></span>
                <span>Câu cá: <strong className="font-mono tabular-nums text-[#2b1e12]">{hud.stats.totalFish}</strong></span>
                <span>Doanh thu: <strong className="font-mono tabular-nums text-[#b8760b]">{hud.stats.totalCoinsEarned.toLocaleString('vi-VN')} Xu</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* QUESTS MODAL */}
        {modal === 'quests' && (
          <div className="p-4 overflow-y-auto voxel-scroll space-y-3 bg-[#fbf6ec]">
            {hud.quests.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.required) * 100));
              const done = q.progress >= q.required;
              return (
                <div
                  key={q.id}
                  className="rounded-xl p-4 bg-white border border-[#e3d5ba] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_2px_6px_rgba(40,28,12,0.06)]"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm sm:text-base text-[#2b1e12]">{q.title}</div>
                    <div className="mt-2 h-2 w-full rounded-full bg-[#e8dcc6] overflow-hidden">
                      <div
                        className={`h-full origin-left rounded-full ${done ? 'bg-[#e59a1a]' : 'bg-[#2da44e]'}`}
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#69523b] font-semibold">
                      <span className="font-mono tabular-nums text-[#2b1e12]">
                        {q.progress}/{q.required}
                      </span>
                      <span aria-hidden="true" className="text-[#c2af91]">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-[#d68910]" aria-hidden="true" />
                        +{q.rewardCoins} Xu
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Gem className="w-3.5 h-3.5 text-[#0e8db8]" aria-hidden="true" />
                        +{q.rewardGems}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[#c25e1b]" aria-hidden="true" />
                        +{q.rewardMedals}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => onClaimQuest(q.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                      done
                        ? 'voxel-btn-amber'
                        : 'bg-[#ede4d3] text-[#9c8970] border border-[#d6c7ac] cursor-not-allowed'
                    }`}
                  >
                    {done ? 'Nhận thưởng' : 'Đang làm'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* PAUSE MODAL */}
        {modal === 'pause' && (
          <div className="p-5 flex flex-col gap-2.5 bg-[#fbf6ec]">
            <div className="grid grid-cols-3 gap-2 text-center pb-3 mb-1 border-b border-[#e3d5ba]">
              <div>
                <div className="text-[11px] font-semibold text-[#7a634c]">Cấp độ</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-[#1f7d38]">{hud.level}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#7a634c]">Ngày</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-[#2b1e12]">{hud.day}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#7a634c]">Xu</div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-[#c7810c]">{hud.coins}</div>
              </div>
            </div>

            <button type="button" onClick={onResume} className="voxel-btn-primary rounded-xl py-2.5 text-sm font-bold">
              Tiếp tục chơi
            </button>
            <button type="button" onClick={onAdvanceSeason} className="voxel-btn-wood rounded-xl py-2.5 text-sm font-bold">
              Chuyển sang mùa tiếp theo
            </button>
            <button
              type="button"
              onClick={onSave}
              className="voxel-btn-wood rounded-xl py-2.5 text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4 text-[#288f44]" aria-hidden="true" />
              Lưu nông trại
            </button>
            <button type="button" onClick={onReset} className="voxel-btn-wood rounded-xl py-2.5 text-sm font-bold text-[#b8372a]">
              Chơi nông trại mới
            </button>
            <button type="button" onClick={onTitle} className="voxel-btn-wood rounded-xl py-2.5 text-sm font-bold">
              Về màn hình chính
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
