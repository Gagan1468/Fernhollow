export const BOTANICAL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uResolutionRatio;
  uniform vec2 uMouse;
  uniform float uHover;
  uniform float uIsLeaf;
  uniform float uPointScale;

  attribute float aSize;
  attribute float aSeed;
  attribute float aCell;
  attribute vec3 aColor;
  attribute vec3 aDisperse;

  varying float vCell;
  varying float vAlpha;
  varying float vCursorGlow;
  varying float vDepth;
  varying float vHover;
  varying float vSeed;
  varying vec3 vColor;

  void main() {
    vCell = aCell;
    vColor = aColor;
    vSeed = aSeed;
    vHover = uHover;

    // Gentle nocturnal breeze sway
    vec3 pos = position;
    float sway = sin(uTime * 0.9 + aSeed * 18.0 + pos.x * 0.15) * 0.16;
    float swayZ = cos(uTime * 0.75 + aSeed * 14.0 + pos.z * 0.15) * 0.14;
    pos.x += sway * (1.0 - uIsLeaf * 0.35);
    pos.z += swayZ * (1.0 - uIsLeaf * 0.35);

    // Hover transition: disperse flowers outward into floating glowing particles
    float dispersePhase = uHover * uHover * (3.0 - 2.0 * uHover);
    vec3 floatOffset = aDisperse * dispersePhase * 12.0;
    floatOffset.y += dispersePhase * (2.2 + sin(uTime * 1.4 + aSeed * 25.0) * 1.1);
    pos += floatOffset;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(0.1, -mvPosition.z);
    vDepth = dist;

    // Bloom-in curve:
    // Flowers bloom from small to full size as they approach the camera.
    // Leaves grow in further back to frame the mid/far valley slopes.
    float bloomFactor;
    if (uIsLeaf > 0.5) {
      float nearGrow = smoothstep(4.0, 22.0, dist);
      float farFade = 1.0 - smoothstep(64.0, 105.0, dist);
      bloomFactor = mix(0.25, 1.05, nearGrow) * farFade;
    } else {
      float approachBloom = 1.0 - smoothstep(6.0, 44.0, dist);
      float nearSoft = smoothstep(1.4, 4.8, dist);
      float farBase = smoothstep(95.0, 35.0, dist);
      bloomFactor = (0.22 + 0.95 * approachBloom) * nearSoft * (0.38 + 0.62 * farBase);
    }

    // Shrink slightly into glowing motes during hover dispersion
    float hoverScale = mix(1.0, 0.52 + 0.25 * fract(aSeed * 7.13), dispersePhase);
    float computedSize = aSize * uPointScale * bloomFactor * hoverScale * uPixelRatio / max(dist, 2.5);
    gl_PointSize = clamp(computedSize, 0.0, 150.0 * uPixelRatio);

    vec4 clipPos = projectionMatrix * mvPosition;

    // Screen-space cursor repulsion & proximity glow
    vec2 ndc = clipPos.xy / max(clipPos.w, 0.0001);
    vec2 diff = ndc - uMouse;
    diff.x *= uResolutionRatio;
    float mouseDist = length(diff);

    float pushRadius = 0.42;
    float pushStrength = smoothstep(pushRadius, 0.0, mouseDist);
    pushStrength = pushStrength * pushStrength * 0.16 * (1.0 - dispersePhase * 0.4);

    vec2 pushDir = mouseDist > 0.0005 ? normalize(diff) : vec2(0.0, 1.0);
    pushDir.x /= max(uResolutionRatio, 0.001);

    clipPos.xy += pushDir * pushStrength * clipPos.w;

    vCursorGlow = smoothstep(0.36, 0.0, mouseDist) * (1.0 - uIsLeaf * 0.65);

    // Distance & near-plane alpha
    float nearFade = smoothstep(1.1, 3.6, dist);
    float farFade = 1.0 - smoothstep(68.0, 112.0, dist);
    vAlpha = nearFade * farFade;

    gl_Position = clipPos;
  }
