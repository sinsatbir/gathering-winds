// Google Photorealistic 3D Tiles (optional, city maps): the real city as Google's photogrammetry
// mesh, streamed from the Map Tiles API with the player's own API key. Placed in game coordinates
// by the ECEF -> game matrix from meta.json (tools/chicago_ecef.py), with the Earth's curvature
// added back per vertex. While it shows, the map's own ground, water, buildings and trees are
// hidden; the flight still uses the map's terrain and building heights.
// Needs the internet (it does not load inside the claude.ai page) and shows Google's attribution.
import * as THREE from 'three';
import { ECEF, ECEF_CURVE } from './world.js';
import { NOISE_TEX, ATMOS } from './glsl.js';

export async function startPhotoreal({ scene, camera, renderer, key, uniforms, onAttribution }) {
  if (!ECEF || !key) return null;
  const [{ TilesRenderer }, { GoogleCloudAuthPlugin }, { GLTFExtensionsPlugin, TileCompressionPlugin, UnloadTilesPlugin }, { DRACOLoader }] = await Promise.all([
    import('3d-tiles-renderer/three'), import('3d-tiles-renderer/core/plugins'), import('3d-tiles-renderer/three/plugins'),
    import('three/examples/jsm/loaders/DRACOLoader.js'),
  ]);
  const tiles = new TilesRenderer();
  tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: key, autoRefreshToken: true }));
  const draco = new DRACOLoader().setDecoderPath(new URL('draco/', document.baseURI).href);
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new UnloadTilesPlugin());
  tiles.errorTarget = 10;
  tiles.group.matrixAutoUpdate = false;
  tiles.group.matrix.fromArray(ECEF);
  tiles.group.matrixWorldNeedsUpdate = true;
  const [CX, CZ, R] = ECEF_CURVE || [0, 0, 6371000];
  // unlit photo textures, lit like the map's own aerial photo (so time of day and weather still show),
  // with the Earth's curvature restored and the same haze
  const light = new THREE.Color(1, 1, 1);
  tiles.addEventListener('load-model', ({ scene: s }) => {
    s.traverse((o) => {
      if (!o.isMesh) return;
      const old = o.material;
      const m = new THREE.MeshBasicMaterial({ map: old.map || null, color: light });
      m.onBeforeCompile = (sh) => {
        // the game's haze, as on every other surface (world position passed to the fragment shader)
        for (const k of ['uSunDir', 'uSunColor', 'uSkyColor', 'uHaze', 'uFogDensity', 'uTime', 'uCloudWind', 'uCloudCover', 'uNoiseTex']) sh.uniforms[k] = uniforms[k];
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vHW;\n${NOISE_TEX}\n${ATMOS}`)
          .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vHW);');
        sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
          vec4 mvPosition = vec4( transformed, 1.0 );
          mvPosition = modelMatrix * mvPosition;
          vec2 dc = mvPosition.xz - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)});
          mvPosition.y += dot(dc, dc) / ${(2 * R).toFixed(1)};
          vHW = mvPosition.xyz;
          mvPosition = viewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      };
      o.material = m; old.dispose && old.dispose();
      o.frustumCulled = true;
    });
  });
  tiles.setCamera(camera);
  tiles.setResolutionFromRenderer(camera, renderer);
  scene.add(tiles.group);
  let attrAt = 0;
  return {
    tiles,
    update() {
      const pl = uniforms.uPhotoLight.value;
      light.setRGB(pl.x * 0.92, pl.y * 0.92, pl.z * 0.92);
      camera.updateMatrixWorld();
      tiles.setResolutionFromRenderer(camera, renderer);
      tiles.update();
      const now = performance.now();
      if (onAttribution && now - attrAt > 2000) {
        attrAt = now;
        const a = tiles.getAttributions ? tiles.getAttributions() : [];
        onAttribution(a.map((x) => x.value).filter((v) => typeof v === 'string').join(' · '));
      }
    },
    dispose() { scene.remove(tiles.group); tiles.dispose(); },
  };
}
