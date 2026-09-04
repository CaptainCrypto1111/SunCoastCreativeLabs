/**
 * SunCoast Creative Labs - Interactive Generative Media Sandbox
 * Demonstrates real-time generative code: Wave Dynamics, Laser Vector Cutting, and Agentic Swarms.
 */
(function() {
    let sandboxSketch = function(p) {
        let currentMode = 'waves'; // 'waves', 'laser', 'swarm'
        let currentPalette = 'amber'; // 'amber', 'cyan', 'matrix', 'violet'
        let speedMult = 1.0;
        let densityVal = 50;
        let glowVal = 80;
        
        let w, h;
        let canvas;
        let laserAngle = 0;
        let laserPoints = [];
        let swarmNodes = [];
        let isVisible = true;

        const palettes = {
            amber: { primary: [255, 123, 0], secondary: [255, 180, 0], accent: [255, 80, 0], bg: [10, 10, 12] },
            cyan: { primary: [0, 255, 209], secondary: [0, 180, 255], accent: [200, 255, 255], bg: [8, 12, 14] },
            matrix: { primary: [0, 255, 102], secondary: [0, 200, 70], accent: [180, 255, 200], bg: [5, 12, 8] },
            violet: { primary: [170, 60, 255], secondary: [255, 80, 220], accent: [230, 180, 255], bg: [12, 8, 16] }
        };

        p.setup = function() {
            let container = document.getElementById('sandbox-canvas-wrapper');
            w = container ? container.offsetWidth : 800;
            h = container ? container.offsetHeight : 500;

            canvas = p.createCanvas(w, h);
            if (container) canvas.parent('sandbox-canvas-wrapper');
            p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));

            initSwarm();

            // Observe intersection for performance
            let observer = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    isVisible = entry.isIntersecting;
                    if (isVisible) p.loop();
                    else p.noLoop();
                });
            }, { threshold: 0.1 });
            let wrap = document.getElementById('sandbox-canvas-wrapper');
            if (wrap) observer.observe(wrap);
        };

        p.windowResized = function() {
            let container = document.getElementById('sandbox-canvas-wrapper');
            if (container) {
                w = container.offsetWidth;
                h = container.offsetHeight;
                p.resizeCanvas(w, h);
                initSwarm();
            }
        };

        function initSwarm() {
            swarmNodes = [];
            let count = p.floor(densityVal * 1.5) + 30;
            for (let i = 0; i < count; i++) {
                swarmNodes.push({
                    pos: p.createVector(p.random(w), p.random(h)),
                    vel: p.createVector(p.random(-1, 1), p.random(-1, 1)),
                    size: p.random(2, 4.5)
                });
            }
        }

        p.draw = function() {
            if (!isVisible) return;
            let pal = palettes[currentPalette] || palettes.amber;

            // Semi-transparent background for motion glow trails
            let trailAlpha = p.map(glowVal, 20, 100, 60, 18);
            p.background(pal.bg[0], pal.bg[1], pal.bg[2], trailAlpha);

            if (currentMode === 'waves') {
                drawWaves(pal);
            } else if (currentMode === 'laser') {
                drawLaser(pal);
            } else if (currentMode === 'swarm') {
                drawSwarm(pal);
            }
        };

        // --- MODE 1: Phygital Waves ---
        function drawWaves(pal) {
            let lines = p.floor(p.map(densityVal, 10, 100, 8, 30));
            p.strokeWeight(1.4);
            p.noFill();

            let t = p.frameCount * 0.015 * speedMult;
            for (let i = 0; i < lines; i++) {
                let yBase = p.map(i, 0, lines - 1, h * 0.15, h * 0.85);
                let interp = i / (lines - 1);
                
                let r = p.lerp(pal.primary[0], pal.secondary[0], interp);
                let g = p.lerp(pal.primary[1], pal.secondary[1], interp);
                let b = p.lerp(pal.primary[2], pal.secondary[2], interp);
                p.stroke(r, g, b, p.map(glowVal, 20, 100, 120, 220));

                p.beginShape();
                for (let x = 0; x <= w; x += 15) {
                    let mouseDist = p.dist(x, yBase, p.mouseX, p.mouseY);
                    let mouseInfluence = p.map(p.constrain(mouseDist, 0, 200), 0, 200, 45, 0);

                    let wave = p.sin(x * 0.008 + t + i * 0.2) * 28 +
                               p.cos(x * 0.015 - t * 0.8 + i * 0.1) * 16 +
                               p.sin((x + yBase) * 0.005 + t * 1.5) * mouseInfluence;
                    
                    p.curveVertex(x, yBase + wave);
                }
                p.endShape();
            }
        }

        // --- MODE 2: Laser Vector Cutting ---
        function drawLaser(pal) {
            let cx = w / 2;
            let cy = h / 2;
            let radius = Math.min(w, h) * 0.38;

            laserAngle += 0.03 * speedMult;

            // Mathematical sacred geometry curve (Maurer Rose / Lissajous hybrid)
            let n = 6;
            let d = 71;
            let k = laserAngle;
            let r = radius * p.sin(n * k);
            let lx = cx + r * p.cos(d * k);
            let ly = cy + r * p.sin(d * k);

            laserPoints.push({ x: lx, y: ly, life: 1.0 });
            if (laserPoints.length > densityVal * 5) {
                laserPoints.shift();
            }

            // Draw laser etched path
            p.noFill();
            p.strokeWeight(1.2);
            for (let i = 0; i < laserPoints.length - 1; i++) {
                let pt1 = laserPoints[i];
                let pt2 = laserPoints[i + 1];
                let alpha = p.map(i, 0, laserPoints.length, 20, 240);
                p.stroke(pal.primary[0], pal.primary[1], pal.primary[2], alpha);
                p.line(pt1.x, pt1.y, pt2.x, pt2.y);
            }

            // Laser cutting head
            p.fill(pal.accent[0], pal.accent[1], pal.accent[2]);
            p.noStroke();
            p.circle(lx, ly, 6);

            // Glowing focal beam
            p.stroke(pal.accent[0], pal.accent[1], pal.accent[2], 180);
            p.strokeWeight(2);
            p.line(lx, 0, lx, ly);

            // Laser sparks
            for (let s = 0; s < 4; s++) {
                let sparkX = lx + p.random(-15, 15);
                let sparkY = ly + p.random(-15, 15);
                p.stroke(255, 255, 255, p.random(100, 255));
                p.strokeWeight(1);
                p.point(sparkX, sparkY);
            }
        }

        // --- MODE 3: Agentic Neural Swarm ---
        function drawSwarm(pal) {
            let maxDist = p.map(densityVal, 10, 100, 60, 110);

            for (let i = 0; i < swarmNodes.length; i++) {
                let node = swarmNodes[i];

                // Mouse attraction
                if (p.mouseX > 0 && p.mouseX < w && p.mouseY > 0 && p.mouseY < h) {
                    let mouseVec = p.createVector(p.mouseX, p.mouseY);
                    let dir = p5.Vector.sub(mouseVec, node.pos);
                    let d = dir.mag();
                    if (d < 250 && d > 10) {
                        dir.normalize();
                        dir.mult(0.15 * speedMult);
                        node.vel.add(dir);
                    }
                }

                node.pos.add(p5.Vector.mult(node.vel, speedMult));
                node.vel.limit(2.8);

                // Bounce borders
                if (node.pos.x < 0 || node.pos.x > w) node.vel.x *= -1;
                if (node.pos.y < 0 || node.pos.y > h) node.vel.y *= -1;

                // Draw node
                p.noStroke();
                p.fill(pal.primary[0], pal.primary[1], pal.primary[2], 220);
                p.circle(node.pos.x, node.pos.y, node.size);

                // Draw network connections
                for (let j = i + 1; j < swarmNodes.length; j++) {
                    let other = swarmNodes[j];
                    let d = p.dist(node.pos.x, node.pos.y, other.pos.x, other.pos.y);
                    if (d < maxDist) {
                        let alpha = p.map(d, 0, maxDist, 180, 0);
                        p.stroke(pal.secondary[0], pal.secondary[1], pal.secondary[2], alpha * (glowVal / 80));
                        p.strokeWeight(p.map(d, 0, maxDist, 1.4, 0.4));
                        p.line(node.pos.x, node.pos.y, other.pos.x, other.pos.y);
                    }
                }
            }
        }

        // Public API for UI controls
        window.setSandboxMode = function(mode) {
            currentMode = mode;
            if (mode === 'laser') laserPoints = [];
            if (mode === 'swarm') initSwarm();
        };

        window.setSandboxPalette = function(palKey) {
            if (palettes[palKey]) currentPalette = palKey;
        };

        window.setSandboxSpeed = function(val) {
            speedMult = parseFloat(val);
        };

        window.setSandboxDensity = function(val) {
            densityVal = parseInt(val);
            if (currentMode === 'swarm') initSwarm();
        };

        window.setSandboxGlow = function(val) {
            glowVal = parseInt(val);
        };

        window.exportSandboxFrame = function() {
            p.saveCanvas(canvas, 'SunCoast_Generative_Frame', 'png');
        };
    };

    window.initSandboxP5 = function() {
        if (typeof p5 !== 'undefined' && document.getElementById('sandbox-canvas-wrapper')) {
            new p5(sandboxSketch);
        }
    };
})();
