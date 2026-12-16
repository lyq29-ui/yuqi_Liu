
// ================================
// 1. 基础变量
// ================================

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');

const DPR = Math.min(
  window.devicePixelRatio || 1, 1.5
);

let W, H;
let img, buf32;
let cell, ox, oy;

// 粒子数量
let GW = 128;
let GH = 75;
let N = 0;

// 背景颜色
const BG = (255 << 24)
         | (26 << 16)
         | (16 << 8)
         | 6;

// 创建用于读取视频像素的画布
const off = document.createElement('canvas');

const octx = off.getContext('2d', {
  willReadFrequently: true
});


// ================================
// 2. 粒子属性
// ================================

let X, Y;
let VX, VY;
let HX, HY;

let WT;

let R8, G8, B8;

let JX, JY;
let SZ;

let ROW, COL;

let LUM, PUL, WV;

let RND, PH1, PH2;

let OX, OY;

let ED, ER;

let SQ, RGN;


// ================================
// 3. 加载视频
// ================================

const video = document.createElement('video');

video.muted = true;
video.loop = true;
video.playsInline = true;

video.setAttribute('playsinline', '');

video.style.cssText =
  'position:fixed;width:1px;height:1px;' +
  'opacity:0;pointer-events:none';

document.body.appendChild(video);

video.src = "bridge.mp4";


// ================================
// 4. 初始化画布和粒子
// ================================

function layout() {

  W = Math.floor(innerWidth * DPR);
  H = Math.floor(innerHeight * DPR);

  cv.width = W;
  cv.height = H;

  img = ctx.createImageData(W, H);

  buf32 = new Uint32Array(img.data.buffer);

  const asp =
    (video.videoWidth || 384) /
    (video.videoHeight || 224);

  GH = Math.max(8, Math.round(GW / asp));

  const gw = Math.min(W, H * 0.86 * asp);

  cell = gw / GW;

  ox = (W - gw) / 2;
  oy = (H - cell * GH) / 2;

  off.width = GW;
  off.height = GH;

  const n = GW * GH;

  if (n !== N) {

    N = n;

    X = new Float32Array(n);
    Y = new Float32Array(n);

    VX = new Float32Array(n);
    VY = new Float32Array(n);

    HX = new Float32Array(n);
    HY = new Float32Array(n);

    WT = new Float32Array(n);

    R8 = new Uint8Array(n);
    G8 = new Uint8Array(n);
    B8 = new Uint8Array(n);

    JX = new Float32Array(n);
    JY = new Float32Array(n);

    SZ = new Float32Array(n);

    ROW = new Float32Array(n);
    COL = new Float32Array(n);

    LUM = new Float32Array(n);
    PUL = new Float32Array(n);
    WV = new Float32Array(n);

    RND = new Float32Array(n);

    PH1 = new Float32Array(n);
    PH2 = new Float32Array(n);

    OX = new Float32Array(n);
    OY = new Float32Array(n);

    ED = new Float32Array(n);
    ER = new Float32Array(n);

    SQ = new Float32Array(n);
    RGN = new Float32Array(n);

    for (let i = 0; i < n; i++) {

      WT[i] = 0.5 + Math.random();

      R8[i] = 30;
      G8[i] = 60;
      B8[i] = 110;

      // 随机位置偏移
      JX[i] = (Math.random() - 0.5) * cell * 1.2;
      JY[i] = (Math.random() - 0.5) * cell * 1.2;

      // 随机粒子大小
      SZ[i] = 0.35 + Math.pow(Math.random(), 1.7) * 1.5;

      RND[i] = Math.random();

      PH1[i] = Math.random() * 6.283;
      PH2[i] = Math.random() * 6.283;

      OX[i] = Math.random() * 2 - 1;
      OY[i] = Math.random() * 2 - 1;

      ROW[i] = (i / GW) | 0;
      COL[i] = i % GW;

      X[i] = ox + (i % GW + 0.5) * cell;

      Y[i] = oy + (((i / GW) | 0) + 0.5) * cell;
    }
  }

  // 粒子的初始位置和边缘扩散
  for (let i = 0; i < N; i++) {

    HX[i] = ox + (i % GW + 0.5) * cell;

    HY[i] = oy + (((i / GW) | 0) + 0.5) * cell;

    const e = Math.min(
      COL[i],
      GW - 1 - COL[i],
      ROW[i],
      GH - 1 - ROW[i]
    );

    ER[i] = e;

    const s = Math.min(1, e / 10);

    ED[i] = 1 - s * s * (3 - 2 * s);
  }
}

