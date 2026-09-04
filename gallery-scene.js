import * as THREE from 'three';

// --- CONFIGURATION ---
const MOUSE_TRAIL_SIZE = 64; // Size of the trail render target
const BRUSH_RADIUS = 0.15; // Radius of the brush relative to screen width
const BRUSH_FALLOFF = 0.5; // Softness of the brush edge

// --- SCENE SETUP ---
const canvas = document.getElementById('gallery-webgl-canvas');
const scrollContainer = document.getElementById('gallery-scroll-container');
const galleryGrid = document.getElementById('gallery-grid');

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();

// Orthographic camera is easier for mapping 1:1 with pixels
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
camera.position.z = 1;

let width = window.innerWidth;
let height = window.innerHeight;

// --- ASSETS ---
const textureLoader = new THREE.TextureLoader();

// Load the universe background
const universeTexture = textureLoader.load('assets/gallery/universe_background.png');
// Make the universe cover the screen
universeTexture.minFilter = THREE.LinearFilter;
universeTexture.magFilter = THREE.LinearFilter;

// --- SHADERS ---

// A simple vertex shader that passes uv coordinates
const vertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

// The fragment shader that creates the "eraser revealing universe" effect
// and optionally adds a little distortion (liquid ripple) within the erased area
const fragmentShader = `
    uniform sampler2D tDiffuse; // The image texture
    uniform sampler2D tUniverse; // The background universe texture
    uniform sampler2D tMask; // The mouse trail mask
    uniform vec2 uResolution;
    uniform vec2 uImageResolution; // Native resolution of the image
    uniform vec2 uPlaneSize; // Size of the plane in pixels
    uniform vec2 uUniverseResolution; // Native resolution of the universe image

    varying vec2 vUv;

    // Helper to calculate UVs for "cover" effect like background-size: cover
    vec2 getCoverUv(vec2 uv, vec2 textureResolution, vec2 planeSize) {
        vec2 ratio = vec2(
            min((planeSize.x / planeSize.y) / (textureResolution.x / textureResolution.y), 1.0),
            min((planeSize.y / planeSize.x) / (textureResolution.y / textureResolution.x), 1.0)
        );
        return vec2(
            uv.x * ratio.x + (1.0 - ratio.x) * 0.5,
            uv.y * ratio.y + (1.0 - ratio.y) * 0.5
        );
    }

    // Helper to calculate UVs for full screen cover (for universe)
    vec2 getScreenCoverUv(vec2 uv, vec2 textureResolution, vec2 screenResolution) {
        vec2 ratio = vec2(
            min((screenResolution.x / screenResolution.y) / (textureResolution.x / textureResolution.y), 1.0),
            min((screenResolution.y / screenResolution.x) / (textureResolution.y / textureResolution.x), 1.0)
        );
        // We need to map the current plane UV to the screen UV
        // This is tricky because the plane is moving.
        // Instead of doing it here, we pass the screen UV directly from varying if possible, 
        // or calculate it based on gl_FragCoord
        vec2 screenUv = gl_FragCoord.xy / screenResolution.xy;
        return vec2(
            screenUv.x * ratio.x + (1.0 - ratio.x) * 0.5,
            screenUv.y * ratio.y + (1.0 - ratio.y) * 0.5
        );
    }

    void main() {
        // Get cover UVs for the image
        vec2 imgUv = getCoverUv(vUv, uImageResolution, uPlaneSize);
        
        // Screen UV based on frag coordinates
        vec2 screenUv = gl_FragCoord.xy / uResolution.xy;

        // Mask value from the mouse trail
        // Mask is rendered in screen space, so we use screenUv
        float maskValue = texture2D(tMask, screenUv).r;

        // Add some liquid distortion based on the mask gradient
        // To get gradient without multiple samples, we can just use a simple sine distortion based on mask
        vec2 distortedUv = imgUv + vec2(sin(screenUv.y * 10.0 + maskValue * 5.0), cos(screenUv.x * 10.0 + maskValue * 5.0)) * maskValue * 0.05;

        // Sample the main image
        vec4 imgColor = texture2D(tDiffuse, distortedUv);
        
        // Sample the universe image (we want it fixed to the screen, not scrolling with the image)
        vec2 universeUv = getCoverUv(screenUv, uUniverseResolution, uResolution);
        vec4 universeColor = texture2D(tUniverse, universeUv);

        // Darken the universe a bit and increase contrast for that deep space look
        universeColor.rgb *= 0.8;
        universeColor.rgb = pow(universeColor.rgb, vec3(1.2));

        // Mix based on the mask
        // When mask is 1 (mouse passed), show universe. When mask is 0, show image.
        vec4 finalColor = mix(imgColor, universeColor, maskValue);
        
        gl_FragColor = finalColor;
    }
`;

