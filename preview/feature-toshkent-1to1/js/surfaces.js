// Road and pavement surfaces in world space (no texture tiling to see): large patches of older / newer asphalt,
// fine grain, thin cracks, and rain: the surface darkens and turns glossy as it gets wet and small puddles form
// in the low spots (a noise mask), which dry last. One uniform drives all of it: SURF.wet (0 dry .. 1 soaked),
// set by osmcity.updateEnv from the weather; it rises over minutes in rain and falls slowly afterwards.
import { Color } from 'three';
export const SURF = { wet: { value: 0 }, puddles: { value: 1 }, refl: { value: new Color(0.35, 0.4, 0.48) } };

const NOISE = /* glsl */`
float sH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sH(i), sH(i + vec2(1, 0)), u.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), u.x), u.y); }
float sF(vec2 p){ return sN(p) * 0.5 + sN(p * 2.03 + 7.1) * 0.25 + sN(p * 4.01 + 3.7) * 0.125 + sN(p * 8.03 + 1.3) * 0.0625; }
`;

// kind: 'asphalt' (roads) or 'paving' (sidewalks); strength of the effects differs
export function surfaceShader(material, kind = 'asphalt') {
  if (material.userData.surf) return material;
  material.userData.surf = kind;
  const asphalt = kind === 'asphalt';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = SURF.wet; shader.uniforms.uPud = SURF.puddles; shader.uniforms.uRefl = SURF.refl;
    shader.vertexShader = 'varying vec3 vSurfW;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vSurfW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'varying vec3 vSurfW;\nuniform float uWet; uniform float uPud; uniform vec3 uRefl;\n' + NOISE + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 sw = vSurfW.xz;
        float patchN = sF(sw * 0.035);                       // 30 m patches: older / newer surface
        float grain = sN(sw * 3.1) * 0.6 + sN(sw * 9.7) * 0.4;
        float tone = ${asphalt ? 'mix(0.84, 1.12, patchN) * mix(0.93, 1.06, grain)' : 'mix(0.92, 1.06, patchN)'};
        ${asphalt ? `// thin cracks: where a slow noise crosses 0.5, only in some places
        float cn = sN(sw * 0.33 + 11.0), crack = (1.0 - smoothstep(0.0, 0.012, abs(cn - 0.5))) * step(0.66, sN(sw * 0.07 + 3.0));
        tone *= 1.0 - 0.45 * crack;` : ''}
        // puddles in the low spots: only when it is properly wet
        float pud = smoothstep(0.64, 0.7, sF(sw * 0.09 + 5.0)) * smoothstep(0.35, 0.9, uWet) * uPud;
        float wetK = uWet * ${asphalt ? '0.42' : '0.3'} + pud * 0.18;
        diffuseColor.rgb *= tone * (1.0 - wetK);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor * mix(0.92, 1.05, grain), ${asphalt ? '0.32' : '0.45'}, smoothstep(0.0, 1.0, uWet));
        roughnessFactor = mix(roughnessFactor, 0.04, pud);
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // grain catches the light (dry); water fills it in (wet, puddles flat)
        float gx = sN(sw * 6.0 + vec2(0.05, 0.0)) - sN(sw * 6.0 - vec2(0.05, 0.0)), gz = sN(sw * 6.0 + vec2(0.0, 0.05)) - sN(sw * 6.0 - vec2(0.0, 0.05));
        normal = normalize(normal + (viewMatrix * vec4(gx, 0.0, gz, 0.0)).xyz * ${asphalt ? '0.35' : '0.2'} * (1.0 - pud) * (1.0 - 0.6 * uWet));
      `)
      .replace('#include <opaque_fragment>', `
        // wet sheen: the sky / street glow reflected at grazing angles (Fresnel); stronger in puddles
        float fres = pow(1.0 - clamp(abs(dot(normalize(-vViewPosition), normal)), 0.0, 1.0), 4.0);
        outgoingLight += uRefl * fres * (uWet * 0.22 + pud * 0.7);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'surf-' + kind;
  material.needsUpdate = true;
  return material;
}
