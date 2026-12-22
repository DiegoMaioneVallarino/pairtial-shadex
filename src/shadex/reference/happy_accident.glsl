float map(vec3 p) {
    p = abs(fract(p) - 0.5);
    return abs(min(length(p.xy) - 0.175, min(p.x, p.y) + 1e-3)) + 1e-3;
}
vec3 estimateNormal(vec3 p) {
    float eps = 0.001;
    return normalize(vec3(
        map(p + vec3(eps, 0.0, 0.0)) - map(p - vec3(eps, 0.0, 0.0)),
        map(p + vec3(0.0, eps, 0.0)) - map(p - vec3(0.0, eps, 0.0)),
        map(p + vec3(0.0, 0.0, eps)) - map(p - vec3(0.0, 0.0, eps))));
}
void mainImage(out vec4 O, in vec2 C) {
    vec2 r = iResolution.xy;
    vec2 uv = (C - 0.5 * r) / r.y;
    float t = iTime;
    float z = fract(dot(C, sin(C))) - 0.5;
    vec4 col = vec4(0.0);
    vec4 p;
    for (float i = 0.0; i < 77.0; i++) {
        p = vec4(z * normalize(vec3(C - 0.7 * r, r.y)), 0.1 * t);
        p.z += t;
        vec4 q = p;
        p.xy *= mat2(cos(2.0 + q.z + vec4(0,11,33,0)));
        p.xy *= mat2(cos(q + vec4(0,11,33,0)));
        float d = map(p.xyz);
        vec3 pos = p.xyz;
        vec3 lightDir = normalize(vec3(0.3, 0.5, 1.0));
        vec3 viewDir = normalize(vec3(uv, 1.0));
        vec3 n = estimateNormal(pos);
        vec3 reflectDir = reflect(viewDir, n);
        vec3 envColor = mix(vec3(0.8, 0.4, 0.8), vec3(1.0), 0.5 + 0.5 * reflectDir.y);
        float spec = pow(max(dot(reflectDir, lightDir), 0.0), 32.0);
        vec4 baseColor = (1.0 + sin(0.5 * q.z + length(p.xyz - q.xyz) + vec4(0,4,3,6))) / (0.5 + 2.0 * dot(q.xy, q.xy));
        vec3 finalColor = baseColor.rgb * 0.1 + envColor * 0.9 + vec3(spec) * 1.2;
        col.rgb += finalColor / d;
        z += 0.6 * d;
    }
    O = vec4(tanh(col.rgb / 2e4), 1.0);
}
