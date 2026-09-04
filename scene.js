import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Global Variables ---
let scene, camera, renderer;
let mouse = new THREE.Vector2();
let particles;
let clock = new THREE.Clock();
const nodes = document.querySelectorAll('.nav-node');

init();
animate();

function init() {
    // 1. Setup Scene
    scene = new THREE.Scene();

    // 2. Setup Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 0, 15);

    // 3. Setup Renderer
    const canvas = document.getElementById('webgl-canvas');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // 4. Lighting & Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();

    new EXRLoader().load('assets/3d/citrus_orchard_road_puresky_4k.exr', function (texture) {
        const exrCubeRenderTarget = pmremGenerator.fromEquirectangular(texture);
        const exrBackground = exrCubeRenderTarget.texture;
        
        scene.background = exrBackground;
        scene.environment = exrBackground;
        
        texture.dispose();
        pmremGenerator.dispose();
    });

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    
    const dirLight = new THREE.DirectionalLight(0xffffff, 2);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    // 5. Load GLTF Text
    const gltfLoader = new GLTFLoader();
    
    const loadText = (path, yPos, scale) => {
        gltfLoader.load(path, (gltf) => {
            const model = gltf.scene;
            
            // Center the model based on its bounding box
            const box = new THREE.Box3().setFromObject(model);
            const center = box.getCenter(new THREE.Vector3());
            model.position.x += (model.position.x - center.x);
            model.position.y += (model.position.y - center.y);
            model.position.z += (model.position.z - center.z);
            
            model.position.y += yPos;
            model.scale.set(scale, scale, scale);
            
            // Add a floating animation data
            model.userData = {
                yOffset: model.position.y,
                speed: Math.random() * 0.5 + 0.5,
                phase: Math.random() * Math.PI * 2
            };
            
            scene.add(model);
        });
    };

    // Assuming the assets exist and are named correctly
    // The scale and Y pos might need adjustments once visualized
    loadText('assets/3d/suncoast-disco-glitter.glb', 2, 5);
    loadText('assets/3d/creative-disco-glitter.glb', 0, 5);
    loadText('assets/3d/labs-disco-glitter.glb', -2, 5);

    // 6. Abstract Particle System (Interactive Network)
    const particleGeometry = new THREE.BufferGeometry();
    const particleCount = 2000;
    const posArray = new Float32Array(particleCount * 3);
    const originalPosArray = new Float32Array(particleCount * 3);

    for(let i = 0; i < particleCount * 3; i++) {
        const val = (Math.random() - 0.5) * 40;
        posArray[i] = val;
        originalPosArray[i] = val;
    }

    particleGeometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    particleGeometry.setAttribute('originalPosition', new THREE.BufferAttribute(originalPosArray, 3));

    const particleMaterial = new THREE.PointsMaterial({
        size: 0.05,
        color: 0x00FFD1, // Neon Logic
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });

    particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // 7. Event Listeners
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('mousemove', onMouseMove);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(event) {
    // Normalize mouse coordinates for 3D interaction
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // Handle HTML Node Proximity Reveal
    const proximityThreshold = 150; // pixels
    
    nodes.forEach(node => {
        const rect = node.getBoundingClientRect();
        const nodeCenterX = rect.left + rect.width / 2;
        const nodeCenterY = rect.top + rect.height / 2;
        
        const dist = Math.hypot(event.clientX - nodeCenterX, event.clientY - nodeCenterY);
        
        if (dist < proximityThreshold) {
            node.classList.add('revealed');
            // Dynamically adjust opacity based on distance
            const opacity = 1 - (dist / proximityThreshold);
            // Cap minimum opacity to CSS default so it doesn't blink
            if(opacity > 0.15) {
               node.style.opacity = opacity;
               node.style.filter = `grayscale(${100 - (opacity * 100)}%)`;
            }
        } else {
            node.classList.remove('revealed');
            node.style.opacity = '';
            node.style.filter = '';
        }
    });
}

function animate() {
    requestAnimationFrame(animate);
    const elapsedTime = clock.getElapsedTime();

    // Animate GLTF Text Floating
    scene.children.forEach(child => {
        if (child.type === 'Group' && child.userData.yOffset !== undefined) {
            child.position.y = child.userData.yOffset + Math.sin(elapsedTime * child.userData.speed + child.userData.phase) * 0.5;
            child.rotation.y = Math.sin(elapsedTime * 0.2) * 0.1;
        }
    });

    // Animate Particles reacting to mouse
    if (particles) {
        particles.rotation.y = elapsedTime * 0.05;
        
        const positions = particles.geometry.attributes.position.array;
        const originalPositions = particles.geometry.attributes.originalPosition.array;
        
        // Simple repel effect from center based on mouse
        const targetX = mouse.x * 20;
        const targetY = mouse.y * 20;
        
        for(let i = 0; i < positions.length; i += 3) {
            // Add a little wave motion
            positions[i+1] = originalPositions[i+1] + Math.sin(elapsedTime + originalPositions[i]) * 0.2;
        }
        particles.geometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
}
