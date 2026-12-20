/**
 * Ultra-lightweight pixel-art Burn The Chat mascot (~2 KB inline SVG).
 * Animated purely via CSS transform/opacity keyframes (0 JS timers, 0 canvas, 0 extra memory).
 */
export function renderMascotSvg(width = 28): string {
  const height = Math.round((width * 34) / 26);
  return `<svg class="btc-mascot-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 34" width="${width}" height="${height}" shape-rendering="crispEdges" aria-hidden="true">
  <!-- Pixel Flame Hair -->
  <g class="btc-flame">
    <rect x="12" y="0" width="2" height="2" fill="#E2241B" />
    <rect x="11" y="2" width="3" height="2" fill="#FF4D1C" />
    <rect x="9" y="4" width="6" height="2" fill="#FF4D1C" />
    <rect x="16" y="4" width="2" height="2" fill="#FF4D1C" />
    <rect x="7" y="6" width="11" height="2" fill="#FF4D1C" />
    <rect x="6" y="8" width="14" height="3" fill="#FF4D1C" />
    <!-- Mid Marigold Flame -->
    <rect x="11" y="4" width="3" height="2" fill="#FFC531" />
    <rect x="9" y="6" width="7" height="2" fill="#FFC531" />
    <rect x="7" y="8" width="11" height="3" fill="#FFC531" />
    <!-- Hot Yellow Core -->
    <rect x="10" y="7" width="5" height="2" fill="#FFF06A" />
    <rect x="9" y="9" width="8" height="2" fill="#FFF06A" />
  </g>

  <!-- Head + Face -->
  <g class="btc-head">
    <!-- Outer dark outline -->
    <rect x="5" y="10" width="16" height="1" fill="#140D0A" />
    <rect x="4" y="11" width="18" height="1" fill="#140D0A" />
    <rect x="3" y="12" width="20" height="10" fill="#140D0A" />
    <rect x="4" y="22" width="18" height="1" fill="#140D0A" />
    <rect x="5" y="23" width="16" height="1" fill="#140D0A" />

    <!-- Crimson left 3D side + Orange bezel -->
    <rect x="4" y="12" width="2" height="10" fill="#C92A2A" />
    <rect x="5" y="11" width="16" height="1" fill="#FF5A1F" />
    <rect x="6" y="12" width="16" height="10" fill="#FF5A1F" />
    <rect x="5" y="22" width="16" height="1" fill="#D94216" />

    <!-- Warm Cream Face Screen -->
    <rect x="7" y="12" width="13" height="10" fill="#FFE7BD" />
    <rect x="6" y="13" width="15" height="8" fill="#FFE7BD" />
    <rect x="7" y="12" width="13" height="1" fill="#FFF4DC" />

    <!-- Rosy Cheeks -->
    <rect x="7" y="18" width="2" height="2" fill="#F98B7C" />
    <rect x="18" y="18" width="2" height="2" fill="#F98B7C" />

    <!-- Cute Smile -->
    <rect x="12" y="19" width="3" height="1" fill="#8C2D19" />

    <!-- Blinking Eyes -->
    <g class="btc-eyes">
      <rect x="9" y="15" width="2" height="3" fill="#1B110E" />
      <rect x="10" y="15" width="1" height="1" fill="#FFF3E1" />
      <rect x="16" y="15" width="2" height="3" fill="#1B110E" />
      <rect x="17" y="15" width="1" height="1" fill="#FFF3E1" />
    </g>
  </g>

  <!-- Body, Arms, Legs & Furnace Belly -->
  <g class="btc-body">
    <!-- Body Outline -->
    <rect x="6" y="24" width="14" height="7" fill="#140D0A" />
    <rect x="4" y="26" width="2" height="3" fill="#140D0A" />
    <rect x="20" y="26" width="2" height="3" fill="#140D0A" />
    <rect x="7" y="31" width="4" height="3" fill="#140D0A" />
    <rect x="15" y="31" width="4" height="3" fill="#140D0A" />

    <!-- Cream Body & Limbs -->
    <rect x="7" y="24" width="12" height="6" fill="#F8D8A8" />
    <rect x="7" y="24" width="12" height="1" fill="#D9AF7A" />
    <rect x="5" y="26" width="2" height="2" fill="#FFE4B8" />
    <rect x="19" y="26" width="2" height="2" fill="#FFE4B8" />
    <rect x="8" y="30" width="2" height="3" fill="#F8D8A8" />
    <rect x="16" y="30" width="2" height="3" fill="#F8D8A8" />

    <!-- Glowing Furnace Core on Belly -->
    <rect x="11" y="25" width="5" height="4" fill="#140D0A" />
    <g class="btc-belly-glow">
      <rect x="12" y="26" width="1" height="2" fill="#FF4D1C" />
      <rect x="13" y="26" width="1" height="2" fill="#FFC531" />
      <rect x="14" y="26" width="1" height="2" fill="#FF4D1C" />
    </g>
  </g>
</svg>`;
}