video.addEventListener('loadedmetadata', layout);

addEventListener('resize', layout);

layout();

const ptr = {
  x: 0,
  y: 0,
  on: false,
  down: false
};


// ================================
// 5. 声音系统
// ================================

let ac = null;
let master = null;
let nbuf = null;
let muted = false;

// 加载按压音频
let pressBuffer = null;

// 按压音效音量
let pressVolume = 0.7;

// 记录正在播放的按压音效
let playingSounds = [];


// 初始化声音系统
function initAudio() {

  if (ac) return;

  ac = new (
    window.AudioContext ||
    window.webkitAudioContext
  )();

  master = ac.createGain();

  master.gain.value = muted ? 0 : 0.7;

  master.connect(ac.destination);

  // 加载 press.mp3
  fetch("press.mp3")
    .then(response => {

      if (!response.ok) {
        throw new Error("Cannot load press.mp3");
      }

      return response.arrayBuffer();

    })
    .then(data => ac.decodeAudioData(data))
    .then(buffer => {

      pressBuffer = buffer;

      console.log("press.mp3 loaded");

    })
    .catch(error => {

      console.log("Audio loading error:", error);

    });


  // ==============================
  // 保留原来的环境背景音
  // ==============================

  const n = ac.sampleRate * 2;

  nbuf = ac.createBuffer(
    1,
    n,
    ac.sampleRate
  );

  const d = nbuf.getChannelData(0);

  // 生成白噪声
  for (let i = 0; i < n; i++) {

    d[i] = Math.random() * 2 - 1;
  }

  const s = ac.createBufferSource();

  s.buffer = nbuf;
  s.loop = true;

  // 低通滤波器
  const lp = ac.createBiquadFilter();

  lp.type = 'lowpass';
  lp.frequency.value = 520;

  const g = ac.createGain();

  g.gain.value = 0.05;

  // 环境声音的起伏
  const lfo = ac.createOscillator();

  lfo.frequency.value = 0.13;

  const lg = ac.createGain();

  lg.gain.value = 0.03;

  lfo.connect(lg);
  lg.connect(g.gain);

  s.connect(lp);
  lp.connect(g);
  g.connect(master);

  s.start();
  lfo.start();
}


// ================================
// 播放按压音效 press.mp3
// ================================

const sqSound = f => {

  if (muted) return;

  if (!ac || !pressBuffer) return;

  const sound = ac.createBufferSource();

  sound.buffer = pressBuffer;

  const gain = ac.createGain();

  gain.gain.value = pressVolume;

  sound.connect(gain);
  gain.connect(master);

  // 记录正在播放的音频
  playingSounds.push(sound);

  // 播放结束后清理
  sound.onended = function () {

    let index = playingSounds.indexOf(sound);

    if (index !== -1) {

      playingSounds.splice(index, 1);
    }

    sound.disconnect();
    gain.disconnect();
  };

  // 每次按压从头播放
  sound.start(0);
};


// ================================
// 松手时不再生成音调
// ================================

const popSound = f => {

  // 不播放任何新的音效

};


// ================================
// 停止所有正在播放的按压音效
// ================================

function stopPressSounds() {

  let sounds = playingSounds.slice();

  for (let i = 0; i < sounds.length; i++) {

    try {

      sounds[i].stop();

    } catch (error) {

      console.log(error);
    }
  }

  playingSounds = [];
}


// ================================
// 6. 交互模式
// ================================

// MODE 由 HTML 决定
// keyboard.html: MODE = "keyboard"
// device.html: MODE = "device"

const presses = new Map();


// ================================
// 7. Arduino 串口通信
// ================================

let port;
let reader;
let serialBuffer = "";

// 四个传感器
let sensorValues = [0, 0, 0, 0];

// 四个传感器对应的画面位置
let sensorX = [0.2, 0.4, 0.6, 0.8];
let sensorY = [0.5, 0.5, 0.5, 0.5];

// 压力校准参数
let minPressure = [20, 20, 20, 20];
let maxPressure = [800, 800, 800, 800];

let connectButton =
  document.getElementById("connectArduino");


// 只有设备模式才启用 Arduino 连接

