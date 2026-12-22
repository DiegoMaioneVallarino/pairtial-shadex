
#define TAU 6.28318530718

// ========================================
// SHADEX — SPATIAL GRADIENT V2
// No atan(), no angular lighting.
// All distances are measured in pixels.
// ========================================

// HUMAN PARAMETERS

const float RADIUS_PX = 145.0;

const float RIM_MIN_PX = 0.5;
const float RIM_MAX_PX = 4.0;

const float INNER_REACH_PX = 48.0;
const float OUTER_REACH_PX = 70.0;

const float INNER_STRENGTH = 0.85;
const float OUTER_STRENGTH = 1.55;

const float FIELD_WARP_PX = 15.0;
const float FIELD_DETAIL = 0.25;

const float ANIMATION_SPEED = 0.18;

// ========================================
// UTILITY
// ========================================

float sat(float x) {
    return clamp(x, 0.0, 1.0);
}

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}

float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    f = f*f*(3.0-2.0*f);

    return mix(
        mix(
            hash21(i),
            hash21(i+vec2(1.0,0.0)),
            f.x
        ),
        mix(
            hash21(i+vec2(0.0,1.0)),
            hash21(i+vec2(1.0,1.0)),
            f.x
        ),
        f.y
    );
}

// ========================================
// DOMAIN WARP
// ========================================

vec2 warpField(vec2 p, float t) {
    vec2 q = p / 110.0;

    float n1 = noise2(
        q*2.1 + vec2(t*0.07, -t*0.04)
    );

    float n2 = noise2(
        q*2.1 + vec2(13.7, 8.3)
        + vec2(-t*0.05, t*0.06)
    );

    vec2 displacement =
        (vec2(n1,n2)-0.5)*2.0;

    return p + displacement*FIELD_WARP_PX;
}

// ========================================
// ANISOTROPIC SPATIAL FOCUS
// ========================================

float ellipticalFocus(
    vec2 p,
    vec2 center,
    vec2 scale,
    float rotation
) {
    vec2 q = p-center;

    float c = cos(rotation);
    float s = sin(rotation);

    q = mat2(
        c, s,
       -s, c
    ) * q;

    q /= scale;

    return exp(-dot(q,q)*1.5);
}

// ========================================
// SHARED LIGHT FIELD
// ========================================

float lightField(vec2 p, float t) {

    vec2 w = warpField(p,t);

    vec2 focusA =
        vec2(96.0,91.0)
        + vec2(
            11.0*sin(t*0.45),
            8.0*cos(t*0.35)
        );

    vec2 focusB =
        vec2(-112.0,-45.0)
        + vec2(
            8.0*cos(t*0.24),
            6.0*sin(t*0.31)
        );

    vec2 focusC =
        vec2(20.0,-108.0);

    float a = ellipticalFocus(
        w,
        focusA,
        vec2(86.0,43.0),
        -0.55
    ) * 1.75;

    float b = ellipticalFocus(
        w,
        focusB,
        vec2(52.0,81.0),
        0.85
    ) * 0.55;

    float c = ellipticalFocus(
        w,
        focusC,
        vec2(110.0,32.0),
        0.20
    ) * 0.25;

    float detail = noise2(
        w/48.0 + vec2(t*0.025)
    );

    return max(
        0.0,
        (a+b+c)
        *mix(
            1.0,
            0.65+0.70*detail,
            FIELD_DETAIL
        )
    );
}

// ========================================
// IRREGULAR RIM THICKNESS
// ========================================

// Thickness comes from a 2D periodic
// spatial field, not an angle.
//
// We evaluate smooth polynomial
// patterns directly on the circle.

float rimThicknessPx(vec2 boundaryP, float t) {

    vec2 q = boundaryP/RADIUS_PX;

    float broad =
        0.50
        +0.20*q.x
        +0.14*q.y
        +0.10*(q.x*q.x-q.y*q.y)
        +0.08*(2.0*q.x*q.y);

    float waves =
        0.08*sin(q.x*7.0+q.y*3.0+t*0.12)
        +0.06*cos(q.y*9.0-q.x*4.0);

    float irregular =
        sat(broad+waves);

    return mix(
        RIM_MIN_PX,
        RIM_MAX_PX,
        irregular
    );
}

// ========================================
// MULTI-FOCUS INTERIOR GRADIENT
// ========================================

