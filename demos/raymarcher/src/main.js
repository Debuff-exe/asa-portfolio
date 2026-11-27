import * as THREE from "three";
import { OrbitControls } from "addons/controls/OrbitControls.js";
import GUI from "lil-gui";

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 2;

const helpercube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xff0000 })
);
//scene.add(helpercube);

const [vert, frag] = [
    await fetch("src/vert.glsl").then((res) => res.text()),
    await fetch("src/frag.glsl").then((res) => res.text()),
];



// ── Full-screen raymarching quad ──────────────────────────────────────────────
const uniforms = {
    u_time:       { value: 0.0 },
    u_resolution: { value: new THREE.Vector2() },
    cameraWorldMatrix:        { value: camera.matrixWorld },
    projectionMatrixInverse:  { value: camera.projectionMatrixInverse },
    parm1: { value: 0.2 },
    parm2: { value: 1.0 },
    parm3: { value: 1.0 },

};

const rmMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
    })
);
rmMesh.frustumCulled = false;
rmMesh.renderOrder = -1;
scene.add(rmMesh);

// ── Renderer ──────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

renderer.getDrawingBufferSize(uniforms.u_resolution.value);

window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.getDrawingBufferSize(uniforms.u_resolution.value);
});


const controls = new OrbitControls(camera, renderer.domElement);

// ── Render loop ───────────────────────────────────────────────────────────────
const startTime = performance.now();

function animate() {
    requestAnimationFrame(animate);
    uniforms.u_time.value = (performance.now() - startTime) / 1000;
    controls.update();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
}

animate();