if (MODE === "device" && connectButton) {

  connectButton.onclick = async function () {

    if (!("serial" in navigator)) {

      alert("Please use Chrome or Edge.");

      return;
    }

    connectButton.disabled = true;

    try {

      port = await navigator.serial.requestPort();

      await port.open({
        baudRate: 115200
      });

      serialBuffer = "";

      connectButton.textContent =
        "Arduino Connected";

      reader = port.readable.getReader();

      let decoder = new TextDecoder();

      while (true) {

        let { value, done } = await reader.read();

        if (done) {

          break;
        }

        serialBuffer += decoder.decode(value, {
          stream: true
        });

        let lines = serialBuffer.split("\n");

        serialBuffer = lines.pop();

        for (let i = 0; i < lines.length; i++) {

          let data = lines[i].trim().split(",");

          // 接收四个传感器的数据
          if (data.length === 4) {

            let numbers = data.map(Number);

            if (numbers.every(Number.isFinite)) {

              sensorValues[0] = numbers[0];
              sensorValues[1] = numbers[1];
              sensorValues[2] = numbers[2];
              sensorValues[3] = numbers[3];

              document.getElementById(
                "sensorData"
              ).textContent = sensorValues.join(" | ");

              updateSensors();

            }
          }
        }
      }

    } catch (error) {

      console.log(error);

    } finally {

      if (reader) {

        reader.releaseLock();
        reader = null;
      }

      if (port) {

        try {

          await port.close();

        } catch (error) {

          console.log(error);
        }

        port = null;
      }

      // 断开连接后释放所有实体按压
      sensorValues = [0, 0, 0, 0];

      updateSensors();

      document.getElementById(
        "sensorData"
      ).textContent = sensorValues.join(" | ");

      connectButton.textContent = "Connect Arduino";

      connectButton.disabled = false;
    }
  };
}


// ================================
// 8. 压力数据控制粒子
// ================================

function updateSensors() {

  // 只有设备模式才能使用传感器
  if (MODE !== "device") return;

  for (let i = 0; i < 4; i++) {

    let pressure = sensorValues[i];

    // 将压力转换成 0 到 1
    let strength =
      (pressure - minPressure[i]) /
      (maxPressure[i] - minPressure[i]);

    strength = Math.max(
      0, Math.min(1, strength)
    );

    let id = "FSR" + i;

    let q = presses.get(id);

    if (strength > 0) {

      // 第一次按下时播放 press.mp3
      if (!q || !q.down) {

        sqSound(130 + sensorX[i] * 170);
      }

      presses.set(id, {

        x: ox + sensorX[i] * GW * cell,

        y: oy + sensorY[i] * GH * cell,

        rm: 1.3,

        p: q ? q.p : 0,

        pv: q ? q.pv : 0,

        down: true,

        strength: strength

      });

    } else {

      // 松手后恢复
      if (q && q.down) {

        q.down = false;
        q.strength = 0;

        popSound(130 + sensorX[i] * 170);

      }
    }
  }
}


// ================================
// 9. 键盘位置映射
// ================================

const KM = {};

[
  [
    [
      'Digit1', 'Digit2', 'Digit3',
      'Digit4', 'Digit5', 'Digit6',
      'Digit7', 'Digit8', 'Digit9',
      'Digit0'
    ],
    0,
    0.22
  ],

  [
    [
      'KeyQ', 'KeyW', 'KeyE', 'KeyR',
      'KeyT', 'KeyY', 'KeyU', 'KeyI',
      'KeyO', 'KeyP'
    ],
    0.25,
    0.42
  ],

  [
    [
      'KeyA', 'KeyS', 'KeyD', 'KeyF',
      'KeyG', 'KeyH', 'KeyJ', 'KeyK',
      'KeyL'
    ],
    0.5,
    0.62
  ],

  [
    [
      'KeyZ', 'KeyX', 'KeyC', 'KeyV',
      'KeyB', 'KeyN', 'KeyM'
    ],
    1,
    0.82
  ]

].forEach(([codes, off, y]) => {

  codes.forEach((c, i) => {

    KM[c] = {

      x: 0.1 + 0.8 * ((i + off) / 9.5),

      y: y
    };
  });
});


// 空格对应画面中央
KM.Space = {

  x: 0.5,

  y: 0.5,

  rm: 1.7
};


// ================================
// 10. 键盘按压交互
// ================================

// 只有键盘模式才启用键盘事件

