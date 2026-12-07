/* Ink seam from Codrops Seam Transitions, the "Canopy" page
   (https://github.com/codrops/SeamTransitions, MIT). The photograph bleeds
   down into the performances section and the page eats back up into it.
   Driven by native scroll so the rest of the page keeps its own scrolling.
   A later wavelength pattern can replace the fragment shader. */

(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const seamEl = document.querySelector('.seam');
  const hero = document.querySelector('.hero');
  const img = hero && hero.querySelector('.hero__bg img');
  const limit = document.querySelector('.seam-limit');
  if (!seamEl || !hero || !img || !limit) return;

  const MARGIN = 32;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hex(h) {
    const x = h.trim().replace('#', '');
    return [parseInt(x.slice(0, 2), 16) / 255, parseInt(x.slice(2, 4), 16) / 255, parseInt(x.slice(4, 6), 16) / 255];
  }
  function pos(token, size) {
    if (!token) return 0.5;
    if (token.endsWith('%')) return parseFloat(token) / 100;
    if (token === 'left' || token === 'top') return 0;
    if (token === 'right' || token === 'bottom') return 1;
    if (token === 'center') return 0.5;
    if (token.endsWith('px')) return parseFloat(token) / size;
    return 0.5;
  }

  const veil = [0.35, 0.2, 0.62, 0.08];
  function readVeil() {
    const style = getComputedStyle(hero);
    ['--veil-top', '--veil-mid', '--veil-stop', '--veil-bottom'].forEach((name, i) => {
      const value = parseFloat(style.getPropertyValue(name));
      if (!Number.isNaN(value)) veil[i] = value;
    });
  }

  const seam = {
    el: seamEl,
    hero,
    img,
    travel: 0,
    progress: 0,
    velocity: 0,
    veil,
    photo: {
      bleed(px) { hero.style.setProperty('--bleed', px + 'px'); },
    },
    room: {
      up() {
        const texts = [...hero.querySelector('.hero__content').children];
        const top = hero.getBoundingClientRect().top;
        const last = Math.max(...texts.map((text) => text.getBoundingClientRect().bottom - top));
        return Math.max(48, hero.offsetHeight - last - MARGIN);
      },
      down() {
        const section = limit.closest('section');
        const top = limit.getBoundingClientRect().top - section.getBoundingClientRect().top;
        // The padding above the title is breathing room. The ink only
        // frays a short way into it, so the title sits in clear space.
        return Math.max(24, Math.min(top - MARGIN, 120));
      },
    },
  };

  const header = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uEdge;
uniform float uTravel;
uniform float uProgress;
uniform float uVelocity;
uniform sampler2D uHero;
uniform vec4 uHeroBox;
uniform vec4 uVeil;
uniform vec2 uHeroSpan;
uniform vec3 uPaper;
in vec2 vPx;
out vec4 outColor;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v / 0.97;
}
vec3 photo(vec2 px) {
  vec2 uv = clamp((px - uHeroBox.xy) / uHeroBox.zw, 0.0, 1.0);
  vec3 raw = texture(uHero, uv).rgb;
  float t = clamp((px.y - uHeroSpan.x) / uHeroSpan.y, 0.0, 1.0);
  raw = mix(raw, vec3(0.439216, 0.352941, 0.243137), t * 0.14);
  vec3 tint = vec3(0.235294, 0.200000, 0.168627);
  float a = 0.0;
  if (t >= 0.78) {
    float u = (t - 0.78) / 0.22;
    tint = mix(vec3(0.360784, 0.290196, 0.203922), vec3(0.235294, 0.200000, 0.168627), u);
    a = mix(0.62, 1.0, u);
  } else if (t >= 0.62) {
    float u = (t - 0.62) / 0.16;
    tint = mix(vec3(0.541176, 0.439216, 0.298039), vec3(0.360784, 0.290196, 0.203922), u);
    a = mix(0.22, 0.62, u);
  } else if (t >= 0.42) {
    float u = (t - 0.42) / 0.20;
    tint = vec3(0.541176, 0.439216, 0.298039);
    a = 0.22 * u;
  }
  return mix(raw, tint, a);
}
vec4 paint(vec2 px, float h, vec3 dark) {
  float page = step(px.y, uEdge);
  float a = abs(h - page);
  float near = 1.0 - step(1.0, abs(px.y - uEdge));
  return mix(vec4(mix(dark, uPaper, page) * a, a), vec4(mix(uPaper, dark, h), 1.0), near);
}
`;

  const fragment = `
