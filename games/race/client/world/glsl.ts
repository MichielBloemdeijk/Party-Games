// Pieces of shader that more than one place uses.

/** A number from 0 to 1 for every point, made with a sine. */
export const HS = "float hs(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }";
/** The same without a sine. */
export const RND = "float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }";
/** A look into the noise picture. The shader has to declare `uniform sampler2D noise` first. */
export const NZ = "vec4 nz(vec2 p) { return texture2D(noise, p); }";
