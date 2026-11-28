//#version 300 es
precision highp float;

out vec4 outColor;

uniform float u_time;
uniform vec2 u_resolution;
uniform mat4 cameraWorldMatrix;
uniform mat4 projectionMatrixInverse;
uniform float parm1;
uniform float parm2;
uniform float parm3;

// rotate 2d
mat2 rotate2d(float angle){
    return mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
}

struct Surface {
    float dist;
    vec3 color;
    // future fields: float roughness; float metallic; vec3 emission; int matId;
};

// smooth union
float smin(float a,float b,float k,out float blend){
    float h=clamp(.5+.5*(b-a)/k,0.,1.);
    blend=h;
    return mix(b,a,h)-k*h*(1.-h);
}

Surface opBlend(Surface a,Surface b,float k){
    float blend;
    float d=smin(a.dist,b.dist,k,blend);
    vec3 col=mix(b.color,a.color,blend);
    return Surface(d,col);
}

// SDF list
float sdSphere(vec3 p,float r){
    return length(p)-r;
}

float sdBox(vec3 p,vec3 b){
    vec3 q=abs(p)-b;
    return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);
}

// ── Add objects here ──────────────────────────────────────────────────────
Surface map(vec3 p){
    vec3 q=p;
    //q = fract(q) - 0.5;

    //p.xz = fract(p.xz) - 0.5;

    
    q.xy*=rotate2d(sin(u_time)*2.0);
    q.yz*=rotate2d(cos(u_time * 3.14)*2.0);
    q.xz*=rotate2d(sin(u_time)*2.0);

    vec3 cell=floor(q*12.);
    float checker=mod(cell.x+cell.y+cell.z,2.);
    vec3 checkerColor=mix(vec3(1.),vec3(.11),checker);

    Surface ground  = Surface(p.y+.1,           vec3(0.0, 0.9804, 0.9961));
    Surface box     = Surface(sdBox(q,vec3(.15)),checkerColor);
    Surface sphere  = Surface(sdSphere(p-vec3(sin(u_time)*.3,cos(u_time)*.3,0.),(1.3+sin(u_time*5.0))*.05), vec3(0.,1.,0.));
    Surface sphere2 = Surface(sdSphere(p-vec3(cos(u_time)*.3,.2,0.),.05),        vec3(0.,0.,1.));

    Surface res=opBlend(box,sphere,.15);
    res=opBlend(res,sphere2,.10);
    res=opBlend(res,ground,.10);
    return res;
}
// ─────────────────────────────────────────────────────────────────────────

vec3 calcNormal(vec3 p){
    vec2 e=vec2(.001,0.);
    return normalize(vec3(
        map(p+e.xyy).dist-map(p-e.xyy).dist,
        map(p+e.yxy).dist-map(p-e.yxy).dist,
        map(p+e.yyx).dist-map(p-e.yyx).dist
    ));
}

// soft shadow (ray origin, ray direction, start of march, end of march, k)
float softShadow(vec3 ro, vec3 rd, float tmin, float tmax, float k){
    float t = tmin;
    float res = 1.;
    for(int i = 0;i<32;i++){
        vec3 p = ro+rd*t;
        float d = map(p).dist;
        res = min(res,k*d/t);
        t += d;
        if(t>tmax)break;
    }
    return clamp(res,0.,1.);
}

void mainImage(out vec4 fragColor,in vec2 fragCoord){
    // normalized device coordinates (screen uv)
    vec2 ndc=(fragCoord/u_resolution.xy)*2.-1.;
    
    // Ray origin (camera world position)
    vec3 ro = cameraWorldMatrix[3].xyz;
    
    // Ray direction (unproject NDC through the inverse matrices)
    vec4 rayView=projectionMatrixInverse*vec4(ndc,-1.,1.);
    vec3 rd=normalize((cameraWorldMatrix*vec4(rayView.xy,-1.,0.)).xyz);
    
    float t=0.;
    Surface d=Surface(0.,vec3(0.));

    for(int i=0;i<100;i++){
        vec3 p=ro+rd*t;
        d = map(p);
        t+=d.dist;
        if(d.dist<.001||t>100.)break;
    }

    // without shadows
    /*
    vec3 col=vec3(0.);
    if(t<100.) col=d.color;
    */
    

    // with shadows
    vec3 col=vec3(0.);
    if(t<100.){
        vec3 p = ro+rd*t; // position of the hit
        vec3 n = calcNormal(p); // normal vector
        vec3 lightpos = vec3(10.,10.,10.); // light position
        vec3 l = normalize(lightpos - p); // light direction
        float dif = max(dot(n,l),0.); // diffuse
        float shadow = softShadow(p + n * 0.0001,l,0.001,10.,25.);
        float ambient = 0.2;
        col = d.color * (ambient + dif * shadow); // color
    }
    

    //col = vec3(t/100.);
    fragColor=vec4(col,1.);
}

void main(){
    // Pass gl_FragCoord.xy and assign the result to our 'outColor'
    mainImage(outColor,gl_FragCoord.xy);
}