// --- MOUSE TRAIL SETUP ---
// We use a separate scene to render the mouse trail into a texture
const maskRenderTarget = new THREE.WebGLRenderTarget(width * 0.5, height * 0.5);
const maskScene = new THREE.Scene();
maskScene.background = new THREE.Color(0x000000); // Black background

const maskCamera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 10);
maskCamera.position.z = 1;

// The brush mesh
const brushGeometry = new THREE.CircleGeometry(BRUSH_RADIUS * width, 32);

// Soft brush shader
const brushMaterial = new THREE.ShaderMaterial({
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        varying vec2 vUv;
        void main() {
            float dist = distance(vUv, vec2(0.5));
            // Soft edge
            float alpha = smoothstep(0.5, 0.2, dist);
            gl_FragColor = vec4(1.0, 1.0, 1.0, alpha); // White brush
        }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false
});

const brushMesh = new THREE.Mesh(brushGeometry, brushMaterial);
maskScene.add(brushMesh);

// To create the trail effect, we need to fade the mask over time.
// We can do this by drawing a semi-transparent black plane over the mask scene every frame,
// OR by reading back the render target. Since reading back is slow, we use a feedback loop.
const maskFeedbackTarget1 = new THREE.WebGLRenderTarget(width, height);
const maskFeedbackTarget2 = new THREE.WebGLRenderTarget(width, height);
let currentTarget = maskFeedbackTarget1;
let prevTarget = maskFeedbackTarget2;

