import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- CONFIG ---
const params = {
    count: 500000,
    radius: 60,
    windIntensity: 0.8,
    windDirection: new THREE.Vector2(1.0, 1.0),
    tipColor: new THREE.Color('#66cc33'),
    baseColor: new THREE.Color('#0d330d')
};

// --- SHADERS ---
const vertexShader = `
    varying float vElevation;
    uniform float uTime;
    uniform float uWindIntensity;
    uniform vec2 uWindDir;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.7, 7.8))) * 43758.5); }
    float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }

    void main() {
        vElevation = position.y;
        vec4 mvPosition = instanceMatrix * vec4(position, 1.0);
        float sway = noise(mvPosition.xz * 0.15 + uTime * uWindIntensity) * vElevation * 0.5;
        mvPosition.xz += sway * -uWindDir;
        gl_Position = projectionMatrix * modelViewMatrix * mvPosition;
    }
`;

const fragmentShader = `
    varying float vElevation;
    uniform vec3 uBaseColor;
    uniform vec3 uTipColor;
    void main() {
        gl_FragColor = vec4(mix(uBaseColor, uTipColor, vElevation / 0.6), 1.0);
    }
`;

// --- SCENE SETUP ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 15, 30);

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

const ground = new THREE.Mesh(
    new THREE.CircleGeometry(params.radius, 32), 
    new THREE.ShaderMaterial({
        uniforms: {
            uBaseColor: { value: params.baseColor }
        },
        fragmentShader: `
            uniform vec3 uBaseColor;
            void main() {
                gl_FragColor = vec4(uBaseColor, 1.0);
            }
        `
    })

);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

let grassMesh;

function initGrass() {
    if (grassMesh) {
        scene.remove(grassMesh);
        grassMesh.geometry.dispose();
        grassMesh.material.dispose();
    }

    const geo = new THREE.ConeGeometry(0.1, 0.6, 3).translate(0, 0.3, 0);
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uWindIntensity: { value: params.windIntensity },
            uWindDir: { value: params.windDirection },
            uBaseColor: { value: params.baseColor },
            uTipColor: { value: params.tipColor }
        },
        vertexShader, fragmentShader
    });

    grassMesh = new THREE.InstancedMesh(geo, mat, params.count);
    const matrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    for (let i = 0; i < params.count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * params.radius;
        pos.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
        quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
        scale.set(0.8 + Math.random() * 0.4, 0.7 + Math.random() * 0.6, 1);
        matrix.compose(pos, quat, scale);
        grassMesh.setMatrixAt(i, matrix);
    }
    scene.add(grassMesh);
    ground.scale.setScalar(params.radius / 60);
}

// --- DOM EVENT LISTENERS ---
document.getElementById('count').onchange = (e) => { params.count = parseInt(e.target.value); initGrass(); };
document.getElementById('radius').onchange = (e) => { params.radius = parseInt(e.target.value); initGrass(); };
document.getElementById('windInt').oninput = (e) => grassMesh.material.uniforms.uWindIntensity.value = parseFloat(e.target.value);
document.getElementById('windX').oninput = (e) => grassMesh.material.uniforms.uWindDir.value.x = parseFloat(e.target.value);
document.getElementById('windZ').oninput = (e) => grassMesh.material.uniforms.uWindDir.value.y = parseFloat(e.target.value);
document.getElementById('tipCol').oninput = (e) => grassMesh.material.uniforms.uTipColor.value.set(e.target.value);
document.getElementById('baseCol').oninput = (e) => { grassMesh.material.uniforms.uBaseColor.value.set(e.target.value); };

initGrass();
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate(time) {
    grassMesh.material.uniforms.uTime.value = time * 0.001;
    renderer.render(scene, camera);
    controls.update();
    requestAnimationFrame(animate);
}
animate();