import { STRIDE } from "./mesh";
import { geometry, type Scene } from "./scene";
import { fragmentSource, vertexSource } from "./shaders";

export function createStageContext(canvas: HTMLCanvasElement) {
  return canvas.getContext("webgl2", {
    alpha: false,
    stencil: true,
    antialias: false,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: true,
  });
}

function createSurfaceTarget(gl: WebGL2RenderingContext, width: number, height: number) {
  const framebuffer = gl.createFramebuffer();
  const samples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  function plane(attachment: number, format: number) {
    const handle = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, handle);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, handle);
    return handle;
  }
  const color = plane(gl.COLOR_ATTACHMENT0, gl.RGB8);
  const depth = plane(gl.DEPTH_STENCIL_ATTACHMENT, gl.DEPTH24_STENCIL8);
  function dispose() {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteRenderbuffer(color);
    gl.deleteRenderbuffer(depth);
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    dispose();
    throw new Error("Could not allocate the background surface");
  }
  const attachments = [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT];
  return {
    width,
    height,
    framebuffer,
    resolve(needsDepth: boolean) {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, needsDepth ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, attachments);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    },
    dispose,
  };
}

function programFor(gl: WebGL2RenderingContext, scene: Scene) {
  const program = gl.createProgram();

  function attach(type: number, source: string) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Could not allocate a shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
    return shader;
  }
  try {
    const vertex = attach(gl.VERTEX_SHADER, vertexSource(scene));
    const fragment = attach(gl.FRAGMENT_SHADER, fragmentSource(scene));
    gl.linkProgram(program);
    return { program, vertex, fragment };
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

function upload(gl: WebGL2RenderingContext, scene: Scene, program: WebGLProgram) {
  const { solids, lights } = geometry(scene);
  const buffer = gl.createBuffer();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, solids.byteLength + lights.byteLength, gl.STATIC_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, solids);
  if (lights.length) gl.bufferSubData(gl.ARRAY_BUFFER, solids.byteLength, lights);
  function vertices(offset: number, divisor: number) {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    for (let slot = 0; slot < 4; slot++) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, slot === 3 ? 4 : 3, gl.FLOAT, false, STRIDE * 4, offset + slot * 12);
      gl.vertexAttribDivisor(slot, divisor);
    }
    return array;
  }
  const surfaces = vertices(0, 0);
  const sprites = lights.length ? vertices(solids.byteLength, 1) : null;
  const screen = gl.getUniformLocation(program, "screen");
  const time = gl.getUniformLocation(program, "time");
  const progress = gl.getUniformLocation(program, "progress");
  const pass = gl.getUniformLocation(program, "pass");
  const lens = gl.getUniformLocation(program, "lens");
  gl.blendFunc(gl.ONE, gl.ONE);
  const solidCount = solids.length / STRIDE;
  const lightCount = lights.length / STRIDE;
  return { buffer, surfaces, sprites, screen, time, progress, pass, lens, solidCount, lightCount };
}

export function createRenderer(gl: WebGL2RenderingContext, scene: Scene) {
  const extension = gl.getExtension("KHR_parallel_shader_compile");
  const { program, vertex, fragment } = programFor(gl, scene);
  const start = performance.now();
  let resources: ReturnType<typeof upload> | undefined;
  let target: ReturnType<typeof createSurfaceTarget> | undefined;
  return {
    isReady() {
      if (resources || !extension || gl.getProgramParameter(program, extension.COMPLETION_STATUS_KHR) === true) return true;
      if (performance.now() - start > 15000) throw new Error("Timed out preparing scene");
      return false;
    },
    draw(elapsed: number, ratio: number, focus: number, horizon = scene.horizon, zoom = 1) {
      if (!resources) {
        if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
          throw new Error([gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment), gl.getProgramInfoLog(program)].filter(Boolean).join("\n"));
        }
        resources = upload(gl, scene, program);
      }
      const { surfaces, sprites, screen, time, progress, pass, solidCount, lightCount } = resources;
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      if (width !== target?.width || height !== target.height) {
        target?.dispose();
        target = createSurfaceTarget(gl, width, height);
      }
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.viewport(0, 0, width, height);
      gl.uniform4f(screen, width, height, focus, horizon);
      gl.uniform1f(resources.lens, scene.lens * zoom);
      gl.uniform1f(time, elapsed);
      gl.uniform1f(progress, ratio);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.bindVertexArray(surfaces);
      gl.uniform1i(pass, 1);
      gl.drawArrays(gl.TRIANGLES, 0, solidCount);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.uniform1i(pass, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      target.resolve(sprites !== null);
      if (sprites) {
        gl.bindVertexArray(sprites);
        gl.enable(gl.BLEND);
        gl.depthFunc(gl.LESS);
        gl.uniform1i(pass, 2);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lightCount);
        gl.disable(gl.BLEND);
      }
      gl.depthMask(true);
    },
    dispose() {
      target?.dispose();
      gl.useProgram(null);
      gl.deleteProgram(program);
      if (resources) {
        gl.bindVertexArray(null);
        gl.deleteVertexArray(resources.surfaces);
        gl.deleteVertexArray(resources.sprites);
        gl.deleteBuffer(resources.buffer);
      }
    },
  };
}
