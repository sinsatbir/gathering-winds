// Tone: how the light of the scene, far brighter than any screen, becomes screen colours (Settings › Graphics › Tone, or T in flight).
// Each has its own exposure, measured so that changing the tone changes the look and not how bright the day is.
// three.js brings five of them; "AgX vivid" is AgX with more contrast and colour (power 1.35, saturation 1.4).
import * as THREE from 'three';

export const TONES = [
  { id: 'aces', label: 'ACES Filmic', three: THREE.ACESFilmicToneMapping, exposure: 0.85, hint: 'The game’s own look: strong contrast and rich colour, as in cinema films.' },
  { id: 'agx', label: 'AgX', three: THREE.AgXToneMapping, exposure: 1.15, hint: 'Soft and natural, like a photo: bright skies and sunsets fade gently and keep their detail.' },
  { id: 'vivid', label: 'AgX vivid', three: THREE.CustomToneMapping, exposure: 1.8, hint: 'AgX’s gentle highlights with deeper shadows and stronger colour.' },
  { id: 'neutral', label: 'Neutral', three: THREE.NeutralToneMapping, exposure: 1.25, hint: 'Colours closest to the map photos, with clear light and little film character.' },
  { id: 'classic', label: 'Classic film', three: THREE.CineonToneMapping, exposure: 1.15, hint: 'Like older film stock: a little faded, with muted greens and stone.' },
  { id: 'soft', label: 'Soft', three: THREE.ReinhardToneMapping, exposure: 2.0, hint: 'The least contrast: pale and airy.' },
];
export const toneOf = (id) => TONES.find((t) => t.id === id) || TONES[0];

const C = THREE.ShaderChunk, SRC = C.tonemapping_pars_fragment, OUT = 'color = AgXOutsetMatrix * color;', NONE = 'vec3 CustomToneMapping( vec3 color ) { return color; }', agx = SRC.slice(SRC.indexOf('vec3 AgXToneMapping('), SRC.indexOf('vec3 NeutralToneMapping('));
if (agx.includes(OUT) && SRC.includes(NONE)) C.tonemapping_pars_fragment = SRC.replace(NONE, agx.replace('AgXToneMapping', 'CustomToneMapping').replace(OUT,
  `color = pow( max( color, vec3( 0.0 ) ), vec3( 1.35 ) ); color = max( mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.4 ), vec3( 0.0 ) ); ${OUT}`));
else TONES.splice(2, 1);   // (a newer three.js that words it differently: do without that one)

// for our own passes, which choose by number (the number three.js gives each)
export const TONE_GLSL = /* glsl */`
  vec3 gwTone(vec3 c, float t) {
    return clamp(t < 2.5 ? ReinhardToneMapping(c) : t < 3.5 ? CineonToneMapping(c) : t < 4.5 ? ACESFilmicToneMapping(c) : t < 5.5 ? CustomToneMapping(c) : t < 6.5 ? AgXToneMapping(c) : NeutralToneMapping(c), 0.0, 1.0); }`;
