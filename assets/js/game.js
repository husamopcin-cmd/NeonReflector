/**
 * Neon Reflector - Core Game Engine
 * Features real-time recursive laser raycasting, mirror reflection mechanics,
 * portal teleportation, prism splitting, Web Audio API sound synthesis, and LocalStorage save states.
 */

// --- AUDIO SYNTHESIZER SERVICE ---
let audioCtx = null;
let isMuted = false;
let laserHumSource = null;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function toggleMute() {
    isMuted = !isMuted;
    initAudio();
    const btn = document.getElementById('audioToggleBtn');
    if (isMuted) {
        btn.innerHTML = `<i class="fa-solid fa-volume-xmark"></i> Ses: Kapalı`;
        btn.style.borderColor = 'var(--neon-red)';
        btn.style.color = 'var(--neon-red)';
        stopLaserHum();
    } else {
        btn.innerHTML = `<i class="fa-solid fa-volume-high"></i> Ses: Açık`;
        btn.style.borderColor = 'var(--border-color)';
        btn.style.color = 'var(--text-secondary)';
        startLaserHum();
    }
}

function playTone(freq, type, duration, rampToEnd = false) {
    if (isMuted || !audioCtx) return;
    try {
        initAudio();
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        if (rampToEnd) {
            osc.frequency.exponentialRampToValueAtTime(rampToEnd, audioCtx.currentTime + duration);
        }

        gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
        console.warn("Audio Context block", e);
    }
}

function startLaserHum() {
    if (isMuted || !audioCtx) return;
    if (laserHumSource) return;
    try {
        initAudio();
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, audioCtx.currentTime); // Low 110Hz hum

        // Soft hum volume
        gainNode.gain.setValueAtTime(0.04, audioCtx.currentTime);

        // Modulator for vibrating hum
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = 6; // 6 Hz vibration
        lfoGain.gain.value = 4; // modulate by 4 Hz

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        lfo.start();
        osc.start();

        laserHumSource = { osc, lfo, gainNode };
    } catch (e) {
        console.warn(e);
    }
}

function stopLaserHum() {
    if (laserHumSource) {
        try {
            laserHumSource.osc.stop();
            laserHumSource.lfo.stop();
        } catch (e) {}
        laserHumSource = null;
    }
}

function playClickSound() {
    playTone(600, 'triangle', 0.05, 300);
}

function playSuccessSound() {
    if (isMuted || !audioCtx) return;
    try {
        initAudio();
        const now = audioCtx.currentTime;
        const notes = [261.63, 329.63, 392.00, 523.25, 659.25]; // C major chord arpeggio
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.08);
            
            gainNode.gain.setValueAtTime(0.12, now + idx * 0.08);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);
            
            osc.connect(gainNode);
            gainNode.connect(audioCtx.destination);
            
            osc.start(now + idx * 0.08);
            osc.stop(now + idx * 0.08 + 0.3);
        });
    } catch (e) {
        console.warn(e);
    }
}

function playExplosionSound() {
    if (isMuted || !audioCtx) return;
    try {
        initAudio();
        const bufferSize = audioCtx.sampleRate * 0.25;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(600, audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.2);

        const gainNode = audioCtx.createGain();
        gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);

        noise.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        noise.start();
    } catch (e) {
        console.warn(e);
    }
}

// --- HAND-CRAFTED 15 PUZZLE LEVELS ---
// Symbols:
// 0: Air
// 1: Block Wall (solid)
// 3: Laser Emitter (Sender). Direction specified in level metadata.
// 4: Laser Target (Receiver).
// 5: Prism Splitter (Splits horizontal rays into vertical, and vertical into horizontal)
// 6: Portal A (teleports to Portal B)
// 7: Portal B (teleports to Portal A)
// 8: Fixed Mirror 45 deg (/)
// 9: Fixed Mirror 135 deg (\)
// 10: Red Color Filter (turns laser red)
// 11: Cyan Color Filter (turns laser cyan)
// 12: Portal C (teleports to Portal D)
// 13: Portal D (teleports to Portal C)

const TOTAL_LEVELS = 40;

