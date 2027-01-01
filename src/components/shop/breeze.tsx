"use client";

import { useEffect, useRef } from "react";
import { Photo } from "@/components/photo";
import manifest from "@/lib/photos.json";

const VERTEX = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

/**
 * Le vent : trois ondes de tailles différentes, portées par une rafale lente. Le masque dit ce qui bouge :
 * blanc pour les feuilles, noir pour les troncs. Aucune boucle à raccorder, donc aucune coupure visible.
 */
const FRAGMENT = `precision highp float;varying vec2 v;uniform sampler2D photo,mask;uniform vec2 scale,offset,pixel;uniform float t;
float gust(vec2 q){return .45+.35*sin(t*.37-q.x*2.1+q.y*.8)+.2*sin(t*.83-q.x*4.3);}
void main(){
  vec2 q=offset+vec2(v.x,1.-v.y)*scale;
  float leaf=texture2D(mask,q).r*gust(q);
  vec2 a=q*vec2(1.,1.5);
  vec2 d=vec2(
    sin(a.x*9.+a.y*6.-t*1.15)*.5+sin(a.x*31.-a.y*23.+t*2.1)*.32+sin(a.x*83.+a.y*71.-t*3.4)*.2,
    sin(a.x*12.-a.y*9.-t*1.4)*.25+sin(a.y*37.+a.x*29.+t*2.6)*.2+sin(a.y*91.-a.x*67.-t*3.9)*.16);
  vec3 c=texture2D(photo,q+d*leaf*pixel).rgb;
  float light=.5+.5*sin(a.x*7.-a.y*5.-t*.5);
  gl_FragColor=vec4(c*(.97+.09*light*gust(q)),1.);
}`;

const photos = manifest as Record<string, { width: number; height: number; widths: number[] }>;

const picture = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.decoding = "async";
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

/** Une photo dont le feuillage bouge. La photo fixe reste dessous, et suffit si l'animation n'est pas possible. */
export function Breeze({ name, focus = [0.5, 0.5], className }: { name: string; focus?: [number, number]; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fx, fy] = focus;

  useEffect(() => {
    const surface = canvas.current, photo = photos[name];
    if (!surface || !photo || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = surface.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;
    let raf = 0, visible = false, ready = false, ended = false;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = (key: string) => gl.getUniformLocation(program, key);
    const time = uniform("t");

    const fit = () => {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.round(surface.offsetWidth * ratio), height = Math.round(surface.offsetHeight * ratio);
      if (!width || !height) return;
      if (surface.width !== width) surface.width = width;
      if (surface.height !== height) surface.height = height;
      gl.viewport(0, 0, width, height);
      // Même recadrage que object-fit: cover, avec le même point gardé au centre.
      const cover = Math.max(width / photo.width, height / photo.height);
      const sx = width / cover / photo.width, sy = height / cover / photo.height;
      gl.uniform2f(uniform("scale"), sx, sy);
      gl.uniform2f(uniform("offset"), (1 - sx) * fx, (1 - sy) * fy);
      // Amplitude en pixels d'écran, pour le même vent sur un téléphone et sur un grand écran.
      const reach = (3.5 + width / ratio / 260) * ratio;
      gl.uniform2f(uniform("pixel"), (reach / width) * sx, (reach / height) * sy);
    };
    const texture = (unit: number, image: HTMLImageElement) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    };
    const tick = (now: number) => {
      raf = 0;
      if (!visible || !ready || ended) return;
      gl.uniform1f(time, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      surface.style.opacity = "1";
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && !ended) raf = requestAnimationFrame(tick); };

    const needed = Math.max(surface.offsetWidth, (surface.offsetHeight * photo.width) / photo.height) * Math.min(devicePixelRatio || 1, 2);
    const limit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    const usable = photo.widths.filter((w) => (w * photo.height) / photo.width <= limit);
    const size = usable.find((w) => w >= needed * 1.35) ?? usable.at(-1)!;
    Promise.all([picture(`/photos/${name}-${size}.avif`).catch(() => picture(`/photos/${name}-${size}.webp`)), picture(`/photos/${name}-vent.webp`)]).then(([image, mask]) => {
      if (ended) return;
      texture(0, image);
      texture(1, mask);
      gl.uniform1i(uniform("photo"), 0);
      gl.uniform1i(uniform("mask"), 1);
      fit();
      ready = true;
      wake();
    }, () => {});

    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    const resize = new ResizeObserver(fit);
    sight.observe(surface);
    resize.observe(surface);
    return () => {
      ended = true;
      cancelAnimationFrame(raf);
      sight.disconnect();
      resize.disconnect();
    };
  }, [name, fx, fy]);

  return (
    <div className={className}>
      <div className="absolute inset-0 size-full [&_img]:object-(--focus)" style={{ "--focus": `${fx * 100}% ${fy * 100}%` } as React.CSSProperties}>
        <Photo name={name} priority sizes="max(100vw, 67vh)" className="absolute inset-0 size-full" />
      </div>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0 transition-opacity duration-700 dark:brightness-90" />
    </div>
  );
}
