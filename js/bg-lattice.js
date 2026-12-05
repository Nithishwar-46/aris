(function (global) {
  'use strict';

  var canvas = document.getElementById('bg-lattice');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var reducedMotionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var LOOP_DURATION_MS = 22000; // Full seamless 2*PI periodic loop
  var COLS = 7;
  var ROWS = 5;

  var width = 0;
  var height = 0;
  var dpr = 1;
  var rafId = null;
  var startTime = null;

  // Deterministic pseudo-random helper so node layout stays balanced without structured rows
  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  var seeds = [];
  for (var row = 0; row < ROWS; row++) {
    for (var col = 0; col < COLS; col++) {
      var idx = row * COLS + col;
      // Stratified anchor covering slightly beyond viewport (-8% .. +108%) so edges stay connected
      var baseX = ((col + 0.15 + hash(idx * 3 + 1) * 0.7) / COLS) * 1.16 - 0.08;
      var baseY = ((row + 0.15 + hash(idx * 3 + 2) * 0.7) / ROWS) * 1.16 - 0.08;

      seeds.push({
        bx: baseX,
        by: baseY,
        ampX: 0.045 + hash(idx * 5 + 3) * 0.055,
        ampY: 0.05 + hash(idx * 5 + 4) * 0.06,
        freqX: hash(idx * 7 + 1) > 0.45 ? 1 : 2,
        freqY: hash(idx * 7 + 2) > 0.45 ? 1 : 2,
        phaseX: hash(idx * 11 + 5) * Math.PI * 2,
        phaseY: hash(idx * 11 + 6) * Math.PI * 2,
        radius: 3.2 + hash(idx * 13 + 7) * 3.4
      });
    }
  }

  function getThemePalette() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      isDark: isDark,
      dotRgb: '255, 255, 255',
      lineRgb: isDark ? '255, 255, 255' : '110, 110, 118',
      fillRgb: isDark ? '255, 255, 255' : '255, 255, 255',
      dotAlphaMax: isDark ? 0.9 : 0.98,
      lineAlphaMax: isDark ? 0.32 : 0.24,
      fillAlphaMax: isDark ? 0.035 : 0.08
    };
  }

  function resize() {
    width = global.innerWidth || document.documentElement.clientWidth || 1200;
    height = global.innerHeight || document.documentElement.clientHeight || 800;
    dpr = Math.min(global.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildNodes(loopAngle) {
    var nodes = [];
    for (var i = 0; i < seeds.length; i++) {
      var s = seeds[i];
      var x = (s.bx + Math.sin(loopAngle * s.freqX + s.phaseX) * s.ampX) * width;
      var y = (s.by + Math.cos(loopAngle * s.freqY + s.phaseY) * s.ampY) * height;
      var pulse = 0.55 + 0.45 * Math.sin(loopAngle + s.phaseX);
      nodes.push({
        x: x,
        y: y,
        r: s.radius,
        pulse: pulse
      });
    }
    return nodes;
  }

  function renderFrame(timestamp) {
    if (startTime === null) startTime = timestamp;
    var elapsed = (timestamp - startTime) % LOOP_DURATION_MS;
    var loopAngle = (elapsed / LOOP_DURATION_MS) * Math.PI * 2;

    ctx.clearRect(0, 0, width, height);

    var palette = getThemePalette();
    var nodes = buildNodes(loopAngle);
    var maxDist = Math.min(Math.max(width, height) * 0.24, 300);

    // Build adjacency list of nearby polygon joints
    var neighbors = [];
    for (var i = 0; i < nodes.length; i++) {
      neighbors[i] = [];
    }

    for (var a = 0; a < nodes.length; a++) {
      for (var b = a + 1; b < nodes.length; b++) {
        var dist = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
        if (dist < maxDist) {
          neighbors[a].push({ idx: b, dist: dist });
          neighbors[b].push({ idx: a, dist: dist });
        }
      }
    }

    // Draw faint polygon triangle facets between closed triplets
    for (var i0 = 0; i0 < nodes.length; i0++) {
      var list = neighbors[i0];
      for (var p = 0; p < list.length; p++) {
        var i1 = list[p].idx;
        if (i1 <= i0) continue;
        for (var q = p + 1; q < list.length; q++) {
          var i2 = list[q].idx;
          if (i2 <= i1) continue;
          var d12 = Math.hypot(nodes[i1].x - nodes[i2].x, nodes[i1].y - nodes[i2].y);
          if (d12 < maxDist) {
            var avgStrength = 1 - (list[p].dist + list[q].dist + d12) / (3 * maxDist);
            var fillAlpha = avgStrength * palette.fillAlphaMax;
            if (fillAlpha > 0.004) {
              ctx.beginPath();
              ctx.moveTo(nodes[i0].x, nodes[i0].y);
              ctx.lineTo(nodes[i1].x, nodes[i1].y);
              ctx.lineTo(nodes[i2].x, nodes[i2].y);
              ctx.closePath();
              ctx.fillStyle = 'rgba(' + palette.fillRgb + ', ' + fillAlpha.toFixed(3) + ')';
              ctx.fill();
            }
          }
        }
      }
    }

    // Draw polygon joint edges
    for (var u = 0; u < nodes.length; u++) {
      var nList = neighbors[u];
      for (var k = 0; k < nList.length; k++) {
        var v = nList[k].idx;
        if (v <= u) continue;
        var strength = 1 - nList[k].dist / maxDist;
        var alpha = strength * palette.lineAlphaMax;
        if (alpha <= 0.01) continue;

        ctx.beginPath();
        ctx.moveTo(nodes[u].x, nodes[u].y);
        ctx.lineTo(nodes[v].x, nodes[v].y);
        ctx.strokeStyle = 'rgba(' + palette.lineRgb + ', ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.65;
        ctx.stroke();
      }
    }

    // Draw soft blurred white joint vertices
    for (var idx = 0; idx < nodes.length; idx++) {
      var node = nodes[idx];
      var dotAlpha = palette.dotAlphaMax * (0.42 + node.pulse * 0.58);

      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + palette.dotRgb + ', ' + (dotAlpha * 0.28).toFixed(3) + ')';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + palette.dotRgb + ', ' + dotAlpha.toFixed(3) + ')';
      ctx.fill();
    }
  }

  function tick(timestamp) {
    renderFrame(timestamp);
    if (reducedMotionQuery && reducedMotionQuery.matches) {
      rafId = null;
      return;
    }
    if (!document.hidden) {
      rafId = global.requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function start() {
    if (rafId !== null) return;
    if (reducedMotionQuery && reducedMotionQuery.matches) {
      renderFrame(performance.now());
      return;
    }
    rafId = global.requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      global.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  resize();
  start();

  global.addEventListener('resize', function () {
    resize();
    if (reducedMotionQuery && reducedMotionQuery.matches) {
      renderFrame(performance.now());
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', function (e) {
      if (e.matches) {
        stop();
        renderFrame(performance.now());
      } else {
        start();
      }
    });
  }

  if (typeof global.MutationObserver === 'function') {
    new global.MutationObserver(function () {
      if (reducedMotionQuery && reducedMotionQuery.matches) {
        renderFrame(performance.now());
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
})(window);