const feedbackMaterial = new THREE.ShaderMaterial({
    uniforms: {
        tPrev: { value: null },
        tNew: { value: null },
        uFade: { value: 0.98 } // How fast it fades (0.0 to 1.0, higher is slower)
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tPrev;
        uniform sampler2D tNew;
        uniform float uFade;
        varying vec2 vUv;
        void main() {
            vec4 prev = texture2D(tPrev, vUv);
            vec4 newCol = texture2D(tNew, vUv);
            // Add the new brush stroke and fade the old one
            float alpha = max(newCol.a, prev.a * uFade);
            gl_FragColor = vec4(alpha, alpha, alpha, 1.0);
        }
    `,
    depthWrite: false
});

const feedbackScene = new THREE.Scene();
const feedbackPlane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), feedbackMaterial);
feedbackScene.add(feedbackPlane);

// --- MOUSE TRACKING ---
const mouse = new THREE.Vector2(-9999, -9999);
const prevMouse = new THREE.Vector2(-9999, -9999);
let isMouseMoving = false;
let mouseMoveTimeout;

window.addEventListener('mousemove', (e) => {
    prevMouse.copy(mouse);
    mouse.x = e.clientX - width / 2;
    mouse.y = -(e.clientY - height / 2);
    isMouseMoving = true;
    
    clearTimeout(mouseMoveTimeout);
    mouseMoveTimeout = setTimeout(() => {
        isMouseMoving = false;
    }, 100);
});

// Touch support
window.addEventListener('touchmove', (e) => {
    prevMouse.copy(mouse);
    mouse.x = e.touches[0].clientX - width / 2;
    mouse.y = -(e.touches[0].clientY - height / 2);
    isMouseMoving = true;
    
    clearTimeout(mouseMoveTimeout);
    mouseMoveTimeout = setTimeout(() => {
        isMouseMoving = false;
    }, 100);
});

// --- GALLERY IMAGES ---
const planes = [];
const planeGeometry = new THREE.PlaneGeometry(1, 1, 16, 16); // segments for distortion

// Define the assets we have (we will populate this from the folder script)
const assets = [
    "328E35F5-83A0-432B-9598-6605E68493A2.png",
    "4EF0EC4B-4AD4-4F72-9B09-B9C508730C73.png",
    "85358753-C48C-4F74-AD97-F1383B179A35.png",
    "89DFCC23-4ED4-49A8-B244-B4B395A6D1EB.jpg",
    "DCDD1A45-1F22-48E9-95A5-484B5AA80282.png",
    "FFE53A4F-A77C-44AD-AE12-97C233F94690.png",
    "IMG_0397.jpg",
    "IMG_0400.jpg",
    "IMG_0401.jpg",
    "IMG_0402.jpg",
    "IMG_0404.jpg",
    "IMG_0407.jpg",
    "IMG_0432.jpg",
    "IMG_1407.PNG",
    "IMG_1804.PNG"
];

// Initialize the HTML and WebGL elements
function initGallery() {
    assets.forEach((filename) => {
        // Create HTML element for layout positioning
        const div = document.createElement('div');
        div.className = 'gallery-item';
        galleryGrid.appendChild(div);

        // Create WebGL plane
        const material = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tUniverse: { value: universeTexture },
                tMask: { value: null },
                uResolution: { value: new THREE.Vector2(width, height) },
                uImageResolution: { value: new THREE.Vector2(1, 1) },
                uPlaneSize: { value: new THREE.Vector2(1, 1) },
                uUniverseResolution: { value: new THREE.Vector2(1024, 1024) } // will update when loaded
            },
            vertexShader,
            fragmentShader,
            transparent: true
        });

        const mesh = new THREE.Mesh(planeGeometry, material);
        scene.add(mesh);

        const planeObj = {
            element: div,
            mesh: mesh,
            material: material,
            isLoaded: false
        };
        planes.push(planeObj);

        // Load texture
        textureLoader.load(`assets/gallery/${filename}`, (texture) => {
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            material.uniforms.tDiffuse.value = texture;
            material.uniforms.uImageResolution.value.set(texture.image.width, texture.image.height);
            planeObj.isLoaded = true;
            updatePlanesPosition();
        });
    });
}

// Update universe resolution when loaded
if (universeTexture.image) {
    updateUniverseRes();
} else {
    universeTexture.image = { width: 1024, height: 1024 }; // fallback
    universeTexture.addEventListener('load', updateUniverseRes);
}

function updateUniverseRes() {
    planes.forEach(p => {
        p.material.uniforms.uUniverseResolution.value.set(universeTexture.image.width, universeTexture.image.height);
    });
}

// --- SYNCHRONIZATION ---
function updatePlanesPosition() {
    planes.forEach(plane => {
        if (!plane.isLoaded) return;

        // Get bounds of the HTML element
        const bounds = plane.element.getBoundingClientRect();
        
        // Calculate position in WebGL space
        // Orthographic camera goes from -width/2 to width/2, height/2 to -height/2
        const x = bounds.left - width / 2 + bounds.width / 2;
        const y = -bounds.top + height / 2 - bounds.height / 2;

        plane.mesh.position.set(x, y, 0);
        plane.mesh.scale.set(bounds.width, bounds.height, 1);

        plane.material.uniforms.uPlaneSize.value.set(bounds.width, bounds.height);
        plane.material.uniforms.uResolution.value.set(width, height);
    });
}

// Listen to scroll to update positions
scrollContainer.addEventListener('scroll', updatePlanesPosition);

// --- RESIZE ---
window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    
    renderer.setSize(width, height);
    
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();

    maskCamera.left = -width / 2;
    maskCamera.right = width / 2;
    maskCamera.top = height / 2;
    maskCamera.bottom = -height / 2;
    maskCamera.updateProjectionMatrix();

    // Resize render targets
    maskRenderTarget.setSize(width, height);
    maskFeedbackTarget1.setSize(width, height);
    maskFeedbackTarget2.setSize(width, height);
    
    feedbackPlane.scale.set(width, height, 1);

    // Update brush size
    brushMesh.scale.setScalar(BRUSH_RADIUS * width);

    updatePlanesPosition();
});

// --- RENDER LOOP ---
function render() {
    requestAnimationFrame(render);

    // 1. Render brush to mask scene
    if (isMouseMoving) {
        brushMesh.position.set(mouse.x, mouse.y, 0);
        brushMesh.visible = true;
    } else {
        brushMesh.visible = false;
    }
    
    renderer.setRenderTarget(maskRenderTarget);
    renderer.clear();
    renderer.render(maskScene, maskCamera);

    // 2. Feedback loop to create fading trail
    feedbackMaterial.uniforms.tPrev.value = prevTarget.texture;
    feedbackMaterial.uniforms.tNew.value = maskRenderTarget.texture;
    
    renderer.setRenderTarget(currentTarget);
    renderer.render(feedbackScene, maskCamera);

    // Swap targets
    const temp = prevTarget;
    prevTarget = currentTarget;
    currentTarget = temp;

    // 3. Update main materials with the final mask
    planes.forEach(plane => {
        plane.material.uniforms.tMask.value = prevTarget.texture;
    });

    // 4. Render main scene
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
}

// Initialize and start
initGallery();
updatePlanesPosition();
render();