const LEVELS = [
    {
        name: "İlk Yansıma",
        tip: "Aynaları yerleştirmek için ızgaraya tıkla. Lazer ışınını hedefe yönlendir.",
        maxMirrors: 1,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 7, c: 7 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,4,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Köşeyi Dönmek",
        tip: "Büyük engelin arkasındaki hedefe ulaşmak için iki ayna yerleştir.",
        maxMirrors: 2,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 6, c: 2 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,0,0,0,0,0,1],
            [1,0,4,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Zikzak Rotası",
        tip: "3 ayna kullanarak lazer ışınına kıvrımlı bir zikzak çizdir.",
        maxMirrors: 3,
        emitter: { r: 1, c: 2, dir: "right" },
        target: { r: 7, c: 2 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,3,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,1],
            [1,0,0,0,1,1,1,1,1,1,1,1,1,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,4,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Optik Ayrışım",
        tip: "Prizmalar (5) lazer ışınını iki yöne böler. İki hedefi aynı anda aktif etmelisin!",
        maxMirrors: 2,
        emitter: { r: 4, c: 1, dir: "right" },
        targets: [{ r: 2, c: 10 }, { r: 6, c: 10 }],
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,4,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,3,0,0,0,5,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,4,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Kuantum Geçidi",
        tip: "Portallar (6 ve 7) lazer ışınını uzayda bükerek diğer portaldan fırlatır.",
        maxMirrors: 2,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 7, c: 13 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,0,6,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,7,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,4,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Krom Filtre",
        tip: "Renk filtreleri lazerin rengini değiştirir. Pembe hedefler sadece pembe lazerle aktifleşir.",
        maxMirrors: 2,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 7, c: 7, color: "magenta" },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,0,10,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,4,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Lazer Labirenti",
        tip: "Sınırlı aynalarla duvarların arasındaki en uygun yolları bulmalısın.",
        maxMirrors: 8,
        emitter: { r: 1, c: 1, dir: "down" },
        target: { r: 8, c: 14 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,3,0,1,0,0,0,0,1,0,0,0,0,0,0,1],
            [1,0,0,1,0,1,1,0,1,0,1,1,1,1,0,1],
            [1,0,0,0,0,1,0,0,0,0,0,0,0,1,0,1],
            [1,1,1,1,0,1,0,1,1,1,1,1,0,1,0,1],
            [1,0,0,0,0,0,0,1,0,0,0,1,0,1,0,1],
            [1,0,1,1,1,1,1,1,0,1,0,1,0,0,0,1],
            [1,0,1,0,0,0,0,0,0,1,0,1,1,1,0,1],
            [1,0,0,0,1,1,1,1,0,1,0,0,0,0,4,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Kromatik Bölünme",
        tip: "Lazer rengini hedeflere uydurmak için ışını böldükten sonra filtrelerden geçir.",
        maxMirrors: 3,
        emitter: { r: 4, c: 1, dir: "right" },
        targets: [{ r: 1, c: 13, color: "magenta" }, { r: 8, c: 13, color: "cyan" }],
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,10,0,4,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,3,0,0,0,5,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,11,0,4,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Sabit Aynalar",
        tip: "Haritada yerinden oynatamayacağın sabit aynalar var, lazeri onlara doğru fırlat.",
        maxMirrors: 2,
        emitter: { r: 1, c: 2, dir: "right" },
        target: { r: 7, c: 13 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,3,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,9,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,0,1,1,1,1,1,1,1,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,8,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,4,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Üçlü Çıkmaz",
        tip: "Aynı anda hem solucan deliklerini, hem prizmaları hem de 3 hedefi çözmelisin.",
        maxMirrors: 4,
        emitter: { r: 2, c: 1, dir: "right" },
        targets: [{ r: 1, c: 8 }, { r: 7, c: 5 }, { r: 7, c: 11 }],
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,4,0,0,0,0,0,0,1],
            [1,3,0,0,6,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,1,1,1,1,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,7,0,0,5,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,4,0,0,0,0,0,4,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Yansıtma Odası",
        tip: "Lazerin yönünü dar hücrelerde birden fazla kez döndürerek hedefe ulaştır.",
        maxMirrors: 4,
        emitter: { r: 1, c: 8, dir: "down" },
        target: { r: 8, c: 8 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,3,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,1,1,1,1,1,1,0,1,1,1,1,1,0,1],
            [1,0,1,0,0,0,0,0,0,0,0,0,0,1,0,1],
            [1,0,1,0,1,1,1,0,1,0,1,1,0,1,0,1],
            [1,0,0,0,1,0,0,0,0,0,0,1,0,0,0,1],
            [1,1,1,0,1,0,1,1,1,1,0,1,0,1,1,1],
            [1,1,1,0,0,0,1,1,4,0,0,0,0,1,1,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Çapraz Geçiş",
        tip: "Aynaların arasından geçen iki lazer ışınının yollarını akıllıca çakıştır.",
        maxMirrors: 3,
        emitter: { r: 4, c: 1, dir: "right" },
        targets: [{ r: 1, c: 6 }, { r: 8, c: 6 }],
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,4,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,3,0,0,0,5,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,4,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Portal Labirenti",
        tip: "İki çift portal arasında yön ararken lazer ışınının yönünü şaşırma.",
        maxMirrors: 3,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 7, c: 13 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,6,0,0,0,0,13,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,7,0,0,0,0,0,12,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,4,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Renkli Labirent",
        tip: "Lazer ışınını hedefe ulaştırmadan önce doğru renk filtresine yönlendir.",
        maxMirrors: 5,
        emitter: { r: 4, c: 1, dir: "right" },
        target: { r: 4, c: 13, color: "cyan" },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,1,1,1,1,1,1,1,1,1,1,1,0,0,1],
            [1,0,1,0,0,0,0,11,0,0,0,0,1,0,0,1],
            [1,3,0,0,1,1,0,1,1,1,1,0,1,4,0,1],
            [1,0,1,0,0,1,0,0,0,0,1,0,1,0,0,1],
            [1,0,1,1,0,1,1,1,1,0,1,0,1,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    },
    {
        name: "Siber Büyük Sınav",
        tip: "Kuleyi aşmak için prizmaları, renk filtrelerini ve tüm yansıtma hünerlerini kullan.",
        maxMirrors: 5,
        emitter: { r: 4, c: 1, dir: "right" },
        targets: [{ r: 1, c: 14, color: "magenta" }, { r: 8, c: 14, color: "cyan" }],
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,10,0,0,4,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,3,0,0,0,5,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,11,0,0,4,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    }
];

// --- CORE GAME STATE ---
let state = {
    currentScreen: 'select', // 'select' | 'game'
    activeLevelIndex: 0,
    maxUnlockedLevel: 0,
    
    // In-game live values
    movesCount: 0,
    isLevelCompleted: false,
    
    // Placed mirrors map: grid coordinates (row_col) -> mirror type (8 for /, 9 for \)
    placedMirrors: {},
    activeLasers: [], // list of calculated laser segments
    targetsActivated: false
};

const SAVE_KEY = 'neon_reflector_saves_v1';

// Dynamic colors resolved from computed root CSS variables
const neonColors = {
    cyan: '#00f0ff',
    magenta: '#ff007f',
    yellow: '#ffb700',
    green: '#00ff66',
    red: '#ff003c'
};

function initColors() {
    const rootStyle = getComputedStyle(document.documentElement);
    neonColors.cyan = rootStyle.getPropertyValue('--neon-cyan').trim() || '#00f0ff';
    neonColors.magenta = rootStyle.getPropertyValue('--neon-magenta').trim() || '#ff007f';
    neonColors.yellow = rootStyle.getPropertyValue('--neon-yellow').trim() || '#ffb700';
    neonColors.green = rootStyle.getPropertyValue('--neon-green').trim() || '#00ff66';
    neonColors.red = rootStyle.getPropertyValue('--neon-red').trim() || '#ff003c';
}

// Particles floating along laser beams
let laserParticles = [];
let completeParticles = [];

// Game Canvas Variables
let canvas, ctx;
let lastTime = 0;

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    initGame();
});

function initGame() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');

    initColors();
    loadProgress();

    // Event bindings
    document.getElementById('audioToggleBtn').addEventListener('click', toggleMute);
    document.getElementById('backToSelectBtn').addEventListener('click', backToSelect);
    window.addEventListener('keydown', handleKeyDown);

    // Canvas click event
    canvas.addEventListener('click', handleCanvasClick);

    renderLevelSelect();
    
    // Audio trigger on mouse/key interact
    window.addEventListener('click', () => initAudio(), { once: true });
    window.addEventListener('keydown', () => initAudio(), { once: true });
}

function renderLevelSelect() {
    const grid = document.getElementById('levelsGrid');
    grid.innerHTML = '';

    const totalLevels = TOTAL_LEVELS;
    for (let idx = 0; idx < totalLevels; idx++) {
        const level = getLevel(idx);
        const isLocked = idx > state.maxUnlockedLevel;
        const tile = document.createElement('div');
        tile.className = 'level-tile' + (isLocked ? ' locked' : '');

        let pb = localStorage.getItem(`${SAVE_KEY}_pb_${idx}`);
        let pbText = '';
        if (pb) {
            pbText = `<span class="level-pb"><i class="fa-solid fa-trophy"></i> PB: ${pb} Hamle</span>`;
        }

        if (isLocked) {
            tile.innerHTML = `
                <div class="level-num">${(idx + 1).toString().padStart(2, '0')}</div>
                <div class="lock-icon"><i class="fa-solid fa-lock"></i></div>
            `;
        } else {
            tile.innerHTML = `
                <div class="level-num">${(idx + 1).toString().padStart(2, '0')}</div>
                <div class="level-name">${level.name}</div>
                ${pbText}
            `;
            tile.addEventListener('click', () => startLevel(idx));
        }

        grid.appendChild(tile);
    }
}

function startLevel(levelIdx) {
    playTone(300, 'sine', 0.08);

    state.activeLevelIndex = levelIdx;
    state.movesCount = 0;
    state.isLevelCompleted = false;
    state.placedMirrors = {};
    state.activeLasers = [];
    state.targetsActivated = false;

    // Reset particles
    laserParticles = [];
    completeParticles = [];

    // HUD Update
    const lvl = getLevel(levelIdx);
    document.getElementById('currentLevelName').textContent = `Seviye ${levelIdx + 1}: ${lvl.name}`;
    document.getElementById('levelTipText').textContent = lvl.tip;
    document.getElementById('movesCounterDisplay').textContent = "0";

    updateMirrorCounter();
    
    let pb = localStorage.getItem(`${SAVE_KEY}_pb_${levelIdx}`);
    document.getElementById('pbStarsDisplay').textContent = pb ? `${pb} Hamle` : "Yok";

    // Switch screen
    state.currentScreen = 'game';
    document.getElementById('levelSelectScreen').style.display = 'none';
    document.getElementById('gameScreen').style.display = 'flex';

    // Start background sound hum
    startLaserHum();

    lastTime = 0;
    requestAnimationFrame(gameLoop);
}