if (MODE === "keyboard") {

  addEventListener('keydown', e => {

    const m = KM[e.code];

    if (!m) return;

    e.preventDefault();

    // 防止长按重复触发
    if (e.repeat) return;

    const q = presses.get(e.code);

    presses.set(e.code, {

      x: ox + m.x * GW * cell,

      y: oy + m.y * GH * cell,

      rm: m.rm || 1,

      p: q ? q.p : 0,

      pv: q ? q.pv : 0,

      down: true

    });

    // 播放 press.mp3
    sqSound(130 + m.x * 170);
  });


  // 松开按键
  addEventListener('keyup', e => {

    const q = presses.get(e.code);

    if (q && q.down) {

      q.down = false;

      popSound(130 + KM[e.code].x * 170);
    }
  });


  // 防止切换窗口后按键卡住
  addEventListener('blur', () => {

    presses.forEach(q => {

      q.down = false;
    });
  });

}


// ================================
// 11. 界面按钮
// ================================

// 静音按钮
document.getElementById('mute').onclick = function () {

  muted = !muted;

  if (master) {

    master.gain.value = muted ? 0 : 0.7;
  }

  // 静音时停止正在播放的按压音效
  if (muted) {

    stopPressSounds();
  }

  this.textContent = muted
    ? 'Sound off'
    : 'Sound on';
};


// 开始按钮
document.getElementById('go').onclick = () => {

  initAudio();

  ac.resume();

  video.play().catch(() => {});

  document.getElementById('ov').style.display = 'none';
};

video.play().catch(() => {});


// ================================
// 12. 动画主循环
// ================================

let last = performance.now();