`;

export const BOTANICAL_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uCols;
  uniform float uRows;
  uniform float uIsLeaf;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying float vCell;
  varying float vAlpha;
  varying float vCursorGlow;
  varying float vDepth;
  varying float vHover;
  varying float vSeed;
  varying vec3 vColor;

  void main() {
    if (vAlpha <= 0.01) discard;

    // Subtle per-sprite rotation in point coordinates
    vec2 centered = gl_PointCoord - 0.5;
    float angle = (vSeed - 0.5) * 1.4;
    float c = cos(angle);
    float s = sin(angle);
    vec2 rotUv = vec2(
      centered.x * c - centered.y * s,
      centered.x * s + centered.y * c
    ) + 0.5;

    if (rotUv.x < 0.0 || rotUv.x > 1.0 || rotUv.y < 0.0 || rotUv.y > 1.0) discard;

    float col = mod(vCell, uCols);
    float row = floor(vCell / uCols);
    vec2 atlasUv = vec2(
      (col + rotUv.x) / uCols,
      1.0 - (row + 1.0 - rotUv.y) / uRows
    );

    vec4 tex = texture2D(uAtlas, atlasUv);

    // During hover transition, flowers morph into soft luminous glowing orbs
    float radialDist = length(centered) * 2.0;
    float orbAlpha = smoothstep(1.0, 0.05, radialDist);
    float orbCore = smoothstep(0.55, 0.0, radialDist);

    float finalAlpha = mix(tex.a, orbAlpha * (1.0 - uIsLeaf * 0.65), vHover * 0.88) * vAlpha;
    if (finalAlpha < 0.025) discard;

    vec3 baseColor = tex.rgb * vColor;
    // Glow warmer & brighter near the cursor
    vec3 glowTint = vec3(1.0, 0.94, 0.82);
    vec3 litColor = mix(baseColor, baseColor * 1.65 + glowTint * 0.42, vCursorGlow);

    // Floating particle core glow when hovering CTA
    vec3 particleColor = mix(vColor * 1.2, vec3(1.0, 0.95, 0.84), orbCore);
    vec3 colOut = mix(litColor, particleColor, vHover * 0.82);

    // Nocturnal exponential depth fog
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
    colOut = mix(colOut, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(colOut, finalAlpha);
  }
`;

export const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uHover;
  uniform vec2 uMouse;
  uniform float uResolutionRatio;

  attribute float aSize;
  attribute float aSeed;

  varying float vAlpha;
  varying float vGlow;

  void main() {
    vec3 pos = position;
    pos.x += sin(uTime * 0.38 + aSeed * 31.0) * 1.4;
    pos.y += cos(uTime * 0.31 + aSeed * 19.0) * 0.9 + uHover * 1.6;
    pos.z += sin(uTime * 0.27 + aSeed * 23.0) * 1.4;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(0.5, -mvPosition.z);

    vec4 clipPos = projectionMatrix * mvPosition;
    vec2 ndc = clipPos.xy / max(clipPos.w, 0.0001);
    vec2 diff = ndc - uMouse;
    diff.x *= uResolutionRatio;
    float mouseDist = length(diff);

    vGlow = smoothstep(0.45, 0.0, mouseDist);

    float twinkle = 0.55 + 0.45 * sin(uTime * 1.8 + aSeed * 50.0);
    float distFade = smoothstep(1.2, 5.0, dist) * (1.0 - smoothstep(42.0, 82.0, dist));
    vAlpha = twinkle * distFade * (0.48 + 0.52 * uHover);

    gl_PointSize = clamp((aSize * (1.0 + uHover * 0.45) * uPixelRatio) / dist, 1.0, 32.0 * uPixelRatio);
    gl_Position = clipPos;
  }
`;

export const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSprite;
  varying float vAlpha;
  varying float vGlow;

  void main() {
    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.01) discard;
    vec3 col = mix(vec3(0.84, 0.90, 0.98), vec3(1.0, 0.95, 0.82), 0.55 + 0.45 * vGlow);
    gl_FragColor = vec4(col, a);
  }
`;

export const SplitRgbNoiseVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uHover: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVelocity;
    uniform float uHover;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float radial = length(center);

      // Subtle split-RGB chromatic aberration boosted gently by camera speed
      float splitAmount = (0.0014 + min(uVelocity * 0.006, 0.005)) * (0.45 + radial * 1.4);
      vec2 dir = radial > 0.0001 ? normalize(center) : vec2(0.0);

      float r = texture2D(tDiffuse, vUv + dir * splitAmount).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * splitAmount).b;
      vec3 color = vec3(r, g, b);

      // Fine organic film noise
      float grain = (hash12(vUv * 1200.0 + fract(uTime * 13.7)) - 0.5) * 0.032;
      color += grain;

      // Dynamic vignette: tightens as you move faster, opens softly when hovering
      float vignetteStrength = 0.42 + min(uVelocity * 0.48, 0.34) - uHover * 0.08;
      float vignette = smoothstep(0.88 - min(uVelocity * 0.14, 0.16), 0.22, radial);
      color *= mix(1.0 - vignetteStrength, 1.0, vignette);

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};