vec3 interiorGradient(vec2 p, float t) {

    vec2 w = warpField(p,t);

    float g1 = ellipticalFocus(
        w,
        vec2(68.0,58.0),
        vec2(100.0,75.0),
        -0.45
    );

    float g2 = ellipticalFocus(
        w,
        vec2(-70.0,-30.0),
        vec2(115.0,55.0),
        0.70
    );

    float g3 = ellipticalFocus(
        w,
        vec2(25.0,-92.0),
        vec2(58.0,90.0),
        -0.25
    );

    float sharedLight =
        lightField(p,t);

    vec3 col = vec3(
        0.004,0.020,0.072
    );

    col += vec3(0.012,0.18,0.54)*g1;
    col += vec3(0.008,0.08,0.25)*g2;
    col += vec3(0.012,0.20,0.34)*g3;

    // The strongest interior focus
    // shares illumination with the rim.
    col += vec3(0.055,0.35,0.60)
        *sharedLight*0.30;

    return col;
}

// ========================================
// MAIN
// ========================================

float spatialGlow(
    vec2 p,
    float t,
    float spreadPx
) {
    float result = 0.0;

    const int SAMPLES = 96;

    for (int i = 0; i < SAMPLES; i++) {

        float a =
            6.28318530718 *
            (float(i)+0.5) /
            float(SAMPLES);

        vec2 b = RADIUS_PX *
            vec2(cos(a),sin(a));

        // Evaluate illumination at the
        // actual emitting boundary point.
        float emission =
            pow(sat(lightField(b,t)),1.7);

        vec2 delta = p-b;

        // Spatial falloff, not radial
        // projection from the center.
        float distanceSquared =
            dot(delta,delta);

        float kernel =
            exp(
                -distanceSquared /
                (2.0*spreadPx*spreadPx)
            );

        result += emission*kernel;
    }

    return result/float(SAMPLES);
}

void mainImage(
    out vec4 fragColor,
    in vec2 fragCoord
) {
    vec2 p =
        fragCoord-0.5*iResolution.xy;

    float t =
        iTime*ANIMATION_SPEED;

    float r = length(p);

    float d = r-RADIUS_PX;

    float aa = 1.0;

    float inside =
        1.0-smoothstep(-aa,aa,d);

    float outside = 1.0-inside;

    // ------------------------------------
    // SHARED BOUNDARY SAMPLE
    // ------------------------------------

    // For any pixel, find the closest
    // corresponding point on the circle.
    //
    // The glow is driven by the light
    // at that actual boundary location.

    vec2 direction =
        p/max(r,0.0001);

    vec2 boundaryP =
        direction*RADIUS_PX;

    float boundaryLight =
        lightField(boundaryP,t);

    float localThickness =
        rimThicknessPx(boundaryP,t);

    // ------------------------------------
    // 1. INTERIOR GRADIENT
    // ------------------------------------

    vec3 bg = vec3(
        0.002,0.007,0.021
    );

    vec3 fill =
        interiorGradient(p,t);

    vec3 col = mix(
        bg,
        fill,
        inside
    );

    // ------------------------------------
    // 2. IRREGULAR RIM MATERIAL
    // ------------------------------------

    float rimMask =
        smoothstep(
            -localThickness-aa,
            -localThickness,
            d
        )
        *
        (1.0-smoothstep(-aa,0.0,d));

    float rimLight =
        sat(boundaryLight*0.90);

    vec3 rimColor = mix(
        vec3(0.015,0.075,0.19),
        vec3(0.09,0.62,0.98),
        pow(rimLight,0.75)
    );

    rimColor += vec3(0.55,0.90,1.0)
        *pow(rimLight,3.0)*0.60;

    col = mix(
        col,
        rimColor,
        rimMask
    );

   
    // ------------------------------------
    // 3. SPATIAL INWARD GLOW
    // ------------------------------------

    float innerGlow =
        spatialGlow(
            p,
            t,
            INNER_REACH_PX
        );

    innerGlow *= inside;

    col += vec3(0.04,0.36,0.90)
        *innerGlow
        *INNER_STRENGTH
        *9.0;

    // ------------------------------------
    // 4. SPATIAL OUTWARD GLOW
    // ------------------------------------

    float outerGlow =
        spatialGlow(
            p,
            t,
            OUTER_REACH_PX
        );

    outerGlow *= outside;

    col += vec3(0.04,0.40,1.0)
        *outerGlow
        *OUTER_STRENGTH
        *12.0;


    // ------------------------------------
    // TONEMAPPING
    // ------------------------------------

    col = 1.0-exp(-col*1.20);
    col = pow(col,vec3(0.95));

    fragColor = vec4(col,1.0);
}