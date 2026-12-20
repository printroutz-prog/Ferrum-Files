// Project the last frame of the file manager through an inward-spiralling
// coordinate field. The disk and photon ring are drawn in screen space.
const horizonShader = `
precision highp float;
uniform vec2 size;
uniform sampler2D sheet;
uniform float time;
uniform vec3 glow;

mat2 rot(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c,s,-s,c);
}
float hash(vec2 p) {
    vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float bell(float x) {return exp2(-x*x);}
float dust(vec2 p, float rate) {
    vec2 cell=floor(p);
    float h=hash(cell);
    vec2 v=fract(p)-vec2(.25+.5*h,.25+.5*hash(cell+7.0));
    return step(rate,h)*bell(length(v)*14.0);
}

void main(){
    float t=time;
    vec3 fire=pow(glow,vec3(1.65));
    vec3 hot=mix(glow,vec3(1.),.48);
    float shortSide=min(size.x,size.y);
    vec2 screen=size/shortSide;
    vec2 p=(gl_FragCoord.xy-.5*size)/shortSide;
    float r=max(length(p),.00001);
    float birth=smoothstep(.0,.23,t);
    float fall=smoothstep(.04,.93,t);
    float endFall=smoothstep(.78,1.,t);
    float life=1.-endFall;
    float radius=.103*birth*(.86+.25*fall)*life;
    float d=r/max(.0005,radius);

    // Inverse mapping conserves detail in the outer window while inner
    // orbits accelerate, stretch and sweep underneath the horizon.
    float scale=max(.002,1.-fall*fall*fall);
    float orbitalR=r/scale;
    float pull=fall/(.052+orbitalR*orbitalR);
    float twist=-.315*pull-.24*fall-.65*fall*fall;
    vec2 local=rot(twist)*p;
    local*=1.+vec2(.04,-.035)*fall;
    vec2 st=local*(1.+.075*pull)/(screen*scale)+.5;
    vec2 edge=min(st,1.-st)*size;
    float sheetMask=smoothstep(-1.2,1.2,min(edge.x,edge.y));
    vec3 frame=texture2D(sheet,clamp(st,0.,1.)).rgb;
    frame*=1.-.38*fall;
    frame*=1.-.69*birth*bell(d*.52);
    float warm=fall*bell((d-1.3)*.53);
    frame=mix(frame,frame*(.15+1.22*glow),warm);

    // The uncovered sky darkens as the last light is absorbed.
    vec3 sky=vec3(.009)+glow*.067*bell(r*3.);
    vec2 starP=rot(-.08*pull)*p*(1.+.34*fall);
    sky+=hot*dust(starP*55.,.925)*.73;
    sky+=glow*dust(starP*31.+19.,.955);
    vec3 color=mix(sky,frame,sheetMask);
    if(birth>.0 && life>.0){
        vec2 q=rot(-.22)*p/max(radius,.0005);
        float a=atan(q.y,q.x);
        float halo=bell((d-1.)*1.65);
        color*=1.-birth*(1.-smoothstep(.99,1.18,d));
        color+=birth*(fire*.2)*halo*smoothstep(.95,1.06,d);
        // Front of an inclined accretion disk, and the far side appearing
        // twice where its light bends over and under the black centre.
        float arch=exp2(-q.x*q.x*.62);
        float upper=q.y-1.00*arch;
        float lower=q.y+.93*arch;
        float lensR=length(vec2(q.x,upper*6.2));
        float frontR=length(vec2(q.x,(q.y+.035*arch)*7.9));
        float diskR=q.y>0.?lensR:frontR;
        float inner=smoothstep(1.12,1.43,diskR);
        float outer=exp2(-1.08*max(0.,diskR-1.33));
        float stream=atan(q.y*4.5,q.x)+log(1.+diskR)*4.4-10.*t/(.62+diskR);
        float ripple=.81+.14*sin(21.*diskR+stream*3.)+.09*sin(35.*diskR-4.*stream);
        float beam=clamp(1.-.39*q.x/max(1.,diskR),.5,1.48);
        float front=1.-smoothstep(-.045,.005,q.y);
        float bands=inner*outer*ripple*beam*(1.-smoothstep(3.2,5.3,diskR));
        bands*=max(front,smoothstep(.98,1.18,d));
        float fine=bell((d-1.)*61.);
        float ring=bell((d-1.)*16.);
        float echo=bell((length(vec2(q.x,lower*5.))-1.7)*2.5)*smoothstep(.98,1.08,d)*front;
        vec3 plasma=(1.32*fire)*bands+(.68*hot)*bands*bands;
        plasma+=glow*(fine+ring*.7+.42*echo);
        plasma+=vec3(.63)*fine;
        plasma+=(.79*fire)*bell(q.y*3.)*bell(q.x*.39)*smoothstep(.95,1.15,d)*.42;
        color+=birth*plasma;
        // Sparse glowing trails follow shrinking orbits outside the disk.
        float bandIndex=floor(d*20.);
        float seed=hash(vec2(bandIndex,2.7));
        float theta=a+2.*log(d+1.)-t*4.8/(d+.1)+seed*6.28;
        float spark=bell((fract(theta*1.91)-.5)*17.)*bell((fract(d*20.)-.5)*3.);
        color+=glow*spark*step(.66,seed)*smoothstep(1.1,1.55,d)*bell(d*.26)*birth;
    }
    color*=1.-smoothstep(.918,1.,t);
    gl_FragColor=vec4(color,1.);
}
`;

