// The small part of three.js r110 that script.js uses to draw the waves: one shader program, one buffer set per
// ribbon, drawn in renderOrder. It keeps three's names, so script.js reads the same. 404.html still uses the real one.
window.THREE = (() => {
  class Vector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    set(x, y) { this.x = x; this.y = y; return this; }
    multiplyScalar(s) { return this.set(this.x * s, this.y * s); }
    lerp(v, t) { return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t); }
  }

  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    toArray(array, offset = 0) {
      array[offset] = this.x;
      array[offset + 1] = this.y;
      array[offset + 2] = this.z;
      return array;
    }
  }

  // Takes a number (0xff2429) or a six-digit "#ff2429".
  class Color {
    constructor(color = 0xffffff) { this.set(color); }
    set(color) {
      const hex = typeof color === "string" ? parseInt(color.slice(1), 16) : color;
      this.r = (hex >> 16 & 255) / 255;
      this.g = (hex >> 8 & 255) / 255;
      this.b = (hex & 255) / 255;
      return this;
    }
    copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
    lerp(c, t) {
      this.r += (c.r - this.r) * t;
      this.g += (c.g - this.g) * t;
      this.b += (c.b - this.b) * t;
      return this;
    }
  }

  class BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; }
  }

  class BufferGeometry {
    constructor() { this.attributes = {}; }
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
    setIndex(index) { this.index = index; }
  }

  class ShaderMaterial {
    constructor(options) { Object.assign(this, options); }
  }

  class Mesh {
    constructor(geometry, material) { this.geometry = geometry; this.material = material; this.renderOrder = 0; }
  }

  class Scene {
    constructor() { this.children = []; }
    add(mesh) { this.children.push(mesh); }
  }

  class PerspectiveCamera {} // the shaders place everything in clip space

  class WebGLRenderer {
    constructor({ canvas, antialias, stencil }) {
      const options = { alpha: false, antialias, stencil };
      const gl = canvas.getContext("webgl", options) || canvas.getContext("experimental-webgl", options);
      if (!gl) throw new Error("Error creating WebGL context.");
      this.canvas = canvas;
      this.gl = gl;
      this.pixelRatio = 1;
      this.lost = false;
      this.reset();
      canvas.addEventListener("webglcontextlost", event => {
        event.preventDefault(); // without this the browser never gives the context back
        this.lost = true;
      });
      canvas.addEventListener("webglcontextrestored", () => {
        this.lost = false;
        this.reset();
      });
    }

    getContext() { return this.gl; }
    getPixelRatio() { return this.pixelRatio; }
    setPixelRatio(ratio) { this.pixelRatio = ratio; }

    setSize(width, height) {
      this.canvas.width = Math.floor(width * this.pixelRatio);
      this.canvas.height = Math.floor(height * this.pixelRatio);
      this.canvas.style.width = width + "px";
      this.canvas.style.height = height + "px";
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    // The state a new context starts with. A restored context has lost its program and buffers too.
    reset() {
      const gl = this.gl;
      this.program = null;
      this.buffers = new Map();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.clearColor(0, 0, 0, 1);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    // Every ribbon has the same shaders, so they share one program.
    buildProgram({ vertexShader, fragmentShader }) {
      const gl = this.gl;
      const highp = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]
        .every(type => gl.getShaderPrecisionFormat(type, gl.HIGH_FLOAT)?.precision > 0);
      const precision = highp ? "precision highp float;\nprecision highp int;\n" : "precision mediump float;\nprecision mediump int;\n";
      const program = gl.createProgram();
      const attach = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, precision + source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        return shader;
      };
      const shaders = [
        attach(gl.VERTEX_SHADER, "attribute vec3 position;\nattribute vec2 uv;\n" + vertexShader),
        attach(gl.FRAGMENT_SHADER, fragmentShader),
      ];
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        console.error("The wave shaders did not build:", gl.getProgramInfoLog(program), ...shaders.map(s => gl.getShaderInfoLog(s)));
      }
      gl.useProgram(program);

      this.program = program;
      this.uniforms = [];
      for (let i = 0; i < (gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0); i++) {
        const { name, type } = gl.getActiveUniform(program, i);
        // x, y, z hold what the program has now, so unchanged values are not sent again for every ribbon.
        this.uniforms.push({ name, type, location: gl.getUniformLocation(program, name), x: NaN, y: NaN, z: NaN });
      }
      this.locations = {};
      for (const name of ["position", "side", "uv"]) {
        const location = this.locations[name] = gl.getAttribLocation(program, name);
        if (location >= 0) gl.enableVertexAttribArray(location);
      }
    }

    buildBuffers(geometry) {
      const gl = this.gl;
      const upload = (target, array) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(target, buffer);
        gl.bufferData(target, array, gl.STATIC_DRAW);
        return buffer;
      };
      const buffers = { index: upload(gl.ELEMENT_ARRAY_BUFFER, geometry.index.array), attributes: [] };
      for (const [name, { array, itemSize }] of Object.entries(geometry.attributes)) {
        buffers.attributes.push({ location: this.locations[name], itemSize, buffer: upload(gl.ARRAY_BUFFER, array) });
      }
      this.buffers.set(geometry, buffers);
      return buffers;
    }

    setUniforms(values) {
      const gl = this.gl;
      for (const uniform of this.uniforms) {
        const { type, location } = uniform;
        const value = values[uniform.name].value;
        if (type === gl.FLOAT_MAT2) {
          if (uniform.x !== value) gl.uniformMatrix2fv(location, false, value);
          uniform.x = value;
          continue;
        }
        let x = value, y = 0, z = 0;
        if (type === gl.FLOAT_VEC2) { x = value.x; y = value.y; }
        else if (type === gl.FLOAT_VEC3) {
          if (value instanceof Color) { x = value.r; y = value.g; z = value.b; }
          else { x = value.x; y = value.y; z = value.z; }
        }
        if (x === uniform.x && y === uniform.y && z === uniform.z) continue;
        uniform.x = x; uniform.y = y; uniform.z = z;
        if (type === gl.FLOAT) gl.uniform1f(location, x);
        else if (type === gl.FLOAT_VEC2) gl.uniform2f(location, x, y);
        else gl.uniform3f(location, x, y, z);
      }
    }

    render(scene) {
      if (this.lost || !scene.children.length) return;
      const gl = this.gl;
      if (!this.order) this.order = [...scene.children].sort((a, b) => a.renderOrder - b.renderOrder);
      if (!this.program) this.buildProgram(this.order[0].material);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const { geometry, material } of this.order) {
        const { attributes, index } = this.buffers.get(geometry) || this.buildBuffers(geometry);
        for (const { location, itemSize, buffer } of attributes) {
          if (location < 0) continue;
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.vertexAttribPointer(location, itemSize, gl.FLOAT, false, 0, 0);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
        this.setUniforms(material.uniforms);
        gl.drawElements(gl.TRIANGLES, geometry.index.array.length, gl.UNSIGNED_SHORT, 0);
      }
    }
  }

  return {
    Vector2, Vector3, Color, BufferAttribute, BufferGeometry, ShaderMaterial, Mesh, Scene, PerspectiveCamera, WebGLRenderer,
    Math: { randFloat: (low, high) => low + Math.random() * (high - low) },
  };
})();
