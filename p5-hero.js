/**
 * SunCoast Creative Labs - Hero p5.js Cyber-Wave Canvas
 * Generative vector ocean & fluid energy field responding to cursor dynamics.
 */
(function() {
    let heroSketch = function(p) {
        let cols, rows;
        let scl = 35;
        let w, h;
        let zoff = 0;
        let particles = [];
        const numParticles = 120;
        let flowfield = [];
        let mouseVec;
        let isVisible = true;
        let canvas;

        p.setup = function() {
            let container = document.getElementById('hero-p5-container');
            w = container ? container.offsetWidth : p.windowWidth;
            h = container ? container.offsetHeight : p.windowHeight;
            
            canvas = p.createCanvas(w, h);
            if (container) {
                canvas.parent('hero-p5-container');
            }
            p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));

            cols = p.floor(w / scl) + 1;
            rows = p.floor(h / scl) + 1;
            flowfield = new Array(cols * rows);

            mouseVec = p.createVector(w / 2, h / 2);

            for (let i = 0; i < numParticles; i++) {
                particles[i] = new Particle(p, w, h);
            }

            // Optimize: pause animation when hero scrolled out of view
            let observer = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    isVisible = entry.isIntersecting;
                    if (isVisible) p.loop();
                    else p.noLoop();
                });
            }, { threshold: 0.05 });
            
            let heroElem = document.getElementById('hero');
            if (heroElem) observer.observe(heroElem);
        };

        p.windowResized = function() {
            let container = document.getElementById('hero-p5-container');
            w = container ? container.offsetWidth : p.windowWidth;
            h = container ? container.offsetHeight : p.windowHeight;
            p.resizeCanvas(w, h);
            cols = p.floor(w / scl) + 1;
            rows = p.floor(h / scl) + 1;
            flowfield = new Array(cols * rows);
            for (let pt of particles) {
                pt.updateBounds(w, h);
            }
        };

        p.draw = function() {
            if (!isVisible) return;

            // Deep obsidian fade trail
            p.background(10, 10, 11, 40);

            // Smooth mouse tracking
            let targetX = (p.mouseX > 0 && p.mouseX < w) ? p.mouseX : w * 0.5 + p.sin(p.frameCount * 0.02) * (w * 0.25);
            let targetY = (p.mouseY > 0 && p.mouseY < h) ? p.mouseY : h * 0.5 + p.cos(p.frameCount * 0.02) * (h * 0.2);
            mouseVec.x = p.lerp(mouseVec.x, targetX, 0.08);
            mouseVec.y = p.lerp(mouseVec.y, targetY, 0.08);

            // Calculate vector flow field
            let yoff = 0;
            for (let y = 0; y < rows; y++) {
                let xoff = 0;
                for (let x = 0; x < cols; x++) {
                    let index = x + y * cols;
                    let angle = p.noise(xoff, yoff, zoff) * p.TWO_PI * 2;
                    let v = p5.Vector.fromAngle(angle);

                    // Add cursor gravity/wave ripple effect
                    let cellX = x * scl;
                    let cellY = y * scl;
                    let d = p.dist(cellX, cellY, mouseVec.x, mouseVec.y);
                    if (d < 280) {
                        let force = p5.Vector.sub(p.createVector(cellX, cellY), mouseVec);
                        let str = p.map(d, 0, 280, 2.5, 0);
                        force.setMag(str);
                        v.add(force);
                    }

                    v.setMag(1);
                    flowfield[index] = v;
                    xoff += 0.08;
                }
                yoff += 0.08;
            }
            zoff += 0.004;

            // Draw glowing background wave contours
            drawContourGrid(p, cols, rows, scl, flowfield, mouseVec);

            // Update & render flowing particles
            for (let i = 0; i < particles.length; i++) {
                particles[i].follow(flowfield, scl, cols);
                particles[i].update();
                particles[i].edges();
                particles[i].show();
            }
        };

        function drawContourGrid(p, cols, rows, scl, flowfield, mouseVec) {
            p.strokeWeight(1);
            for (let y = 1; y < rows - 1; y += 2) {
                p.noFill();
                p.beginShape();
                for (let x = 0; x < cols; x++) {
                    let idx = x + y * cols;
                    let v = flowfield[idx];
                    let px = x * scl;
                    let py = y * scl + (v ? v.y * 12 : 0);
                    
                    let d = p.dist(px, py, mouseVec.x, mouseVec.y);
                    let alpha = p.map(d, 0, 350, 70, 15, true);
                    
                    // SunCoast Orange near cursor, electric cyan further away
                    if (d < 220) {
                        p.stroke(255, 123, 0, alpha * 1.4);
                    } else {
                        p.stroke(0, 255, 209, alpha);
                    }
                    p.curveVertex(px, py);
                }
                p.endShape();
            }
        }

        // Particle Class
        class Particle {
            constructor(p, w, h) {
                this.p = p;
                this.w = w;
                this.h = h;
                this.pos = p.createVector(p.random(w), p.random(h));
                this.vel = p.createVector(0, 0);
                this.acc = p.createVector(0, 0);
                this.maxspeed = p.random(2, 4.5);
                this.prevPos = this.pos.copy();
                // Randomly orange or cyan
                this.isOrange = p.random() > 0.45;
            }

            updateBounds(newW, newH) {
                this.w = newW;
                this.h = newH;
            }

            update() {
                this.vel.add(this.acc);
                this.vel.limit(this.maxspeed);
                this.pos.add(this.vel);
                this.acc.mult(0);
            }

            applyForce(force) {
                this.acc.add(force);
            }

            follow(vectors, scl, cols) {
                let x = this.p.floor(this.pos.x / scl);
                let y = this.p.floor(this.pos.y / scl);
                let index = x + y * cols;
                let force = vectors[index];
                if (force) this.applyForce(force);
            }

            show() {
                if (this.isOrange) {
                    this.p.stroke(255, 123, 0, 180);
                    this.p.strokeWeight(1.8);
                } else {
                    this.p.stroke(0, 255, 209, 160);
                    this.p.strokeWeight(1.2);
                }
                this.p.line(this.pos.x, this.pos.y, this.prevPos.x, this.prevPos.y);
                this.updatePrev();
            }

            updatePrev() {
                this.prevPos.x = this.pos.x;
                this.prevPos.y = this.pos.y;
            }

            edges() {
                if (this.pos.x > this.w) { this.pos.x = 0; this.updatePrev(); }
                if (this.pos.x < 0) { this.pos.x = this.w; this.updatePrev(); }
                if (this.pos.y > this.h) { this.pos.y = 0; this.updatePrev(); }
                if (this.pos.y < 0) { this.pos.y = this.h; this.updatePrev(); }
            }
        }
    };

    window.initHeroP5 = function() {
        if (typeof p5 !== 'undefined' && document.getElementById('hero-p5-container')) {
            new p5(heroSketch);
        }
    };
})();
