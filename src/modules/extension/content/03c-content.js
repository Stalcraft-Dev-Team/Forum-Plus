  function createAmbientEffectPool(mode, w, h, mult, sandbox) {
    if (mode === 'rain') {
      return createRainPool(w, h, mult, sandbox);
    }
    var areaScale = sandbox ? Math.max(1, Math.min(2.4, h / 950)) : 1;
    var scaledMult = mult * areaScale;
    var out = [];
    var count;
    var i;
    if (mode === 'sparks') {
      count = Math.round((sandbox ? 42 : 70) * scaledMult);
      var sparkColors = ['251, 191, 36', '249, 115, 22', '253, 224, 71'];
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          prevX: 0,
          prevY: 0,
          r: 1.0 + Math.random() * 2.2,
          vy: -(0.6 + Math.random() * 1.45),
          vx: (Math.random() - 0.5) * 0.65,
          phase: Math.random() * Math.PI * 2,
          rgb: sparkColors[i % sparkColors.length],
          alpha: 0.4 + Math.random() * 0.55
        });
      }
    } else if (mode === 'stars') {
      count = Math.round((sandbox ? 64 : 115) * scaledMult);
      var starColors = ['226, 232, 240', '186, 230, 253', '254, 240, 138'];
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.7 + Math.random() * 1.8,
          phase: Math.random() * Math.PI * 2,
          speed: 0.015 + Math.random() * 0.036,
          glint: i % 6 === 0,
          rgb: starColors[i % starColors.length],
          alpha: 0.3 + Math.random() * 0.65
        });
      }
      return { items: out, meteor: null, meteorCd: 80 + Math.random() * 160 };
    } else if (mode === 'leaves') {
      count = Math.round((sandbox ? 24 : 42) * scaledMult);
      var leafPalette = ['#f59e0b', '#fb7185', '#ea580c', '#eab308'];
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: 5.5 + Math.random() * 6,
          vy: 0.55 + Math.random() * 0.95,
          vx: (Math.random() - 0.3) * 0.75,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.04,
          tilt: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          hue: leafPalette[i % leafPalette.length],
          alpha: 0.42 + Math.random() * 0.42
        });
      }
    } else if (mode === 'sakura') {
      var sakuraPalette = ['#fbcfe8', '#f9a8d4', '#f472b6', '#fda4af'];
      count = Math.round((sandbox ? 32 : 56) * scaledMult);
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: 5.5 + Math.random() * 6,
          vy: 0.52 + Math.random() * 0.9,
          vx: 0.3 + Math.random() * 0.75,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.04,
          tilt: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          sway: 0.4 + Math.random() * 0.55,
          hue: sakuraPalette[i % sakuraPalette.length],
          alpha: 0.5 + Math.random() * 0.42
        });
      }
    } else if (mode === 'snow') {
      count = Math.round((sandbox ? 54 : 96) * scaledMult);
      for (i = 0; i < count; i++) {
        var layer = i % 5 === 0 ? 2 : (i % 2 === 0 ? 1 : 0);
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: layer === 2 ? (3.2 + Math.random() * 2.2) : (0.9 + Math.random() * 1.9),
          vy: layer === 2 ? (0.9 + Math.random() * 0.9) : (0.35 + Math.random() * 0.95),
          vx: (Math.random() - 0.5) * 0.45,
          phase: Math.random() * Math.PI * 2,
          layer: layer,
          alpha: layer === 2 ? (0.28 + Math.random() * 0.3) : (0.4 + Math.random() * 0.52)
        });
      }
    } else if (mode === 'fireflies') {
      count = Math.round((sandbox ? 28 : 48) * scaledMult);
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.8 + Math.random() * 2.3,
          angle: Math.random() * Math.PI * 2,
          speedMove: 0.35 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          pulseSpeed: 0.024 + Math.random() * 0.032,
          hue: i % 3 === 0 ? '250, 204, 21' : (i % 3 === 1 ? '163, 230, 53' : '110, 231, 183'),
          alpha: 0.5 + Math.random() * 0.45
        });
      }
    } else if (mode === 'bubbles') {
      count = Math.round((sandbox ? 24 : 42) * scaledMult);
      for (i = 0; i < count; i++) {
        out.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 5 + Math.random() * 11,
          vy: -(0.35 + Math.random() * 0.78),
          vx: (Math.random() - 0.5) * 0.35,
          phase: Math.random() * Math.PI * 2,
          tint: i % 2 === 0 ? '186, 230, 253' : '216, 180, 254',
          alpha: 0.24 + Math.random() * 0.32
        });
      }
    }
    return out;
  }