void main() {
  if (uProgress <= 0.0) { outColor = vec4(0.0); return; }
  vec2 px = vPx;
  float d = px.y - uEdge;
  float down = uSize.y - uEdge;
  float up = uEdge;
  vec2 q = (px + uTravel * vec2(0.08, 0.47)) / 300.0;
  vec2 w = vec2(fbm(q), fbm(q + vec2(5.2, 1.3)));
  float lobes = fbm(q * 1.2 + 2.2 * w);
  float fray = fbm(px / 24.0 + 3.0 * w);
  float runs = pow(fbm(vec2(px.x / 26.0, (px.y - uTravel * 0.16) / 140.0)), 3.0);
  float g = (lobes - 0.42) * 2.8 + (fray - 0.5) * 0.35 + runs * 0.9;
  float spread = smoothstep(0.0, 0.35, uProgress) + min(abs(uVelocity) / 3000.0, 0.35);
  float reach = g > 0.0 ? down * tanh(g * spread * 0.9) : -up * tanh(-g * spread * 0.5);
  float s = d - reach;
  float soft = max((0.8 + min(abs(uVelocity) * 0.004, 8.0)) * smoothstep(0.0, 0.03, uProgress), 0.001);
  float h = 1.0 - smoothstep(-soft, soft, s);
  float rim = 1.0 - smoothstep(0.0, 14.0, -s);
  vec3 dark = photo(px) * (1.0 - 0.45 * rim * step(0.0, d));
  outColor = paint(px, h, dark);
}`;

  const vertex = `#version 300 es
uniform vec2 uSize;
out vec2 vPx;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vPx = vec2(p.x, 1.0 - p.y) * uSize;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  function coverBox() {
    const ir = img.getBoundingClientRect();
    const cr = seamEl.getBoundingClientRect();
    const w = ir.width;
    const h = ir.height;
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const parts = getComputedStyle(img).objectPosition.trim().split(/\s+/);
    const fx = pos(parts[0], w);
    const fy = pos(parts[1] || 'center', h);
    return [ir.left + (w - dw) * fx - cr.left, ir.top + (h - dh) * fy - cr.top, dw, dh];
  }

  function compile(gl, vs, fs) {
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  }

  const paper = hex(getComputedStyle(document.documentElement).getPropertyValue('--paper') || '#191919');
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  seamEl.append(canvas);

  let program;
  try {
    program = compile(gl, vertex, header + fragment);
  } catch (error) {
    console.warn(error);
    canvas.remove();
    return;
  }
  gl.useProgram(program);
  const loc = {};
  const uniforms = { uTravel: 0, uProgress: 0, uVelocity: 0, uPaper: paper };

  function resize() {
    readVeil();
    const above = Math.round(seam.room.up());
    const below = Math.round(seam.room.down());
    seamEl.style.setProperty('--above', above + 'px');
    seamEl.style.setProperty('--below', below + 'px');
    document.documentElement.style.setProperty('--hero', hero.offsetHeight + 'px');
    seam.photo.bleed(below);
    const width = seamEl.clientWidth || innerWidth;
    const height = above + below;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    uniforms.uSize = [width, height];
    uniforms.uEdge = above;
    uniforms.uHeroSpan = [above - hero.offsetHeight, hero.offsetHeight];
    uniforms.uVeil = veil.slice();
    uniforms.uHeroBox = coverBox();
  }

  function draw() {
    uniforms.uTravel = seam.travel;
    uniforms.uProgress = seam.progress;
    uniforms.uVelocity = seam.velocity;
    uniforms.uHeroBox = coverBox();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    for (const [name, value] of Object.entries(uniforms)) {
      const at = (loc[name] ??= gl.getUniformLocation(program, name));
      if (at === null) continue;
      if (typeof value === 'number') gl.uniform1f(at, value);
      else gl['uniform' + value.length + 'fv'](at, value);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function upload() {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, 'uHero'), 0);
    gl.disable(gl.DEPTH_TEST);
    resize();
    draw();
  }

  let lastY = scrollY;
  let lastT = performance.now();
  function frame(now) {
    const y = scrollY;
    const speed = (y - lastY) / Math.max((now - lastT) / 1000, 1 / 120);
    lastY = y;
    lastT = now;
    seam.velocity = lerp(seam.velocity, speed, 0.3);
    if (Math.abs(seam.velocity) < 2) seam.velocity = 0;
    const heroH = hero.offsetHeight;
    seam.travel = y + innerHeight - heroH;
    seam.progress = clamp(seam.travel / innerHeight, 0, 1);
    const top = seamEl.getBoundingClientRect().top;
    const inView = top < innerHeight && top + seamEl.offsetHeight > 0;
    if (inView) draw();
    requestAnimationFrame(frame);
  }

  const start = () => {
    if (!img.naturalWidth) return;
    upload();
    addEventListener('resize', () => { resize(); draw(); });
    requestAnimationFrame(frame);
  };
  if (img.complete && img.naturalWidth) start();
  else img.addEventListener('load', start, { once: true });
  document.fonts.ready.then(() => {
    if (!img.naturalWidth || !canvas.isConnected) return;
    resize();
    draw();
  });
})();
