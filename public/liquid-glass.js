(function () {
  'use strict';

  var MAX_PIXELS = 2000000;

  var VERT_SRC = [
    '#version 300 es',
    'layout(location = 0) in vec2 aPos;',
    'void main() {',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG_SRC = [
    '#version 300 es',
    'precision highp float;',
    'out vec4 outColor;',
    '',
    'uniform vec2 uRes;',
    'uniform vec2 uDev;',
    'uniform float uTime;',
    'uniform sampler2D uText;',
    'uniform vec2 uLead;',
    'uniform float uLeadR;',
    'uniform vec2 uLeadVel;',
    'uniform vec4 uSats[4];',
    'uniform vec2 uLight;',
    'uniform vec3 uRipple;',
    'uniform float uPortrait;',
    '',
    'const vec3 PAPER = vec3(0.949, 0.945, 0.961);',
    'const vec3 GRAPHITE = vec3(0.161, 0.149, 0.227);',
    'const vec3 APRICOT = vec3(1.0, 0.549, 0.302);',
    'const vec3 VIOLET = vec3(0.420, 0.361, 1.0);',
    'const vec3 SKY = vec3(0.098, 0.761, 1.0);',
    '',
    'float gridLine(float coord, float spacing, float width, float aa) {',
    '  float m = abs(fract(coord / spacing - 0.5) - 0.5) * spacing;',
    '  return 1.0 - smoothstep(width * 0.5 - aa, width * 0.5 + aa, m);',
    '}',
    '',
    'float poolFalloff(vec2 q, vec2 centerNorm, float radius) {',
    '  vec2 c = centerNorm * uRes;',
    '  float x = length(q - c) / radius;',
    '  return pow(clamp(1.0 - x, 0.0, 1.0), 2.0);',
    '}',
    '',
    'vec3 scene(vec2 q) {',
    '  float W = max(uRes.x, 1.0);',
    '  float H = max(uRes.y, 1.0);',
    '  float m = min(W, H);',
    '  float t = uTime;',
    '  float por = uPortrait;',
    '',
    '  vec3 col = PAPER;',
    '',
    '  float aspect = W / H;',
    '  vec2 vq = (q / uRes - 0.5) * vec2(aspect, 1.0);',
    '  col *= 1.0 - 0.035 * smoothstep(0.4, 1.05, length(vq));',
    '',
    '  float aa = max(W / max(uDev.x, 1.0), 0.35);',
    '  float gx = gridLine(q.x, 32.0, 1.0, aa);',
    '  float gy = gridLine(q.y, 32.0, 1.0, aa);',
    '  float gf = max(gx, gy);',
    '  float mgx = gridLine(q.x, 160.0, 1.25, aa);',
    '  float mgy = gridLine(q.y, 160.0, 1.25, aa);',
    '  float gm = max(mgx, mgy);',
    '  col = mix(col, vec3(0.80, 0.78, 0.86), gf * 0.27);',
    '  col = mix(col, vec3(0.72, 0.70, 0.80), gm * 0.20);',
    '',
    '  float R = m * mix(0.42, 0.30, por);',
    '',
    '  vec2 c1 = mix(vec2(0.70, 0.35), vec2(0.28, 0.68), por)',
    '          + vec2(sin(t * 0.21 + 0.4), cos(t * 0.17 + 1.1)) * 0.045;',
    '  vec2 c2 = mix(vec2(0.52, 0.62), vec2(0.68, 0.76), por)',
    '          + vec2(sin(t * 0.16 + 2.3), cos(t * 0.23 + 0.2)) * 0.05;',
    '  vec2 c3 = mix(vec2(0.86, 0.80), vec2(0.46, 0.89), por)',
    '          + vec2(cos(t * 0.19 + 0.7), sin(t * 0.14 + 1.6)) * 0.04;',
    '',
    '  col = mix(col, APRICOT, poolFalloff(q, c1, R) * 0.52);',
    '  col = mix(col, VIOLET, poolFalloff(q, c2, R * 1.08) * 0.48);',
    '  col = mix(col, SKY, poolFalloff(q, c3, R * 0.92) * 0.46);',
    '',
    '  vec2 rc = mix(vec2(0.48, 0.52), vec2(0.50, 0.76), por) * uRes;',
    '  float rr = length(q - rc);',
    '  float inner = m * 0.20;',
    '  float outer = m * 0.50;',
    '  float ring = smoothstep(inner - aa, inner + aa, rr) * (1.0 - smoothstep(outer - aa, outer + aa, rr));',
    '  float phase = rr / 13.0 - t * 0.32;',
    '  float stripeW = abs(fract(phase + 0.5) - 0.5);',
    '  float sw = 0.055;',
    '  float aaPhase = aa / 13.0;',
    '  float stripe = 1.0 - smoothstep(sw - aaPhase, sw + aaPhase, stripeW);',
    '  col = mix(col, GRAPHITE, stripe * ring * 0.55);',
    '',
    '  vec2 uv = clamp(q / uRes, vec2(0.0), vec2(1.0));',
    '  vec4 tx = texture(uText, uv);',
    '  col = mix(col, tx.rgb, tx.a);',
    '  return col;',
    '}',
    '',
    'float smin(float a, float b, float k) {',
    '  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);',
    '  return mix(b, a, h) - k * h * (1.0 - h);',
    '}',
    '',
    'float glassField(vec2 p) {',
    '  vec2 vel = uLeadVel;',
    '  float sp = length(vel);',
    '  vec2 dir = sp > 0.0001 ? vel / sp : vec2(1.0, 0.0);',
    '  vec2 q = p - uLead;',
    '  float along = dot(q, dir);',
    '  float across = dot(q, vec2(-dir.y, dir.x));',
    '  float stretch = 1.0 + 0.55 * clamp(sp / 850.0, 0.0, 1.0);',
    '  float d = length(vec2(along / stretch, across)) - uLeadR;',
    '',
    '  for (int i = 0; i < 4; i++) {',
    '    vec4 s = uSats[i];',
    '    float ds = length(p - s.xy) - s.z;',
    '    d = smin(d, ds, 70.0);',
    '  }',
    '',
    '  float n1 = sin(p.x * 0.047 + p.y * 0.023 + uTime * 0.75)',
    '           + 0.6 * sin(p.y * 0.061 - p.x * 0.019 - uTime * 0.55);',
    '  d += n1 * 0.85;',
    '  return d;',
    '}',
    '',
    'float rimHeight(float d) {',
    '  float t = clamp(-d / 52.0, 0.0, 1.0);',
    '  return 52.0 * sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));',
    '}',
    '',
    'vec3 outsideColor(vec2 p, float dShadow) {',
    '  vec3 col = scene(p);',
    '  float shadow = 1.0 - smoothstep(-16.0, 44.0, dShadow);',
    '  float caustic = smoothstep(-42.0, -22.0, dShadow) * (1.0 - smoothstep(-22.0, -6.0, dShadow));',
    '  col *= 1.0 - 0.15 * shadow;',
    '  col += vec3(1.0, 0.97, 0.92) * caustic * 0.20;',
    '  return col;',
    '}',
    '',
    'void main() {',
    '  vec2 fc = vec2(gl_FragCoord.x, uDev.y - gl_FragCoord.y);',
    '  vec2 p = fc / uDev * uRes;',
    '',
    '  float d0 = glassField(p);',
    '  float dx = glassField(p + vec2(1.0, 0.0)) - d0;',
    '  float dy = glassField(p + vec2(0.0, 1.0)) - d0;',
    '  float dShadow = d0 - dx * 10.0 - dy * 26.0;',
    '',
    '  if (d0 > 1.0) {',
    '    outColor = vec4(outsideColor(p, dShadow), 1.0);',
    '    return;',
    '  }',
    '',
    '  float h0 = rimHeight(d0);',
    '  float hx = rimHeight(d0 + dx);',
    '  float hy = rimHeight(d0 + dy);',
    '  vec3 n = normalize(vec3(h0 - hx, h0 - hy, 1.0));',
    '',
    '  if (uRipple.z >= 0.0 && uRipple.z < 2.0) {',
    '    vec2 rv = p - uRipple.xy;',
    '    float rd = length(rv);',
    '    float front = rd - 520.0 * uRipple.z;',
    '    float env = exp(-(front * front) / (2.0 * 46.0 * 46.0));',
    '    env *= 1.0 - smoothstep(1.2, 2.0, uRipple.z);',
    '    float wave = sin(front * 0.115);',
    '    n.xy += (rv / max(rd, 1e-4)) * wave * env * 0.55;',
    '    n = normalize(n);',
    '  }',
    '',
    '  float curve = clamp(1.0 - h0 / 52.0, 0.0, 1.0);',
    '  vec2 off = n.xy * 58.0;',
    '  float sr = 1.0 - 0.10 * curve;',
    '  float sb = 1.0 + 0.14 * curve;',
    '  vec3 refr;',
    '  refr.r = scene(p - off * sr).r;',
    '  refr.g = scene(p - off).g;',
    '  refr.b = scene(p - off * sb).b;',
    '',
    '  float ndv = clamp(n.z, 0.0, 1.0);',
    '  float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);',
    '  float sg = clamp((p.x / uRes.x) * 0.62 + (p.y / uRes.y) * 0.38, 0.0, 1.0);',
    '  vec3 studio = mix(vec3(0.70, 0.80, 1.0), vec3(1.0, 0.95, 0.88), sg);',
    '  vec3 glass = mix(refr, studio, F * 0.62);',
    '',
    '  vec2 lp = uLight + vec2(-220.0, -260.0);',
    '  vec3 L = normalize(vec3(lp - p, 300.0));',
    '  vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));',
    '  float ndh = max(dot(n, Hv), 0.0);',
    '  float spec = pow(ndh, 220.0) * 1.05 + pow(ndh, 18.0) * 0.16;',
    '  glass += vec3(1.0, 0.99, 0.97) * spec;',
    '',
    '  float hair = 1.0 - smoothstep(0.0, 1.4, abs(d0));',
    '  glass += vec3(1.0) * hair * 0.42;',
    '',
    '  float rim = smoothstep(-30.0, 0.0, d0);',
    '  glass *= 1.0 - 0.14 * rim;',
    '  glass = mix(glass, glass * vec3(0.88, 0.90, 0.98), rim * 0.5);',
    '',
    '  if (d0 < -1.0) {',
    '    outColor = vec4(glass, 1.0);',
    '    return;',
    '  }',
    '',
    '  vec3 outC = outsideColor(p, dShadow);',
    '  float inside = 1.0 - smoothstep(-1.0, 1.0, d0);',
    '  outColor = vec4(mix(outC, glass, inside), 1.0);',
    '}'
  ].join('\n');

  var SAT_DEFS = [
    { omega: 0.42, angle0: 0.2, distBase: 1.62, distAmp: 0.74, distFreq: 0.37, distPhase: 0.0, rFactor: 0.30, springK: 58, springC: 10.0 },
    { omega: -0.58, angle0: 2.1, distBase: 1.92, distAmp: 0.66, distFreq: 0.29, distPhase: 1.7, rFactor: 0.23, springK: 48, springC: 9.0 },
    { omega: 0.71, angle0: 3.9, distBase: 1.52, distAmp: 0.78, distFreq: 0.43, distPhase: 3.1, rFactor: 0.35, springK: 64, springC: 10.5 },
    { omega: -0.36, angle0: 5.2, distBase: 2.05, distAmp: 0.62, distFreq: 0.33, distPhase: 4.5, rFactor: 0.205, springK: 44, springC: 8.5 }
  ];

  var mounted = new WeakMap();

  function compileShader(gl, type, src) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('LiquidGlass shader error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(gl) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    if (!vs) return null;
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!fs) {
      gl.deleteShader(vs);
      return null;
    }
    var program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('LiquidGlass link error:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }

  function mount(root) {
    if (!root || !root.querySelector) return function () {};
    if (mounted.has(root)) return mounted.get(root);

    var canvas = root.querySelector('canvas');
    if (!canvas) return function () {};

    var mirrorEls = Array.prototype.slice.call(root.querySelectorAll('[data-lq-mirror]'));
    mirrorEls.forEach(function (el) {
      if (!el.dataset.lqColor) {
        el.dataset.lqColor = getComputedStyle(el).color;
      }
    });

    var gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });

    if (!gl) {
      return function () {};
    }

    var program = createProgram(gl);
    if (!program) {
      return function () {};
    }

    var loc = {
      aPos: gl.getAttribLocation(program, 'aPos'),
      uRes: gl.getUniformLocation(program, 'uRes'),
      uDev: gl.getUniformLocation(program, 'uDev'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uText: gl.getUniformLocation(program, 'uText'),
      uLead: gl.getUniformLocation(program, 'uLead'),
      uLeadR: gl.getUniformLocation(program, 'uLeadR'),
      uLeadVel: gl.getUniformLocation(program, 'uLeadVel'),
      uSats: [
        gl.getUniformLocation(program, 'uSats[0]'),
        gl.getUniformLocation(program, 'uSats[1]'),
        gl.getUniformLocation(program, 'uSats[2]'),
        gl.getUniformLocation(program, 'uSats[3]')
      ],
      uLight: gl.getUniformLocation(program, 'uLight'),
      uRipple: gl.getUniformLocation(program, 'uRipple'),
      uPortrait: gl.getUniformLocation(program, 'uPortrait')
    };

    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    var textTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    var textCanvas = document.createElement('canvas');
    var textCtx = textCanvas.getContext('2d');

    var dims = { w: 1, h: 1, portrait: false };
    var state = {
      time: 0,
      lead: { x: 0, y: 0, vx: 0, vy: 0, baseR: 100, wob: 0, wobV: 0 },
      sats: SAT_DEFS.map(function (def) {
        return {
          def: def,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          baseR: 28,
          wob: 0,
          wobV: 0
        };
      }),
      pointer: { x: 0, y: 0, active: false, has: false },
      ripple: { x: 0, y: 0, t: -1 }
    };

    var initialized = false;
    var disposed = false;
    var running = false;
    var raf = 0;
    var last = 0;
    var inView = true;
    var reduced = false;
    var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = motionQuery.matches;

    function clamp(v, a, b) {
      return Math.max(a, Math.min(b, v));
    }

    function wanderTarget(t) {
      var W = dims.w;
      var H = dims.h;
      var cx, cy, ax, ay;
      if (dims.portrait) {
        cx = W * 0.5;
        cy = H * 0.74;
        ax = W * 0.22;
        ay = H * 0.045;
      } else {
        cx = W * 0.41;
        cy = H * 0.48;
        ax = W * 0.09;
        ay = H * 0.13;
      }
      return {
        x: cx + Math.sin(t * 0.31 - 1.0) * ax + Math.sin(t * 0.21 + 2.0) * ax * 0.28,
        y: cy + Math.sin(t * 0.23 - 0.4) * ay + Math.sin(t * 0.19 + 1.1) * ay * 0.28
      };
    }

    function satTarget(i, t) {
      var def = SAT_DEFS[i];
      var R = state.lead.baseR;
      var dist = R * (def.distBase + def.distAmp * Math.sin(def.distFreq * t + def.distPhase));
      var ang = def.angle0 + def.omega * t;
      return {
        x: state.lead.x + Math.cos(ang) * dist,
        y: state.lead.y + Math.sin(ang) * dist
      };
    }

    function springTo(obj, tx, ty, k, c, dt) {
      var ax = (tx - obj.x) * k - obj.vx * c;
      var ay = (ty - obj.y) * k - obj.vy * c;
      obj.vx += ax * dt;
      obj.vy += ay * dt;
      obj.x += obj.vx * dt;
      obj.y += obj.vy * dt;
    }

    function step(dt, advanceTime) {
      var t = state.time;
      var target;
      if (state.pointer.active && state.pointer.has) {
        target = { x: state.pointer.x, y: state.pointer.y };
      } else {
        target = wanderTarget(t);
      }

      var lead = state.lead;
      springTo(lead, target.x, target.y, 40, 9, dt);
      var leadWobAcc = -lead.wob * 75 - lead.wobV * 5.2;
      lead.wobV += leadWobAcc * dt;
      lead.wob += lead.wobV * dt;

      for (var i = 0; i < state.sats.length; i++) {
        var s = state.sats[i];
        var tgt = satTarget(i, t);
        springTo(s, tgt.x, tgt.y, s.def.springK, s.def.springC, dt);
        var wobAcc = -s.wob * 80 - s.wobV * 5.5;
        s.wobV += wobAcc * dt;
        s.wob += s.wobV * dt;
      }

      if (advanceTime) {
        state.time += dt;
        if (state.ripple.t >= 0) {
          state.ripple.t += dt;
          if (state.ripple.t >= 2) state.ripple.t = -1;
        }
      }
    }

    function renderMirrorText() {
      if (!textCtx) return;
      var rootRect = root.getBoundingClientRect();
      var cssW = Math.max(1, rootRect.width);
      var cssH = Math.max(1, rootRect.height);
      var cw = canvas.width;
      var ch = canvas.height;
      if (!cw || !ch) return;

      textCanvas.width = cw;
      textCanvas.height = ch;
      textCtx.clearRect(0, 0, cw, ch);
      textCtx.textBaseline = 'alphabetic';
      textCtx.textAlign = 'left';

      var scaleX = cw / cssW;
      var scaleY = ch / cssH;

      mirrorEls.forEach(function (el) {
        var cs = getComputedStyle(el);
        var color = el.dataset.lqColor || cs.color;
        var fontSize = parseFloat(cs.fontSize) || 16;
        var fontStyle = cs.fontStyle || 'normal';
        var fontWeight = cs.fontWeight || '400';
        var fontFamily = cs.fontFamily || 'sans-serif';

        textCtx.font = fontStyle + ' ' + fontWeight + ' ' + (fontSize * scaleY) + 'px ' + fontFamily;
        textCtx.fillStyle = color;

        var ls = parseFloat(cs.letterSpacing);
        if ('letterSpacing' in textCtx) {
          textCtx.letterSpacing = (isFinite(ls) ? ls * scaleX : 0) + 'px';
        }

        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        var node;
        while ((node = walker.nextNode())) {
          var text = node.nodeValue || '';
          var re = /\S+/g;
          var m;
          while ((m = re.exec(text))) {
            var range = document.createRange();
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            var rects = range.getClientRects();
            for (var r = 0; r < rects.length; r++) {
              var rect = rects[r];
              if (rect.width <= 0 || rect.height <= 0) continue;
              var x = (rect.left - rootRect.left) * scaleX;
              var top = (rect.top - rootRect.top) * scaleY;
              var h = rect.height * scaleY;
              var metrics = textCtx.measureText(m[0]);
              var asc = metrics.fontBoundingBoxAscent;
              var desc = metrics.fontBoundingBoxDescent;
              if (typeof asc !== 'number' || typeof desc !== 'number') {
                asc = metrics.actualBoundingBoxAscent;
                desc = metrics.actualBoundingBoxDescent;
              }
              if (typeof asc !== 'number' || typeof desc !== 'number') {
                asc = fontSize * scaleY * 0.8;
                desc = fontSize * scaleY * 0.2;
              }
              var baseline = top + (h - (asc + desc)) / 2 + asc;
              textCtx.fillText(m[0], x, baseline);
            }
            if (range.detach) range.detach();
          }
        }
      });

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
    }

    function render() {
      if (disposed) return;
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textTex);

      gl.uniform2f(loc.uRes, dims.w, dims.h);
      gl.uniform2f(loc.uDev, canvas.width, canvas.height);
      gl.uniform1f(loc.uTime, state.time);
      gl.uniform1i(loc.uText, 0);

      var lead = state.lead;
      gl.uniform2f(loc.uLead, lead.x, lead.y);
      gl.uniform1f(loc.uLeadR, Math.max(20, lead.baseR + lead.wob));
      gl.uniform2f(loc.uLeadVel, lead.vx, lead.vy);

      for (var i = 0; i < state.sats.length; i++) {
        var s = state.sats[i];
        gl.uniform4f(loc.uSats[i], s.x, s.y, Math.max(8, s.baseR + s.wob), 0);
      }

      var lightX = lead.x;
      var lightY = lead.y;
      if (state.pointer.active && state.pointer.has) {
        lightX = state.pointer.x;
        lightY = state.pointer.y;
      }
      gl.uniform2f(loc.uLight, lightX, lightY);

      if (state.ripple.t >= 0 && state.ripple.t < 2) {
        gl.uniform3f(loc.uRipple, state.ripple.x, state.ripple.y, state.ripple.t);
      } else {
        gl.uniform3f(loc.uRipple, 0, 0, -1);
      }

      gl.uniform1f(loc.uPortrait, dims.portrait ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function updateRadii() {
      var m = Math.min(dims.w, dims.h);
      var base = clamp(m * 0.12, 52, 112);
      state.lead.baseR = base;
      for (var i = 0; i < state.sats.length; i++) {
        state.sats[i].baseR = base * state.sats[i].def.rFactor;
      }
    }

    function resize() {
      if (disposed) return;
      var rect = root.getBoundingClientRect();
      var cssW = Math.max(1, Math.round(rect.width));
      var cssH = Math.max(1, Math.round(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var maxScale = Math.sqrt(MAX_PIXELS / (cssW * cssH));
      var scale = Math.max(0.2, Math.min(dpr, maxScale));
      var cw = Math.max(1, Math.round(cssW * scale));
      var ch = Math.max(1, Math.round(cssH * scale));

      var prevW = dims.w;
      var prevH = dims.h;

      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      dims.w = cssW;
      dims.h = cssH;
      dims.portrait = cssH > cssW;

      updateRadii();

      if (!initialized) {
        var t0 = wanderTarget(0);
        state.lead.x = t0.x;
        state.lead.y = t0.y;
        state.lead.vx = 0;
        state.lead.vy = 0;
        for (var i = 0; i < state.sats.length; i++) {
          var st = satTarget(i, 0);
          state.sats[i].x = st.x;
          state.sats[i].y = st.y;
          state.sats[i].vx = 0;
          state.sats[i].vy = 0;
        }
        initialized = true;
      } else if (prevW > 1 && prevH > 1) {
        var sx = dims.w / prevW;
        var sy = dims.h / prevH;
        state.lead.x *= sx;
        state.lead.y *= sy;
        state.lead.vx *= sx;
        state.lead.vy *= sy;
        for (var j = 0; j < state.sats.length; j++) {
          var sj = state.sats[j];
          sj.x *= sx;
          sj.y *= sy;
          sj.vx *= sx;
          sj.vy *= sy;
        }
        if (state.pointer.has) {
          state.pointer.x *= sx;
          state.pointer.y *= sy;
        }
      }

      renderMirrorText();
      render();
    }

    function localPoint(e) {
      var rect = root.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    function onPointerMove(e) {
      var pt = localPoint(e);
      state.pointer.x = pt.x;
      state.pointer.y = pt.y;
      state.pointer.has = true;
      state.pointer.active = true;
      if (reduced) {
        for (var i = 0; i < 3; i++) step(1 / 60, false);
        render();
      }
    }

    function onPointerEnter(e) {
      var pt = localPoint(e);
      state.pointer.x = pt.x;
      state.pointer.y = pt.y;
      state.pointer.has = true;
      state.pointer.active = true;
    }

    function onPointerLeave() {
      state.pointer.active = false;
      if (reduced) render();
    }

    function onClick(e) {
      if (reduced) return;
      if (e.target && e.target.closest && e.target.closest('a, button, input, select, textarea, label')) {
        return;
      }
      var pt = localPoint(e);
      state.ripple.x = pt.x;
      state.ripple.y = pt.y;
      state.ripple.t = 0;

      var lead = state.lead;
      lead.wobV += 128;

      var impulses = [340, 280, 400, 250];
      var wobbles = [72, -58, 88, -46];
      for (var i = 0; i < state.sats.length; i++) {
        var s = state.sats[i];
        var dx = s.x - lead.x;
        var dy = s.y - lead.y;
        var len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        s.vx += (dx / len) * impulses[i];
        s.vy += (dy / len) * impulses[i];
        s.wobV += wobbles[i];
      }
    }

    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        var entry = entries[0];
        inView = !!(entry && entry.isIntersecting);
        updateLoop();
      }, { threshold: 0.01 });
      io.observe(root);
    }

    function activeNow() {
      return !reduced && inView && !document.hidden;
    }

    function stopLoop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function startLoop() {
      if (running || !activeNow()) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function frame(now) {
      if (!running) return;
      if (!activeNow()) {
        running = false;
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
      var dt = (now - last) / 1000;
      last = now;
      if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
      dt = Math.min(dt, 1 / 30);
      step(dt, true);
      render();
    }

    function updateLoop() {
      if (activeNow()) startLoop();
      else stopLoop();
    }

    function onVisibility() {
      updateLoop();
      if (!document.hidden && activeNow()) render();
    }

    function onMotionChange() {
      reduced = motionQuery.matches;
      if (reduced) {
        stopLoop();
        state.ripple.t = -1;
        state.lead.wob = 0;
        state.lead.wobV = 0;
        state.lead.vx = 0;
        state.lead.vy = 0;
        for (var i = 0; i < state.sats.length; i++) {
          var s = state.sats[i];
          s.wob = 0;
          s.wobV = 0;
          s.vx = 0;
          s.vy = 0;
        }
        render();
      } else {
        updateLoop();
      }
    }

    function onResize() {
      resize();
    }

    function onFontsDone() {
      if (disposed) return;
      renderMirrorText();
      render();
    }

    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerenter', onPointerEnter, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave, { passive: true });
    root.addEventListener('pointercancel', onPointerLeave, { passive: true });
    root.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);

    var ro = null;
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(onResize);
      ro.observe(root);
    }

    if (document.fonts) {
      if (document.fonts.addEventListener) {
        document.fonts.addEventListener('loadingdone', onFontsDone);
      }
      if (document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(onFontsDone).catch(function () {});
      }
    }

    resize();
    root.classList.add('is-gl');
    if (!reduced) updateLoop();
    else render();

    function cleanup() {
      if (disposed) return;
      disposed = true;
      stopLoop();
      root.classList.remove('is-gl');

      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerenter', onPointerEnter);
      root.removeEventListener('pointerleave', onPointerLeave);
      root.removeEventListener('pointercancel', onPointerLeave);
      root.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (motionQuery.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
      else if (motionQuery.removeListener) motionQuery.removeListener(onMotionChange);

      if (io) io.disconnect();
      if (ro) ro.disconnect();
      if (document.fonts) {
        if (document.fonts.removeEventListener) {
          document.fonts.removeEventListener('loadingdone', onFontsDone);
        }
      }

      gl.deleteProgram(program);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteTexture(textTex);

      mirrorEls.forEach(function (el) {
        delete el.dataset.lqColor;
      });

      mounted.delete(root);
    }

    mounted.set(root, cleanup);
    return cleanup;
  }

  window.LiquidGlass = { mount: mount };

  function autoMount() {
    var root = document.querySelector('[data-lq]');
    if (root) mount(root);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount, { once: true });
  } else {
    autoMount();
  }
})();