function backToSelect() {
    playTone(150, 'sine', 0.08);
    state.currentScreen = 'select';
    document.getElementById('gameScreen').style.display = 'none';
    document.getElementById('levelSelectScreen').style.display = 'flex';
    
    stopLaserHum();
    renderLevelSelect();
}

function updateMirrorCounter() {
    const lvl = getLevel(state.activeLevelIndex);
    const placedCount = Object.keys(state.placedMirrors).length;
    document.getElementById('mirrorsRemainingDisplay').textContent = `${placedCount} / ${lvl.maxMirrors}`;
    
    const box = document.getElementById('mirrorCounterBox');
    if (placedCount > lvl.maxMirrors) {
        box.style.borderColor = 'var(--neon-red)';
        document.getElementById('mirrorsRemainingDisplay').style.color = 'var(--neon-red)';
    } else {
        box.style.borderColor = 'var(--border-color)';
        document.getElementById('mirrorsRemainingDisplay').style.color = 'var(--neon-cyan)';
    }
}

function handleKeyDown(e) {
    if (state.currentScreen !== 'game') return;

    if (e.key === 'c' || e.key === 'C') {
        // Clear all placed mirrors
        playTone(200, 'triangle', 0.1);
        state.placedMirrors = {};
        state.movesCount++;
        document.getElementById('movesCounterDisplay').textContent = state.movesCount;
        updateMirrorCounter();
    }
}

function handleCanvasClick(e) {
    if (state.currentScreen !== 'game' || state.isLevelCompleted) return;

    // Get click coordinates relative to canvas
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Calculate grid coordinates (each cell is 50x50 pixels)
    const c = Math.floor(clickX / 50);
    const r = Math.floor(clickY / 50);

    // Bounds check
    if (r < 0 || r >= 10 || c < 0 || c >= 16) return;

    const lvl = getLevel(state.activeLevelIndex);
    const originalTile = lvl.map[r][c];

    // Player can only place mirrors on empty space (0)
    if (originalTile !== 0) return;

    const coordKey = `${r}_${c}`;
    const currentMirror = state.placedMirrors[coordKey];

    playClickSound();

    if (!currentMirror) {
        // First click: place 45 deg mirror (/)
        state.placedMirrors[coordKey] = 8;
    } else if (currentMirror === 8) {
        // Second click: change to 135 deg mirror (\)
        state.placedMirrors[coordKey] = 9;
    } else {
        // Third click: remove mirror
        delete state.placedMirrors[coordKey];
    }

    state.movesCount++;
    document.getElementById('movesCounterDisplay').textContent = state.movesCount;
    updateMirrorCounter();
}

// --- OPTICS RAYTRACING RESOLVER ---

function calculateLaserPaths() {
    state.activeLasers = [];
    const lvl = getLevel(state.activeLevelIndex);
    
    // Start recursion with initial emitter ray
    const emitter = lvl.emitter;
    let startX = emitter.c * 50 + 25;
    let startY = emitter.r * 50 + 25;
    
    let dirX = 0, dirY = 0;
    if (emitter.dir === 'right') dirX = 1;
    else if (emitter.dir === 'left') dirX = -1;
    else if (emitter.dir === 'down') dirY = 1;
    else if (emitter.dir === 'up') dirY = -1;

    // Track targets hit this frame
    let targetsToHit = [];
    if (lvl.targets) {
        targetsToHit = lvl.targets.map(t => ({ ...t, hit: false }));
    } else if (lvl.target) {
        targetsToHit = [{ ...lvl.target, hit: false }];
    }

    // Cast laser ray recursively (max depth to prevent loops)
    castRay(startX, startY, dirX, dirY, "neutral", 0, targetsToHit);

    // Check level completion: All targets must be hit by matching colors
    const allHit = targetsToHit.every(t => t.hit);
    if (allHit && !state.targetsActivated && !state.isLevelCompleted) {
        state.targetsActivated = true;
        triggerLevelComplete();
    } else if (!allHit) {
        state.targetsActivated = false;
    }
}

function castRay(x, y, dx, dy, color, depth, targetsList) {
    if (depth > 25) return; // Prevent stack overflow on loops

    let startGridR = Math.floor(y / 50);
    let startGridC = Math.floor(x / 50);

    const segment = {
        startX: x,
        startY: y,
        endX: x,
        endY: y,
        color: color,
        isActive: true
    };
    state.activeLasers.push(segment);

    let curX = x;
    let curY = y;
    
    const stepSize = 4; // Step pixel by pixel for fine checks
    let iterations = 0;
    const maxIterations = 200; // grid scale limit

    while (iterations < maxIterations) {
        curX += dx * stepSize;
        curY += dy * stepSize;
        iterations++;

        // Update segment end coordinates
        segment.endX = curX;
        segment.endY = curY;

        // Convert pixel back to grid coordinate
        const gridC = Math.floor(curX / 50);
        const gridR = Math.floor(curY / 50);

        // Screen boundary checks
        if (gridR < 0 || gridR >= 10 || gridC < 0 || gridC >= 16) {
            spawnImpactParticles(curX, curY, color);
            break;
        }

        const lvl = getLevel(state.activeLevelIndex);
        const tileSymbol = lvl.map[gridR][gridC];
        
        // Find if player has placed a mirror here
        const coordKey = `${gridR}_${gridC}`;
        const placedTile = state.placedMirrors[coordKey];
        
        const activeTile = placedTile || tileSymbol;

        // Check intersections with cells at their boundaries
        if (activeTile === 1) { // Block Wall
            spawnImpactParticles(curX, curY, color);
            break;
        }

        // 1. Target checks
        targetsList.forEach(t => {
            if (gridR === t.r && gridC === t.c) {
                // If target requires a specific color, match it
                if (!t.color || t.color === color) {
                    t.hit = true;
                }
            }
        });



        // Calculate cell center
        const cellCenterX = gridC * 50 + 25;
        const cellCenterY = gridR * 50 + 25;
        
        // Ray checks when passing near the center of tiles
        const distToCenter = Math.sqrt((curX - cellCenterX) ** 2 + (curY - cellCenterY) ** 2);
        
        if (distToCenter < 6 && (gridR !== startGridR || gridC !== startGridC)) {
            // Align coordinates to center to avoid offset ray drifting
            curX = cellCenterX;
            curY = cellCenterY;
            segment.endX = curX;
            segment.endY = curY;

            // 2. Color Filters checks
            if (activeTile === 10 || activeTile === 11) {
                const nextColor = activeTile === 10 ? "magenta" : "cyan";
                castRay(curX, curY, dx, dy, nextColor, depth + 1, targetsList);
                break;
            }

            // 3. Mirror reflection checks
            if (activeTile === 8) { // Mirror 45 degree (/)
                // Reflect ray directions
                let newDx = 0, newDy = 0;
                if (dx === 1) { newDx = 0; newDy = -1; }      // right -> up
                else if (dx === -1) { newDx = 0; newDy = 1; }  // left -> down
                else if (dy === 1) { newDx = -1; newDy = 0; }  // down -> left
                else if (dy === -1) { newDx = 1; newDy = 0; }  // up -> right
                
                castRay(curX, curY, newDx, newDy, color, depth + 1, targetsList);
                break;
            }
            else if (activeTile === 9) { // Mirror 135 degree (\)
                let newDx = 0, newDy = 0;
                if (dx === 1) { newDx = 0; newDy = 1; }       // right -> down
                else if (dx === -1) { newDx = 0; newDy = -1; } // left -> up
                else if (dy === 1) { newDx = 1; newDy = 0; }   // down -> right
                else if (dy === -1) { newDx = -1; newDy = 0; } // up -> left
                
                castRay(curX, curY, newDx, newDy, color, depth + 1, targetsList);
                break;
            }

            // 4. Prism splitter checks (5)
            else if (activeTile === 5) {
                if (dx !== 0) { // Horizontal ray splits into two vertical rays
                    castRay(curX, curY, 0, -1, color, depth + 1, targetsList);
                    castRay(curX, curY, 0, 1, color, depth + 1, targetsList);
                } else if (dy !== 0) { // Vertical ray splits into two horizontal rays
                    castRay(curX, curY, -1, 0, color, depth + 1, targetsList);
                    castRay(curX, curY, 1, 0, color, depth + 1, targetsList);
                }
                break;
            }

            // 5. Portal wormhole checks (6, 7, 12, 13)
            else if (activeTile === 6 || activeTile === 7 || activeTile === 12 || activeTile === 13) {
                // Find other portal position
                let otherPortal = null;
                let searchSymbol;
                if (activeTile === 6) searchSymbol = 7;
                else if (activeTile === 7) searchSymbol = 6;
                else if (activeTile === 12) searchSymbol = 13;
                else if (activeTile === 13) searchSymbol = 12;
                
                for (let r = 0; r < 10; r++) {
                    for (let c = 0; c < 16; c++) {
                        if (lvl.map[r][c] === searchSymbol) {
                            otherPortal = { r, c };
                            break;
                        }
                    }
                    if (otherPortal) break;
                }

                if (otherPortal) {
                    const portalOutX = otherPortal.c * 50 + 25;
                    const portalOutY = otherPortal.r * 50 + 25;
                    
                    // Spawn teleport particles at entry
                    spawnImpactParticles(curX, curY, color);
                    
                    // Continue ray from the other portal
                    castRay(portalOutX, portalOutY, dx, dy, color, depth + 1, targetsList);
                }
                break;
            }
            
            // Update startGridR and startGridC to current tile to prevent re-triggering alignment
            startGridR = gridR;
            startGridC = gridC;
        }
    }
}

