import * as THREE from 'three'
import { DARK_GLASS, SNOW, SNOW_GROUND, col } from './palette.ts'

export type TimeUniform = THREE.IUniform<number>

/** Alle Lichterketten an bzw. aus (Grenze ganz rechts bzw. ganz links). */
export const STRINGS_ON = 1e9
export const STRINGS_OFF = -1e9

/**
 * Schalter für alle Lichterketten an Häusern und Bäumen – gemeinsam für jedes Leuchtmaterial.
 * Der Wert ist eine Grenze entlang der Straße (Welt-x): Lämpchen links davon leuchten. So können
 * die Ketten nach dem Lichterketten-Schlamassel (Haus 3) Haus für Haus angehen.
 */
export const STRING_LIGHTS: THREE.IUniform<number> = { value: STRINGS_ON }

const GLOW_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPower;
uniform float uDim;
uniform vec3 uGlassOff;
uniform float uStrings;
attribute vec3 aGlow;
attribute float aString;
attribute vec2 aSize;
varying vec3 vColor;
#ifdef HALO
  varying vec2 vUv;
#endif
#include <fog_pars_vertex>

void main() {
  // Ausgeschaltet: Lichterketten verschwinden ganz, Laternen glimmen nur schwach.
  bool off = aString > 0.5 && (modelMatrix * vec4(position, 1.0)).x > uStrings;
  bool hide = off && aString < 1.5;
  if (hide) {
    vColor = vec3(0.0);
    #ifdef HALO
      vUv = vec2(0.5);
    #endif
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float speed = 1.3 + fract(aGlow.x * 0.731) * 2.4;
  float wave = 0.5 + 0.5 * sin(uTime * speed + aGlow.x);
  vec3 lit = color * (1.0 - aGlow.y * wave);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  // Gedimmte Laterne: Glas und Lichtschein nur zu einem Bruchteil.
  float dimmed = off ? 0.28 : 1.0;
  #ifdef HALO
    vColor = lit * mix(mix(uDim, 1.0, uPower), uPower, aGlow.z) * dimmed * dimmed;
    vUv = uv;
    // Billboards: zur Kamera aufspannen und ein Stück vorziehen, damit Wände sie nicht anschneiden.
    mvPosition.xy += (uv - 0.5) * aSize;
    mvPosition.z += min(aSize.x, 1.0) * 0.6;
  #else
    vec3 asleep = mix(color * uDim, uGlassOff, aGlow.z);
    vColor = mix(asleep, lit, uPower) * dimmed;
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const GLOW_FRAGMENT = /* glsl */ `
uniform float uFogAmount;
varying vec3 vColor;
#ifdef HALO
  varying vec2 vUv;
#endif
#include <fog_pars_fragment>

void main() {
  gl_FragColor = linearToOutputTexel(vec4(vColor, 1.0));
  #ifdef HALO
    float falloff = max(0.0, 1.0 - length(vUv - 0.5) * 2.0);
    gl_FragColor.rgb *= falloff * falloff;
  #endif
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    fogFactor *= uFogAmount;
    #ifdef HALO
      gl_FragColor.rgb *= 1.0 - fogFactor;
    #else
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    #endif
  #endif
}
`

export interface GlowMaterialOptions {
  /** Lichthof: weich auslaufend und additiv statt deckend. */
  halo?: boolean
  /** Wie stark Nebel das Licht schluckt (0 = leuchtet durch den Nebel). */
  fogAmount?: number
  /** Helligkeit der Lichterketten, solange ein Haus noch schläft. */
  dim?: number
}

/**
 * Selbstleuchtendes Material für Fenster, Lämpchen und Lichthöfe.
 * `uPower` blendet ein Haus zwischen „schläft“ (0) und „wach“ (1) über.
 */
export function createGlowMaterial(
  time: TimeUniform,
  options: GlowMaterialOptions = {},
): THREE.ShaderMaterial {
  const halo = options.halo ?? false
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: time,
      uStrings: STRING_LIGHTS,
      uPower: { value: 1 },
      uDim: { value: options.dim ?? 0.42 },
      uGlassOff: { value: new THREE.Color(DARK_GLASS) },
      uFogAmount: { value: options.fogAmount ?? 1 },
    },
    defines: halo ? { HALO: '' } : {},
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    vertexColors: true,
    fog: true,
    ...(halo
      ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }
      : {}),
  })
}

/**
 * Tauwetter: 0 = alles verschneit, 1 = fast aller Schnee weg. Wer die Schneekugel im Fenster
 * von Haus 22 schüttelt, wirbelt den Schnee der Straße auf – danach sinkt er langsam zurück.
 * Gemeinsam für jedes Standardmaterial.
 */
export const SNOW_THAW: THREE.IUniform<number> = { value: 0 }

/**
 * Wie weit der Schnee schon zurückgesunken ist (0 … 1; −1 = noch gar nicht). Er sammelt sich
 * überall zugleich: Boden und Dächer bekommen erst eine feine Puderschicht, die sich schließt.
 */
export const SNOW_REFILL: THREE.IUniform<number> = { value: -1 }

/**
 * Dicke der Schneedecke auf Dächern, Fensterbänken, Tannen und Haufen (0 … 1 = voll). Sie wird
 * beim Schütteln dünn und wächst danach überall gleichzeitig wieder – mit etwas Zufall je Stelle.
 */
