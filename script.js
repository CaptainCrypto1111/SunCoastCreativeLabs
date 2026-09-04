document.addEventListener('DOMContentLoaded', () => {

    // --- 1. Initialize p5.js Canvases ---
    if (typeof window.initHeroP5 === 'function') {
        window.initHeroP5();
    }
    if (typeof window.initSandboxP5 === 'function') {
        window.initSandboxP5();
    }

    // --- 2. Interactive Lightning Cursor ---
    const canvas = document.getElementById('lightning-cursor-canvas');
    if (canvas && window.matchMedia("(pointer: fine)").matches) {
        const ctx = canvas.getContext('2d');
        let width = window.innerWidth;
        let height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;

        let mouseX = width / 2;
        let mouseY = height / 2;
        let lastMouseX = mouseX;
        let lastMouseY = mouseY;
        let isMoving = false;
        let moveTimeout;

        window.addEventListener('resize', () => {
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = width;
            canvas.height = height;
        });

        window.addEventListener('mousemove', (e) => {
            lastMouseX = mouseX;
            lastMouseY = mouseY;
            mouseX = e.clientX;
            mouseY = e.clientY;
            isMoving = true;
            
            clearTimeout(moveTimeout);
            moveTimeout = setTimeout(() => {
                isMoving = false;
            }, 100);
        });

        function drawLightning(startX, startY, endX, endY) {
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            
            const distance = Math.hypot(endX - startX, endY - startY);
            const steps = Math.max(3, Math.floor(distance / 15));
            let currX = startX;
            let currY = startY;

            for (let i = 1; i <= steps; i++) {
                const fraction = i / steps;
                const nextTargetX = startX + (endX - startX) * fraction;
                const nextTargetY = startY + (endY - startY) * fraction;
                
                const jitter = distance * 0.15 + 5;
                currX = nextTargetX + (Math.random() - 0.5) * jitter;
                currY = nextTargetY + (Math.random() - 0.5) * jitter;
                
                if (i === steps) {
                    currX = endX;
                    currY = endY;
                }
                
                ctx.lineTo(currX, currY);
            }
            
            ctx.strokeStyle = 'rgba(0, 255, 209, 0.9)';
            ctx.lineWidth = 1.5;
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#00FFD1';
            ctx.stroke();
        }

        function animateLightning() {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
            ctx.fillRect(0, 0, width, height);
            ctx.globalCompositeOperation = 'source-over';

            if (isMoving) {
                drawLightning(lastMouseX, lastMouseY, mouseX, mouseY);
                if (Math.random() > 0.5) {
                    const angle = Math.random() * Math.PI * 2;
                    const len = Math.random() * 60 + 20;
                    drawLightning(mouseX, mouseY, mouseX + Math.cos(angle)*len, mouseY + Math.sin(angle)*len);
                }
            } else if (Math.random() > 0.95) {
                const angle = Math.random() * Math.PI * 2;
                const len = Math.random() * 20 + 10;
                drawLightning(mouseX, mouseY, mouseX + Math.cos(angle)*len, mouseY + Math.sin(angle)*len);
            }

            requestAnimationFrame(animateLightning);
        }
        animateLightning();
        
        document.body.style.cursor = 'crosshair';
        document.querySelectorAll('a, button, .hover-target').forEach(el => {
            el.style.cursor = 'pointer';
        });
    }

    // --- 3. Surfer 3D Parallax Tilt ---
    const surferImg = document.getElementById('hero-surfer');
    if (surferImg) {
        window.addEventListener('mousemove', (e) => {
            const xNorm = (e.clientX / window.innerWidth) - 0.5;
            const yNorm = (e.clientY / window.innerHeight) - 0.5;
            const rotY = xNorm * 22;
            const rotX = -yNorm * 18;
            surferImg.style.transform = `perspective(800px) rotateY(${rotY}deg) rotateX(${rotX}deg) translateY(-8px)`;
        });
        surferImg.addEventListener('mouseleave', () => {
            surferImg.style.transform = `perspective(800px) rotateY(0deg) rotateX(0deg) translateY(0px)`;
        });
    }

    // --- 4. Mobile Menu & Navbar Scroll ---
    const hamburger = document.querySelector('.hamburger');
    const navLinks = document.querySelector('.nav-links');
    
    if (hamburger) {
        hamburger.addEventListener('click', () => {
            hamburger.classList.toggle('active');
            navLinks.classList.toggle('active');
        });

        document.querySelectorAll('.nav-links a').forEach(link => {
            link.addEventListener('click', () => {
                hamburger.classList.remove('active');
                navLinks.classList.remove('active');
            });
        });
    }

    const navbar = document.getElementById('navbar');
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });

    // --- 5. Scroll Reveal Animations ---
    const revealElements = document.querySelectorAll('.reveal');
    const revealOptions = {
        threshold: 0.08,
        rootMargin: "0px 0px -40px 0px"
    };

    const revealOnScroll = new IntersectionObserver(function(entries, observer) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, revealOptions);

    revealElements.forEach(el => {
        revealOnScroll.observe(el);
    });

    // --- 6. Direct DOM ASCII Holo-Lab Logic (Original Full Colors, Heartbeat, Auto-Fit) ---
    const asciiWrapper = document.getElementById('ascii-art-wrapper');
    const asciiPre = document.getElementById('ascii-main-pre');
    const asciiTitle = document.getElementById('ascii-current-title');
    const asciiTabs = document.querySelectorAll('.ascii-tab');
    const rawAsciiLink = document.getElementById('btn-open-raw-ascii');

    let currentZoom = 1.0;

    function fitAsciiToBox() {
        if (!asciiPre || !asciiWrapper) return;
        // Temporarily clear transform to read natural unscaled dimensions
        asciiPre.style.transform = 'none';
        
        const wrapW = asciiWrapper.clientWidth || asciiWrapper.offsetWidth;
        const wrapH = asciiWrapper.clientHeight || asciiWrapper.offsetHeight;
        const preW = asciiPre.scrollWidth || asciiPre.offsetWidth;
        const preH = asciiPre.scrollHeight || asciiPre.offsetHeight;

        if (wrapW > 0 && wrapH > 0 && preW > 0 && preH > 0) {
            const scaleX = (wrapW * 0.95) / preW;
            const scaleY = (wrapH * 0.95) / preH;
            const fitScale = Math.min(scaleX, scaleY);
            asciiPre.style.transform = `scale(${fitScale * currentZoom})`;
            asciiPre.style.transformOrigin = 'center center';
        }
    }

    function loadAsciiArtwork(key, title, file) {
        if (!asciiPre) return;

        if (window.ASCII_ARTWORKS && window.ASCII_ARTWORKS[key]) {
            asciiPre.innerHTML = window.ASCII_ARTWORKS[key];
        } else {
            fetch(`assets/ascii/${file}`)
                .then(r => r.text())
                .then(html => {
                    const match = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
                    if (match && match[1]) {
                        asciiPre.innerHTML = match[1];
                        fitAsciiToBox();
                    }
                })
                .catch(() => {
                    asciiPre.innerHTML = `<span style="color:#FF6A00">[Loading ASCII...]</span>`;
                });
        }

        if (asciiTitle) {
            asciiTitle.textContent = `[ACTIVE FILE]: ${title}`;
        }
        if (rawAsciiLink) {
            rawAsciiLink.href = `assets/ascii/${file}`;
        }

        requestAnimationFrame(() => {
            fitAsciiToBox();
            setTimeout(fitAsciiToBox, 40);
            setTimeout(fitAsciiToBox, 150);
        });
    }

    asciiTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            asciiTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const key = tab.getAttribute('data-key');
            const file = tab.getAttribute('data-file') || `${key}.html`;
            const title = tab.getAttribute('data-title') || key;

            loadAsciiArtwork(key, title, file);
        });
    });

    window.setDirectZoom = function(zoomVal, btn) {
        currentZoom = parseFloat(zoomVal);
        if (btn) {
            const grp = btn.closest('.hud-group');
            if (grp) grp.querySelectorAll('.hud-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        }
        fitAsciiToBox();
    };
    window.sendAsciiZoom = window.setDirectZoom;

    window.setDirectBrightness = function(brightVal, btn) {
        if (btn) {
            const grp = btn.closest('.hud-group');
            if (grp) grp.querySelectorAll('.hud-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        }
    };
    window.sendAsciiBrightness = window.setDirectBrightness;

    window.toggleScanlines = function() {
        const scanlines = document.getElementById('crt-scanlines');
        const btn = document.getElementById('btn-toggle-scanlines');
        if (scanlines) {
            if (scanlines.style.display === 'none') {
                scanlines.style.display = 'block';
                if (btn) btn.textContent = '⚡ Scanlines: ON';
            } else {
                scanlines.style.display = 'none';
                if (btn) btn.textContent = '⚡ Scanlines: OFF';
            }
        }
    };

    window.addEventListener('resize', fitAsciiToBox);

    // Initial render: load active tab or first tab (E.T. & Girl 1)
    const initialActiveTab = document.querySelector('.ascii-tab.active') || asciiTabs[0];
    if (initialActiveTab) {
        const initKey = initialActiveTab.getAttribute('data-key') || 'ETwithGirl1_ascii';
        const initFile = initialActiveTab.getAttribute('data-file') || 'ETwithGirl1_ascii.html';
        const initTitle = initialActiveTab.getAttribute('data-title') || 'E.T. & Girl (Close Encounter 1)';
        loadAsciiArtwork(initKey, initTitle, initFile);
    }

    // --- 7. p5.js Sandbox UI Helpers ---
    window.switchSandboxMode = function(mode, btn) {
        document.querySelectorAll('.sandbox-modes-hud .mode-btn').forEach(b => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        if (typeof window.setSandboxMode === 'function') {
            window.setSandboxMode(mode);
        }
    };

    window.updateSandboxSpeed = function(val) {
        const label = document.getElementById('val-speed');
        if (label) label.textContent = `${parseFloat(val).toFixed(1)}x`;
        if (typeof window.setSandboxSpeed === 'function') {
            window.setSandboxSpeed(val);
        }
    };

    window.updateSandboxDensity = function(val) {
        const label = document.getElementById('val-density');
        if (label) label.textContent = val;
        if (typeof window.setSandboxDensity === 'function') {
            window.setSandboxDensity(val);
        }
    };

    window.updateSandboxGlow = function(val) {
        const label = document.getElementById('val-glow');
        if (label) label.textContent = `${val}%`;
        if (typeof window.setSandboxGlow === 'function') {
            window.setSandboxGlow(val);
        }
    };

    window.updateSandboxPalette = function(palKey, btn) {
        document.querySelectorAll('.palette-swatches .swatch-btn').forEach(b => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        if (typeof window.setSandboxPalette === 'function') {
            window.setSandboxPalette(palKey);
        }
    };

    // --- 8. Lightbox Modal Logic ---
    const lightboxModal = document.getElementById('art-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxTitle = document.getElementById('lightbox-title');
    const lightboxCaption = document.getElementById('lightbox-caption');

    window.openLightbox = function(src, title, caption) {
        if (!lightboxModal) return;
        if (lightboxImg) lightboxImg.src = src;
        if (lightboxTitle) lightboxTitle.textContent = title;
        if (lightboxCaption) lightboxCaption.textContent = caption;
        lightboxModal.classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    window.closeLightbox = function() {
        if (!lightboxModal) return;
        lightboxModal.classList.remove('active');
        document.body.style.overflow = '';
    };

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            window.closeLightbox();
        }
    });

});
