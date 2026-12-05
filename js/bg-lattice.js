(function (global) {
  'use strict';

  var canvas = document.getElementById('bg-lattice');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var reducedMotionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var LOOP_DURATION_MS = 18000; // Full seamless 2*PI cycle every 18s
  var STRAND_COUNT = 3;
  var POINTS_PER_STRAND = 26;
  var AMBIENT_COUNT = 18;

  var width = 0;
  var height = 0;
  var dpr = 1;
  var rafId = null;
  var startTime = null;

  var ambientSeeds = [];
  for (var a = 0; a < AMBIENT_COUNT; a++) {
    ambientSeeds.push({
      ux: ((a * 37) % 100) / 100,
      uy: ((a * 61 + 17) % 100) / 100,
      rx: 18 + (a % 5) * 9,
      ry: 14 + ((a + 2) % 4) * 10,
      freqX: (a % 2 === 0 ? 1 : 2),
      freqY: (a % 3 === 0 ? 2 : 1),
      phase: (a / AMBIENT_COUNT) * Math.PI * 2,
      radius: 2.0 + (a % 3) * 0.9
    });
  }

  function getThemePalette() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      isDark: isDark,
      dotRgb: '255, 255, 255',
      lineRgb: isDark ? '255, 255, 255' : '90, 90, 96',
      dotAlphaMax: isDark ? 0.85 : 0.96,
      lineAlphaMax: isDark ? 0.24 : 0.18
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

  function buildPoints(loopAngle) {
    var nodes = [];
    var strandGrid = [];
    var diagSpan = Math.hypot(width, height);
    var amp = Math.min(width, height) * 0.155;
    var waveDrift = Math.min(width, height) * 0.04;

    // Gentle diagonal flow axis from lower-left toward upper-right
    var angle = -0.34;
    var dirX = Math.cos(angle);
    var dirY = Math.sin(angle);
    var normX = -dirY;
    var normY = dirX;
    var cx = width * 0.5;
    var cy = height * 0.52;

    for (var s = 0; s < STRAND_COUNT; s++) {
      strandGrid[s] = [];
      var strandOffset = (s / STRAND_COUNT) * Math.PI * 2;

      for (var i = 0; i < POINTS_PER_STRAND; i++) {
        var u = i / (POINTS_PER_STRAND - 1) - 0.5; // -0.5 .. +0.5
        var along = u * diagSpan * 1.18;

        // Traveling harmonic phase that loops cleanly every 2*PI
        var helixTheta = u * Math.PI * 3.8 - loopAngle + strandOffset;
        var envelope = 0.72 + 0.28 * Math.cos(u * Math.PI * 1.4);
        var radial = Math.sin(helixTheta) * amp * envelope;
        var sway = Math.sin(u * Math.PI * 2 + loopAngle) * waveDrift;
        var z = Math.cos(helixTheta); // depth: -1 .. +1

        var px = cx + dirX * along + normX * (radial + sway);
        var py = cy + dirY * along + normY * (radial + sway) + z * 14;

        var depthNorm = (z + 1) * 0.5; // 0 .. 1
        var node = {
          x: px,
          y: py,
          depth: depthNorm,
          r: 2.1 + depthNorm * 2.8
        };

        strandGrid[s][i] = node;
        nodes.push(node);
      }
    }

    for (var k = 0; k < ambientSeeds.length; k++) {
      var seed = ambientSeeds[k];
      var ax = seed.ux * width + Math.sin(loopAngle * seed.freqX + seed.phase) * seed.rx;
      var ay = seed.uy * height + Math.cos(loopAngle * seed.freqY + seed.phase) * seed.ry;
      var ad = 0.35 + 0.35 * Math.sin(loopAngle + seed.phase);
      nodes.push({
        x: ax,
        y: ay,
        depth: ad,
        r: seed.radius,
        ambient: true
      });
    }

    return { nodes: nodes, strandGrid: strandGrid };
  }

  function drawLine(p1, p2, alpha, lineWidth, palette) {
    if (alpha <= 0.01) return;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = 'rgba(' + palette.lineRgb + ', ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function renderFrame(timestamp) {
    if (startTime === null) startTime = timestamp;
    var elapsed = (timestamp - startTime) % LOOP_DURATION_MS;
    var loopAngle = (elapsed / LOOP_DURATION_MS) * Math.PI * 2;

    ctx.clearRect(0, 0, width, height);

    var palette = getThemePalette();
    var data = buildPoints(loopAngle);
    var grid = data.strandGrid;
    var nodes = data.nodes;
    var maxLinkDist = Math.min(Math.max(width, height) * 0.16, 210);

    // 1. Interconnect along each strand and weave cross-strand lattice links
    for (var s = 0; s < STRAND_COUNT; s++) {
      var nextS = (s + 1) % STRAND_COUNT;
      for (var i = 0; i < POINTS_PER_STRAND; i++) {
        var curr = grid[s][i];

        // Neighbor along same strand
        if (i + 1 < POINTS_PER_STRAND) {
          var next = grid[s][i + 1];
          var depthAvg = (curr.depth + next.depth) * 0.5;
          drawLine(curr, next, palette.lineAlphaMax * (0.4 + depthAvg * 0.6), 1.15, palette);
        }

        // Cross-strand link at same index
        var partner = grid[nextS][i];
        var dCross = Math.hypot(curr.x - partner.x, curr.y - partner.y);
        if (dCross < maxLinkDist) {
          var crossAlpha = (1 - dCross / maxLinkDist) * palette.lineAlphaMax * 0.95;
          drawLine(curr, partner, crossAlpha, 1.0, palette);
        }

        // Diagonal lattice weave to adjacent node on neighboring strand
        if (i + 1 < POINTS_PER_STRAND) {
          var diagPartner = grid[nextS][i + 1];
          var dDiag = Math.hypot(curr.x - diagPartner.x, curr.y - diagPartner.y);
          if (dDiag < maxLinkDist) {
            var diagAlpha = (1 - dDiag / maxLinkDist) * palette.lineAlphaMax * 0.7;
            drawLine(curr, diagPartner, diagAlpha, 0.9, palette);
          }
        }
      }
    }

    // 2. Subtle proximity links for ambient drifting nodes
    var ambientStart = STRAND_COUNT * POINTS_PER_STRAND;
    var ambientLinkDist = maxLinkDist * 0.72;
    for (var m = ambientStart; m < nodes.length; m++) {
      var amb = nodes[m];
      for (var n = 0; n < nodes.length; n++) {
        if (n === m) continue;
        var other = nodes[n];
        var dAmb = Math.hypot(amb.x - other.x, amb.y - other.y);
        if (dAmb < ambientLinkDist) {
          var ambAlpha = (1 - dAmb / ambientLinkDist) * palette.lineAlphaMax * 0.48;
          drawLine(amb, other, ambAlpha, 0.8, palette);
        }
      }
    }

    // 3. Draw white blurred dots (depth-sorted for subtle glow layering)
    for (var idx = 0; idx < nodes.length; idx++) {
      var node = nodes[idx];
      var dotAlpha = palette.dotAlphaMax * (0.28 + node.depth * 0.72);

      // Soft outer halo for crisp blurred luminosity in both dark & light themes
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + palette.dotRgb + ', ' + (dotAlpha * 0.24).toFixed(3) + ')';
      ctx.fill();

      // Core white dot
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