export const SNOW_DEPTH: THREE.IUniform<number> = { value: 1 }

/** Was unter dem Schnee zum Vorschein kommt: Wintergras und nasse Erde. */
const BARE_GRASS = new THREE.Color('#4f5d45')
const BARE_EARTH = new THREE.Color('#5e5140')

const GROW_VERTEX = /* glsl */ `
#include <begin_vertex>
// 1 = Schnee auf Dingen (taut weg), 2 = Schnee auf dem Boden (darunter kommt Gras zum Vorschein).
vThawSnow = distance(color.rgb, uThawSnow) < 0.002 ? 1.0 : distance(color.rgb, uThawGround) < 0.002 ? 2.0 : 0.0;
if (vThawSnow > 0.5 && vThawSnow < 1.5 && uDepth < 0.999) {
  // Die Schneedecke ist überall gleich dünn bzw. wächst überall zugleich – hier und da etwas
  // schneller. Der Zufall ändert sich nur sanft über das Dach, damit Platten und Wülste an
  // First und Knick weiter bündig aneinanderstoßen. Ganz verschwindet die Decke nie in der
  // Form, sonst flimmert sie auf dem Dach.
  float jitter = thawNoise(position.xz * 0.6 + position.y * 0.35);
  float grow = clamp(uDepth * 1.2 - 0.2 * jitter, 0.12, 1.0);
  transformed += aGrow * (1.0 - grow);
}
`

const THAW_VERTEX = /* glsl */ `
#include <fog_vertex>
vec4 thawWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  thawWorld = instanceMatrix * thawWorld;
#endif
thawWorld = modelMatrix * thawWorld;
vThawPosition = thawWorld.xyz;
`

const THAW_FRAGMENT = /* glsl */ `
#include <color_fragment>
if (uThaw > 0.001 && vThawSnow > 0.5) {
  // Flecken statt einer Linie: Wo das Rauschen unter dem Tauwert liegt, ist der Schnee weg.
  float thawPatch = thawNoise(vThawPosition.xz * 0.8) * 0.65 + thawNoise(vThawPosition.xz * 2.7 + 5.0) * 0.35;
  if (thawPatch < uThaw) {
    // Beim Zurücksinken: Überall zugleich fällt erst feiner Puder, der sich nach und nach
    // schließt – die Körnung sorgt für unregelmäßige Ränder.
    float dust = thawNoise(vThawPosition.xz * 7.0 + vThawPosition.y * 5.0);
    float cover = clamp((uRefill * 2.2 - 0.9 * dust) / 0.4, 0.0, 1.0);
    if (vThawSnow > 1.5) {
      // Den Boden gibt es weiter – das Gras darunter wird wieder weiß.
      vec3 bare = mix(uBareGrass, uBareEarth, thawNoise(vThawPosition.xz * 1.9 + 11.0));
      diffuseColor.rgb = mix(bare, diffuseColor.rgb, cover);
    } else if (cover < 0.5) {
      // Dächer, Fensterbänke, Haufen: Wo noch kein Puder liegt, ist der Schnee weg.
      // Wie dick er danach wird, regelt SNOW_DEPTH.
      discard;
    }
  }
}
`

/** Weiches Rauschen (0 … 1) – im Vertex- wie im Fragment-Shader. */
const NOISE = /* glsl */ `
float thawHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float thawNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(thawHash(i), thawHash(i + vec2(1.0, 0.0)), u.x), mix(thawHash(i + vec2(0.0, 1.0)), thawHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`

const THAW_VERTEX_PARS = /* glsl */ `
uniform vec3 uThawSnow;
uniform vec3 uThawGround;
uniform float uDepth;
attribute vec3 aGrow;
varying float vThawSnow;
varying vec3 vThawPosition;
${NOISE}
`

const THAW_NOISE = /* glsl */ `
uniform float uThaw;
uniform float uRefill;
uniform vec3 uBareGrass;
uniform vec3 uBareEarth;
varying float vThawSnow;
varying vec3 vThawPosition;
${NOISE}
`

/** Beleuchtetes Standardmaterial – alle Farben stecken in den Eckpunkten. Schnee kann tauen. */
export function createSolidMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uThaw = SNOW_THAW
    shader.uniforms.uRefill = SNOW_REFILL
    shader.uniforms.uDepth = SNOW_DEPTH
    shader.uniforms.uThawSnow = { value: col(SNOW) }
    shader.uniforms.uThawGround = { value: col(SNOW_GROUND) }
    shader.uniforms.uBareGrass = { value: BARE_GRASS }
    shader.uniforms.uBareEarth = { value: BARE_EARTH }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${THAW_VERTEX_PARS}`)
      .replace('#include <begin_vertex>', GROW_VERTEX)
      .replace('#include <fog_vertex>', THAW_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${THAW_NOISE}`)
      .replace('#include <color_fragment>', THAW_FRAGMENT)
  }
  return material
}

/**
 * Additive Materialien sollen im Nebel verblassen statt die Nebelfarbe
 * aufzuaddieren (sonst würden ferne Lichter zu hellen Flecken).
 */
export function fadeInFog<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      /* glsl */ `
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #else
          float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor.rgb *= 1.0 - fogFactor;
      #endif
      `,
    )
  }
  return material
}
