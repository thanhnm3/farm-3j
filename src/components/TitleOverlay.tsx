import React from 'react';

interface TitleOverlayProps {
  hasSave: boolean;
  onStart: () => void;
  onNewGame: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ hasSave, onStart, onNewGame }) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Upper-left calm negative-space lockup over live orbiting voxel farm */}
      <div className="max-w-lg pointer-events-auto">
        <svg
          viewBox="0 0 460 128"
          className="w-[300px] sm:w-[400px] md:w-[440px] h-auto drop-shadow-[0_6px_0_rgba(22,14,8,0.85)]"
          role="img"
          aria-label="Khối Nông Trại"
        >
          {/* Voxel cube barn emblem */}
          <g transform="translate(8, 12)">
            {/* Top grass face */}
            <polygon points="34,6 64,21 34,36 4,21" fill="#78c456" stroke="#22170e" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Highlight pixel */}
            <polygon points="34,12 46,18 34,24 22,18" fill="#9de077" />
            {/* Left dirt face */}
            <polygon points="4,21 34,36 34,74 4,59" fill="#8f5d36" stroke="#22170e" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Left grass lip */}
            <polygon points="4,21 34,36 34,47 19,40 19,45 11,41 11,36 4,32" fill="#5da63f" />
            {/* Right dirt face */}
            <polygon points="64,21 34,36 34,74 64,59" fill="#6b4324" stroke="#22170e" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Right grass lip */}
            <polygon points="64,21 34,36 34,47 47,41 47,46 56,41 56,36 64,32" fill="#4b8c32" />
            {/* Tiny golden wheat sprout on top */}
            <rect x="30" y="-2" width="8" height="20" rx="1" fill="#f5c94c" stroke="#22170e" strokeWidth="2.5" />
            <rect x="22" y="2" width="8" height="10" rx="1" fill="#ffd966" stroke="#22170e" strokeWidth="2" />
            <rect x="38" y="4" width="8" height="9" rx="1" fill="#ffd966" stroke="#22170e" strokeWidth="2" />
          </g>

          {/* Wordmark plaque */}
          <text
            x="88"
            y="60"
            fill="#fff8e6"
            stroke="#24170c"
            strokeWidth="9"
            paintOrder="stroke fill"
            style={{ fontFamily: 'var(--font-display)', fontSize: '46px', fontWeight: 800, letterSpacing: '-0.02em' }}
          >
            KHỐI
          </text>
          <text
            x="88"
            y="108"
            fill="#f5cb5c"
            stroke="#24170c"
            strokeWidth="9"
            paintOrder="stroke fill"
            style={{ fontFamily: 'var(--font-display)', fontSize: '46px', fontWeight: 800, letterSpacing: '-0.02em' }}
          >
            NÔNG TRẠI
          </text>
        </svg>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="voxel-btn-primary rounded-md px-7 py-3 text-base font-bold tracking-tight whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hasSave ? 'Tiếp tục chơi' : 'Chơi ngay'}
          </button>

          {hasSave && (
            <button
              type="button"
              onClick={onNewGame}
              className="voxel-btn-wood rounded-md px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Nông trại mới
            </button>
          )}
        </div>
      </div>

      {/* Single flat, borderless control hint line in bottom safe margin */}
      <div className="text-center text-xs sm:text-sm font-medium text-[#fff5dc] voxel-text-stroke">
        WASD Di chuyển · Giữ Space / Click Làm việc dưới chân · Kéo chuột / Q/R Xoay góc nhìn · 1-6 Công cụ · T Máy cày 3×3 · E Cửa hàng
      </div>
    </div>
  );
};
