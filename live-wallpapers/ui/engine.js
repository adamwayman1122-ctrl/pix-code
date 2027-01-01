// Draws any scene from scenes.js into one WebGL canvas.
class Engine {
  constructor(canvas) {
    this.canvas = canvas; this.programs = {};
    this.gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!this.gl) throw new Error('WebGL is not available');
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => this.init());
    this.init();
  }
  init() {
    const gl = this.gl; this.programs = {};
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  program(id) {
    if (this.programs[id]) return this.programs[id];
    const gl = this.gl, scene = SCENES.find((s) => s.id === id) || SCENES[0], pr = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(id + ': ' + gl.getShaderInfoLog(s));
      gl.attachShader(pr, s); };
    add(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}');
    add(gl.FRAGMENT_SHADER, GLSL_HEAD + scene.glsl + GLSL_TAIL);
    gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
    return (this.programs[id] = { pr, R: gl.getUniformLocation(pr, 'R'), T: gl.getUniformLocation(pr, 'T'), H: gl.getUniformLocation(pr, 'H') });
  }
  draw(id, w, h, time, hue = 0) {
    const gl = this.gl, c = this.canvas; if (gl.isContextLost()) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const p = this.program(id); gl.viewport(0, 0, w, h); gl.useProgram(p.pr);
    gl.uniform2f(p.R, w, h); gl.uniform1f(p.T, time); gl.uniform1f(p.H, hue); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
