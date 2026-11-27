import * as THREE from "three";
import * as lil from "lil-gui"; 
import { OrbitControls } from "addons/controls/OrbitControls.js";

const gui = new lil.GUI();

const params = {
    iterations: 100,
    thickness: 0.005,
    color1: "#ff0000",
    color2: "#ffffff",
    color3: "#000000",
    color4: "#00e913"
}

const uniforms = {
    u_time: { value: 0 },
    u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    u_mouse: { value: new THREE.Vector2(0, 0) },
    iterations: { value: params.iterations },
    thickness: { value: params.thickness },
    color1: { value: new THREE.Color(params.color1) },
    color2: { value: new THREE.Color(params.color2) },
    color3: { value: new THREE.Color(params.color3) },
    color4: { value: new THREE.Color(params.color4) }
}

gui.add(params, "iterations", 1, 100, 1).name("iterations");
gui.add(params, "thickness", 0.001, 0.01, 0.00001).name("thickness");
gui.addColor(params, "color1").name("color1");
gui.addColor(params, "color2").name("color2");
gui.addColor(params, "color3").name("color3");
gui.addColor(params, "color4").name("color4");

gui.onChange(() => {
    uniforms.iterations.value = params.iterations;
    uniforms.thickness.value = params.thickness;
    uniforms.color1.value.set(params.color1);
    uniforms.color2.value.set(params.color2);
    uniforms.color3.value.set(params.color3);
    uniforms.color4.value.set(params.color4);
});


const [vert, frag] = [
    await fetch("./shaders/vert.glsl").then((res) => res.text()),
    await fetch("./shaders/frag.glsl").then((res) => res.text()),
];


const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

const geometry = new THREE.PlaneGeometry(2, 2);
const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: uniforms,
    vertexShader: vert,
    fragmentShader: frag
});
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

camera.position.z = 5;

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

window.addEventListener("mousemove", (e) => {
    uniforms.u_mouse.value.x = e.clientX;
    uniforms.u_mouse.value.y = e.clientY;
});

window.addEventListener("resize", () => {
    uniforms.u_resolution.value.x = window.innerWidth;
    uniforms.u_resolution.value.y = window.innerHeight;
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
animate();