function frame(now) {

  const dt = Math.min(
    0.05,
    (now - last) / 1000
  );

  last = now;

  const f = dt * 60;


  // ==============================
  // 读取视频像素颜色
  // ==============================

  if (video.readyState >= 2 && video.videoWidth) {

    octx.drawImage(video, 0, 0, GW, GH);

    const d = octx.getImageData(
      0, 0, GW, GH
    ).data;

    for (let i = 0, j = 0; i < N; i++, j += 4) {

      const r = d[j];
      const g = d[j + 1];
      const b = d[j + 2];

      R8[i] = r;
      G8[i] = g;
      B8[i] = b;

      const L = (
        0.3 * r +
        0.59 * g +
        0.11 * b
      ) / 255;

      const dl = Math.abs(L - LUM[i]);

      LUM[i] = L;

      PUL[i] += (
        Math.min(1, dl * 4) - PUL[i]
      ) * 0.25;
    }
  }


  // ==============================
  // 按压与回弹
  // ==============================

  const tm = now / 1000;

  const k = 0.055 * f;

  // 按压影响范围
  const R = 13 * cell;

  for (const [id, q] of presses) {

    const tgt = q.down
      ? (q.strength ?? 1)
      : 0;

    const K = q.down ? 0.004 : 0.000625;

    const C = q.down ? 0.126 : 0.05;

    q.pv += (
      (tgt - q.p) * K - q.pv * C
    ) * f;

    q.p += q.pv * f;

    if (q.p < 0) {

      q.p = 0;
      q.pv = 0;
    }

    if (
      !q.down &&
      q.p < 0.004 &&
      Math.abs(q.pv) < 0.002
    ) {

      presses.delete(id);
    }
  }

  const act = [...presses.values()];


  // ==============================
  // 更新粒子位置
  // ==============================

  for (let i = 0; i < N; i++) {

    const x = X[i];
    const y = Y[i];

    const row = ROW[i];
    const col = COL[i];


    // ============================
    // 水浪运动
    // ============================

    const dep = Math.min(
      1,
      Math.max(0, (row / GH - 0.6) / 0.4)
    );

    const dp = Math.pow(dep, 0.8);

    const ws =
      Math.pow(dep, 0.6) * 22
      - tm * 2.1
      + Math.sin(col * 0.1 + tm * 0.3) * 1.4
      + col * 0.02;

    const wv = Math.sin(ws);

    WV[i] = wv * dp;


    // ============================
    // 边缘粒子自然扩散
    // ============================

    const ed = ED[i];

    const p1 = PH1[i];
    const p2 = PH2[i];

    let tx =
      HX[i] + JX[i]
      + Math.cos(ws) * dp * 0.5 * cell
      + Math.sin(tm * 0.25 + row * 0.2)
        * 0.2 * cell * (1 - dep)
      + ed * cell * (
        OX[i] * 4
        + (col / GW - 0.5) * 6
        + Math.sin(tm * 0.4 + p1) * 3
        + Math.sin(tm * 0.17 + p2) * 2.5
      );

    let ty =
      HY[i] + JY[i]
      + wv * dp * 1.1 * cell
      + ed * cell * (
        OY[i] * 4
        + (row / GH - 0.5) * 6
        + Math.cos(tm * 0.33 + p2) * 3
        + Math.cos(tm * 0.21 + p1) * 2
      );


    // ============================
    // 手指按压产生的形变
    // ============================

    let sq = 0;
    let rg = 0;

    const hx = HX[i] + JX[i];
    const hy = HY[i] + JY[i];

    for (let a = 0; a < act.length; a++) {

      const q = act[a];

      const Rq = R * q.rm;
      const Rq2 = Rq * Rq;

      const dx = hx - q.x;
      const dy = hy - q.y;

      const d2 = dx * dx + dy * dy;

      if (d2 < 4.8 * Rq2) {

        const g = Math.exp(-d2 / Rq2);

        const p = q.p;

        // 粒子向按压中心收缩
        tx -= dx * g * p;
        ty -= dy * g * p;

        sq += g * p;

        rg += (
          0.5 * 2 * p * dx * g / Rq2
          + 0.6 * 2 * p * dy * g / Rq2
        ) * Rq;
      }
    }

    SQ[i] = sq;
    RGN[i] = rg;


    // ============================
    // 粒子弹性运动
    // ============================

    const ks = k * (1 - 0.65 * ed);

    const dm = Math.pow(
      0.88 + 0.08 * ed,
      f
    );

    VX[i] = (
      VX[i] + (tx - x) * ks
    ) * dm;

    VY[i] = (
      VY[i] + (ty - y) * ks
    ) * dm;

    X[i] = x + VX[i] * f;

    Y[i] = y + VY[i] * f;
  }


  // ==============================
  // 清空背景
  // ==============================

  buf32.fill(BG);

  const baseSz = cell * 0.62;


  // ==============================
  // 绘制所有粒子
  // ==============================

  for (let i = 0; i < N; i++) {

    // 边缘逐渐消散
    if (
      ER[i] <
      RND[i] * 4
      + 1.2 * Math.sin(
        tm * 0.2
        + COL[i] * 0.15
        + ROW[i] * 0.1
      )
    ) {

      continue;
    }


    // 粒子运动速度
    const sp = Math.sqrt(
      VX[i] * VX[i] +
      VY[i] * VY[i]
    );

    const sqc = Math.max(
      0,
      Math.min(1.2, SQ[i])
    );


    // ============================
    // 粒子颜色与明暗
    // ============================

    const add = Math.max(
      -70,
      Math.min(
        110,
        sp / cell * 30 + RGN[i] * 55
      )
    );

    const ed = ED[i];

    const fade =
      (1 - ed * 0.5 * (0.4 + 0.6 * RND[i]))
      * (1 - 0.4 * sqc);

    const r = Math.max(
      0,
      Math.min(255, (R8[i] + add) * fade)
    ) | 0;

    const g = Math.max(
      0,
      Math.min(255, (G8[i] + add) * fade)
    ) | 0;

    const b = Math.max(
      0,
      Math.min(255, (B8[i] + add) * fade)
    ) | 0;

    const col =
      (255 << 24)
      | (b << 16)
      | (g << 8)
      | r;


    // ============================
    // 粒子大小变化
    // ============================

    let s = baseSz * SZ[i] * (
      1
      + 0.55 * WV[i]
      + PUL[i] * 0.8
      + (LUM[i] - 0.5) * 0.5
    );

    // 按压时粒子缩小
    s *=
      (1 - 0.45 * Math.min(1, sqc))
      * (1 - ed * 0.45 * RND[i]);

    s = Math.min(
      cell * 2.4,
      Math.max(1.5, s)
    );


    // ============================
    // 绘制圆形粒子
    // ============================

    const rr = s / 2;

    const px = X[i];
    const py = Y[i];

    const r2 = rr * rr;

    const x0 = Math.max(
      0,
      Math.floor(px - rr)
    );

    const x1 = Math.min(
      W - 1,
      Math.ceil(px + rr)
    );

    const y0 = Math.max(
      0,
      Math.floor(py - rr)
    );

    const y1 = Math.min(
      H - 1,
      Math.ceil(py + rr)
    );

    for (let yy = y0; yy <= y1; yy++) {

      const dy = yy + 0.5 - py;

      const rb = yy * W;

      for (let xx = x0; xx <= x1; xx++) {

        const dx = xx + 0.5 - px;

        if (
          s < 3 ||
          dx * dx + dy * dy <= r2
        ) {

          buf32[rb + xx] = col;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);

  requestAnimationFrame(frame);
}


// ================================
// 13. 启动动画
// ================================

requestAnimationFrame(frame);
