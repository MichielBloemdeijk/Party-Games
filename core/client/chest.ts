import { el } from "./dom.ts";

/** The lid, latch and case move separately. This draws no extra WebGL scene on a phone. */
export function chest(): HTMLElement {
  const box = el("div", { className: "chest", ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 260 210" fill="none" stroke="#24154a" stroke-linejoin="round" stroke-width="5">
    <ellipse cx="130" cy="189" rx="112" ry="15" fill="#190c49" opacity=".6" stroke="none"/>
    <path d="M22 84 56 56H204L238 84 223 165 130 190 37 165Z" fill="#401a75"/>
    <path d="M23 85 60 60H200L237 85 130 115Z" fill="#fff492" stroke="#ffba32"/>
    <path d="M23 85 130 100 237 85 231 167Q230 176 221 178L130 198 39 178Q30 176 29 167Z" fill="#7246dd"/>
    <path d="M130 102 235 87 229 168 130 194Z" fill="#42258c" stroke="none"/>
    <path d="M29 145 130 163 231 145 229 171 130 197 31 173Z" fill="#e47722"/>
    <path d="M29 143 130 161 231 143 230 160 130 182 30 161Z" fill="#ffbf30"/>
    <path d="M30 147 130 165 230 147" stroke="#ffef93" stroke-width="4"/>
    <path d="M42 86 65 90 69 178 46 174ZM194 90 217 86 212 174 189 178Z" fill="#ffb02d"/>
    <path d="M48 102 51 164M200 100 196 168" stroke="#ffe88b" stroke-width="5"/>
    <path d="M76 118 101 123M159 123 183 118M76 131 101 136M159 136 183 131" stroke-linecap="round"/>
    <g class="case-lid">
      <path d="M17 56 54 18 204 18 243 56 242 97 130 115 18 97Z" fill="#ed7936"/>
      <path d="M17 55 54 16H204L243 55 130 68Z" fill="#ffdb4f"/>
      <path d="M25 51 58 22H201L232 51 130 61Z" fill="#fff18c" stroke="none"/>
      <path d="M17 56 130 68 243 56 242 87 130 104 18 87Z" fill="#ffb62b"/>
      <path d="M28 64 129 75 235 63" stroke="#ffe982" stroke-width="6"/>
      <path d="M36 58 67 16 90 16 66 62V104L37 100ZM194 62 170 16 193 16 224 58 223 100 194 104Z" fill="#9567ff"/>
      <path d="M42 61 71 20M200 62 178 20" stroke="#ceadff"/>
    </g>
    <g class="case-lock">
      <path d="M97 80 130 63 163 80 163 124 130 144 97 124Z" fill="#f97324"/>
      <path d="M97 74 130 57 163 74 163 116 130 136 97 116Z" fill="#ffda38"/>
      <path d="M130 71 137 87 155 89 142 102 145 120 130 111 115 120 118 102 105 89 123 87Z" stroke-width="4" fill="#fffbe0"/>
    </g>
  </svg>`;
  return box;
}

/** A goodie bag with a star, tied with a string. */
export function bag(): HTMLElement {
  const box = el("div", { className: "chest bag", ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 260 210" fill="none" stroke="#24154a" stroke-linejoin="round" stroke-linecap="round" stroke-width="6">
    <ellipse cx="130" cy="190" rx="92" ry="14" fill="#190c49" opacity=".6" stroke="none"/>
    <path d="M100 62Q78 40 84 18 104 28 114 14 130 30 146 14 156 28 178 18 182 40 160 62Z" fill="#ffd1b0"/>
    <path d="M100 62Q92 44 98 30M160 62Q168 44 162 30M130 60V32" stroke-width="4" stroke="#e28a5a"/>
    <path d="M100 62H160Q214 104 212 152 208 194 130 194 52 194 48 152 46 104 100 62Z" fill="#ff7a4d"/>
    <path d="M66 128Q76 98 104 78" stroke="#ffb795" stroke-width="10"/>
    <path d="M60 164Q84 184 130 185 180 184 202 162 194 190 130 191 68 190 60 164Z" fill="#d94f2a" stroke="none"/>
    <path d="M94 62Q130 76 166 62" stroke="#24154a" stroke-width="17"/><path d="M94 62Q130 76 166 62" stroke="#ffd53d" stroke-width="8"/>
    <path d="M150 70Q168 82 164 102M154 69Q180 74 186 92" stroke="#24154a" stroke-width="12"/><path d="M150 70Q168 82 164 102M154 69Q180 74 186 92" stroke="#ffd53d" stroke-width="5"/>
    <path d="M126 98 137 121 162 124 144 142 149 168 126 155 103 168 108 142 90 124 115 121Z" fill="#fffbe0" stroke-width="5"/>
  </svg>`;
  return box;
}
