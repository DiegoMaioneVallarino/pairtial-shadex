void mainImage(out vec4 O, vec2 I)
{
    float l, i;
    vec2 d;
    I = I / iResolution.y - iTime / 2.;
    for (O *= i; i++ < 3.; I += cos(l) / 4.)
        l = length(d = fract(I * 8.) - .5),
        O = max(O, cos(l * (1. + sin(max(atan(d.y, d.x) + 1.57, 0.) / .1) * .05) * vec4(3, 2, 1, 0) * (2. + cos(iTime + (I.x + I.y) * 3.))));
}