// --- PARTICLE EFFECT GRAPHICS ---

function spawnImpactParticles(x, y, color) {
    if (Math.random() > 0.4) return;
    let colorRGB = '0, 240, 255'; // Cyan default
    if (color === 'magenta') colorRGB = '255, 0, 127';
    if (color === 'cyan') colorRGB = '0, 240, 255';

    laserParticles.push({
        x: x,
        y: y,
        vx: (Math.random() * 2 - 1) * 0.8,
        vy: (Math.random() * 2 - 1) * 0.8,
        size: 1 + Math.random() * 2,
        color: colorRGB,
        alpha: 0.8,
        decay: 0.03 + Math.random() * 0.02
    });
}

function spawnLevelCompleteParticles() {
    for (let i = 0; i < 40; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.0 + Math.random() * 3.5;
        completeParticles.push({
            x: 400 + (Math.random() * 200 - 100),
            y: 250 + (Math.random() * 100 - 50),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 3 + Math.random() * 4,
            color: Math.random() > 0.5 ? '0, 255, 102' : '255, 183, 0', // Green and Yellow
            alpha: 1.0,
            decay: 0.015 + Math.random() * 0.01
        });
    }
}

function updateParticles() {
    // Update laser impact sparks
    laserParticles = laserParticles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        return p.alpha > 0;
    });

    // Update level completed celebration fireworks
    completeParticles = completeParticles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        return p.alpha > 0;
    });
}

function triggerLevelComplete() {
    state.isLevelCompleted = true;
    playExplosionSound();
    playSuccessSound();
    spawnLevelCompleteParticles();

    // Save Personal Best Score
    const levelIdx = state.activeLevelIndex;
    const moves = state.movesCount;
    let currentPb = localStorage.getItem(`${SAVE_KEY}_pb_${levelIdx}`);
    
    if (!currentPb || moves < parseInt(currentPb)) {
        localStorage.setItem(`${SAVE_KEY}_pb_${levelIdx}`, moves.toString());
        showToast("BÖLÜM GEÇİLDİ! Yeni Kişisel En İyi Skor.", "success");
    } else {
        showToast("Tebrikler! Seviye başarıyla tamamlandı.", "success");
    }

    // Unlock next level
    if (levelIdx === state.maxUnlockedLevel && levelIdx < TOTAL_LEVELS - 1) {
        state.maxUnlockedLevel++;
        saveProgress();
    }

    // Delay and go back
    setTimeout(() => {
        backToSelect();
    }, 2500);
}

// --- ENGINE DRAWING LOOPS ---

function gameLoop(timestamp) {
    if (state.currentScreen !== 'game') return;

    // 1. Calculate active laser rays
    calculateLaserPaths();

    // 2. Update animations
    updateParticles();

    // 3. Render graphics
    drawGame();

    requestAnimationFrame(gameLoop);
}

function drawGame() {
    ctx.fillStyle = '#020306';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Faint grid lines background
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.02)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 50) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 50) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // 1. Draw lasers (glowing background beam)
    state.activeLasers.forEach(ray => {
        ctx.shadowColor = ray.color === 'magenta' ? neonColors.magenta : (ray.color === 'cyan' ? neonColors.cyan : '#FFFFFF');
        ctx.shadowBlur = 12;
        ctx.strokeStyle = ray.color === 'magenta' ? neonColors.magenta : (ray.color === 'cyan' ? neonColors.cyan : '#FFFFFF');
        ctx.lineWidth = 4;
        
        ctx.beginPath();
        ctx.moveTo(ray.startX, ray.startY);
        ctx.lineTo(ray.endX, ray.endY);
        ctx.stroke();
        ctx.shadowBlur = 0; // reset
    });

    // Draw flowing energy pulses on top of lasers
    ctx.save();
    state.activeLasers.forEach(ray => {
        ctx.strokeStyle = '#FFFFFF'; // bright white core pulse
        ctx.lineWidth = 1.5;
        ctx.setLineDash([12, 18]); // 12px pulse, 18px gap
        ctx.lineDashOffset = -(Date.now() / 20) % 30; // flow velocity
        
        ctx.beginPath();
        ctx.moveTo(ray.startX, ray.startY);
        ctx.lineTo(ray.endX, ray.endY);
        ctx.stroke();
    });
    ctx.restore();

    // 2. Draw map tiles
    drawMap();

    // 3. Draw particles
    laserParticles.forEach(p => {
        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        ctx.fillRect(p.x, p.y, p.size, p.size);
    });

    completeParticles.forEach(p => {
        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        ctx.shadowColor = `rgb(${p.color})`;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    });
}

