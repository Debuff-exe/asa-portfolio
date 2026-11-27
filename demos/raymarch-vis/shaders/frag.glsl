precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;
uniform int iterations;
uniform float thickness;
uniform vec3 color1;
uniform vec3 color2;
uniform vec3 color3;
uniform vec3 color4;
out vec4 fragColor;

//circle sdf
float sdCircle(vec2 p, float r) {
    return length(p) - r;
}

//box sdf
float sdBox(vec2 p, vec2 b) {
    vec2 q = abs(p) - b;
    return length(max(q,0.0)) + min(max(q.x,q.y),0.0);
}

//line segment
float lineSegment(vec2 p, vec2 a, vec2 b, float thickness) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return smoothstep(thickness, thickness * 0.5, length(pa - ba * h));
}

float circleOutline(vec2 uv, vec2 center, float radius, float thickness) {
    return smoothstep(thickness, 0.0, abs(length(uv - center) - radius));
}

float solidCircle(vec2 uv, vec2 center, float radius) {
    float d = length(uv - center);
    return smoothstep(0.003, 0.0, d - radius);
}

//map
float map(vec2 p) {
    float circ = sdCircle(p + vec2(-0.3, -0.25), 0.1);
    float box = sdBox(p, vec2(0.1, 0.1));
    return min(circ, box);
}


void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = ((fragCoord.xy / u_resolution) * 2.0 - 1.0) * vec2(1.0, u_resolution.y / u_resolution.x);

    vec2 mouse = (u_mouse / u_resolution * 2.0 - 1.0) * vec2(1.0, u_resolution.y / u_resolution.x);
    mouse.y = -mouse.y;

    float scene = map(uv);

    vec3 col = vec3(color3);
    vec2 ro = vec2(-0.4, 0.0);
    vec2 rd = normalize(mouse - ro);

    float t = 0.0;

    col = mix(col, color2, step(scene, 0.0));


    //raymarch loop
    for (int i = 0; i < iterations; i++) {
        vec2 p = ro + rd * t;
        float d = map(p);

        float circ_mask = circleOutline(uv, p, abs(d), thickness);
        //float circ_mask = solidCircle(uv, p, abs(d));
        float line_mask = lineSegment(uv, ro, p, thickness);

        col = mix(col, color4, circ_mask);
        col = mix(col, color1, line_mask);



        if (abs(d) < 0.005 || t > 3.5) break;
        t += d;
    }

    fragColor = vec4(col, 1.0);
}

void main() {
    mainImage(fragColor, gl_FragCoord.xy);
}