// Use the saved picker colour, independent of text contrast or light mode.
function orbitColour() {
  const rgb = validAccent(prefs.accent).slice(1).match(/../g).map(x => parseInt(x, 16));
  const peak = Math.max(...rgb);
  // Lift dark colours while retaining hue. Pure black becomes a silver rim.
  return peak ? rgb.map(n => Math.round(n * Math.max(1, 175 / peak))) : [175,175,175];
}

function createHorizon(canvas) {
  const attrs = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  };
  const gl =
    canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs);
  if (!gl) throw Error("WebGL unavailable");
  const program = gl.createProgram();
  function attach(type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(
    gl.VERTEX_SHADER,
    "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}",
  );
  attach(gl.FRAGMENT_SHADER, horizonShader);
  gl.linkProgram(program);
  return function bind(img) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (!w || !h || w > limit || h > limit)
      throw Error("Unsupported texture dimensions");
    const scale = Math.min(1, Math.sqrt(2000000 / (w * h)));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform3fv(gl.getUniformLocation(program, "glow"), orbitColour().map(n => n / 255));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const p = gl.getAttribLocation(program, "p");
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(p);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (typeof gl.texStorage2D === "function") {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
    }
    if (gl.getError() !== gl.NO_ERROR)
      throw Error("Failed to upload closing frame");
    gl.uniform2f(
      gl.getUniformLocation(program, "size"),
      canvas.width,
      canvas.height,
    );
    const time = gl.getUniformLocation(program, "time");
    return (t) => {
      if (gl.isContextLost()) throw Error("WebGL context was lost");
      gl.uniform1f(time, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  };
}

async function vortex(canvas, reverse = false) {
  // Start the GPU program and the app-only frame request in parallel.
  const capture = api(reverse ? "openingFrame" : "closingFrame");
  const bind = createHorizon(canvas);
  const url = await capture;
  if (!url) throw Error("No frame");
  const img = new Image();
  img.src = url;
  await img.decode();
  return bind(img);
}
// The composited fallback keeps the live interface moving when a GPU
// context cannot be created or WebView2 is slow to supply its frame.
async function simpleCollapse(reverse) {
  const root = document.documentElement;
  const oldColor = root.style.backgroundColor;
  const direction = reverse ? "reverse" : "normal";
  root.style.backgroundColor = "#030207";
  const disk = document.createElement("div");
  disk.className = "lastOrbit";
  disk.style.setProperty("--orbit", "rgb(" + orbitColour().join(" ") + ")");
  disk.setAttribute("aria-hidden", "true");
  root.appendChild(disk);
  const motion = document.body.animate(
    [
      { transform: "scale(1) rotate(0deg)", offset: 0 },
      { transform: "scale(.94,.89) rotate(3deg)", offset: 0.32 },
      { transform: "scale(.66,.47) rotate(23deg)", offset: 0.55 },
      { transform: "scale(.22,.09) rotate(76deg)", offset: 0.74 },
      { transform: "scale(0) rotate(170deg)", offset: 0.84 },
      { transform: "scale(0) rotate(180deg)" },
    ],
    { duration: 630, easing: "linear", fill: "both", direction },
  );
  const orbit = disk.animate(
    [
      { transform: "scale(.01) rotate(-22deg)", opacity: 0 },
      { transform: "scale(.88) rotate(-15deg)", opacity: 1, offset: 0.26 },
      { transform: "scale(1) rotate(4deg)", opacity: 1, offset: 0.76 },
      { transform: "scale(0) rotate(28deg)", opacity: 0 },
    ],
    { duration: 630, easing: "ease-in-out", fill: "both", direction },
  );
  await Promise.race([
    motion.finished,
    new Promise((resolve) => setTimeout(resolve, 720)),
  ]);
  if (reverse) {
    motion.cancel();
    orbit.cancel();
    disk.remove();
    root.style.backgroundColor = oldColor;
  }
}
async function prepareVortex(reverse) {
  const canvas = document.createElement("canvas");
  canvas.id = "horizon";
  canvas.setAttribute("aria-hidden", "true");
  let timeout;
  const draw = await Promise.race([
    vortex(canvas, reverse).catch(() => null),
    new Promise((resolve) => {
      timeout = setTimeout(() => resolve(null), reverse ? 480 : 310);
    }),
  ]);
  clearTimeout(timeout);
  return { canvas, draw };
}
async function playCollapse(reverse = false, prepared = null) {
  const { canvas, draw } = prepared || (await prepareVortex(reverse));
  if (reduceMotion.matches || document.hidden) return;
  if (!draw) return simpleCollapse(reverse);
  try {
    draw(reverse ? 1 : 0);
    document.body.append(canvas);
    await new Promise((resolve, reject) => {
      let start,
        done = false;
      const finish = () => {
        if (!done) {
          done = true;
          clearTimeout(deadline);
          resolve();
        }
      };
      const deadline = setTimeout(finish, 920);
      function frame(now) {
        if (done) return;
        if (document.hidden || reduceMotion.matches) return finish();
        if (start === undefined) start = now;
        const t = Math.min((now - start) / 740, 1);
        try {
          draw(reverse ? 1 - t : t);
        } catch (e) {
          done = true;
          clearTimeout(deadline);
          reject(e);
          return;
        }
        requestAnimationFrame(t < 1 ? frame : finish);
      }
      requestAnimationFrame(frame);
    });
  } catch {
    canvas.remove();
    return simpleCollapse(reverse);
  } finally {
    if (reverse) {
      canvas.remove();
      canvas.width = canvas.height = 1;
    }
  }
}