function drawMap() {
    const lvl = getLevel(state.activeLevelIndex);
    
    for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 16; c++) {
            const tileSymbol = lvl.map[r][c];
            
            // Check placed mirrors
            const coordKey = `${r}_${c}`;
            const placedMirror = state.placedMirrors[coordKey];
            
            const activeTile = placedMirror || tileSymbol;
            
            const tx = c * 50;
            const ty = r * 50;

            if (activeTile === 1) { // Block wall
                ctx.fillStyle = '#0a0d1b';
                ctx.fillRect(tx + 2, ty + 2, 46, 46);
                ctx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(tx + 2, ty + 2, 46, 46);
            }
            else if (activeTile === 3) { // Laser Emitter (Sender)
                ctx.fillStyle = '#1c2035';
                ctx.fillRect(tx + 8, ty + 8, 34, 34);
                
                // Draw glowing core
                ctx.fillStyle = '#FFFFFF';
                ctx.shadowColor = neonColors.cyan;
                ctx.shadowBlur = 8;
                ctx.beginPath();
                ctx.arc(tx + 25, ty + 25, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;

                // Emitter direction nozzle
                ctx.strokeStyle = neonColors.cyan;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(tx + 25, ty + 25);
                const dir = lvl.emitter.dir;
                if (dir === 'right') ctx.lineTo(tx + 46, ty + 25);
                else if (dir === 'left') ctx.lineTo(tx + 4, ty + 25);
                else if (dir === 'down') ctx.lineTo(tx + 25, ty + 46);
                else if (dir === 'up') ctx.lineTo(tx + 25, ty + 4);
                ctx.stroke();
            }
            else if (activeTile === 4) { // Laser Target (Receiver)
                // Draw target rings
                const isActivated = state.targetsActivated;
                ctx.shadowColor = isActivated ? neonColors.green : neonColors.red;
                ctx.shadowBlur = 8;
                
                ctx.strokeStyle = isActivated ? neonColors.green : neonColors.red;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(tx + 25, ty + 25, 18, 0, Math.PI * 2);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(tx + 25, ty + 25, 10, 0, Math.PI * 2);
                ctx.stroke();
                
                ctx.fillStyle = isActivated ? neonColors.green : neonColors.red;
                ctx.beginPath();
                ctx.arc(tx + 25, ty + 25, 4, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.shadowBlur = 0;
            }
            else if (activeTile === 5) { // Prism Splitter
                ctx.strokeStyle = neonColors.yellow;
                ctx.lineWidth = 2;
                ctx.fillStyle = 'rgba(255, 183, 0, 0.12)';
                
                // Draw triangle shape representing prism
                ctx.beginPath();
                ctx.moveTo(tx + 25, ty + 8);
                ctx.lineTo(tx + 8, ty + 40);
                ctx.lineTo(tx + 42, ty + 40);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                
                // Drawing splits directions indicators inside prism
                ctx.fillStyle = neonColors.yellow;
                ctx.fillRect(tx + 23, ty + 22, 4, 4);
            }
            else if (activeTile === 6 || activeTile === 7 || activeTile === 12 || activeTile === 13) { // Portal wormhole (cyan & magenta / green & yellow)
                let pColor;
                let direction = 1;
                if (activeTile === 6) { pColor = neonColors.cyan; direction = 1; }
                else if (activeTile === 7) { pColor = neonColors.magenta; direction = -1; }
                else if (activeTile === 12) { pColor = neonColors.green; direction = 1; }
                else if (activeTile === 13) { pColor = neonColors.yellow; direction = -1; }

                ctx.shadowColor = pColor;
                ctx.shadowBlur = 8;
                
                ctx.strokeStyle = pColor;
                ctx.lineWidth = 3;
                
                // Concentric spinning ovals
                ctx.beginPath();
                ctx.ellipse(tx + 25, ty + 25, 16, 12, (Date.now() / 200) * direction, 0, Math.PI * 2);
                ctx.stroke();
                ctx.closePath();
                
                ctx.shadowBlur = 0;
            }
            else if (activeTile === 8) { // Placed Mirror 45 degree (/)
                ctx.strokeStyle = placedMirror ? neonColors.cyan : neonColors.magenta;
                ctx.lineWidth = 4;
                ctx.shadowColor = placedMirror ? neonColors.cyan : neonColors.magenta;
                ctx.shadowBlur = 6;
                
                // Draw / line
                ctx.beginPath();
                ctx.moveTo(tx + 8, ty + 42);
                ctx.lineTo(tx + 42, ty + 8);
                ctx.stroke();
                ctx.shadowBlur = 0;

                // Subtle support lines
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                ctx.lineWidth = 1;
                ctx.strokeRect(tx + 4, ty + 4, 42, 42);
            }
            else if (activeTile === 9) { // Placed Mirror 135 degree (\)
                ctx.strokeStyle = placedMirror ? neonColors.cyan : neonColors.magenta;
                ctx.lineWidth = 4;
                ctx.shadowColor = placedMirror ? neonColors.cyan : neonColors.magenta;
                ctx.shadowBlur = 6;
                
                // Draw \ line
                ctx.beginPath();
                ctx.moveTo(tx + 8, ty + 8);
                ctx.lineTo(tx + 42, ty + 42);
                ctx.stroke();
                ctx.shadowBlur = 0;

                // Support frame
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                ctx.lineWidth = 1;
                ctx.strokeRect(tx + 4, ty + 4, 42, 42);
            }
            else if (activeTile === 10) { // Red Filter (10)
                ctx.fillStyle = 'rgba(255, 0, 60, 0.25)';
                ctx.fillRect(tx + 6, ty + 6, 38, 38);
                ctx.strokeStyle = neonColors.red;
                ctx.lineWidth = 2;
                ctx.strokeRect(tx + 6, ty + 6, 38, 38);
            }
            else if (activeTile === 11) { // Cyan Filter (11)
                ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
                ctx.fillRect(tx + 6, ty + 6, 38, 38);
                ctx.strokeStyle = neonColors.cyan;
                ctx.lineWidth = 2;
                ctx.strokeRect(tx + 6, ty + 6, 38, 38);
            }
        }
    }
}

// --- DATA PERSISTENCE & UTILS ---

