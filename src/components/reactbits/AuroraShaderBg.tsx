"use client";

import { useEffect, useRef, useState } from "react";

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;
uniform vec2 u_mouse;
out vec4 fragColor;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  vec2 mouseDelta = (u_mouse - 0.5) * 0.28;
  float t = u_time * 0.16;

  float n1 = snoise(vec2(p.x * 1.1 + t, p.y * 1.4 - t * 0.7) + mouseDelta);
  float n2 = snoise(vec2(p.x * 2.0 - t * 0.8, p.y * 1.8 + t * 0.5));
  float n3 = snoise(vec2(p.x * 0.7 + n1 * 0.45, p.y * 0.9 + n2 * 0.45));

  // Flowing silk aurora ribbons
  float ribbon1 = smoothstep(-0.15, 0.75, sin(p.x * 2.4 + n1 * 2.2 + t * 1.4) * 0.5 + n3 * 0.65);
  float ribbon2 = smoothstep(-0.1, 0.85, cos(p.y * 2.8 - n2 * 2.1 - t * 1.1) * 0.5 + n1 * 0.55);

  // Keep center workspace deep & dark while letting aurora glow breathe toward edges
  float radial = length(p * vec2(0.85, 1.05));
  float edgeMask = smoothstep(0.08, 0.92, radial);

  vec3 baseObsidian = vec3(0.028, 0.032, 0.041);
  vec3 emeraldCore = vec3(0.05, 0.72, 0.40);
  vec3 tealGlow = vec3(0.03, 0.42, 0.52);
  vec3 deepMoss = vec3(0.025, 0.14, 0.10);

  vec3 col = baseObsidian;
  col += deepMoss * (0.28 + 0.35 * n3) * mix(0.35, 1.0, edgeMask);
  col += emeraldCore * pow(ribbon1, 2.3) * 0.16 * mix(0.22, 1.0, edgeMask);
  col += tealGlow * pow(ribbon2, 2.5) * 0.12 * mix(0.22, 1.0, edgeMask);

  // Subtle top-right accent glow (doesn't wash out center typography)
  float cornerGlow = exp(-pow(length(uv - vec2(0.86, 0.92)) * 1.6, 2.0)) * 0.12;
  col += emeraldCore * cornerGlow;

  // Subtle architectural grid lines so liquid glass distortion visibly refracts crisp geometry
  vec2 gridUv = fract(uv * vec2(26.0, 15.0));
  float gridLine = (smoothstep(0.975, 1.0, gridUv.x) + smoothstep(0.975, 1.0, gridUv.y)) * 0.045;
  col += vec3(0.18, 0.92, 0.54) * gridLine * mix(0.45, 1.0, edgeMask);

  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 0.008;
  col += grain;

  fragColor = vec4(col, 1.0);
}`;

export default function AuroraShaderBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setFallback(true);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    function compile(type: number, src: string) {
      if (!gl) return null;
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setFallback(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    const uTime = gl.getUniformLocation(prog, "u_time");
    const uRes = gl.getUniformLocation(prog, "u_res");
    const uMouse = gl.getUniformLocation(prog, "u_mouse");

    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const onMove = (e: MouseEvent) => {
      mouse.tx = e.clientX / Math.max(1, window.innerWidth);
      mouse.ty = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    const resize = () => {
      const scale = 0.42;
      canvas.width = Math.max(1, Math.floor(window.innerWidth * scale));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    let raf = 0;
    const start = performance.now();
    const render = (now: number) => {
      raf = 0;
      if (document.hidden) return;
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(render);
    };
    const onVis = () => {
      if (!document.hidden && !raf) raf = requestAnimationFrame(render);
    };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("resize", resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#080A0D]"
      >
        <div
          className="rb-aurora absolute -top-40 left-1/4 h-[520px] w-[700px] rounded-full opacity-25 blur-[130px]"
          style={{
            background: "radial-gradient(circle, #1BD96A 0%, transparent 70%)",
          }}
        />
        <div
          className="rb-aurora absolute bottom-0 right-1/4 h-[460px] w-[620px] rounded-full opacity-20 blur-[130px]"
          style={{
            animationDelay: "-6s",
            background: "radial-gradient(circle, #0EA5E9 0%, transparent 70%)",
          }}
        />
      </div>
    );
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(9,11,15,0.42)_0%,rgba(9,11,15,0.78)_100%)]"
      />
    </>
  );
}