function saveProgress() {
    const saveData = {
        maxUnlockedLevel: state.maxUnlockedLevel
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
}

function loadProgress() {
    const saved = localStorage.getItem(SAVE_KEY);
    if (!saved) return;
    try {
        const saveData = JSON.parse(saved);
        state.maxUnlockedLevel = parseInt(saveData.maxUnlockedLevel) || 0;
    } catch (e) {
        console.error(e);
    }
}

function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        // Add default style for toast container if not in style.css
        container.style.position = 'fixed';
        container.style.bottom = '20px';
        container.style.right = '20px';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '10px';
        container.style.zIndex = '99999';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Default inline styling for toast notifications
    toast.style.background = '#0a0b12';
    toast.style.border = `1px solid ${type === 'success' ? 'var(--neon-green)' : 'var(--border-color)'}`;
    toast.style.color = '#fff';
    toast.style.fontFamily = 'inherit';
    toast.style.fontSize = '0.9rem';
    toast.style.padding = '0.75rem 1.25rem';
    toast.style.borderRadius = 'var(--radius-sm)';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '0.75rem';
    toast.style.boxShadow = '0 4px 15px rgba(0,0,0,0.5)';
    toast.style.transition = 'all 0.3s';

    let icon = 'fa-info-circle';
    if (type === 'success') icon = 'fa-circle-check';
    if (type === 'error') icon = 'fa-circle-xmark';

    toast.innerHTML = `
        <i class="fa-solid ${icon}" style="color:${type === 'success' ? 'var(--neon-green)' : 'var(--neon-cyan)'}"></i>
        <span>${message}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 2800);
}

// --- PROCEDURAL DETERMINISTIC LEVEL GENERATOR ---

function seededRandom(seed) {
    let value = seed;
    return function() {
        value = (value * 16807) % 2147483647;
        return (value - 1) / 2147483646;
    };
}

function traceLaser(level, placedMirrors) {
    const map = level.map;
    const emitter = level.emitter;
    const targets = level.targets || [level.target];
    const targetsStatus = targets.map(t => ({ ...t, hit: false }));
    
    let portals = {};
    for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 16; c++) {
            const sym = map[r][c];
            if (sym === 6 || sym === 7 || sym === 12 || sym === 13) {
                portals[sym] = { r, c };
            }
        }
    }
    
    let startDx = 0, startDy = 0;
    if (emitter.dir === "right") startDx = 1;
    else if (emitter.dir === "left") startDx = -1;
    else if (emitter.dir === "down") startDy = 1;
    else if (emitter.dir === "up") startDy = -1;
    
    const beamQueue = [{
        r: emitter.r,
        c: emitter.c,
        dx: startDx,
        dy: startDy,
        color: "neutral"
    }];
    
    const cellsHit = new Set();
    const visitedSegments = new Set();
    
    while (beamQueue.length > 0) {
        const beam = beamQueue.shift();
        let currR = beam.r;
        let currC = beam.c;
        let dx = beam.dx;
        let dy = beam.dy;
        let color = beam.color;
        
        while (true) {
            currR += dy;
            currC += dx;
            
            if (currR < 0 || currR >= 10 || currC < 0 || currC >= 16) break;
            
            const segKey = `${currR}_${currC}_${dx}_${dy}_${color}`;
            if (visitedSegments.has(segKey)) break;
            visitedSegments.add(segKey);
            
            const mapSymbol = map[currR][currC];
            const activeTile = placedMirrors[`${currR}_${currC}`] !== undefined ? placedMirrors[`${currR}_${currC}`] : mapSymbol;
            
            if (activeTile === 1) break;
            
            cellsHit.add(`${currR}_${currC}`);
            
            for (let i = 0; i < targetsStatus.length; i++) {
                const t = targetsStatus[i];
                if (currR === t.r && currC === t.c) {
                    if (!t.color || t.color === color) {
                        t.hit = true;
                    }
                }
            }
            
            if (activeTile === 10) color = "magenta";
            else if (activeTile === 11) color = "cyan";
            
            if (activeTile === 8) {
                let nextDx = 0, nextDy = 0;
                if (dx === 1) { nextDx = 0; nextDy = -1; }
                else if (dx === -1) { nextDx = 0; nextDy = 1; }
                else if (dy === 1) { nextDx = -1; nextDy = 0; }
                else if (dy === -1) { nextDx = 1; nextDy = 0; }
                beamQueue.push({ r: currR, c: currC, dx: nextDx, dy: nextDy, color });
                break;
            }
            else if (activeTile === 9) {
                let nextDx = 0, nextDy = 0;
                if (dx === 1) { nextDx = 0; nextDy = 1; }
                else if (dx === -1) { nextDx = 0; nextDy = -1; }
                else if (dy === 1) { nextDx = 1; nextDy = 0; }
                else if (dy === -1) { nextDx = -1; nextDy = 0; }
                beamQueue.push({ r: currR, c: currC, dx: nextDx, dy: nextDy, color });
                break;
            }
            else if (activeTile === 5) {
                if (dx !== 0) {
                    beamQueue.push({ r: currR, c: currC, dx: 0, dy: -1, color });
                    beamQueue.push({ r: currR, c: currC, dx: 0, dy: 1, color });
                } else {
                    beamQueue.push({ r: currR, c: currC, dx: -1, dy: 0, color });
                    beamQueue.push({ r: currR, c: currC, dx: 1, dy: 0, color });
                }
                break;
            }
            else if (activeTile === 6 || activeTile === 7 || activeTile === 12 || activeTile === 13) {
                let searchSymbol;
                if (activeTile === 6) searchSymbol = 7;
                else if (activeTile === 7) searchSymbol = 6;
                else if (activeTile === 12) searchSymbol = 13;
                else if (activeTile === 13) searchSymbol = 12;
                
                const destPortal = portals[searchSymbol];
                if (destPortal) {
                    beamQueue.push({ r: destPortal.r, c: destPortal.c, dx, dy, color });
                }
                break;
            }
        }
    }
    
    const allTargetsHit = targetsStatus.every(t => t.hit);
    return { allTargetsHit, cellsHit };
}

function getStateKey(mirrors) {
    return Object.keys(mirrors).sort().map(k => `${k}:${mirrors[k]}`).join(',');
}

function hasShortcut(level, maxDepth) {
    if (maxDepth <= 0) return false;
    
    const queue = [{}];
    const visited = new Set();
    
    while (queue.length > 0) {
        const currMirrors = queue.shift();
        const numMirrors = Object.keys(currMirrors).length;
        
        const traceResult = traceLaser(level, currMirrors);
        
        if (traceResult.allTargetsHit) {
            return true; // found a shortcut!
        }
        
        if (numMirrors >= maxDepth) {
            continue;
        }
        
        for (let cellKey of traceResult.cellsHit) {
            if (currMirrors[cellKey] !== undefined) continue;
            
            const [r, c] = cellKey.split('_').map(Number);
            if (level.map[r][c] !== 0) continue;
            
            const child1 = { ...currMirrors, [cellKey]: 8 };
            const key1 = getStateKey(child1);
            if (!visited.has(key1)) {
                visited.add(key1);
                queue.push(child1);
            }
            
            const child2 = { ...currMirrors, [cellKey]: 9 };
            const key2 = getStateKey(child2);
            if (!visited.has(key2)) {
                visited.add(key2);
                queue.push(child2);
            }
        }
    }
    
    return false;
}

function tryGenerateMap(levelIdx, rand) {
    const map = [];
    for (let r = 0; r < 10; r++) {
        const row = [];
        for (let c = 0; c < 16; c++) {
            if (r === 0 || r === 9 || c === 0 || c === 15) {
                row.push(1); // solid border wall
            } else {
                row.push(0); // empty air
            }
        }
        map.push(row);
    }

    let layoutType = Math.floor(rand() * 6);
    if (levelIdx < 20) layoutType = Math.floor(rand() * 2);
    
    let hasPortal = levelIdx >= 20 && (layoutType === 1 || layoutType === 2 || rand() < 0.5);
    let hasPrism = levelIdx >= 25 && rand() < 0.45;
    let hasFilter = levelIdx >= 30 && rand() < 0.55;

    const visited = new Set();

    // Select Target zone: 0: TL, 1: TR, 2: BL, 3: BR, 4: LC, 5: RC, 6: TC, 7: BC
    let zTarget = Math.floor(rand() * 8);
    let targetR, targetC;
    
    if (zTarget === 0) { // TL
        targetR = Math.floor(rand() * 3) + 1; // 1, 2, 3
        targetC = Math.floor(rand() * 3) + 1; // 1, 2, 3
    } else if (zTarget === 1) { // TR
        targetR = Math.floor(rand() * 3) + 1; // 1, 2, 3
        targetC = Math.floor(rand() * 3) + 12; // 12, 13, 14
    } else if (zTarget === 2) { // BL
        targetR = Math.floor(rand() * 3) + 6; // 6, 7, 8
        targetC = Math.floor(rand() * 3) + 1; // 1, 2, 3
    } else if (zTarget === 3) { // BR
        targetR = Math.floor(rand() * 3) + 6; // 6, 7, 8
        targetC = Math.floor(rand() * 3) + 12; // 12, 13, 14
    } else if (zTarget === 4) { // LC
        targetR = Math.floor(rand() * 2) + 4; // 4, 5
        targetC = Math.floor(rand() * 2) + 1; // 1, 2
    } else if (zTarget === 5) { // RC
        targetR = Math.floor(rand() * 2) + 4; // 4, 5
        targetC = Math.floor(rand() * 2) + 13; // 13, 14
    } else if (zTarget === 6) { // TC
        targetR = Math.floor(rand() * 2) + 1; // 1, 2
        targetC = Math.floor(rand() * 4) + 6; // 6 to 9
    } else if (zTarget === 7) { // BC
        targetR = Math.floor(rand() * 2) + 7; // 7, 8
        targetC = Math.floor(rand() * 4) + 6; // 6 to 9
    }
    
    map[targetR][targetC] = 4;
    visited.add(`${targetR}_${targetC}`);

    let targetColor = hasFilter ? (rand() > 0.5 ? "magenta" : "cyan") : null;
    const targetObj = { r: targetR, c: targetC };
    if (targetColor) targetObj.color = targetColor;

    let numTurns = 2;
    if (levelIdx >= 35) numTurns = Math.floor(rand() * 2) + 5;
    else if (levelIdx >= 25) numTurns = Math.floor(rand() * 2) + 4;
    else numTurns = Math.floor(rand() * 2) + 3;

    const dirs = [
        { r: 0, c: 1 },
        { r: 0, c: -1 },
        { r: 1, c: 0 },
        { r: -1, c: 0 }
    ];
    let dirIdx = Math.floor(rand() * dirs.length);
    let currDir = dirs[dirIdx];

    let walkR = -currDir.r;
    let walkC = -currDir.c;
    let firstStepR = walkR;
    let firstStepC = walkC;

    let currR = targetR;
    let currC = targetC;

    let portalsPlaced = false;
    let portalA = null;
    let portalB = null;

    let portalEnclosed = hasPortal && layoutType === 2 && rand() > 0.5;
    if (portalEnclosed) {
        const pbR = targetR + walkR;
        const pbC = targetC + walkC;
        
        if (pbR < 1 || pbR > 8 || pbC < 1 || pbC > 14) {
            portalEnclosed = false;
        } else {
            let paR, paC;
            let attempts = 0;
            do {
                paR = Math.floor(rand() * 8) + 1;
                paC = Math.floor(rand() * 14) + 1;
                attempts++;
            } while ((visited.has(`${paR}_${paC}`) || (Math.abs(paR - pbR) + Math.abs(paC - pbC) < 6)) && attempts < 100);

            if (attempts < 100) {
                map[pbR][pbC] = 7;
                visited.add(`${pbR}_${pbC}`);
                portalB = { r: pbR, c: pbC };

                map[paR][paC] = 6;
                visited.add(`${paR}_${paC}`);
                portalA = { r: paR, c: paC };

                currR = paR;
                currC = paC;
                portalsPlaced = true;
            } else {
                portalEnclosed = false;
            }
        }
    }

    let inventoryMirrors = 0;
    let turnsMade = 0;
    let lastWalkR = walkR;
    let lastWalkC = walkC;
    
    let prismPlaced = false;
    let secondaryTarget = null;
    let filterPlaced = false;
    let filterType = targetColor === "magenta" ? 10 : 11;

    while (turnsMade < numTurns) {
        let segLen = Math.floor(rand() * 4) + 2;
        let stepsWalked = 0;
        let pathSegment = [];
        let tempR = currR;
        let tempC = currC;

        for (let s = 0; s < segLen; s++) {
            let nextR = tempR + walkR;
            let nextC = tempC + walkC;

            if (nextR < 1 || nextR > 8 || nextC < 1 || nextC > 14) break;
            if (visited.has(`${nextR}_${nextC}`)) break;

            tempR = nextR;
            tempC = nextC;
            pathSegment.push({ r: tempR, c: tempC });
            stepsWalked++;
        }

        if (stepsWalked < 2) {
            return null;
        }

        pathSegment.forEach(cell => {
            visited.add(`${cell.r}_${cell.c}`);
            
            if (hasFilter && !filterPlaced && rand() < 0.2) {
                map[cell.r][cell.c] = filterType;
                filterPlaced = true;
            }
        });

        currR = tempR;
        currC = tempC;
        lastWalkR = walkR;
        lastWalkC = walkC;

        if (turnsMade === numTurns - 1) {
            turnsMade++;
            continue;
        }

        let doneTransition = false;

        if (!doneTransition && hasPortal && !portalsPlaced && !portalEnclosed && rand() < 0.3) {
            map[currR][currC] = 7;
            
            let paR, paC;
            let attempts = 0;
            do {
                paR = Math.floor(rand() * 8) + 1;
                paC = Math.floor(rand() * 14) + 1;
                attempts++;
            } while ((visited.has(`${paR}_${paC}`) || map[paR][paC] !== 0) && attempts < 100);

            if (attempts < 100) {
                map[paR][paC] = 6;
                visited.add(`${paR}_${paC}`);
                portalA = { r: paR, c: paC };
                portalB = { r: currR, c: currC };
                
                currR = paR;
                currC = paC;
                portalsPlaced = true;
                doneTransition = true;
            }
        }

        if (!doneTransition && hasPrism && !prismPlaced && rand() < 0.3) {
            map[currR][currC] = 5;
            prismPlaced = true;
            doneTransition = true;

            let orthoDirs = [];
            if (walkR !== 0) {
                orthoDirs = [{ r: 0, c: 1 }, { r: 0, c: -1 }];
            } else {
                orthoDirs = [{ r: 1, c: 0 }, { r: -1, c: 0 }];
            }

            let d = orthoDirs[Math.floor(rand() * 2)];
            let splitDir = { r: walkR, c: walkC };

            let stR = currR + splitDir.r * 3;
            let stC = currC + splitDir.c * 3;
            stR = Math.max(1, Math.min(8, stR));
            stC = Math.max(1, Math.min(14, stC));

            if (!visited.has(`${stR}_${stC}`) && map[stR][stC] === 0) {
                map[stR][stC] = 4;
                secondaryTarget = { r: stR, c: stC };
                if (targetColor) secondaryTarget.color = targetColor;
                visited.add(`${stR}_${stC}`);

                let stepR = Math.sign(splitDir.r);
                let stepC = Math.sign(splitDir.c);
                for (let dLen = 1; dLen < 3; dLen++) {
                    visited.add(`${currR + stepR * dLen}_${currC + stepC * dLen}`);
                }
            }

            walkR = d.r;
            walkC = d.c;
            turnsMade++;
        }


        if (!doneTransition) {
            let nextWalkDirs = [];
            if (walkR !== 0) {
                nextWalkDirs = [{ r: 0, c: 1 }, { r: 0, c: -1 }];
            } else {
                nextWalkDirs = [{ r: 1, c: 0 }, { r: -1, c: 0 }];
            }

            if (rand() > 0.5) nextWalkDirs.reverse();

            let turnSuccess = false;
            for (let d of nextWalkDirs) {
                let nextR = currR + d.r;
                let nextC = currC + d.c;

                let lookR = nextR + d.r;
                let lookC = nextC + d.c;
                if (lookR >= 1 && lookR <= 8 && lookC >= 1 && lookC <= 14 && !visited.has(`${lookR}_${lookC}`) && !visited.has(`${nextR}_${nextC}`)) {
                    let mirrorType = 8;
                    let dxIn = -walkC;
                    let dyIn = -walkR;
                    let dxOut = -d.c;
                    let dyOut = -d.r;

                    if (dxIn === 1) {
                        mirrorType = (dyOut === -1) ? 8 : 9;
                    } else if (dxIn === -1) {
                        mirrorType = (dyOut === -1) ? 9 : 8;
                    } else if (dyIn === 1) {
                        mirrorType = (dxOut === -1) ? 8 : 9;
                    } else if (dyIn === -1) {
                        mirrorType = (dxOut === -1) ? 9 : 8;
                    }

                    const makeFixed = levelIdx >= 35 && rand() < 0.25;
                    if (makeFixed) {
                        map[currR][currC] = mirrorType;
                    } else {
                        map[currR][currC] = 0;
                        inventoryMirrors++;
                    }

                    walkR = d.r;
                    walkC = d.c;
                    turnsMade++;
                    turnSuccess = true;
                    break;
                }
            }

            if (!turnSuccess) {
                return null;
            }
        }
    }

    if (map[currR][currC] !== 0) return null;
    map[currR][currC] = 3;

    // Check opposite zones
    const inZone = (z, r, c) => {
        if (z === 0) return r <= 3 && c <= 3;
        if (z === 1) return r <= 3 && c >= 12;
        if (z === 2) return r >= 6 && c <= 3;
        if (z === 3) return r >= 6 && c >= 12;
        if (z === 4) return r >= 4 && r <= 5 && c <= 2;
        if (z === 5) return r >= 4 && r <= 5 && c >= 13;
        if (z === 6) return r <= 2 && c >= 6 && c <= 9;
        if (z === 7) return r >= 7 && c >= 6 && c <= 9;
        return false;
    };
    
    let opposites = [];
    if (zTarget === 0) opposites = [3, 5, 7];
    else if (zTarget === 1) opposites = [2, 4, 7];
    else if (zTarget === 2) opposites = [1, 5, 6];
    else if (zTarget === 3) opposites = [0, 4, 6];
    else if (zTarget === 4) opposites = [5, 1, 3];
    else if (zTarget === 5) opposites = [4, 0, 2];
    else if (zTarget === 6) opposites = [7, 2, 3];
    else if (zTarget === 7) opposites = [6, 0, 1];
    
    const isOpp = opposites.some(z => inZone(z, currR, currC));
    if (!isOpp) {
        return null; // emitter not in opposite zone
    }

    const manhattanDist = Math.abs(currR - targetR) + Math.abs(currC - targetC);
    if (manhattanDist < 10) {
        return null;
    }

    let emitterDir = "right";
    if (lastWalkR === 1) emitterDir = "up";
    else if (lastWalkR === -1) emitterDir = "down";
    else if (lastWalkC === 1) emitterDir = "left";
    else if (lastWalkC === -1) emitterDir = "right";

    function trySetWall(r, c) {
        if (r > 0 && r < 9 && c > 0 && c < 15 && !visited.has(`${r}_${c}`)) {
            map[r][c] = 1;
        }
    }

    // Place Target pocket walls (3 sides, keeping first step open)
    const targetDirs = [
        { r: 0, c: 1 },
        { r: 0, c: -1 },
        { r: 1, c: 0 },
        { r: -1, c: 0 }
    ];
    for (let td of targetDirs) {
        if (!(td.r === firstStepR && td.c === firstStepC)) {
            trySetWall(targetR + td.r, targetC + td.c);
        }
    }

    // Place Emitter pocket walls (3 sides, keeping shoot direction open)
    const emitterDirs = [
        { r: 0, c: 1 },
        { r: 0, c: -1 },
        { r: 1, c: 0 },
        { r: -1, c: 0 }
    ];
    for (let ed of emitterDirs) {
        if (!(ed.r === -lastWalkR && ed.c === -lastWalkC)) {
            trySetWall(currR + ed.r, currC + ed.c);
        }
    }

    // Layout Specific Obstacles
    if (layoutType === 1) {
        const midC = rand() > 0.5 ? 7 : 8;
        for (let r = 1; r < 9; r++) {
            if (r !== 3 && r !== 6) {
                trySetWall(r, midC);
            }
        }
    } 
    else if (layoutType === 2) {
        for (let c = 2; c <= 13; c++) {
            if (c !== 4 && c !== 11) {
                trySetWall(3, c);
                trySetWall(6, c);
            }
        }
    }
    else if (layoutType === 3) {
        const pillars = [
            { r: 2, c: 5 }, { r: 2, c: 6 }, { r: 3, c: 5 }, { r: 3, c: 6 },
            { r: 6, c: 9 }, { r: 6, c: 10 }, { r: 7, c: 9 }, { r: 7, c: 10 }
        ];
        for (let p of pillars) {
            trySetWall(p.r, p.c);
        }
    }
    else if (layoutType === 4) {
        const midR = 5;
        const midC = 8;
        for (let r = 1; r < 9; r++) {
            if (r !== 3 && r !== 6) trySetWall(r, midC);
        }
        for (let c = 1; c < 15; c++) {
            if (c !== 4 && c !== 11) trySetWall(midR, c);
        }
    }
    else if (layoutType === 5) {
        const tr = targetObj.r;
        const tc = targetObj.c;
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                if (dr === firstStepR && dc === firstStepC) continue;
                trySetWall(tr + dr, tc + dc);
            }
        }
    }

    const levelConfig = {
        name: `Siber-Ağ Seviye ${levelIdx + 1}`,
        tip: `Giriş yönü ${emitterDir === 'right' ? 'sağa' : (emitterDir === 'left' ? 'sola' : (emitterDir === 'up' ? 'yukarı' : 'aşağı'))} olan lazer ışınını aynalarla hedefe yönlendir.`,
        maxMirrors: inventoryMirrors || 1,
        emitter: { r: currR, c: currC, dir: emitterDir },
        map: map
    };

    if (secondaryTarget) {
        levelConfig.targets = [targetObj, secondaryTarget];
    } else {
        levelConfig.target = targetObj;
    }

    let wallProb = 0.38;
    if (levelIdx >= 40) wallProb = 0.48;
    else if (levelIdx >= 25) wallProb = 0.42;

    for (let r = 1; r < 9; r++) {
        for (let c = 1; c < 15; c++) {
            if (!visited.has(`${r}_${c}`) && map[r][c] === 0) {
                if (rand() < wallProb) {
                    map[r][c] = 1;
                }
            }
        }
    }

    return levelConfig;
}

function generateProceduralLevel(levelIdx) {
    let attempt = 0;
    let targetDifficulty = 1;
    if (levelIdx >= 31) targetDifficulty = 5;
    else if (levelIdx >= 25) targetDifficulty = 4;
    else if (levelIdx >= 15) targetDifficulty = 3;
    
    while (attempt < 1000) {
        let requiredDifficulty = targetDifficulty;
        if (attempt > 800) {
            requiredDifficulty = Math.max(1, targetDifficulty - 2);
        } else if (attempt > 500) {
            requiredDifficulty = Math.max(1, targetDifficulty - 1);
        }

        const rand = seededRandom(levelIdx * 12345 + attempt);
        attempt++;
        const result = tryGenerateMap(levelIdx, rand);
        if (result) {
            // Verify solvability
            const isSolvable = hasShortcut(result, result.maxMirrors);
            if (isSolvable) {
                const hasShort = hasShortcut(result, requiredDifficulty - 1);
                if (!hasShort) {
                    return result;
                }
            }
        }
    }
    
    // Fallback if all else fails
    return {
        name: `Siber-Ağ Seviye ${levelIdx + 1}`,
        tip: "Lazer ışınını hedefe yönlendir.",
        maxMirrors: 2,
        emitter: { r: 2, c: 2, dir: "right" },
        target: { r: 7, c: 7 },
        map: [
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,3,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,4,0,0,0,0,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
            [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ]
    };
}

const generatedLevelsCache = {};

function getLevel(idx) {
    if (idx < LEVELS.length) {
        return LEVELS[idx];
    }
    if (!generatedLevelsCache[idx]) {
        generatedLevelsCache[idx] = generateProceduralLevel(idx);
    }
    return generatedLevelsCache[idx];
}
