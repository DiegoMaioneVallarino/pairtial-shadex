/**
 * Primitive library. Every shape and shade is:
 *  - a parameter schema (human label, safe range, default) that the editor turns into controls
 *  - a GLSL function whose float arguments follow the schema order exactly
 * The compiler never needs to know what a primitive does, only its schema.
 */
import { ESCENA_PARAMS, ESCENA_HELPERS } from './escena';
import type { ShapeType, ShadeType } from './ir';

export interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  int?: boolean;
  /** range used by "Aleatorio" (defaults to min..max). Keeps random results pretty. */
  safe?: [number, number];
  angle?: boolean;
  /** sub-heading in the inspector */
  group?: string;
  /** enumerated integer parameter: the editor shows a select with these labels (value = index) */
  options?: string[];
}

export interface PrimitiveDef {
  label: string;
  hint: string;
  params: ParamDef[];
}

const p = (key: string, label: string, min: number, max: number, def: number, step = 0.01, extra: Partial<ParamDef> = {}): ParamDef =>
  ({ key, label, min, max, step, default: def, ...extra });

export const SHAPES: Record<ShapeType, PrimitiveDef & { instanced: boolean; maxInstances?: number }> = {
  circle: {
    label: 'Círculo', hint: 'Disco plano 2D: la luz le da volumen', instanced: false,
    params: [p('radius', 'Radio', 0.03, 0.9, 0.32, 0.005, { safe: [0.2, 0.42] })],
  },
  box: {
    label: 'Rectángulo', hint: 'Rectángulo con esquinas redondeadas: tarjetas, botones, paneles', instanced: false,
    params: [
      p('width', 'Ancho', 0.02, 1.6, 0.5, 0.005, { safe: [0.3, 0.7] }),
      p('height', 'Alto', 0.02, 1, 0.32, 0.005, { safe: [0.2, 0.45] }),
      p('corner', 'Esquinas', 0, 0.5, 0.08, 0.005, { safe: [0.03, 0.15] }),
    ],
  },
  polygon: {
    label: 'Polígono', hint: 'Triángulo, rombo, hexágono… con esquinas suaves', instanced: false,
    params: [
      p('sides', 'Lados', 3, 12, 4, 1, { int: true, safe: [3, 8] }),
      p('radius', 'Tamaño', 0.03, 0.9, 0.34, 0.005, { safe: [0.22, 0.42] }),
      p('roundness', 'Redondeo', 0, 0.3, 0.04, 0.005, { safe: [0, 0.1] }),
    ],
  },
  superformula: {
    label: 'Superfórmula', hint: 'Una fórmula, infinitas siluetas: estrellas, flores, gotas, conchas', instanced: false,
    params: [
      p('size', 'Tamaño', 0.05, 0.8, 0.3, 0.005, { safe: [0.2, 0.36] }),
      p('m', 'Simetría', 1, 16, 5, 1, { int: true, safe: [3, 8] }),
      p('n1', 'Redondez', 0.1, 12, 2, 0.05, { safe: [0.6, 4] }),
      p('n2', 'Pétalo', 0.1, 12, 4, 0.05, { safe: [1, 6] }),
      p('n3', 'Contrapétalo', 0.1, 12, 4, 0.05, { safe: [1, 6] }),
    ],
  },
  ribbon: {
    label: 'Cinta', hint: 'Bandas onduladas que se tuercen: seda, luz, aurora', instanced: true,
    params: [
      p('count', 'Cantidad', 1, 8, 3, 1, { int: true, safe: [1, 5] }),
      p('width', 'Grosor', 0.005, 0.5, 0.08, 0.005, { safe: [0.02, 0.22] }),
      p('frequency', 'Ondulación', 0.1, 6, 1.6, 0.05, { safe: [0.6, 3] }),
      p('amplitude', 'Altura de onda', 0, 0.8, 0.18, 0.01, { safe: [0.05, 0.35] }),
      p('spread', 'Separación', 0, 0.5, 0.07, 0.005, { safe: [0.01, 0.15] }),
      p('twist', 'Torsión', 0, 1, 0.6, 0.01),
      p('speed', 'Velocidad', 0, 2, 0.25, 0.01, { safe: [0.05, 0.5] }),
      p('seed', 'Variante', 0, 100, 1, 1, { int: true }),
      p('extent', 'Extensión', 0.05, 3, 3, 0.01, { safe: [3, 3] }),
      p('taper', 'Afinado en las puntas', 0, 1, 0, 0.01, { safe: [0, 0] }),
    ],
  },
  arc: {
    label: 'Arco', hint: 'Anillos y estelas de luz alrededor de un centro', instanced: true,
    params: [
      p('count', 'Cantidad', 1, 8, 3, 1, { int: true, safe: [1, 5] }),
      p('radius', 'Radio', 0.05, 1.5, 0.45, 0.01, { safe: [0.25, 0.8] }),
      p('thickness', 'Grosor', 0.001, 0.2, 0.012, 0.001, { safe: [0.004, 0.04] }),
      p('spacing', 'Separación', 0, 0.4, 0.06, 0.005, { safe: [0.02, 0.15] }),
      p('length', 'Longitud', 0.05, 1, 0.55, 0.01, { safe: [0.25, 0.9] }),
      p('speed', 'Giro', -2, 2, 0.08, 0.01, { safe: [-0.3, 0.3] }),
      p('seed', 'Variante', 0, 100, 3, 1, { int: true }),
    ],
  },
  orb: {
    label: 'Esfera', hint: 'Esferas con volumen: vidrio, perlas, burbujas', instanced: true,
    params: [
      p('count', 'Cantidad', 1, 6, 3, 1, { int: true, safe: [1, 4] }),
      p('radius', 'Tamaño', 0.03, 0.8, 0.24, 0.01, { safe: [0.12, 0.35] }),
      p('spacing', 'Separación', 0, 0.8, 0.3, 0.01, { safe: [0.15, 0.4] }),
      p('falloff', 'Reducción', 0.4, 1.3, 0.82, 0.01, { safe: [0.6, 1] }),
      p('float', 'Flotación', 0, 0.15, 0.02, 0.005, { safe: [0, 0.05] }),
      p('speed', 'Velocidad', 0, 2, 0.4, 0.01, { safe: [0.1, 0.8] }),
    ],
  },
  blob: {
    label: 'Gota', hint: 'Forma orgánica que respira', instanced: false,
    params: [
      p('radius', 'Tamaño', 0.05, 0.9, 0.3, 0.01, { safe: [0.15, 0.45] }),
      p('wobble', 'Deformación', 0, 0.6, 0.18, 0.01, { safe: [0.05, 0.3] }),
      p('lobes', 'Lóbulos', 1, 8, 3, 1, { int: true, safe: [2, 5] }),
      p('speed', 'Velocidad', 0, 2, 0.35, 0.01, { safe: [0.1, 0.7] }),
    ],
  },
  hopf: {
    label: 'Fibración de Hopf', hint: 'Círculos entrelazados de la 3-esfera, proyectados: toros de anillos que giran', instanced: true, maxInstances: 64,
    params: [
      p('count', 'Fibras', 1, 64, 32, 1, { int: true, safe: [18, 40] }),
      p('rings', 'Anillos de latitud', 1, 4, 2, 1, { int: true, safe: [1, 3] }),
      p('latitude', 'Latitud', 0.2, 2.6, 0.95, 0.01, { safe: [0.75, 1.25] }),
      p('spread', 'Separación de latitudes', 0, 1.2, 0.35, 0.01, { safe: [0.2, 0.45] }),
      p('size', 'Tamaño', 0.03, 0.6, 0.13, 0.005, { safe: [0.1, 0.16] }),
      p('thickness', 'Grosor', 0.0005, 0.03, 0.003, 0.0005, { safe: [0.002, 0.0045] }),
      p('tilt', 'Inclinación', -1.6, 1.6, 0.6, 0.01, { safe: [0.3, 1] }),
      p('spin', 'Giro', -2, 2, 0.15, 0.01, { safe: [-0.3, 0.3] }),
      p('flow', 'Flujo de fibras', -2, 2, 0.1, 0.01, { safe: [-0.2, 0.2] }),
      p('depth', 'Profundidad (atenuación)', 0, 1, 0.65, 0.01, { safe: [0.4, 0.8] }),
    ],
  },
  knot: {
    label: 'Nudo / curva 3D', hint: 'Nudos tóricos y Lissajous en 3D con cruces por delante y por detrás', instanced: false,
    params: [
      p('family', 'Familia', 0, 1, 0, 1, { int: true, options: ['Nudo tórico (p, q)', 'Lissajous 3D'] }),
      p('p', 'p', 1, 9, 3, 1, { int: true, safe: [2, 5] }),
      p('q', 'q', 1, 9, 2, 1, { int: true, safe: [2, 5] }),
      p('c', 'c (Lissajous)', 1, 9, 3, 1, { int: true, safe: [1, 5] }),
      p('size', 'Tamaño', 0.05, 0.8, 0.26, 0.005, { safe: [0.2, 0.32] }),
      p('tube', 'Proporción del tubo', 0.1, 0.8, 0.42, 0.01, { safe: [0.3, 0.55] }),
      p('thickness', 'Grosor', 0.001, 0.06, 0.012, 0.0005, { safe: [0.006, 0.02] }),
      p('tilt', 'Inclinación', -1.6, 1.6, 0.5, 0.01, { safe: [0.2, 0.9] }),
      p('spin', 'Giro', -2, 2, 0.2, 0.01, { safe: [-0.35, 0.35] }),
      p('phase', 'Fase (Lissajous)', 0, 6.283, 0.8, 0.01, { angle: true }),
      p('segments', 'Calidad', 24, 200, 110, 2, { int: true, safe: [90, 130] }),
      p('fillets', 'Filetes (hebras secundarias)', 0, 1.5, 0, 0.01, { safe: [0, 0] }),
      p('turns', 'Vueltas de los filetes', 0, 12, 4, 0.5, { safe: [2, 6] }),
      p('colorBy', 'Color según', 0, 2, 0, 1, { int: true, options: ['Recorrido', 'Altura', 'Profundidad'] }),
    ],
  },
  particles: {
    label: 'Partículas', hint: 'Polvo de estrellas y destellos', instanced: false,
    params: [
      p('density', 'Densidad', 4, 120, 40, 1, { int: true, safe: [20, 70] }),
      p('size', 'Tamaño', 0.1, 4, 1, 0.05, { safe: [0.5, 1.5] }),
      p('amount', 'Cantidad', 0, 1, 0.35, 0.01, { safe: [0.15, 0.5] }),
      p('twinkle', 'Destello', 0, 1, 0.6, 0.01),
      p('speed', 'Deriva', 0, 1, 0.05, 0.01, { safe: [0, 0.15] }),
      p('seed', 'Variante', 0, 100, 5, 1, { int: true }),
      p('spikes', 'Destellos de difracción', 0, 2, 0, 0.01, { safe: [0, 0] }),
    ],
  },
  volume: {
    label: 'Volumen 3D', hint: 'Objeto 3D trazado por rayos: caja, dado, toro, octaedro, celosía, giroide o túnel de cajas. Los materiales leen sus normales reales',
    instanced: false,
    params: [
      p('kind', 'Objeto', 0, 6, 0, 1, { int: true, options: ['Caja redondeada', 'Dado', 'Toro', 'Octaedro', 'Celosía', 'Giroide', 'Túnel de cajas'], group: 'Objeto' }),
      p('size', 'Tamaño', 0.05, 0.6, 0.24, 0.005, { safe: [0.18, 0.3], group: 'Objeto' }),
      p('round', 'Redondeo / tubo / giro por marco', 0, 1, 0.25, 0.01, { safe: [0.15, 0.45], group: 'Objeto' }),
      p('thick', 'Grosor (celosía, giroide, túnel)', 0.01, 0.4, 0.1, 0.005, { safe: [0.06, 0.16], group: 'Objeto' }),
      p('cells', 'Celdas', 1, 8, 3, 1, { int: true, safe: [2, 4], group: 'Objeto' }),
      p('yaw', 'Giro horizontal', 0, 6.283, 0.6, 0.01, { angle: true, group: 'Cámara' }),
      p('pitch', 'Inclinación', -1.5, 1.5, 0.45, 0.01, { safe: [0.25, 0.6], group: 'Cámara' }),
      p('spin', 'Giro continuo', -2, 2, 0.25, 0.01, { safe: [0.1, 0.4], group: 'Cámara' }),
      p('tumble', 'Volteo', 0, 1, 0.15, 0.01, { safe: [0, 0.3], group: 'Cámara' }),
      p('fov', 'Perspectiva (focal)', 0.6, 5, 2, 0.01, { safe: [1.6, 2.6], group: 'Cámara' }),
      p('speed', 'Avance (túnel)', 0, 3, 0.6, 0.01, { safe: [0.3, 1], group: 'Cámara' }),
      p('glow', 'Glow volumétrico', 0, 3, 0, 0.01, { safe: [0, 0.6], group: 'Trazado' }),
      p('steps', 'Calidad (pasos)', 24, 120, 64, 1, { int: true, safe: [56, 72], group: 'Trazado' }),
    ],
  },
  escena: {
    label: 'Escena programable', hint: 'Una escena entera trazada por el shader, armada con módulos (cámara, trazado, superficie, luz, atmósfera) y con un programa de operadores del motor como geometría: túneles, fractales, espirales, bandas sobre curvas… Úsala con el material Color propio',
    instanced: false,
    params: ESCENA_PARAMS,
  },
  forma: {
    label: 'Forma procedural', hint: 'Un programa de operadores del motor (primitivas, torsiones, pliegues, repeticiones, ruidos y combinaciones) trazado en 3D, cortado en 2D o como halo. La varita inventa programas nuevos',
    instanced: false,
    params: [
      p('reading', 'Lectura', 0, 2, 0, 1, { int: true, options: ['Sólido 3D', 'Corte 2D', 'Halo'], group: 'Forma' }),
      p('size', 'Tamaño', 0.08, 0.6, 0.26, 0.005, { safe: [0.2, 0.32], group: 'Forma' }),
      p('tint', 'Color por', 0, 3, 0, 1, { int: true, options: ['Luz', 'Distancia al centro', 'Bandas', 'Profundidad'], group: 'Forma' }),
      p('bands', 'Bandas', 1, 20, 6, 0.1, { safe: [3, 9], group: 'Forma' }),
      p('yaw', 'Giro horizontal', 0, 6.283, 0.6, 0.01, { angle: true, group: 'Cámara' }),
      p('pitch', 'Inclinación', -1.5, 1.5, 0.35, 0.01, { safe: [0.15, 0.55], group: 'Cámara' }),
      p('spin', 'Giro continuo', -2, 2, 0.15, 0.01, { safe: [0, 0.3], group: 'Cámara' }),
      p('tumble', 'Volteo', 0, 1, 0.1, 0.01, { safe: [0, 0.25], group: 'Cámara' }),
      p('fov', 'Perspectiva (focal)', 0.6, 5, 2.2, 0.01, { safe: [1.6, 2.8], group: 'Cámara' }),
      p('slice', 'Altura del corte', -1, 1, 0, 0.01, { group: 'Corte' }),
      p('drift', 'Deriva del corte', 0, 1, 0.3, 0.01, { safe: [0.1, 0.5], group: 'Corte' }),
      p('relief', 'Relieve del corte', 0, 2, 0.8, 0.01, { group: 'Corte' }),
      p('glow', 'Glow volumétrico', 0, 3, 0, 0.01, { safe: [0, 0.6], group: 'Trazado' }),
      p('steps', 'Calidad (pasos)', 24, 140, 80, 1, { int: true, safe: [64, 96], group: 'Trazado' }),
    ],
  },
  accum: {
    label: 'Viaje fractal', hint: 'Paradigma de luz acumulada: elige cámara, cómo se dobla el espacio, qué geometría se atraviesa y cómo la lee el rayo. Úsalo con el material Emisión',
    instanced: false,
    params: [
      p('repeat', 'Disposición', 0, 1, 0, 1, { int: true, options: ['Repetida (viaje infinito)', 'Objeto único (en órbita)'], group: 'Viaje' }),
      p('path', 'Recorrido de cámara', 0, 3, 0, 1, { int: true, options: ['Recta', 'Pasillo serpenteante', 'Recorrido por puntos (spline)', 'Sobrevuelo (mirando abajo)'], group: 'Viaje' }),
      p('steps', 'Pasos (calidad y coste)', 16, 120, 60, 1, { int: true, safe: [48, 70], group: 'Viaje' }),
      p('speed', 'Velocidad de viaje', 0, 3, 1, 0.01, { safe: [0.5, 1.2], group: 'Viaje' }),
      p('scale', 'Escala de celda', 0.2, 3, 1, 0.01, { safe: [0.8, 1.3], group: 'Viaje' }),
      p('camX', 'Cámara horizontal', -0.8, 0.8, 0, 0.01, { safe: [-0.4, 0.4], group: 'Viaje' }),
      p('camY', 'Cámara vertical', -0.8, 0.8, 0, 0.01, { safe: [-0.3, 0.3], group: 'Viaje' }),
      p('fisheye', 'Ojo de pez', 0, 1, 0, 0.01, { safe: [0, 1], group: 'Viaje' }),
      p('spin', 'Giro de cámara / del objeto', -2, 2, 0, 0.005, { safe: [0.1, 0.4], group: 'Viaje' }),
      p('blur', 'Desenfoque del rayo', 0, 1, 0, 0.01, { safe: [0, 0.4], group: 'Viaje' }),
      p('twist', 'Torsión con la profundidad', -3, 3, 1, 0.01, { safe: [0.7, 1.3], group: 'Espacio' }),
      p('glitch', 'Matriz rota (el “accidente”)', 0, 1, 1, 0.01, { safe: [0.7, 1], group: 'Espacio' }),
      p('wave', 'Oleaje del espacio', 0, 2, 0, 0.01, { safe: [0, 0.6], group: 'Espacio' }),
      p('facet', 'Rugosidad facetada', 0, 1, 0, 0.01, { safe: [0, 0.5], group: 'Espacio' }),
      p('fold', 'Plegado fractal (kaliset)', 0, 5, 0, 1, { int: true, safe: [0, 2], group: 'Espacio' }),
      p('form', 'Forma del plegado', 0.3, 0.8, 0.53, 0.005, { safe: [0.5, 0.56], group: 'Espacio' }),
      p('geoA', 'Geometría', 0, 13, 0, 1, { int: true, options: ['Tubos y planos (Happy Accident)', 'Celosía doble (Shane)', 'Giroide', 'Cajas', 'Toros', 'Octaedros', 'Dados', 'Marcos', 'Prismas de superfórmula', 'Oleaje', 'Menger multicapa (madera, metal, oro)', 'Pasillo facetado', 'Cajas con desorden', 'Bloques subdivididos'], group: 'Geometría' }),
      p('geoB', 'Segunda geometría', 0, 14, 0, 1, { int: true, options: ['Ninguna', 'Tubos y planos (Happy Accident)', 'Celosía doble (Shane)', 'Giroide', 'Cajas', 'Toros', 'Octaedros', 'Dados', 'Marcos', 'Prismas de superfórmula', 'Oleaje', 'Menger multicapa (madera, metal, oro)', 'Pasillo facetado', 'Cajas con desorden', 'Bloques subdivididos'], group: 'Geometría' }),
      p('morph', 'Transformación A → B', 0, 1, 0.5, 0.01, { safe: [0.3, 0.7], group: 'Geometría' }),
      p('union', 'Fusión A + B', 0, 1, 0, 0.01, { safe: [0, 0.6], group: 'Geometría' }),
      p('size', 'Tamaño del objeto', 0.05, 0.45, 0.24, 0.005, { safe: [0.18, 0.3], group: 'Geometría' }),
      p('radius', 'Grosor (tubos, barras, láminas)', 0.02, 0.45, 0.175, 0.005, { safe: [0.12, 0.24], group: 'Geometría' }),
      p('planes', 'Planos entre tubos', 0, 1, 1, 0.01, { safe: [0.6, 1], group: 'Geometría' }),
      p('disorder', 'Desorden / huecos', 0, 1, 0.5, 0.01, { safe: [0.3, 0.7], group: 'Geometría' }),
      p('sfM', 'Puntas de la superfórmula', 0, 12, 5, 0.5, { safe: [3, 7], group: 'Geometría' }),
      p('sfN', 'Curvatura de la superfórmula', 0.2, 8, 1.5, 0.05, { safe: [0.8, 3], group: 'Geometría' }),
      p('reading', 'Lectura del rayo', 0, 3, 0, 1, { int: true, options: ['Espejo acumulado (Happy Accident)', 'Membranas de luz (Shane)', 'Nido de estrellas (kaliset)', 'Superficie sólida'], group: 'Lectura' }),
      p('normals', 'Normales del espejo', 0, 1, 0, 1, { int: true, options: ['Rápidas', 'Precisas (más coste)'], group: 'Lectura' }),
      p('mirrorGain', 'Exposición del espejo (×2ⁿ)', -4, 8, 0, 0.1, { safe: [0, 0], group: 'Lectura' }),
      p('memMode', 'Membranas', 0, 1, 0, 1, { int: true, options: ['Con luz puntual (Lattice)', 'Acumulación suave (Cube Field)'], group: 'Lectura' }),
      p('thick', 'Grosor de membrana', 0.003, 0.06, 0.0125, 0.0005, { safe: [0.01, 0.018], group: 'Lectura' }),
      p('iter', 'Iteraciones de estrellas', 4, 16, 13, 1, { int: true, safe: [11, 14], group: 'Lectura' }),
      p('fade', 'Desvanecido de estrellas', 0.5, 0.9, 0.73, 0.005, { safe: [0.7, 0.76], group: 'Lectura' }),
      p('tighten', 'Estrellas ceñidas a la geometría', 0, 1, 0, 0.01, { safe: [0, 0.6], group: 'Lectura' }),
      p('light', 'Luz de la superficie', 0, 1, 0, 1, { int: true, options: ['Puntual junto a la cámara', 'Sol con cielo'], group: 'Superficie' }),
      p('ao', 'Oclusión ambiental', 0, 1, 0.6, 0.01, { safe: [0.4, 0.9], group: 'Superficie' }),
      p('shadow', 'Sombras suaves', 0, 1, 0, 0.01, { safe: [0, 0.8], group: 'Superficie' }),
      p('sss', 'Translucidez (subsuperficie)', 0, 1, 0, 0.01, { safe: [0, 0.8], group: 'Superficie' }),
      p('reflect', 'Reflejo (un rebote)', 0, 1, 0, 0.01, { safe: [0, 0.6], group: 'Superficie' }),
      p('edges', 'Líneas de curvatura', 0, 1, 0, 0.01, { safe: [0, 0.8], group: 'Superficie' }),
      p('shafts', 'Rayos de luz', 0, 2, 0, 0.01, { safe: [0, 1], group: 'Extras' }),
      p('bubbles', 'Burbujas', 0, 1, 0, 0.01, { safe: [0, 0.8], group: 'Extras' }),
    ],
  },
  weave: {
    label: 'Tejido 2D', hint: 'Paradigma 2D: un motivo (anillos, Voronoi con telaraña, hebras de flujo, subdivisión) en un espacio que se itera, se arrastra y se desplaza. Con relieve y contornos funciona con cualquier material',
    instanced: false,
    params: [
      p('motif', 'Motivo', 0, 3, 0, 1, { int: true, options: ['Anillos espectrales', 'Celdas Voronoi con telaraña', 'Hebras de flujo', 'Subdivisión aleatoria'], group: 'Motivo' }),
      p('scale', 'Escala', 1, 40, 8, 0.1, { safe: [5, 12], group: 'Motivo' }),
      p('width', 'Grosor de línea', 0.005, 0.3, 0.06, 0.001, { safe: [0.03, 0.1], group: 'Motivo' }),
      p('web', 'Telaraña (Voronoi)', 0, 0.3, 0.07, 0.005, { safe: [0.05, 0.1], group: 'Motivo' }),
      p('strands', 'Largo de hebras', 2, 8, 5, 1, { int: true, safe: [4, 6], group: 'Motivo' }),
      p('margin', 'Margen de subdivisión', 0.1, 0.45, 0.35, 0.005, { safe: [0.25, 0.4], group: 'Motivo' }),
      p('anim', 'Animación del motivo', 0, 2, 1, 0.01, { safe: [0.5, 1.2], group: 'Motivo' }),
      p('seed', 'Variante', 0, 100, 3, 1, { int: true, group: 'Motivo' }),
      p('iterate', 'Iteraciones del espacio', 1, 4, 1, 1, { int: true, safe: [1, 3], group: 'Espacio' }),
      p('drift', 'Deriva entre iteraciones', 0, 1, 0.25, 0.01, { safe: [0.15, 0.35], group: 'Espacio' }),
      p('flow', 'Arrastre por flujo', 0, 1, 0, 0.01, { safe: [0, 0.4], group: 'Espacio' }),
      p('scroll', 'Desplazamiento', 0, 2, 0.3, 0.01, { safe: [0.1, 0.6], group: 'Espacio' }),
      p('coverage', 'Cobertura', 0, 1, 0, 1, { int: true, options: ['Campo completo', 'Solo líneas y figuras'], group: 'Relieve' }),
      p('relief', 'Relieve', 0, 4, 1, 0.01, { safe: [0.5, 1.5], group: 'Relieve' }),
      p('ink', 'Contornos de tinta', 0, 1, 0, 0.01, { safe: [0, 0.6], group: 'Relieve' }),
    ],
  },
  field: {
    label: 'Campo procedural', hint: 'Ruido fractal con distorsión: nebulosas, humo, mármol, horizontes. El umbral recorta una isolínea',
    instanced: false,
    params: [
      p('scale', 'Escala', 0.3, 12, 2.5, 0.05, { safe: [1.5, 4], group: 'Ruido' }),
      p('octaves', 'Octavas (detalle)', 1, 8, 5, 1, { int: true, safe: [4, 6], group: 'Ruido' }),
      p('gain', 'Rugosidad', 0.3, 0.75, 0.5, 0.01, { safe: [0.45, 0.55], group: 'Ruido' }),
      p('warp', 'Distorsión', 0, 2, 0.6, 0.01, { safe: [0.3, 1], group: 'Distorsión' }),
      p('stages', 'Etapas de distorsión', 0, 2, 1, 1, { int: true, options: ['Ninguna', 'Una', 'Dos (anidada)'], group: 'Distorsión' }),
      p('speed', 'Deriva', 0, 1, 0.05, 0.005, { safe: [0.02, 0.12], group: 'Distorsión' }),
      p('level', 'Umbral (isolínea)', -1, 1.5, -1, 0.01, { safe: [-1, -1], group: 'Forma' }),
      p('contrast', 'Contraste', 0.2, 4, 1.2, 0.01, { safe: [0.8, 1.8], group: 'Forma' }),
      p('relief', 'Relieve', 0, 4, 1, 0.01, { safe: [0.5, 1.6], group: 'Forma' }),
      p('bias', 'Gradiente direccional', -3, 3, 0, 0.01, { safe: [-0.5, 0.5], group: 'Forma' }),
      p('biasAngle', 'Dirección del gradiente', 0, 6.283, 1.571, 0.01, { angle: true, group: 'Forma' }),
      p('seed', 'Variante', 0, 100, 7, 1, { int: true, group: 'Forma' }),
      p('biasShape', 'Forma del gradiente', 0, 1, 0, 1, { int: true, options: ['Lineal (horizonte)', 'Radial (anillo)'], group: 'Forma' }),
    ],
  },
};

const flow = p('flow', 'Flujo de color', 0, 1, 0.08, 0.01, { safe: [0, 0.2] });

export const SHADES: Record<ShadeType, PrimitiveDef> = {
  propio: {
    label: 'Color propio', hint: 'La capa pinta su propio color (las Escenas programables calculan su luz, su entorno y su atmósfera): aquí solo se ajusta la exposición',
    params: [
      p('exposure', 'Exposición', 0, 4, 1, 0.01, { safe: [0.8, 1.3] }),
      p('opacity', 'Opacidad', 0, 1, 1, 0.01, { safe: [1, 1] }),
    ],
  },
  lit: {
    label: 'Luz espacial', hint: 'La forma lee las luces de la escena: el borde se enciende donde llega la luz y su resplandor se esparce dentro y fuera como en una superficie real',
    params: [
      { ...flow, group: 'Superficie' },
      p('opacity', 'Opacidad del cuerpo', 0, 1, 1, 0.01, { safe: [0.7, 1], group: 'Superficie' }),
      p('surface', 'Reflectancia superficial', 0, 3, 0.9, 0.01, { safe: [0.5, 1.4], group: 'Superficie' }),
      p('ambient', 'Luz ambiente', 0, 1, 0.2, 0.01, { safe: [0.1, 0.35], group: 'Superficie' }),
      p('lightTint', 'Color de las luces en la superficie', 0, 2, 0.35, 0.01, { safe: [0.2, 0.8], group: 'Superficie' }),
      p('bevel', 'Tamaño del bisel', 0, 0.3, 0.06, 0.002, { safe: [0.02, 0.12], group: 'Bisel y relieve' }),
      p('depth', 'Profundidad', 0, 4, 1.2, 0.01, { safe: [0.6, 2], group: 'Bisel y relieve' }),
      p('volume', 'Volumen esférico', 0, 1, 0.3, 0.01, { safe: [0, 0.8], group: 'Bisel y relieve' }),
      p('texture', 'Textura', 0, 2, 0, 0.01, { safe: [0, 0.5], group: 'Bisel y relieve' }),
      p('texScale', 'Escala de textura', 1, 80, 18, 0.5, { safe: [8, 40], group: 'Bisel y relieve' }),
      p('specular', 'Brillo especular', 0, 3, 0.9, 0.01, { safe: [0.4, 1.4], group: 'Bisel y relieve' }),
      p('gloss', 'Pulido', 2, 128, 28, 1, { safe: [12, 60], group: 'Bisel y relieve' }),
      p('edge', 'Reflectancia de borde', 0, 3, 1, 0.01, { safe: [0.6, 1.6], group: 'Borde' }),
      p('edgeWidth', 'Grosor de borde', 0.001, 0.1, 0.012, 0.001, { safe: [0.005, 0.025], group: 'Borde' }),
      p('rimVar', 'Grosor irregular', 0, 1, 0.4, 0.01, { safe: [0.2, 0.8], group: 'Borde' }),
      p('rimHot', 'Núcleo blanco del borde', 0, 2, 0.6, 0.01, { safe: [0.3, 1], group: 'Borde' }),
      p('bands', 'Ciclos en el borde', 0, 16, 0, 1, { int: true, safe: [0, 0], group: 'Borde' }),
      p('glowSamples', 'Calidad del resplandor (0 = rápido)', 0, 96, 40, 8, { int: true, safe: [32, 48], group: 'Resplandor espacial' }),
      p('glowInner', 'Resplandor interior', 0, 4, 1, 0.01, { safe: [0.6, 1.6], group: 'Resplandor espacial' }),
      p('inner', 'Alcance interior', 0.005, 0.6, 0.12, 0.005, { safe: [0.08, 0.2], group: 'Resplandor espacial' }),
      p('glowOuter', 'Resplandor exterior', 0, 4, 1.2, 0.01, { safe: [0.8, 2], group: 'Resplandor espacial' }),
      p('outer', 'Alcance exterior', 0.005, 0.8, 0.16, 0.005, { safe: [0.1, 0.25], group: 'Resplandor espacial' }),
      p('emission', 'Emisión (modo rápido)', 0, 3, 0.85, 0.01, { safe: [0.5, 1.3], group: 'Resplandor espacial' }),
      p('bounce', 'Rebote al fondo (modo rápido)', 0, 2, 0.5, 0.01, { safe: [0.2, 0.9], group: 'Resplandor espacial' }),
      p('shadow', 'Sombra proyectada', 0, 1, 0.35, 0.01, { safe: [0.15, 0.6], group: 'Sombra' }),
      p('shadowDist', 'Distancia de sombra', 0, 0.3, 0.05, 0.002, { safe: [0.02, 0.1], group: 'Sombra' }),
    ],
  },
  glow: {
    label: 'Luz', hint: 'Emite luz: núcleo brillante y halo suave',
    params: [
      flow,
      p('intensity', 'Intensidad', 0, 4, 1.2, 0.01, { safe: [0.7, 2] }),
      p('core', 'Núcleo', 0, 3, 1, 0.01, { safe: [0.4, 1.6] }),
      p('fill', 'Relleno', 0, 1, 0.3, 0.01, { safe: [0.05, 0.5] }),
      p('halo', 'Halo', 0, 2, 0.5, 0.01, { safe: [0.2, 0.9] }),
      p('edge', 'Borde', 0, 2, 0.6, 0.01, { safe: [0.2, 1.2] }),
      p('falloff', 'Caída del halo', 0, 2, 0, 1, { int: true, options: ['Exponencial (suave)', '1/x (larga, tipo neón)', '1/x² (física)'] }),
    ],
  },
  silk: {
    label: 'Seda', hint: 'Superficie satinada con sombra y brillo',
    params: [
      flow,
      p('light', 'Dirección de luz', 0, 6.283, 0.9, 0.01, { angle: true }),
      p('sheen', 'Brillo', 0, 3, 1, 0.01, { safe: [0.4, 1.6] }),
      p('gloss', 'Pulido', 2, 96, 18, 1, { safe: [8, 40] }),
      p('shadow', 'Sombra', 0, 1, 0.55, 0.01, { safe: [0.3, 0.8] }),
      p('rim', 'Borde', 0, 2, 0.5, 0.01, { safe: [0.2, 1] }),
      p('opacity', 'Opacidad', 0, 1, 1, 0.01, { safe: [0.7, 1] }),
    ],
  },
  glass: {
    label: 'Vidrio', hint: 'Refracta el fondo, refleja el entorno, brillo especular',
    params: [
      flow,
      p('transparency', 'Transparencia', 0, 1, 0.75, 0.01, { safe: [0.5, 0.95] }),
      p('refraction', 'Refracción', 0, 0.4, 0.1, 0.005, { safe: [0.04, 0.2] }),
      p('fresnel', 'Reflejo de borde', 0, 3, 1.2, 0.01, { safe: [0.7, 1.8] }),
      p('highlight', 'Brillo especular', 0, 3, 1, 0.01, { safe: [0.5, 1.5] }),
      p('iridescence', 'Iridiscencia', 0, 1, 0.15, 0.01, { safe: [0, 0.6] }),
      p('tint', 'Tinte', 0, 1, 0.3, 0.01, { safe: [0.1, 0.6] }),
      p('dispersion', 'Dispersión (arcoíris en el borde)', 0, 1, 0, 0.01, { safe: [0, 0.5] }),
    ],
  },
  emit: {
    label: 'Emisión', hint: 'Luz acumulada: pensado para Viaje fractal (reflejo de espejo, brillo especular, compresión tanh). En otras formas emite su color',
    params: [
      flow,
      p('intensity', 'Exposición', 0, 4, 1, 0.01, { safe: [0.8, 1.4] }),
      p('base', 'Color de paleta', 0, 2, 0.2, 0.01, { safe: [0.1, 0.4] }),
      p('mirror', 'Reflejo de espejo', 0, 1.5, 0.9, 0.01, { safe: [0.6, 1] }),
      p('spec', 'Brillo especular', 0, 3, 1.2, 0.01, { safe: [0.8, 1.6] }),
      p('grade', 'Gradación', 0, 1, 0, 0.01, { safe: [0, 0.7], group: 'Gradación' }),
      p('gradeMode', 'Tipo de gradación', 0, 1, 0, 1, { int: true, options: ['Borde de fuego', 'Por dirección (Lattice)'], group: 'Gradación' }),
      p('gradeAngle', 'Dirección', 0, 6.283, 1.57, 0.01, { angle: true, group: 'Gradación' }),
      p('opacity', 'Opacidad', 0, 1, 1, 0.01, { safe: [1, 1] }),
    ],
  },
  holo: {
    label: 'Holofoil', hint: 'Lámina holográfica: película fina que cambia con el ángulo, bandas de difracción y purpurina',
    params: [
      flow,
      p('base', 'Color base', 0, 1, 0.35, 0.01, { safe: [0.2, 0.5], group: 'Lámina' }),
      p('film', 'Película (holo)', 0, 1, 0.75, 0.01, { safe: [0.5, 0.9], group: 'Lámina' }),
      p('thickness', 'Grosor de película', 0.2, 4, 1.4, 0.01, { safe: [0.9, 2], group: 'Lámina' }),
      p('bands', 'Bandas de difracción', 0, 1, 0.4, 0.01, { safe: [0.2, 0.6], group: 'Difracción' }),
      p('bandFreq', 'Densidad de bandas', 1, 40, 9, 0.1, { safe: [5, 14], group: 'Difracción' }),
      p('bandAngle', 'Dirección de bandas', 0, 6.283, 0.8, 0.01, { angle: true, group: 'Difracción' }),
      p('sparkle', 'Purpurina', 0, 1, 0.5, 0.01, { safe: [0.25, 0.7], group: 'Purpurina' }),
      p('sparkleSize', 'Tamaño de purpurina', 0.002, 0.03, 0.006, 0.0005, { safe: [0.004, 0.01], group: 'Purpurina' }),
      p('gloss', 'Brillo especular', 0, 2, 1, 0.01, { safe: [0.6, 1.4], group: 'Purpurina' }),
      p('opacity', 'Opacidad', 0, 1, 1, 0.01, { safe: [1, 1] }),
    ],
  },
  solid: {
    label: 'Sólido', hint: 'Relleno plano con volumen sutil',
    params: [
      flow,
      p('shading', 'Volumen', 0, 1, 0.35, 0.01),
      p('sheen', 'Brillo', 0, 2, 0.3, 0.01, { safe: [0, 0.8] }),
      p('opacity', 'Opacidad', 0, 1, 1, 0.01, { safe: [0.6, 1] }),
    ],
  },
};

export const defaults = (defs: ParamDef[]) => Object.fromEntries(defs.map(d => [d.key, d.default]));

/* ------------------------------------------------------------------------------------------ */
/* GLSL                                                                                         */
/* Shape fns:  Hit shapeX(vec2 p, float i, float t, float px, <schema params...>)              */
/* Shade fns:  vec4 shadeX(Hit h, vec2 wp, vec3 pa, vec3 pb, vec3 pc, float t, <schema...>)    */
/*             returns premultiplied linear colour + alpha                                      */
/* ------------------------------------------------------------------------------------------ */

export const GLSL_COMMON = /* glsl */ `
#define PI 3.14159265359
#define TAU 6.28318530718
struct Hit { float cov; float dc; float w; float v; float t; vec3 n; float m; float sd; vec2 g; };
// sd: signed distance to the outline (<0 inside) · g: unit direction away from the outline


float sx_hash(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 sx_hash2(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float sx_noise(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(sx_hash(i),sx_hash(i+vec2(1,0)),u.x),mix(sx_hash(i+vec2(0,1)),sx_hash(i+vec2(1,1)),u.x),u.y); }
vec2 sx_warp(vec2 p,float amt,float sc,float sp,float t){
  if(amt<=0.) return p;
  vec2 q=p*sc;
  vec2 o=vec2(sx_noise(q+vec2(0.,t*sp))+.5*sx_noise(q*2.03+vec2(3.1,-t*sp*1.3)),
              sx_noise(q+vec2(5.2,1.3)-t*sp*.8)+.5*sx_noise(q*1.97+vec2(-1.7,t*sp)))/1.5-.5;
  return p+amt*o*2.;
}
mat2 sx_rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// Distort filters, in layer space: swirl (twist), bend, wave, inflate/pinch
vec2 sx_deform(vec2 p,float t,float tw,float twr,float bend,float wv,float wf,float ws,float pinch,float polar,float pk,float lens){
  if(lens!=0.){ float r2=max(dot(p,p),1e-5); p*=1.-sign(lens)*lens*lens/r2; }   // gravitational lens: Einstein radius = |lens|
  // polar: (angle, radius) → horizontal bands become rings. Mirrored about the layer's x axis so there is no seam.
  if(polar>0.){ float a=abs(atan(p.y,p.x)); vec2 q=vec2(a/PI*.9*max(pk,.01),length(p)-.3); p=mix(p,q,clamp(polar,0.,1.)); }
  if(tw!=0.){ float r=length(p); float k=max(0.,1.-r/max(twr,.01)); p=sx_rot(-tw*k*k)*p; }
  if(bend!=0.) p.y-=bend*p.x*p.x;
  if(wv!=0.) p.y+=wv*sin(p.x*wf+t*ws);
  if(pinch!=0.){ float r=length(p); p*=pow(max(r,1e-4)/.4,clamp(pinch,-.9,.9)); }
  return p;
}
// Easing (0 linear · 1 smooth · 2 apple: quint in-out · 3 spring: overshoot · 4 bounce · 5 out-quart · 6 out-expo)
float sx_ease(float x,float m){
  if(m<.5) return x;
  if(m<1.5) return x*x*(3.-2.*x);
  if(m<2.5) return x<.5?16.*x*x*x*x*x:1.-pow(-2.*x+2.,5.)*.5;
  if(m<3.5) return 1.-exp(-6.*x)*cos(9.*x)*(1.-x);
  if(m>5.5) return x>=1.?1.:1.-pow(2.,-10.*x);
  if(m>4.5){ float y=1.-x; return 1.-y*y*y*y; }
  float n=7.5625,d=2.75;
  if(x<1./d) return n*x*x;
  if(x<2./d){ x-=1.5/d; return n*x*x+.75; }
  if(x<2.5/d){ x-=2.25/d; return n*x*x+.9375; }
  x-=2.625/d; return n*x*x+.984375;
}
// Ping-pong 0→1→0 (period 2) with easing on each stretch and a rest at both ends.
// loop: 0→1 then restart (period 1), resting at the end — pulses, rings that expand and vanish
float sx_anim(float ph,float hold,float m,float lp){
  if(lp>.5){ float x=clamp(fract(ph)/max(1.-hold,1e-3),0.,1.); return sx_ease(x,m); }
  float c=fract(ph*.5)*2.;
  bool up=c<1.;
  float x=up?c:c-1.;
  x=clamp((x-hold*.5)/max(1.-hold,1e-3),0.,1.);
  float e=sx_ease(x,m);
  return up?e:1.-e;
}
// Smooth union of two outlines (liquid merge). k=0 → plain union.
Hit sx_smin(Hit a,Hit b,float k,float px){
  if(k<=1e-5){ if(a.sd<=b.sd) return a; return b; }
  float hh=clamp(.5+.5*(b.sd-a.sd)/k,0.,1.);
  Hit r;
  r.sd=mix(b.sd,a.sd,hh)-k*hh*(1.-hh);
  r.g=normalize(mix(b.g,a.g,hh)+1e-6);
  r.n=normalize(mix(b.n,a.n,hh)+vec3(0.,0.,1e-4));
  r.t=mix(b.t,a.t,hh); r.w=mix(b.w,a.w,hh); r.v=mix(b.v,a.v,hh); r.m=max(mix(b.m,a.m,hh),max(a.m,b.m)*step(r.sd,0.));
  r.dc=max(r.sd+r.w,0.);
  r.cov=1.-smoothstep(-px,px,r.sd);
  return r;
}
// Morph: blend two outlines of the same point
Hit sx_morph(Hit a,Hit b,float k,float px){
  k=clamp(k,0.,1.);
  if(k<=0.) return a;
  Hit r;
  r.sd=mix(a.sd,b.sd,k);
  r.g=normalize(mix(a.g,b.g,k)+1e-6);
  r.n=normalize(mix(a.n,b.n,k)+vec3(0.,0.,1e-4));
  r.t=mix(a.t,b.t,k); r.w=mix(a.w,b.w,k); r.v=mix(a.v,b.v,k); r.m=mix(a.m,b.m,k);
  r.dc=mix(a.dc,b.dc,k);
  r.cov=1.-smoothstep(-px,px,r.sd);
  return r;
}
// Express a hit from another layer (scale S2, rotation R2) in this layer's units (S, R)
Hit sx_rebase(Hit o,float S2,float R2,float S,float R){
  float k=S2/max(S,1e-4);
  o.sd*=k; o.dc*=k; o.w*=k;
  mat2 m=sx_rot(R2-R);
  o.g=m*o.g; o.n.xy=m*o.n.xy;
  return o;
}
// Boolean ops between outlines. op: 0 union · 1 subtract (a minus b) · 2 intersect. k = smoothness.
Hit sx_smax(Hit a,Hit b,float k,float px){
  a.sd=-a.sd; b.sd=-b.sd; a.g=-a.g; b.g=-b.g;
  Hit r=sx_smin(a,b,k,px);
  r.sd=-r.sd; r.g=-r.g; r.dc=max(r.sd+r.w,0.); r.cov=1.-smoothstep(-px,px,r.sd);
  return r;
}
Hit sx_bool(Hit a,Hit b,float k,float px,float op){
  if(op<.5) return sx_smin(a,b,k,px);
  if(op<1.5){ b.sd=-b.sd; b.g=-b.g; b.n.xy=-b.n.xy; }
  return sx_smax(a,b,k,px);
}
// Domain repetition. Returns the folded point; o/r = where this copy sits in the layer (for lights).
// mode: 0 none · 1 polar · 2 grid · 3 hex
vec2 sx_repeat(vec2 p,float mode,float cnt,float rad,float sx,float sy,float lim,out vec2 o,out float r){
  o=vec2(0.); r=0.;
  if(mode<.5) return p;
  if(mode<1.5){
    float n=max(1.,floor(cnt+.5)); float sec=TAU/n;
    float a=atan(p.y,p.x); float k=floor((a+sec*.5)/sec);
    r=k*sec; vec2 q=sx_rot(-r)*p; q.x-=rad;
    o=sx_rot(r)*vec2(rad,0.);
    return q;
  }
  if(mode<2.5){
    vec2 s=max(vec2(sx,sy),vec2(1e-3)); vec2 c=floor(p/s+.5);
    if(lim>.5) c=clamp(c,-vec2(lim),vec2(lim));
    o=c*s; return p-o;
  }
  // hex: two staggered grids, keep the nearest centre
  vec2 s=vec2(1.,1.7320508)*max(sx,1e-3);
  vec2 c1=floor(p/s+.5), c2=floor((p-s*.5)/s+.5);
  if(lim>.5){ c1=clamp(c1,-vec2(lim),vec2(lim)); c2=clamp(c2,-vec2(lim),vec2(lim)); }
  vec2 o1=c1*s, o2=c2*s+s*.5;
  o=dot(p-o1,p-o1)<dot(p-o2,p-o2)?o1:o2;
  return p-o;
}
vec3 sx_hue(vec3 c,float a){
  if(a==0.) return c;
  const vec3 k=vec3(.57735);
  float ca=cos(a);
  return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca);
}
vec3 sx_film(float x){ return .5+.5*cos(TAU*(vec3(0.,.33,.67)+x)); }
mat3 sx_rot3(float tilt,float yaw){
  float cx=cos(tilt),sx=sin(tilt),cy=cos(yaw),sy=sin(yaw);
  return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);
}

vec3 sx_lin(vec3 c){ return pow(c,vec3(2.2)); }
float sx_pp(float t){ return 1.-abs(fract(t*.5)*2.-1.); } // ping-pong 0..1..0
// palette mode, set by each layer before it shades: 0 ramp a→b→c · 1 cosine (IQ) built from the 3 colours
float sx_PM=0., sx_PF=1., sx_PS=.33;
// influences: what the previous layer left (premultiplied colour, last normal and palette coordinate), the scene
// composited so far, and this layer's palette offset / per-parameter modulation
vec4 sx_IN=vec4(0.); vec3 sx_INN=vec3(0.,0.,1.); float sx_INT=0.; vec3 sx_COL=vec3(0.);
vec3 sx_HN=vec3(0.,0.,1.); float sx_HT=0.; float sx_TOFF=0., sx_IV0=0., sx_IV1=0.;
// response curves for influences: 0 linear · 1 smooth · 2 threshold · 3 pulse · 4 inverted · 5 waves · 6 steps
float sx_curve(float v,float m){
  if(m<.5) return v;
  float c=clamp(v,0.,1.);
  if(m<1.5) return c*c*(3.-2.*c);
  if(m<2.5) return smoothstep(.42,.58,c);
  if(m<3.5) return sin(c*PI);
  if(m<4.5) return 1.-c;
  if(m<5.5) return .5+.5*sin(v*TAU*3.);
  return floor(min(c,.999)*4.)/3.;
}
vec3 sx_pal(vec3 a,vec3 b,vec3 c,float t){
  t+=sx_TOFF;
  if(sx_PM>.5){
    vec3 w=.5+.5*cos(TAU*(sx_PF*t+vec3(0.,1.,2.)*sx_PS));
    return mix(a+(c-a)*w,b,.2);
  }
  t=sx_pp(t); t=t*t*(3.-2.*t); return t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.);
}
// quintic value noise + fBm (smoother derivatives than the cubic one: clean relief normals)
float sx_vn5(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(sx_hash(i),sx_hash(i+vec2(1,0)),u.x),mix(sx_hash(i+vec2(0,1)),sx_hash(i+vec2(1,1)),u.x),u.y); }
float sx_fbm(vec2 p,float oct,float gain){
  float s=0.,a=.5,n=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int k=0;k<8;k++){ if(float(k)>=oct) break; s+=a*sx_vn5(p); n+=a; a*=gain; p=m*p+vec2(3.1,1.7); }
  return s/max(n,1e-4);
}
`;

const flat2D = (cov: string) => `
  Hit h;
  h.sd=sd; h.g=g; h.cov=${cov};
  h.dc=abs(sd); h.w=.004; h.v=clamp(-sd/.1,0.,1.);
  h.n=vec3(0.,0.,1.); h.m=1.;`;

export const GLSL_SHAPES: Record<ShapeType, string> = {
  circle: /* glsl */ `
Hit shapeCircle(vec2 p,float i,float t,float px,float radius){
  float l=length(p);
  float sd=l-radius; vec2 g=p/max(l,1e-5);${flat2D('1.-smoothstep(-px,px,sd)')}
  h.t=.5-.5*p.y/radius;
  return h;
}`,
  box: /* glsl */ `
float sx_sdBox(vec2 p,vec2 b,float r){ r=min(r,min(b.x,b.y)); vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
Hit shapeBox(vec2 p,float i,float t,float px,float wd,float ht,float corner){
  vec2 b=vec2(wd,ht)*.5;
  float sd=sx_sdBox(p,b,corner);
  float e=.0015;
  vec2 g=normalize(vec2(sx_sdBox(p+vec2(e,0.),b,corner)-sx_sdBox(p-vec2(e,0.),b,corner),
                        sx_sdBox(p+vec2(0.,e),b,corner)-sx_sdBox(p-vec2(0.,e),b,corner))+1e-6);${flat2D('1.-smoothstep(-px,px,sd)')}
  h.t=.5-.5*p.y/max(b.y,1e-3);
  return h;
}`,
  polygon: /* glsl */ `
float sx_sdPoly(vec2 p,float r,float n,float rr){
  float an=PI/n; vec2 acs=vec2(cos(an),sin(an));
  r=max(r-rr,.001);
  float bn=mod(atan(p.x,p.y),2.*an)-an;
  p=length(p)*vec2(cos(bn),abs(sin(bn)));
  p-=r*acs; p.y+=clamp(-p.y,0.,r*acs.y);
  return length(p)*sign(p.x)-rr;
}
Hit shapePolygon(vec2 p,float i,float t,float px,float sides,float radius,float roundness){
  float n=max(3.,floor(sides+.5));
  float sd=sx_sdPoly(p,radius,n,roundness);
  float e=.0015;
  vec2 g=normalize(vec2(sx_sdPoly(p+vec2(e,0.),radius,n,roundness)-sx_sdPoly(p-vec2(e,0.),radius,n,roundness),
                        sx_sdPoly(p+vec2(0.,e),radius,n,roundness)-sx_sdPoly(p-vec2(0.,e),radius,n,roundness))+1e-6);${flat2D('1.-smoothstep(-px,px,sd)')}
  h.t=.5-.5*p.y/radius;
  return h;
}`,
  superformula: /* glsl */ `
float sx_sf(float a,float m,float n1,float n2,float n3){
  float c=pow(abs(cos(m*a*.25)),n2), s=pow(abs(sin(m*a*.25)),n3);
  return pow(max(c+s,1e-4),-1./max(n1,.05));
}
Hit shapeSuperformula(vec2 p,float i,float t,float px,float size,float m,float n1,float n2,float n3){
  float l=max(length(p),1e-4); float a=atan(p.y,p.x); m=floor(m+.5);
  float r=size*sx_sf(a,m,n1,n2,n3);
  float e=.002; float dr=size*(sx_sf(a+e,m,n1,n2,n3)-sx_sf(a-e,m,n1,n2,n3))/(2.*e);
  vec2 gr=p/l-vec2(-p.y,p.x)/(l*l)*dr;                  // gradient of l - r(a)
  float sd=(l-r)/max(length(gr),1e-3);
  vec2 g=normalize(gr+1e-6);${flat2D('1.-smoothstep(-px,px,sd)')}
  h.t=.5-.5*p.y/max(size,1e-3);
  return h;
}`,
  ribbon: /* glsl */ `
Hit shapeRibbon(vec2 p,float i,float t,float px,float cnt,float width,float freq,float amp,float spread,float twist,float speed,float seed,float extent,float taper){
  float o=(i-(cnt-1.)*.5)*spread;
  float ph=seed*1.37+i*.83;
  float a1=freq*p.x+ph+t*speed, a2=freq*1.73*p.x-ph*.7-t*speed*.63;
  float y=amp*(sin(a1)+.35*sin(a2))+o*(1.+.25*sin(p.x*1.3+ph));
  float dy=amp*freq*(cos(a1)+.35*1.73*cos(a2));
  float ta=freq*.55*p.x+ph*1.3+t*speed*.45;
  float ct=cos(ta), st=sin(ta);
  float w=width*mix(1.,.08+.92*abs(ct),twist);
  float ue=p.x/max(extent,.01); float env=max(0.,1.-ue*ue);   // envelope: finite length, tapered tips
  w*=mix(1.,sqrt(env),taper);
  float d=(p.y-y)/sqrt(1.+dy*dy);
  Hit h;
  h.dc=abs(d); h.w=w; h.v=clamp(d/max(w,1e-4),-1.,1.);
  h.cov=1.-smoothstep(w-px,w+px,abs(d));
  h.t=.15+.7*(.5+.5*sin(p.x*.8+ph+t*speed*.3))+(cnt>1.?(i/(cnt-1.)-.5)*.3:0.);
  h.n=normalize(vec3(-dy*.35, st*twist+h.v*.75, abs(ct)*twist+(1.-twist)+.12));
  h.m=smoothstep(0.,.2,env);
  h.sd=abs(d)-w; h.g=(d<0.?-1.:1.)*vec2(-dy,1.)/sqrt(1.+dy*dy);
  return h;
}`,
  arc: /* glsl */ `
Hit shapeArc(vec2 p,float i,float t,float px,float cnt,float radius,float th,float spacing,float len,float speed,float seed){
  float r=radius+i*spacing;
  float ang=fract((atan(p.y,p.x)+PI)/TAU - t*speed*(1.+i*.37)*.15 + sx_hash(vec2(seed,i))+i*.21);
  float u=clamp(ang/max(len,.001),0.,1.);
  float taper=ang<len?pow(sin(PI*u),.7):0.;
  float l=length(p);
  float w=th*taper;
  Hit h;
  h.dc=abs(l-r); h.w=max(w,1e-5);
  h.v=clamp((l-r)/max(w,1e-4),-1.,1.);
  h.cov=(1.-smoothstep(w-px,w+px,abs(l-r)))*step(.001,taper);
  h.t=u;
  vec2 dir=p/max(l,1e-4);
  h.n=normalize(vec3(dir*h.v*.85, sqrt(max(0.,1.-h.v*h.v))+.1));
  h.m=taper;
  h.sd=abs(l-r)-w; h.g=(l<r?-1.:1.)*dir;
  return h;
}`,
  orb: /* glsl */ `
Hit shapeOrb(vec2 p,float i,float t,float px,float cnt,float radius,float spacing,float falloff,float flt,float speed){
  float k=i-(cnt-1.)*.5;
  float r=radius*pow(falloff,abs(k)+i*.15);
  vec2 c=vec2(k*spacing, sin(t*speed+i*1.7)*flt+ cos(i*2.3)*spacing*.12);
  vec2 q=(p-c)/r;
  float l=length(q);
  Hit h;
  h.dc=abs(l-1.)*r; h.w=r*.035; h.v=l;
  h.cov=1.-smoothstep(1.-px/r,1.+px/r,l);
  h.t=.5-.5*q.y;
  h.n=vec3(q*min(1.,1./max(l,1e-4)), sqrt(max(0.,1.-l*l)));
  h.m=1.;
  h.sd=(l-1.)*r; h.g=q/max(l,1e-5);
  return h;
}`,
  blob: /* glsl */ `
Hit shapeBlob(vec2 p,float i,float t,float px,float radius,float wobble,float lobes,float speed){
  float a=atan(p.y,p.x);
  float def=1.+wobble*(.6*sin(lobes*a+t*speed*1.3)+.4*(sx_noise(vec2(a*1.5+t*speed*.4, t*speed*.3))*2.-1.));
  float r=radius*def;
  float l=length(p)/r;
  Hit h;
  h.dc=abs(l-1.)*r; h.w=r*.035; h.v=l;
  h.cov=1.-smoothstep(1.-px/r,1.+px/r,l);
  h.t=.5-.5*p.y/r;
  vec2 q=p/r;
  h.n=vec3(q*min(1.,1./max(l,1e-4)), sqrt(max(0.,1.-l*l)));
  h.m=1.;
  h.sd=(l-1.)*r; h.g=p/max(length(p),1e-5);
  return h;
}`,
  hopf: /* glsl */ `
// Hopf fibration: fibre i = circle in S3 over a base point of S2 → stereographic projection to R3 (still a circle)
// → 3D rotation → orthographic view: an ellipse. Drawn as a tube; brightness falls off with depth.
vec3 sx_hopfPt(vec3 b,float tau){
  float c=max(b.z,-.985); float f=inversesqrt(2.*(1.+c));
  vec4 x=vec4((1.+c)*cos(tau),b.x*sin(tau)-b.y*cos(tau),b.x*cos(tau)+b.y*sin(tau),(1.+c)*sin(tau))*f;
  return x.xyz/max(1.-x.w,.02);
}
Hit shapeHopf(vec2 p,float i,float t,float px,float cnt,float rings,float lat,float spread,float size,float th,float tilt,float spin,float flow,float depthF){
  float L=max(1.,floor(rings+.5)); float n=max(1.,ceil(cnt/L));
  float j=floor(i/n), k=i-j*n;
  float th0=clamp(lat+spread*((j+.5)/L-.5)*2.,.05,2.5);
  float ph=TAU*k/n+t*flow+j*.7;
  vec3 b=vec3(sin(th0)*cos(ph),sin(th0)*sin(ph),cos(th0));
  vec3 P0=sx_hopfPt(b,0.), P1=sx_hopfPt(b,2.0943951), P2=sx_hopfPt(b,4.1887902);
  vec3 A=P0-P2, B=P1-P2, AxB=cross(A,B);
  vec3 C=P2+cross(dot(A,A)*B-dot(B,B)*A,AxB)/max(2.*dot(AxB,AxB),1e-6);
  float r=length(P0-C);
  vec3 N=normalize(AxB+1e-6);
  mat3 M=sx_rot3(tilt,t*spin);
  float huge=smoothstep(3.,1.7,r);   // fibres through the projection pole explode: fade them out
  C=M*C*size; N=M*N; r*=size;
  vec3 u=cross(N,vec3(0.,0.,1.)); u=length(u)<1e-3?vec3(1.,0.,0.):normalize(u);
  vec3 v=cross(N,u);
  float ra=r, rb=max(r*length(v.xy),1e-4);
  vec2 e1=u.xy, e2=length(v.xy)>1e-4?normalize(v.xy):vec2(-u.y,u.x);
  vec2 d=p-C.xy; vec2 q=vec2(dot(d,e1),dot(d,e2));
  // closest point on the ellipse: Newton on the angle (robust for thin, edge-on fibres)
  float psi=atan(q.y*ra,q.x*rb);
  for(int it=0;it<3;it++){
    vec2 e=vec2(ra*cos(psi),rb*sin(psi)), e1=vec2(-ra*sin(psi),rb*cos(psi));
    float gg=dot(e-q,e1), hh=dot(e1,e1)-dot(e-q,e);
    psi-=gg/(abs(hh)>1e-7?hh:1e-7);
  }
  vec2 ep=vec2(ra*cos(psi),rb*sin(psi));
  float inside=length(q/vec2(ra,rb))<1.?-1.:1.;
  float de=length(q-ep)*inside;
  float z=C.z+r*(v.z*sin(psi));
  float zn=clamp(.5+z/max(size*3.,1e-3),0.,1.);
  float w=th*mix(.65,1.35,zn);
  Hit h;
  h.dc=abs(de); h.w=w; h.v=clamp(de/max(w,1e-5),-1.,1.);
  h.cov=1.-smoothstep(w-px,w+px,abs(de));
  vec2 gl=normalize(q-ep+1e-7); vec2 g=(e1*gl.x+e2*gl.y)*inside*sign(de+1e-9);
  h.sd=abs(de)-w; h.g=g;
  h.n=normalize(vec3(g*h.v,sqrt(max(0.,1.-h.v*h.v))+.15));
  h.t=fract((j+k/n)/L+ph/TAU*.25);
  h.m=mix(1.,mix(.25,1.,zn),depthF)*huge;
  return h;
}`,
  knot: /* glsl */ `
vec3 sx_knotPt(float s,float fam,float pp,float qq,float cc,float tube,float phase){
  if(fam<.5){ float a=pp*s, b=qq*s; float r1=1.+tube*cos(b); return vec3(r1*cos(a),r1*sin(a),tube*sin(b))/(1.+tube); }
  return vec3(sin(pp*s+phase),sin(qq*s),sin(cc*s+phase*.5));
}
// 3D curve as a polyline: nearest segment in 2D, but where strands cross the FRONT one (largest z) wins.
Hit shapeKnot(vec2 p,float i,float t,float px,float fam,float pp,float qq,float cc,float size,float tube,float th,float tilt,float spin,float phase,float segs,float fillets,float turns,float colorBy){
  mat3 M=sx_rot3(tilt,t*spin);
  float n=clamp(floor(segs+.5),8.,200.);
  pp=floor(pp+.5); qq=floor(qq+.5); cc=floor(cc+.5);
  vec3 a=M*sx_knotPt(0.,fam,pp,qq,cc,tube,phase)*size;
  float bestD=1e9, bestZ=-1e9, bestS=0., nearD=1e9, nearZ=0., nearS=0.; vec2 bestG=vec2(0.,1.), nearG=vec2(0.,1.);
  float bestSd=1., nearSd=1.;
  for(int k=1;k<=200;k++){
    if(float(k)>n) break;
    float s=TAU*float(k)/n;
    vec3 b=M*sx_knotPt(s,fam,pp,qq,cc,tube,phase)*size;
    vec2 ab=b.xy-a.xy; float hh=clamp(dot(p-a.xy,ab)/max(dot(ab,ab),1e-9),0.,1.);
    vec2 dv=p-a.xy-ab*hh; float d=length(dv); float z=mix(a.z,b.z,hh);
    float side=ab.x*dv.y-ab.y*dv.x<0.?-1.:1.; float sf=s-TAU/n*(1.-hh);
    if(d<nearD){ nearD=d; nearZ=z; nearS=sf; nearG=dv; nearSd=side; }
    // switch strand only when another one is clearly in FRONT (a real crossing), not at every joint
    if(d<th+px){
      float zt=th*2.5;
      if(z>bestZ+zt || (z>bestZ-zt && d<bestD)){ bestZ=max(z,bestZ-zt*.5); bestD=d; bestS=sf; bestG=dv; bestSd=side; }
    }
    a=b;
  }
  bool fr=bestD<1e8;
  float d=fr?bestD:nearD; float z=fr?bestZ:nearZ; float sp=fr?bestS:nearS; vec2 gv=fr?bestG:nearG; float sdn=fr?bestSd:nearSd;
  float zn=clamp(.5+z/max(size*2.,1e-3),0.,1.);
  float w=th*mix(.7,1.3,zn);
  Hit h;
  h.dc=d; h.w=w; h.v=clamp(d/max(w,1e-5),0.,1.);
  h.cov=1.-smoothstep(w-px,w+px,d);
  h.g=normalize(gv+1e-7); h.sd=d-w;
  h.n=normalize(vec3(h.g*h.v,sqrt(max(0.,1.-h.v*h.v))+.1));
  float cb=floor(colorBy+.5);
  h.t=cb<.5?sp/TAU:cb<1.5?.5+.5*p.y/max(size,1e-3):zn;
  h.m=mix(.45,1.,zn);
  if(fillets>0.){
    // three helical strands running along the tube: thin bright lines that cross over its face
    float vs=h.v*sdn, st=0.;
    for(int k=0;k<3;k++){
      float ph=sp*turns*(pp+qq)*.5+float(k)*2.0943951+t*.6;
      st+=exp(-pow((vs-.8*cos(ph))/.13,2.))*smoothstep(-.2,.4,sin(ph));
    }
    st=clamp(st,0.,1.)*step(h.v,.98);
    h.t=mix(h.t,1.,st*clamp(fillets,0.,1.)); h.m*=1.+st*fillets*1.2;
  }
  return h;
}`,
  volume: /* glsl */ `
// ---- Volume 3D: sphere tracing of a small SDF library, normals in view space (z toward the viewer)
mat3 sx_rX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
mat3 sx_rY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
float sx_rbox(vec3 q,vec3 b,float r){ vec3 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-r; }
float sx_pips(vec2 uv,float a,float s,float pr,float mode){
  // pip layouts on one face: 0 → 1, 1 → 4, 2 → 5
  float d=length(vec3(uv,a));
  if(mode>.5){ vec2 c=abs(uv)-vec2(s*.5); d=length(vec3(c,a)); if(mode>1.5) d=min(d,length(vec3(uv,a))); }
  return d-pr;
}
float sx_vol(vec3 q,float kind,float sz,float rd,float th,float cells,float t,out float tag){
  tag=0.;
  if(kind<.5) return sx_rbox(q,vec3(sz),rd*sz);
  if(kind<1.5){
    float d=sx_rbox(q,vec3(sz),max(rd,.12)*sz);
    float pr=sz*.17, e=sz*1.05; vec3 a=abs(q);
    float pip=min(sx_pips(q.yz,a.x-e,sz,pr,0.),min(sx_pips(q.xz,a.y-e,sz,pr,1.),sx_pips(q.xy,a.z-e,sz,pr,2.)));
    tag=1.-smoothstep(-.004,.004,pip);
    return max(d,-pip);
  }
  if(kind<2.5){ float tube=sz*mix(.12,.6,rd); return length(vec2(length(q.xz)-sz,q.y))-tube; }
  if(kind<3.5){ vec3 a=abs(q); return (a.x+a.y+a.z-sz*1.35)*.57735-rd*sz*.3; }
  if(kind<4.5){
    float c=2.*sz/max(cells,1.);
    vec3 r=mod(q+c*.5,c)-c*.5;
    float bars=min(length(r.xy),min(length(r.yz),length(r.zx)))-th*c*.5;
    vec3 cid=floor((q+c*.5)/c); tag=fract(dot(cid,vec3(.13,.29,.41)));
    return max(sx_rbox(q,vec3(sz),rd*sz*.5),bars);
  }
  if(kind<5.5){
    float k=cells*PI/sz;
    float g=dot(sin(q*k),cos(q.yzx*k));
    tag=.5+.25*g;
    return max(length(q)-sz*1.15,(abs(g)-th*3.)/(k*1.6));
  }
  // tunnel: square frames along z, each one turned a little more
  float c=sz*2./max(cells*.5,.5);
  float zz=q.z+t;
  float id=floor(zz/c+.5); float z=zz-c*id;
  vec2 xy=sx_rot(id*rd*.6)*q.xy;
  vec2 b=vec2(sz*2.6,sz*1.7); vec2 dd=abs(xy)-b;
  float sq=length(max(dd,0.))+min(max(dd.x,dd.y),0.);
  tag=fract(id*.137);
  return length(max(vec2(abs(sq)-th*sz,abs(z)-th*sz*.6),0.))-th*sz*.15;
}
Hit shapeVolume(vec2 p,float i,float t,float px,float kind,float sz,float rd,float th,float cells,float yaw,float pitch,float spin,float tumble,float fov,float speed,float glow,float steps){
  kind=floor(kind+.5); cells=floor(cells+.5);
  bool tun=kind>5.5;
  mat3 R=sx_rY(yaw+spin*t)*sx_rX(pitch+tumble*sin(t*.7));
  vec3 ro=tun?vec3(0.):vec3(0.,0.,-fov);
  vec3 rdir=normalize(vec3(p,fov));
  float adv=tun?t*speed*sz*2.:0.;
  if(tun){ rdir=sx_rY(yaw*.15)*sx_rX(pitch*.15)*rdir; float ca=cos(spin*t),sa=sin(spin*t); R=mat3(ca,sa,0.,-sa,ca,0.,0.,0.,1.); }
  float tmax=tun?sz*30.:fov+sz*4.;
  float tt=tun?0.:max(fov-sz*2.2,0.);
  float dmin=1e9, tAt=fov, acc=0., tag=0., d=1e9;
  bool hit=false;
  for(int k=0;k<120;k++){
    if(float(k)>=steps) break;
    vec3 pos=ro+rdir*tt;
    vec3 q=R*pos; if(tun) q.z+=adv;
    d=sx_vol(q,kind,sz,rd,th,cells,t,tag);
    float da=d/max(tt,1e-3);                          // angular distance: what the pixel cone sees
    if(da<dmin){ dmin=da; tAt=tt; }
    acc+=exp(-max(d,0.)*60./sz)*.035*(tun?exp(-tt*.4/sz*.1):1.);
    if(d<.0005*tt+.0002){ hit=true; break; }
    tt+=d*.9;
    if(tt>tmax) break;
  }
  Hit h;
  vec3 nw=vec3(0.,0.,-1.);
  if(hit){
    vec3 pos=ro+rdir*tt; vec2 e=vec2(.0008*max(tt,.2),-.0008*max(tt,.2)); float tg;
    #define SXV(o) sx_vol(R*(pos+o)+vec3(0.,0.,adv),kind,sz,rd,th,cells,t,tg)
    nw=normalize(e.xyy*SXV(e.xyy)+e.yyx*SXV(e.yyx)+e.yxy*SXV(e.yxy)+e.xxx*SXV(e.xxx));
    #undef SXV
    tAt=tt; dmin=0.;
  }
  vec3 n=vec3(nw.x,nw.y,-nw.z);                       // view space: +z faces the viewer
  h.cov=hit?1.:1.-smoothstep(0.,px/fov*1.2,dmin);
  float sil=dmin*fov;                                 // screen-space distance to the silhouette (outside)
  h.sd=hit?-max(n.z,0.)*sz*.35:sil;
  h.g=hit?(length(n.xy)>1e-4?normalize(n.xy):vec2(0.,1.)):(length(p)>1e-4?normalize(p):vec2(0.,1.));
  h.n=hit?n:vec3(h.g*.9,.3);
  h.dc=abs(h.sd); h.w=th*sz*.3+.002; h.v=1.-max(n.z,0.);
  vec3 ql=R*(ro+rdir*tAt);
  h.t=kind>3.5?tag:clamp(.5+.3*n.y+.12*n.x+.1*ql.y/sz,0.,1.);
  if(kind>.5&&kind<1.5&&hit) h.t=mix(h.t,0.,tag);      // dice pips take the shadow colour
  float fog=tun?exp(-tAt*.13/sz)*smoothstep(sz*.6,sz*3.,tAt):1.;   // tunnel: fade the far end and the frames brushing the camera
  h.m=fog;
  if(glow>0.){ float gv=clamp(acc*glow,0.,1.); h.cov=max(h.cov,gv); if(!hit) h.t=tun?fract(tAt*.05/sz):.5; }
  return h;
}`,
  escena: ESCENA_HELPERS,   // per program: see core/escena.ts
  forma: '',   // per program: see formaGLSL (reuses the Volumen 3D helpers)
  accum: /* glsl */ `
// ---- Viaje fractal: light accumulated along the ray (no single surface). The Hit is flagged with w<0:
// m = accumulated light, t = palette coordinate, n.y = mean reflection height, g = (specular share, palette weight)
float sx_shL(vec3 p){
  vec2 c; p=abs(fract(p/3.)*3.-1.5);
  c.x=min(max(p.x,p.y),min(max(p.y,p.z),max(p.x,p.z)))-.75;
  p=abs(fract(p*4./3.)*.75-.375); c.y=min(p.x,min(p.y,p.z));
  return max(abs(c.x),abs(c.y))*.75+length(c)*.25-.1;
}
float sx_seaOct(vec2 uv){
  uv=(uv+sx_noise(uv))/2.5; uv=vec2(uv.x*.6-uv.y*.8,uv.x*.8+uv.y*.6);
  vec2 s=1.-abs(sin(uv)), c=abs(cos(uv)); uv=mix(s,c,s);
  return 1.-pow(uv.x*uv.y,.65);
}
float sx_sea(vec3 p,float T){
  vec2 uv=p.xz+T*.5; float amp=.6,val=0.;
  for(int i=0;i<3;i++){ val+=sx_seaOct(uv)*amp; amp*=.3; uv*=2.; }
  uv=p.xz-1000.-T*.5; amp=.6;
  for(int i=0;i<3;i++){ val+=sx_seaOct(uv)*amp; amp*=.3; uv*=2.; }
  return val+3.-p.y;
}
vec2 sx_bubble(vec2 uv,float sc,float T){
  if(uv.y>.2) return vec2(0.);
  float t=T*.25; vec2 st=uv*sc; vec2 c0=floor(st);
  float ph=c0.x*128.+t; float mask=smoothstep(.1,.2,-cos(ph));
  st+=vec2(0.,4.*sin(ph)); vec2 c1=floor(st); st=fract(st);
  float size=sx_noise(c1)*.07+.01; vec2 pos=vec2(sx_noise(vec2(t,c1.y*64.1))*.8+.1,.5);
  return length(st-pos)<size?(st+pos)*vec2(.1,.2)*mask:vec2(0.);
}
float sx_sfr(float a,float m,float n){ float e=n*.85+.3; return pow(pow(abs(cos(m*a*.25)),e)+pow(abs(sin(m*a*.25)),e),-1./max(n,.05)); }
float sx_seaH(vec2 xz,float T){ vec2 uv=xz+T*.5; float amp=.6,v=0.; for(int i=0;i<3;i++){ v+=sx_seaOct(uv)*amp; amp*=.3; uv*=2.; } return v; }
// geometry library. P: cell units (already divided by the cell scale). rep: object geometries repeat per cell
float sx_sminP(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float sx_smaxS(float a,float b,float k){ float f=max(0.,1.-abs(b-a)/k); return max(a,b)+k*.25*f*f; }
vec2 sx_h22(vec2 p){ return vec2(sx_hash(p),sx_hash(p+17.31)); }
float sx_box2(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return min(max(d.x,d.y),0.)+length(max(d,0.))-r; }
float sx_extr(float sdf,float pz,float h,float r){ vec2 w=vec2(sdf,abs(pz)-h)+r; return min(max(w.x,w.y),0.)+length(max(w,0.))-r; }
vec3 sx_tri(vec3 x){ return abs(x-floor(x)-.5); }
float sx_surfF(vec3 p){ return dot(sx_tri(p*.5+sx_tri(p*.25).yzx),vec3(.666)); }
vec2 sx_corr(float z){ float s=sin(z/24.)*cos(z/12.); return vec2(s*12.,0.); }
// random 2D subdivision of offset brick cells (after Shane): local coords, size and ids of the sub-cell
void sx_subdiv(vec2 q0,float T,float mgn,out vec2 q,out vec2 dim,out vec2 iq,out vec2 idd){
  vec2 sc=vec2(3.); q=q0; vec2 offs=vec2(0.); iq=floor(q/sc)+.5;
  if(mod(iq.y-.5,2.)>.5){ q.x-=sc.x*.5; iq=floor(q/sc)+.5; offs.x+=.5; }
  q-=iq*sc; iq+=offs;
  vec2 lo=-sc*.5, hi=sc*.5; idd=vec2(0.); vec2 ro=sx_h22(iq+.07);
  for(int i=0;i<3;i++){
    vec2 rs=idd+(ro+vec2(3.,5.)/float(i+1)*117.3);
    vec2 ra=sin(TAU*rs+T)*.5*(1.-mgn*2.)+.5;
    vec2 sp=mix(lo,hi,ra); vec2 st=step(0.,q-sp);
    idd+=st/pow(2.,float(i)); lo=mix(lo,sp,st); hi=mix(sp,hi,st);
  }
  dim=hi-lo; vec2 c=mix(lo,hi,.5); q-=c; iq+=c/sc;
}
float sx_hfB(vec2 p){ float x=min(abs(p.x)/2.,1.)*.7+.3; float h=dot(sin(p*2.-cos(p.yx*3.)*1.5),vec2(.25))+.5; return clamp(h*x,0.,1.); }
// geometry library. P: cell units (already divided by the cell scale). rep: object geometries repeat per cell
float sx_geo(vec3 P,float g,float rep,float sz,float rad,float planes,float sm,float sn,float dis,float T,inout float tag){
  if(g<.5){ vec3 a=abs(fract(P)-.5); return min(length(a.xy)-rad,min(a.x,a.y)+1e-3+(1.-planes)*2.); }
  if(g<1.5) return sx_shL(P);
  if(g<2.5) return (abs(dot(sin(P*TAU),cos(P.yzx*TAU)))-rad*2.)/(TAU*1.6);
  if(g>8.5&&g<9.5) return (.55+sx_seaH(P.xz*1.2,T)*.25-P.y)*.45;
  if(g>9.5&&g<10.5){
    // Menger lattice of the "Fractal Flythrough" (Shane): metal tubing + timber panels with gold strips
    vec3 p=abs(fract(P/4.)*4.-2.);
    float tube=min(max(p.x,p.y),min(max(p.y,p.z),max(p.x,p.z)))-4./3.-.015;
    p=abs(fract(P/2.)*2.-1.);
    tube=max(tube,sx_sminP(max(p.x,p.y),sx_sminP(max(p.y,p.z),max(p.x,p.z),.05),.05)-2./3.);
    float panel=sx_sminP(max(p.x,p.y),sx_sminP(max(p.y,p.z),max(p.x,p.z),.125),.125)-.5;
    float strip=step(p.x,.75)*step(p.y,.75)*step(p.z,.75);
    panel-=strip*.025;
    vec3 p2=abs(fract(P*2.)*.5-.25);
    panel=max(abs(panel),abs(min(p2.x,min(p2.y,p2.z))-.05))-.0425;
    p=abs(fract(P*1.5)/1.5-1./3.);
    tube=max(tube,min(max(p.x,p.y),min(max(p.y,p.z),max(p.x,p.z)))-2./9.+.025);
    p=abs(fract(P*3.)/3.-1./6.);
    tube=max(tube,min(max(p.x,p.y),min(max(p.y,p.z),max(p.x,p.z)))-1./9.-.035);
    tag=tube<panel?.5:(strip>.5?1.:.08);
    return min(panel,tube);
  }
  if(g>10.5&&g<11.5){
    // abstract corridor: square tube along a sinusoidal path, walls broken by triangle noise, floor
    float sf=sx_surfF(P-vec3(0.,cos(P.z/3.)*.15,0.));
    vec2 tun=abs(P.xy-sx_corr(P.z))*vec2(.5,.7071);
    float n=1.-max(tun.x,tun.y)+(.5-sf);
    float fl=P.y+1.;
    tag=fl<n?.05:.35+sf*.6;
    return min(n,fl);
  }
  if(g>11.5&&g<12.5){
    // transparent cube field: rounded cubes, each nudged off its cell centre
    vec3 o=vec3(sx_hash(floor(P.xy)+floor(P.z)*7.1),sx_hash(floor(P.yz)+3.3),sx_hash(floor(P.zx)+9.7))*.2*dis*2.;
    vec3 c=fract(P+o)-.5; float r=dot(c,c)-.21; vec3 a=abs(c);
    tag=sx_hash(floor(P+o).xy+floor(P+o).z*3.7);
    return max(max(a.x,a.y),a.z)*.95+r*.05-sz*.875;
  }
  if(g>12.5){
    // random subdivision blocks (Shane): sub-cells extruded to random heights, domed tops, bored holes
    vec2 q,dim,iq,idd; sx_subdiv(P.xz,T,.35,q,dim,iq,idd);
    float h=sx_hfB(iq*3.)*1.4+.1;
    vec3 gP=vec3(q.x,P.y-h*.5+.5,q.y), gD=vec3(dim.x*.5-.005,h*.5+.5,dim.y*.5-.005);
    float d2=sx_box2(gP.xz,gD.xz,.03);
    float d=sx_extr(d2,gP.y,gD.y+.025,.03);
    d=sx_smaxS(d,length(gP-vec3(0.,gD.y-1.5+.025,0.))-1.5,.03);
    vec3 br=vec3(sx_hash(idd+.43),sx_hash(idd+5.1),sx_hash(idd+9.7));
    if(br.x<dis) d=sx_smaxS(d,-sx_box2(gP.yz,gD.yz-.12,.003),.03);
    if(br.y<dis) d=sx_smaxS(d,-sx_box2(gP.xz,gD.xz-.12,.003),.03);
    if(br.z<dis) d=sx_smaxS(d,-sx_box2(gP.xy,gD.xy-.12,.003),.03);
    float fl=P.y+1.;
    tag=fl<d?0.:.25+.75*sx_hash(idd+iq*1.7+.23);
    return min(d,fl);
  }
  vec3 c=P;
  if(rep<.5){ vec3 id=floor(P+.5); c=P-id; tag=fract(dot(id,vec3(.13,.29,.41))); }
  if(g<3.5) return sx_rbox(c,vec3(sz),sz*.25);
  if(g<4.5) return length(vec2(length(c.xz)-sz,c.y))-sz*clamp(rad*2.,.05,.9);
  if(g<5.5){ vec3 a=abs(c); return (a.x+a.y+a.z-sz*1.35)*.57735; }
  if(g<6.5){ float tg; return sx_vol(c,1.,sz,.25,.1,3.,T,tg); }
  if(g<7.5){ vec3 q=abs(c)-sz; float e=sz*clamp(rad,.03,.6)*.5; vec3 w=abs(q+e)-e;
    return min(min(length(max(vec3(q.x,w.y,w.z),0.))+min(max(q.x,max(w.y,w.z)),0.),
                   length(max(vec3(w.x,q.y,w.z),0.))+min(max(w.x,max(q.y,w.z)),0.)),
                   length(max(vec3(w.x,w.y,q.z),0.))+min(max(w.x,max(w.y,q.z)),0.)); }
  float r=sz*sx_sfr(atan(c.y,c.x),sm,sn);
  return max((length(c.xy)-r)*.6,abs(c.z)-sz*clamp(rad*2.,.05,1.));
}
// distance in already-warped world space: fold → geometry A/B → facets
float sx_accD(vec3 W,float sc,float fold,float form,float rep,float gA,float gB,float morph,float uni,float sz,float rad,float planes,float sm,float sn,float dis,float facet,float T,out float tag){
  vec3 P=W/sc; float dr=1.;
  if(fold>.5&&rep<.5) P=fract(P+.5)-.5;            // fold inside each cell, not across the whole journey
  for(int k=0;k<5;k++){ if(float(k)>=fold) break; float m2=max(dot(P,P),.05); P=abs(P)/m2-form; dr/=m2; }
  tag=0.;
  float dA=sx_geo(P,gA,rep,sz,rad,planes,sm,sn,dis,T,tag), d=dA;
  if(gB>.5){
    float tb=0.; float dB=sx_geo(P,gB-1.,rep,sz,rad,planes,sm,sn,dis,T,tb);
    float k=.12; float h=clamp(.5+.5*(dB-dA)/k,0.,1.); float su=mix(dB,dA,h)-k*h*(1.-h);
    d=mix(mix(dA,dB,morph),su,uni); tag=mix(tag,tb,morph);
  }
  if(facet>0.) d+=(.5-sx_surfF(P*2.))*facet*.25;
  return d/dr*sc;
}
#define SXA(w,tg) sx_accD(w,sc,fold,form,rep,gA,gB,morph,uni,sz,rad,planes,sm,sn,dis,facet,T,tg)
// Catmull-Rom camera path through 16 open junctions of the Menger lattice (after Shane / Otavio Good)
vec3 sx_cpt(int i){
  const float sl=1.92, bl=3.84;
  vec3 c[16]=vec3[16](vec3(0,0,0),vec3(0,0,bl),vec3(sl,0,bl),vec3(sl,0,sl),vec3(sl,sl,sl),vec3(-sl,sl,sl),vec3(-sl,0,sl),vec3(-sl,0,0),
                      vec3(0,0,0),vec3(0,0,-bl),vec3(0,bl,-bl),vec3(-sl,bl,-bl),vec3(-sl,0,-bl),vec3(-sl,0,0),vec3(-sl,-sl,0),vec3(0,-sl,0));
  vec3 r=c[0];
  for(int k=0;k<16;k++) if(k==i) r=c[k];
  return r;
}
vec3 sx_camPath(float t){
  t=mod(t,16.); float sN=floor(t), st=t-sN; int i=int(sN);
  vec3 p0=sx_cpt(int(mod(float(i-1)+16.,16.))), p1=sx_cpt(i), p2=sx_cpt(int(mod(float(i+1),16.))), p3=sx_cpt(int(mod(float(i+2),16.)));
  return ((-p0+p1*3.-p2*3.+p3)*st*st*st+(p0*2.-p1*5.+p2*4.-p3)*st*st+(-p0+p2)*st+p1*2.)*.5;
}
Hit shapeAccum(vec2 p,float i,float t,float px,float rep,float path,float steps,float speed,float sc,float camX,float camY,float fe,float spin,float blur,
               float twist,float glitch,float wave,float facet,float fold,float form,
               float gA,float gB,float morph,float uni,float sz,float rad,float planes,float dis,float sm,float sn,
               float reading,float nrm,float mgain,float memMode,float thick,float iter,float fade,float tighten,
               float light,float aoA,float shA,float sssA,float refA,float edgA,float shafts,float bub){
  rep=floor(rep+.5); path=floor(path+.5); fold=floor(fold+.5); gA=floor(gA+.5); gB=floor(gB+.5); reading=floor(reading+.5);
  float T=t*speed;
  vec2 uv=p+vec2(camX,camY);
  if(bub>0.) uv+=(sx_bubble(uv,12.,T)+sx_bubble(uv,24.,T))*bub;
  float jit=sx_hash(p*1013.+fract(t*7.13))-.5;
  bool single=rep>.5;
  // ---- camera
  vec3 ro, rd, fwd=vec3(0.,0.,1.);
  mat3 R=mat3(1.);
  if(single){
    ro=vec3(0.,0.,-2.2); rd=normalize(vec3(uv,2.2-fe*dot(uv,uv)));
    R=sx_rY(spin*T+.6)*sx_rX(.45+.15*sin(T*.7));
  } else if(path<.5){
    ro=vec3(0.,0.,T); rd=normalize(vec3(uv,1.-fe*dot(uv,uv)*.5));
    if(spin!=0.){ vec2 a=sin(vec2(1.5707963,0.)+T*spin); mat2 M=mat2(a,-a.y,a.x); rd.xz=M*rd.xz; rd.xy=M*rd.xy; }
  } else {
    vec3 lk; float fov=1.;
    if(path<1.5){            // corridor: follow the same sinusoid that carves the tunnel
      float z=T*5.*sc; ro=vec3(sx_corr(z/sc)*sc,z); lk=vec3(sx_corr(z/sc+.5)*sc+vec2(0.,.1*sc),z+.5*sc); fov=1.0472;
    } else if(path<2.5){     // spline through the Menger junctions
      float sp=T*.35+8.; ro=sx_camPath(sp)*sc; lk=sx_camPath(sp+.5)*sc; fov=1.57;
    } else {                 // fly-over: high camera looking down at 45°
      lk=vec3(0.,.5*sc,T); ro=lk+vec3(0.,1.,-1.5)*sc; fov=1./(tan(radians(15.))*4.);
    }
    fwd=normalize(lk-ro); vec3 rg=normalize(vec3(fwd.z,0.,-fwd.x)); vec3 up=cross(fwd,rg);
    vec2 u=uv/max(1.-fe*dot(uv,uv)*.7,.2);
    rd=normalize(fwd+fov*(u.x*rg+u.y*up));
    if(path<1.5) rd.xy=sx_rot(sx_corr(lk.z/sc).x/32.)*rd.xy;
    if(path>2.5) rd.xz=sx_rot(-TAU/8.)*rd.xz;
    if(spin!=0.) rd.xy=sx_rot(spin*T)*rd.xy;
  }
  if(blur>0.) rd=normalize(rd*(1.-blur*.03+vec3(sx_hash(p*731.),sx_hash(p*731.+3.),sx_hash(p*731.+7.))*blur*.06));
  vec3 vd=normalize(vec3(p,1.)), L=normalize(vec3(.3,.5,1.));
  float I=0., tw=0., ry=0., sp=0., bw=0., tag=0.;
  float z=single?max(2.2-sz*3.,0.)+jit*.02:(path>.5?jit*.05*sc:jit);
  float dmin=1e9, hd=0.; bool hit=false; vec3 hn=vec3(0.,0.,1.); float hz=0.; vec3 hW=vec3(0.);
  float layers=0.; vec3 lp=single?vec3(.8,1.,-1.5):ro+fwd*.5*sc+vec3(0.,.25*sc,0.);
  float s=.1+jit*.02, fd=1.; vec3 v=vec3(0.);
  bool nest=reading>1.5&&reading<2.5;
  float stepsN=nest?clamp(floor(steps/3.),6.,20.):steps;
  float cap=(gA>12.5||gB>13.5)?.25*sc:1e9;          // subdivided blocks: never jump past the next cell
  for(int k=0;k<120;k++){
    if(float(k)>=stepsN) break;
    float zz=nest?s*(single?1.5:3.)+(single?max(2.2-sz*3.,0.):0.):z;
    vec3 pos=ro+rd*zz;
    // ---- space: depth twist, the "broken" matrix, swell
    vec3 W=single?R*pos:pos;
    vec4 q=vec4(W,.1*T);
    if(twist!=0.) W.xy*=mat2(cos(twist*(2.+q.z)+vec4(0,11,33,0)));   // twist 1 = the original (2 + depth)
    if(glitch>0.) W.xy=mix(W.xy,W.xy*mat2(cos(q+vec4(0,11,33,0))),glitch);
    if(wave>0.) W.y+=wave*(sx_seaH(W.xz*.8,T)-.55)*.6;
    float tg;
    float d=SXA(W,tg);
    if(reading<.5){
      // Happy Accident: every step adds light ∝ 1/d, the ray never stops
      vec3 n;
      if(nrm>.5){ n=vec3(0.); float t2;
        for(int j=0;j<3;j++){ vec3 ax=vec3(j==0,j==1,j==2); n+=ax*(SXA(W+ax*.002*sc,t2)-d); }
        n=normalize(n);
      } else if(gA<.5&&gB<.5&&fold<.5){
        vec3 f=fract(W/sc)-.5, a=abs(f); float cyl=length(a.xy)-rad, pl=min(a.x,a.y)+1e-3+(1.-planes)*2.;
        n=(cyl<pl?vec3(a.xy/max(length(a.xy),1e-4),0.):(a.x<a.y?vec3(1.,0.,0.):vec3(0.,1.,0.)))*sign(f+1e-6)*sign(min(cyl,pl));
      } else n=normalize((single?W:fract(W/sc)-.5)+1e-5);
      float ad=abs(d)+1e-3*sc;
      float pk=(gA<.5&&gB<.5&&fold<.5)?0.:3e-3*sc;
      vec3 rf=reflect(vd,n); float w=1./(ad+pk);
      I+=w; tw+=w*(.5*q.z+length(W-q.xyz)+tg*2.); ry+=w*rf.y;
      sp+=w*pow(max(dot(rf,L),0.),32.); bw+=w/(.5+2.*dot(q.xy,q.xy));
      z+=min(.6*ad+pk*.5,cap);
    } else if(reading<1.5){
      if(memMode<.5){
        // Shane, Transparent Lattice: a thin shell glows, lit by a point light travelling with the camera
        if(layers>31.||I+sp>1.||z>16.*sc) break;
        float aD=(thick-abs(d)*31./32.)/thick;
        if(aD>0.){
          vec3 sn2=vec3(0.); float t2;
          for(int j=0;j<3;j++){ vec3 ax=vec3(j==0,j==1,j==2); sn2+=ax*(SXA(W+ax*.01*sc,t2)-d); }
          sn2=normalize(sn2)*sign(d);
          vec3 ld=lp-W; float lD=max(length(ld),.001); ld/=lD;
          float spc=pow(max(dot(reflect(-ld,sn2),-rd),0.),8.);
          float l=max(dot(ld,sn2),0.);
          float fr=pow(max(1.-max(0.,dot(-rd,sn2)),0.),5.);
          float att=aD/(1.+lD*.25+lD*lD*.05)*.2;
          I+=(l+.02+fr*.1)*att; sp+=spc*att; ry+=sn2.y*att; tw+=tg*att;
          layers++;
        }
        z+=min(max(abs(d)*.75,thick*.25),cap);
      } else {
        // Shane, Transparent Cube Field: smooth accumulation inside the shell, no light at all
        if(layers>15.||I>1.||z>10.*sc) break;
        float aD=(thick-abs(d)*15./16.)/thick;
        if(aD>0.){ float a=aD*aD*(3.-2.*aD)/(1.+z*z*.25)*.2; I+=a; tw+=tg*a; layers++; }
        z+=min(max(abs(d)*.7,thick*1.5),cap);
      }
    } else if(nest){
      // Star Nest: kaliset orbit density at fixed steps, optionally hugging the geometry
      vec3 kq=W*.35+vec3(1.,.5,.5);
      float tile=.85;
      kq=abs(vec3(tile)-mod(kq,vec3(tile*2.)));
      float pa=0.,a=0.; mat2 rr=sx_rot(T*.01);
      for(int j=0;j<16;j++){ if(float(j)>=iter) break; kq=abs(kq)/dot(kq,kq)-.53; kq.xy*=rr; a+=abs(length(kq)-pa); pa=length(kq); }
      float dm=max(0.,.3-a*a*.001);
      a*=a*a;
      a*=mix(1.,exp(-abs(d)*12./sc)*3.,tighten);
      if(k>6) fd*=1.3-dm;
      v+=fd; v+=vec3(s,s*s,s*s*s*s)*a*.0015*fd;
      fd*=fade; s+=.1;
    } else {
      // solid surface: sphere tracing (distances are bent by the space ops, so short steps)
      dmin=min(dmin,abs(d)/max(z,.05));
      if(abs(d)<.001*(z*.25+1.)*sc){ hit=true; hz=z; tag=tg; hW=W; hd=d; break; }
      z=max(z+clamp(d*.7,-.05*sc,cap),0.);           // signed: an overshoot steps back out instead of crawling inside
      if(z>(single?5.:30.*sc)) break;
    }
  }
  Hit h; h.w=-1.; h.cov=1.; h.sd=-1.; h.dc=1.; h.v=0.;
  if(reading<.5){
    I=max(I,1e-4);
    h.m=I/2e4*(77./max(steps,1.))*exp2(mgain); h.t=tw/I/TAU; h.n=vec3(0.,ry/I,1.); h.g=vec2(sp/I,bw/I);
  } else if(reading<1.5){
    if(memMode<.5){ float fg=exp(-.025*z*z/(sc*sc)); I*=fg; sp*=fg; }
    h.m=I+sp; h.t=clamp(.25+sp/max(I+sp,1e-4)*.8+.2*(I+sp)+tw*.3,0.,1.);
    if(memMode>.5) h.t=clamp(tw/max(I,1e-4)*.7+I*.4,0.,1.);
    h.n=vec3(0.,ry/max(I,1e-4),1.); h.g=vec2(sp/max(I+sp,1e-4),1.);
  } else if(nest){
    v=mix(vec3(length(v)),v,.85)*.01;
    float lum=dot(v,vec3(.3,.45,.25));
    h.m=lum*1.6; h.t=clamp(v.z/max(v.x,1e-4)*.5,0.,1.); h.n=vec3(0.,.4,1.); h.g=vec2(clamp(lum-.6,0.,1.)*.5,1.);
  } else {
    bool sun=light>.5;
    vec3 sunD=normalize(vec3(1.,1.,1.));
    float skyB=sun?clamp(.75+.35*(1.-abs(rd.y)),0.,1.2):0.;
    if(hit){
      // every query after the hit goes through ONE call of the distance function, in stages:
      // 0-5 normal · 6-10 occlusion · 11-34 soft shadow · 35-42 subsurface · 43-58 reflection · 59-62 curvature
      // (the compiler inlines each call: few call sites keep the shader small and quick to compile on phones)
      vec3 rdw=single?R*rd:rd;
      vec3 gpos=vec3(0.), gneg=vec3(0.);
      vec3 ld=sunD; float att=1., dif=0., spc=0., fr=0.;
      float occ=1., oc=0., sca=2.;
      float st=.02*sc, s2=1.; bool shDone=shA<=0.;
      float sss=0.;
      vec3 rr=vec3(0.); float rt=.05*sc, rtag=tag; bool rDone=refA<=0.; float rfl=0.;
      float csum=0.; vec2 ce=vec2(-1.,1.)*.0125*sc;
      for(int j=0;j<63;j++){
        vec3 qp; bool use=true;
        if(j<6){ vec3 ax=vec3(j/2==0,j/2==1,j/2==2); qp=hW+ax*.002*sc*((j-(j/2)*2)==0?1.:-1.); }
        else if(j<11){ use=aoA>0.; qp=hW+hn*(.01+float(j-6)*.08)*sc; }
        else if(j<35){ use=!shDone; qp=hW+hn*.003*sc+ld*st; }
        else if(j<43){ use=sssA>0.; qp=hW-hn*.005*sc+ld*float(j-34)*.05*sc; }
        else if(j<59){ use=!rDone; qp=hW+rr*rt; }
        else { use=edgA>0.; vec3 o=j==59?ce.yxx:j==60?ce.xxy:j==61?ce.xyx:ce.yyy; qp=hW+o; }
        if(!use) continue;
        float tq; float dq=SXA(qp,tq);
        if(j<6){ vec3 ax=vec3(j/2==0,j/2==1,j/2==2); if((j-(j/2)*2)==0) gpos+=ax*dq; else gneg+=ax*dq;
          if(j==5){
            hn=normalize(gpos-gneg);
            if(!sun){ ld=lp-hW; float lD=max(length(ld),.001); ld/=lD; att=1./(1.+lD/sc*.125+lD*lD/(sc*sc)*.05); }
            dif=max(dot(hn,ld),0.); if(!sun) dif=pow(dif,2.)*1.6;
            spc=pow(max(dot(hn,normalize(ld-rdw)),0.),24.);
            fr=pow(1.-max(dot(hn,-rdw),0.),4.);
            rr=reflect(rdw,hn);
          } }
        else if(j<11){ float hr=(.01+float(j-6)*.08)*sc; oc+=(hr-dq)*sca/sc; sca*=.7; if(j==10) occ=mix(1.,clamp(1.-oc,0.,1.),aoA); }
        else if(j<35){ s2=min(s2,8.*dq/st); if(dq<0.||st>4.*sc) shDone=true; st+=clamp(dq,.01*sc,.25*sc); }
        else if(j<43){ sss+=clamp(dq/(float(j-34)*.05*sc),0.,1.); }
        else if(j<59){ if(dq<.0025*sc*(rt*.25+1.)||rt>8.*sc){ rDone=true; rtag=tq; rfl=refA*exp(-rt/(3.*sc))*(.4+.6*fr); } else rt+=dq; }
        else csum+=dq;
      }
      float sh=shA>0.?mix(1.,clamp(s2,0.,1.),shA):1.;
      sss=sssA>0.?smoothstep(0.,1.,sss/8.)*sssA*(1.-dif*sh):0.;
      // curvature lines (Nimitz): the centre sample is the distance found at the hit
      float ink=edgA>0.?mix(1.,clamp(1.-abs((csum-4.*hd)*.125/(.0125*.0125*sc)),0.,1.),edgA):1.;
      float fg=sun?smoothstep(.4,1.,hz/(30.*sc)):1.-exp(-hz*hz/(sc*sc)*.012);
      float lum=((.18+dif*sh*.9)*occ+sss*.9+spc*sh*.6+fr*.25)*att*ink;
      if(sun) lum+=.25*occ*skyB;
      lum=mix(lum,skyB,fg);
      h.m=lum*(1.+rfl*.5); h.t=clamp(mix(tag,rtag,rfl*.6),0.,1.);
      if(sun) h.t=mix(h.t,.95,fg);
      vec3 rf=reflect(rdw,hn);
      h.n=vec3(0.,rf.y,1.); h.g=vec2(spc*sh*att*ink,1.);
    } else {
      float gl=exp(-dmin*60.)*.6;
      h.m=sun?skyB:(single?gl:0.); h.t=sun?.95:.85; h.n=vec3(0.,.5,1.); h.g=vec2(0.,1.);
    }
    if(sun) h.m+=pow(max(dot(single?R*rd:rd,sunD),0.),8.)*.5;
  }
  if(shafts>0.){
    // light shafts from the sea, over any combination
    vec2 st=sx_rot(-.2)*uv; float tm=T/16.;
    float shf=(sx_fbm(vec2(st.x*2.+200.+tm,st.y*.25),5.,.4)+sx_fbm(vec2(st.x*2.+200.-tm,st.y*.25),5.,.4))/1.5;
    float mask=pow(clamp(1.-abs(uv.y-.15),0.,1.)*.49+.5,2.)*(clamp(1.-abs(uv.x+.2),0.,1.)*.49+.5);
    shf=pow(shf*mask,2.)*shafts;
    h.m+=shf*.5; h.t=mix(h.t,1.,clamp(shf,0.,1.)*.5);
  }
  return h;
}
#undef SXA
`,
  weave: /* glsl */ `
// ---- Tejido 2D: motif × iterated space. returns (height 0..1, palette t, distance to the motif's lines, radial l)
vec4 sx_motif(vec2 P,float motif,float T,float web,float strands,float mgn,float seed,float sc){
  if(motif<.5){
    // spectral rings (after the 238-char "metaglsl"): rings per cell with an angular ripple
    vec2 d=fract(P)-.5; float l=length(d);
    float mod1=1.+sin(max(atan(d.y,d.x)+1.57,0.)/.1)*.05;
    float k=l*mod1*(2.+cos(T+(P.x+P.y)*3./8.));
    // the original's channels run at frequencies 3, 2, 1: the slow one sets the brightness, and
    // centre → edge maps to the palette (light colour in the middle, as the white cores of the original)
    float hh=clamp(cos(k),0.,1.);
    float ph=.5*clamp(cos(k*3.),0.,1.)+.5*clamp(cos(k*2.),0.,1.);   // red + green: what whitens the cores
    return vec4(hh,ph,abs(fract(k*3./TAU)-.5)/(3.*mod1),l);
  }
  if(motif<1.5){
    // 2nd-order Voronoi (after Shane's Perspex Web Lattice): cells + dark web where F2≈F1
    vec2 g=floor(P), f=P-g; vec3 dd=vec3(1.); vec2 cid=g;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 o=vec2(x,y); vec2 hp=sx_h22(g+o+seed*1.7);
      o+=sin(hp*TAU+T)*.45+.5-f;
      float dz=dot(o,o);
      if(dz<dd.x) cid=g+vec2(x,y);
      dd.y=max(dd.x,min(dd.y,dz)); dd.x=min(dd.x,dz);
    }
    float c=max(dd.y/1.2-dd.x,0.)/1.2;
    if(c<web) return vec4(smoothstep(.7,1.,1.-c)*.2,.02,c,c);
    return vec4(c,.2+.8*sx_hash(cid+seed),c,c);
  }
  if(motif<2.5){
    // noise flow strands (after Shane): each cell grows a short strand along a noise angle
    vec2 ip=floor(P); vec2 lp=P-ip-.5;
    float best=0., dmn=1e3, tt=0.;
    for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
      vec2 o=vec2(i,j)+sx_h22(ip+vec2(i,j)+seed)*.25;
      float al=1., sh=sx_hash(ip+vec2(i,j)+seed*3.1);
      for(int n=0;n<8;n++){
        if(float(n)>=strands) break;
        float a=(sx_fbm((ip+o)/sc*1.5+seed,3.,.5)-.5)*TAU*2.+T*.15;
        vec2 r=vec2(cos(a),sin(a))*(2.4/strands);
        vec2 pa=o-lp, ba=r; float hh=clamp(dot(-pa,ba)/dot(ba,ba),0.,1.);
        float dl=length(-pa-ba*hh);
        float w=(1.-smoothstep(0.,.06,dl-.02))*al*(1.-al+.15)*1.6;
        if(w>best){ best=w; tt=sh; }
        dmn=min(dmn,dl);
        o+=r; al-=1./strands;
      }
    }
    return vec4(clamp(best,0.,1.),tt,dmn,dmn);
  }
  // random subdivision (after Shane): offset brick cells split three times, animated
  vec2 q,dim,iq,idd; sx_subdiv(P,T,mgn,q,dim,iq,idd);
  float bd=sx_box2(q,dim*.5-.04,.05);
  float hh=clamp(-bd*3.,0.,1.); hh=sqrt(hh);
  return vec4(hh,.15+.85*sx_hash(idd+iq*1.7+seed),abs(bd),-bd);
}
vec4 sx_weave(vec2 p,float t,float motif,float sc,float web,float strands,float mgn,float anim,float seed,float iter,float drift,float flow,float scroll){
  float T=t*anim;
  vec2 P=p*sc*(motif>2.5?.4:1.)-vec2(1.)*t*scroll*sc*.5;
  if(flow>0.){ float a=sx_fbm(P*.15+seed+t*.05,3.,.5)*TAU*2.; P+=vec2(cos(a),sin(a))*flow*2.; }
  vec4 best=vec4(-1.,0.,1e3,0.);
  for(int k=0;k<4;k++){
    if(float(k)>=iter) break;
    vec4 m=sx_motif(P,motif,T,web,strands,mgn,seed,sc);
    if(motif<.5) best.y=max(best.y,m.y);              // rings: per-channel max, as in the original
    else if(m.x>best.x) best.y=m.y;
    best.x=max(best.x,m.x);
    best.z=min(best.z,m.z); best.w=m.w;
    P+=cos(m.w)*drift*8.;                             // each pass shifts the space by what it just saw (max blend)
  }
  return best;
}
Hit shapeWeave(vec2 p,float i,float t,float px,float motif,float sc,float width,float web,float strands,float mgn,float anim,float seed,
               float iter,float drift,float flow,float scroll,float coverage,float relief,float ink){
  motif=floor(motif+.5); iter=floor(iter+.5);
  vec4 w=sx_weave(p,t,motif,sc,web,strands,mgn,anim,seed,iter,drift,flow,scroll);
  float unit=1./(sc*(motif>2.5?.4:1.));
  Hit h;
  vec2 gr=vec2(0.); float lap=0.;
  if(relief>0.||ink>0.){
    float e=.0025; vec4 hs=vec4(0.);                  // +x, +y, -x, -y through a single call site
    for(int j=0;j<4;j++){
      if(j>1&&ink<=0.) break;
      vec2 o=j==0?vec2(e,0.):j==1?vec2(0.,e):j==2?vec2(-e,0.):vec2(0.,-e);
      hs[j]=sx_weave(p+o,t,motif,sc,web,strands,mgn,anim,seed,iter,drift,flow,scroll).x;
    }
    gr=vec2(hs.x-w.x,hs.y-w.x)/e;
    if(ink>0.) lap=(hs.x+hs.y+hs.z+hs.w-4.*w.x)/(e*e);
  }
  float dl=w.z*unit;                                  // distance to the motif's lines, in layer units
  h.dc=dl; h.w=width*unit;
  h.sd=coverage>.5?dl-width*unit:-1.;
  h.cov=coverage>.5?1.-smoothstep(-px,px,h.sd):1.;
  h.n=normalize(vec3(-gr*relief*.012,1.));
  h.g=length(gr)>1e-4?-normalize(gr):vec2(0.,1.);
  h.v=w.x;
  h.t=w.y;
  h.m=1.-ink*smoothstep(0.,1.,sqrt(abs(lap))*.004*unit*30.);
  return h;
}`,
  field: /* glsl */ `
// Procedural field: fBm with nested domain warp (Quilez), drifting. Value f in ~0..1.
float sx_fieldV(vec2 p,float t,float sc,float oct,float gain,float wp,float stg,float sp,float bias,float ba,float seed,float bs){
  vec2 q=p*sc+vec2(seed*7.31,seed*3.17)+vec2(.3,.1)*t*sp*sc;
  if(stg>.5){
    // warp noise keeps only the low octaves: high ones would fold space (crumpled look) and cost a lot
    float wo=min(oct,3.);
    vec2 w1=vec2(sx_fbm(q+vec2(0.,t*sp*.7),wo,gain),sx_fbm(q+vec2(5.2,1.3)-t*sp*.5,wo,gain));
    if(stg>1.5){
      vec2 w2=vec2(sx_fbm(q+4.*w1+vec2(1.7,9.2),wo,gain),sx_fbm(q+4.*w1+vec2(8.3,2.8)+t*sp*.3,wo,gain));
      q+=wp*4.*w2;
    } else q+=wp*4.*w1;
  }
  // gradient: linear (horizons) or radial around the layer centre (rings that the noise roughens)
  float gd=bs>.5?length(p)-.3:dot(p,vec2(cos(ba),sin(ba)));
  return sx_fbm(q,oct,gain)+bias*gd;
}
Hit shapeField(vec2 p,float i,float t,float px,float sc,float oct,float gain,float wp,float stg,float sp,float level,float contrast,float relief,float bias,float ba,float seed,float bs){
  stg=floor(stg+.5); oct=floor(oct+.5);
  float e=.004;
  float f0=sx_fieldV(p,t,sc,oct,gain,wp,stg,sp,bias,ba,seed,bs);
  float fx=sx_fieldV(p+vec2(e,0.),t,sc,oct,gain,wp,stg,sp,bias,ba,seed,bs);
  float fy=sx_fieldV(p+vec2(0.,e),t,sc,oct,gain,wp,stg,sp,bias,ba,seed,bs);
  vec2 gr=vec2(fx-f0,fy-f0)/e;
  float gl=max(length(gr),1e-3);
  Hit h;
  // isoline f = level as an outline: inside where the field is above the threshold
  // (level-f)/|∇f| is only valid near the contour; far away, steep folds would collapse it to 0 and light up
  // false outlines, so it never drops below a bound that grows with |level-f|
  float lv=level-f0, lb=abs(lv)/(sc*.25+abs(bias)*.5+.2);
  h.sd=clamp(sign(lv)*max(abs(lv)/gl,lb),-1.,1.);
  h.g=-gr/gl;
  h.cov=1.-smoothstep(-px,px,h.sd);
  h.dc=abs(h.sd); h.w=.004; h.v=clamp(-h.sd/.1,0.,1.);
  h.n=normalize(vec3(-gr*relief*.06,1.));
  h.t=clamp(.5+(f0-.5)*contrast,0.,1.);
  h.m=1.;
  return h;
}`,
  particles: /* glsl */ `
Hit shapeParticles(vec2 p,float i,float t,float px,float density,float size,float amount,float twinkle,float speed,float seed,float spikes){
  vec2 g=p*density+vec2(t*speed*density*.2,0.);
  vec2 cell=floor(g);
  vec2 rnd=sx_hash2(cell+seed*7.13);
  vec2 f=fract(g)-.5-(rnd-.5)*.7;
  float on=step(1.-amount,sx_hash(cell*1.37+seed));
  float dd=length(f)/density;
  float w=size*.0018*(.35+rnd.x*1.3);
  if(spikes>0.){
    // diffraction spikes: tapered lines measured in cell units so they always fit inside the cell
    float Ls=min(spikes*(.12+rnd.x*.2),.4);
    vec2 fr=sx_rot(.785)*f;
    float th=clamp(1.-abs(f.x)/Ls,0.,1.), tv=clamp(1.-abs(f.y)/Ls,0.,1.);
    float s1=min(abs(f.y)/max(th,.01)+(1.-th)*.12, abs(f.x)/max(tv,.01)+(1.-tv)*.12);
    float td=clamp(1.-abs(fr.x)/(Ls*.5),0.,1.), te=clamp(1.-abs(fr.y)/(Ls*.5),0.,1.);
    float s2=min(abs(fr.y)/max(td,.01)+(1.-td)*.12, abs(fr.x)/max(te,.01)+(1.-te)*.12)+.02;
    dd=min(dd,min(s1,s2)/density);
  }
  float tw=mix(1.,.5+.5*sin(t*4.+rnd.y*40.),twinkle);
  Hit h;
  h.dc=dd; h.w=w; h.v=clamp(dd/max(w,1e-5),0.,1.);
  h.cov=(1.-smoothstep(w-px,w+px,dd))*on;
  h.t=rnd.y;
  h.n=vec3(0.,0.,1.);
  vec2 fc=abs(fract(g)-.5);
  float win=(1.-smoothstep(.12+min(spikes,1.)*.2,.5,length(f)))*smoothstep(0.,.1,.5-max(fc.x,fc.y)); // fade before the cell border
  h.m=on*tw*win;
  h.sd=dd-w; h.g=f/max(length(f),1e-5);
  return h;
}`,
};

export const GLSL_SHADES: Record<ShadeType, string> = {
  propio: /* glsl */ `
vec4 shadePropio(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float exposure,float opacity){
  return vec4(h.n*exposure,h.cov)*opacity;
}`,
  /*
   * Spatial-light material. Nothing here is 3D: the outline (sd, g) is enough.
   *  - edge, inner and outer glows read the light field AT THE CONTOUR POINT nearest to the pixel,
   *    so a light passing by lights up the part of the rim it is close to, and the glow spreads from there
   *  - bevel: a height profile along -sd gives a normal → classic emboss lighting from every light
   *  - texture: noise bump on that normal, so highlights break and travel over the surface
   */
  lit: /* glsl */ `
vec4 shadeLit(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,vec4 gI,vec4 gO,
  float flow,float opacity,float surface,float ambient,float lightTint,float bevel,float depth,float volume,float tex,float texScale,
  float specular,float gloss,float edge,float edgeW,float rimVar,float rimHot,float bands,
  float glowSamples,float glowInner,float inner,float glowOuter,float outer,float emission,float bounce,
  float shadowAmt,float shadowDist){
  float sd=h.sd;
  vec4 Lc=sx_lights(cw,t);        // rim/edge field at the nearest outline point
  vec4 Lp=sx_lightsS(wp,t);       // surface field at this pixel (includes interior foci)
  float s=atan(h.g.y,h.g.x);
  float nb=floor(bands+.5);
  float wave=nb>0.?.55+.45*(.72*cos(nb*s+t*.6)+.28*cos(2.*nb*s-.7+t*.4)):1.;
  float power=(1.-exp(-Lc.a*1.1))*1.15*wave;
  float din=max(-sd,0.);
  // normal: shape normal → optional dome → bevel → texture
  vec3 n=normalize(h.n+vec3(h.g*volume*(1.-smoothstep(0.,.35,din))*1.2,0.));
  if(bevel>0.){ float x=clamp(din/bevel,0.,1.); float dh=6.*x*(1.-x); n=normalize(n+vec3(h.g*dh*depth*.5,0.)); }
  if(tex>0.){
    vec2 q=wp*texScale; float e=.35; float n0=sx_noise(q)+.5*sx_noise(q*2.1);
    vec2 gr=vec2(sx_noise(q+vec2(e,0.))+.5*sx_noise((q+vec2(e,0.))*2.1)-n0, sx_noise(q+vec2(0.,e))+.5*sx_noise((q+vec2(0.,e))*2.1)-n0)/e;
    n=normalize(n+vec3(-gr*tex*.35,0.));
  }
  vec3 dif,spc; sx_litLights(wp,n,gloss,t,dif,spc);
  // body: palette driven by light reaching the point + the lights' own colours (interior foci)
  float k=clamp(Lp.a*surface,0.,1.);
  vec3 pal=sx_pal(pa,pb,pc,k*.92+t*flow);
  vec3 body=mix(pa*.35,pal,clamp(ambient+k,0.,1.))*(ambient+dif*1.1)+Lp.rgb*Lp.a*surface*lightTint+spc*specular;
  // rim: colour ramp dark → mid → highlight by received light, white-hot core, irregular thickness
  float rimL=clamp(power,0.,1.);
  vec3 rimCol=sx_pal(pa,pb,pc,pow(rimL,.75))*(.35+.65*rimL)+vec3(.55,.9,1.)*mix(vec3(1.),pc,.5)*pow(rimL,3.)*rimHot;
  float thick=edgeW*max(.15,1.+rimVar*(sx_noise(cw*9.+vec2(t*.12,-t*.08))*2.-1.));
  float rim=exp(-.5*pow((sd+thick*.5)/max(thick,1e-4),2.))*edge*(.3+.7*rimL);
  float a=h.cov*opacity*h.m;
  vec3 c=a*body+rimCol*rim*h.m;
  if(glowSamples>.5){
    // integral of light emitted along the WHOLE outline (computed by the layer): spreads naturally inside and out
    vec3 ci=gI.a>1e-6?gI.rgb/gI.a:pb, co=gO.a>1e-6?gO.rgb/gO.a:pb;
    ci=mix(ci,pb*1.4,.5); co=mix(co,pb*1.4,.5);
    c+=ci*gI.a*glowInner*h.cov*h.m;
    c+=co*gO.a*glowOuter*(1.-h.cov)*h.m;
  } else {
    // fast mode: glows read the nearest outline point only
    vec3 rc=mix(Lc.rgb,mix(pc,vec3(1.),.4),.35);
    float deep=smoothstep(.15,1.,din/max(inner*2.,1e-3));
    float powerIn=mix(power,(1.-exp(-Lp.a*1.1))*1.15,deep);
    float ig=step(sd,0.)*exp(-.5*pow(din/max(inner,1e-4),2.))*emission*.55*powerIn;
    float dout=max(sd,0.);
    float og=step(0.,sd)*exp(-.5*pow(dout/max(outer,1e-4),2.))*emission*.6*power;
    float bg=step(0.,sd)*exp(-.5*pow(dout/max(outer*3.,1e-4),2.))*bounce*.22*(1.-exp(-Lc.a));
    c+=rc*(ig+og+bg)*h.m;
  }
  return vec4(c,a);
}`,
  glow: /* glsl */ `
float sx_fall(float d,float k,float m){
  if(m<.5) return exp(-d/k);
  float x=k/(d+k);            // 1/x: long neon tail (bounded) · 1/x²: physical, tighter core
  return m<1.5?x*exp(-d/(k*3.)):x*x;
}
vec4 shadeGlow(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float intensity,float core,float fill,float halo,float edge,float falloff){
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow);
  vec3 hi=mix(pc,vec3(1.),.3);
  float fm=floor(falloff+.5);
  float line=sx_fall(h.dc,h.w*.3+.0015,fm)*core;
  float body=h.cov*fill;
  float hal=sx_fall(h.dc,h.w*1.2+halo*.12+.002,fm)*halo*.6;
  float e=h.cov*pow(abs(h.v),8.)*edge;
  vec3 c=(col*(body+hal)+mix(col,hi,.65)*line+hi*e)*intensity*h.m;
  float a=clamp(max(max(body,line*.9),hal+e)*h.m,0.,1.);
  return vec4(c,a);
}`,
  silk: /* glsl */ `
vec4 shadeSilk(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float light,float sheen,float gloss,float shadow,float rim,float opacity){
  vec3 base=sx_pal(pa,pb,pc,h.t+h.n.y*.25+t*flow);
  vec3 L=normalize(vec3(cos(light),sin(light),1.1));
  float diff=max(dot(h.n,L),0.);
  float lam=mix(1.,.25+.95*diff,shadow);
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float sp=pow(max(dot(h.n,H),0.),gloss)*sheen;
  float fr=pow(1.-max(h.n.z,0.),3.)*rim;
  vec3 hi=mix(pc,vec3(1.),.4);
  vec4 Ls=sx_lights(wp,t);
  vec3 c=base*lam+hi*(sp+fr*.6)+Ls.rgb*(1.-exp(-Ls.a))*sheen*(.25+fr*.8);
  float a=h.cov*opacity*h.m;
  return vec4(c*a,a);
}`,
  glass: /* glsl */ `
vec4 shadeGlass(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float transp,float refr,float fres,float highlight,float irid,float tint,float disp){
  vec3 n=h.n; float nz=max(n.z,0.);
  vec2 off=n.xy*refr*(1.2-nz);
  vec3 bg=sx_background(wp-off,t);
  if(disp>0.){ // each wavelength bends a little differently: rainbow fringes where the glass is steep
    float k=disp*.6;
    bg=vec3(sx_background(wp-off*(1.-k),t).r,bg.g,sx_background(wp-off*(1.+k),t).b);
  }
  bg=mix(bg,bg*mix(vec3(1.),pb*2.,.8),tint);
  float F=clamp(.04+pow(1.-nz,3.)*fres,0.,1.);
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  vec3 env=sx_pal(pa,pb,pc,.5+.5*R.y+t*flow);
  env*=.55+.9*smoothstep(-.2,.9,R.y);
  vec3 film=.5+.5*cos(TAU*(vec3(0.,.33,.67)+(1.-nz)*1.8+t*flow*.5));
  env=mix(env,env*film*1.8,irid);
  vec3 L=normalize(vec3(-.55,.65,1.));
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float nh=max(dot(n,H),0.);
  float spec=(pow(nh,120.)*2.5+pow(nh,10.)*.12)*highlight;
  float caustic=pow(max(0.,dot(n.xy,-L.xy)),3.)*nz*.35*highlight;
  vec3 body=bg*(.8+.2*nz)+pc*caustic;
  // transparency = how much of the layers below shows through un-refracted
  // scene lights (incl. sweeps) glint on the glass, strongest at grazing angles
  vec4 Lg=sx_lights(wp,t);
  float glint=(1.-exp(-Lg.a))*highlight*(.35+F*1.4);
  float k=h.cov*h.m;
  if(disp>0.) env=mix(env,env*sx_film((1.-nz)*2.5+t*flow*.3)*1.6,disp*(1.-nz));
  float a=k*clamp(mix(1.,F+spec+glint*.5,transp),0.,1.);
  vec3 c=k*(body*(1.-F)*(1.-transp)+env*F+vec3(spec)+Lg.rgb*glint);
  return vec4(c,a);
}`,
  emit: /* glsl */ `
vec4 shadeEmit(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float intensity,float base,float mirror,float spec,float grade,float gmode,float gang,float opacity){
  bool acc=h.w<0.;                                   // accumulated light from Viaje fractal
  float I=acc?h.m:h.cov*h.m;
  float bw=acc?h.g.y:1.;
  float sp=acc?h.g.x:pow(max(dot(h.n,normalize(vec3(.3,.5,1.))),0.),32.);
  vec3 env=mix(pb,pc,.5+.5*h.n.y);                   // fake environment: lower colour → highlight colour
  vec3 c=I*intensity*(base*bw*sx_pal(pa,pb,pc,h.t+t*flow)+mirror*env+vec3(sp*spec));
  vec3 e2=exp(-2.*c); c=(1.-e2)/(1.+e2);             // tanh: the accumulation can reach any brightness
  if(grade>0.){
    if(gmode<.5){                                    // fiery edge: dim light burns red, bright light goes gold and white
      float L=max(c.r,max(c.g,c.b));
      vec3 fire=clamp(vec3(L*1.5,L*L*1.3,L*L*L*L*1.1),0.,1.)*mix(vec3(1.),.5+pc,.3);
      c=mix(c,fire,grade);
    }else{                                           // gradation by direction (Shane's lattice): channels swap across the view
      vec2 gd=vec2(cos(gang),sin(gang));
      float k=smoothstep(-.9,.9,dot(wp*.7+h.n.xy*.6,gd));
      float L=dot(c,vec3(.3,.59,.11));
      vec3 tone=mix(vec3(1.1,.56,.24),vec3(.3,.62,1.12),k)*L*1.7;    // warm on one side, cold on the other, even on grey light
      c=mix(c,mix(mix(c.zyx,c.yxz,k),tone,.65),grade*.85);
    }
  }
  float a=clamp(max(c.r,max(c.g,c.b))*1.25,0.,1.)*opacity;
  return vec4(c*opacity,a);
}`,
  holo: /* glsl */ `
vec4 shadeHolo(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float base,float film,float thick,float bands,float bfreq,float bang,float sparkle,float ssize,float gloss,float opacity){
  vec3 n=h.n; float nz=max(n.z,0.);
  vec3 L=normalize(vec3(-.5,.6,1.)); vec3 H=normalize(L+vec3(0.,0.,1.));
  float dif=max(dot(n,L),0.);
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow)*(.35+.75*dif);
  // thin film: hue follows the viewing angle and the tilt of the surface
  float ang=(1.-nz)*thick*2.+dot(n.xy,vec2(.7,.4))*thick+t*flow*.4;
  vec3 fl=sx_film(ang);
  // diffraction grating: spectral bands that slide as the surface (or the light) moves
  vec2 bd=vec2(cos(bang),sin(bang));
  float bx=dot(wp,bd)*bfreq+dot(n.xy,bd)*bfreq*.6-t*flow*2.;
  vec3 gr=sx_film(bx*.15)*(.55+.45*cos(bx*TAU));
  vec3 c=mix(col,col*.3+fl*mix(vec3(1.),pc,.25)*1.1,film*(1.-base));
  c+=gr*bands*(.35+.65*(1.-nz))*.6;
  // glitter: cells that flash when their facet faces the viewer
  vec2 gc=floor(wp/max(ssize,1e-4));
  float hs=sx_hash(gc), hs2=sx_hash(gc+17.3);
  float facet=pow(max(0.,.5+.5*sin(hs*60.+dot(n.xy,vec2(9.,7.))*4.+t*(1.5+hs2*2.))),24.);
  vec2 fc=fract(wp/max(ssize,1e-4))-.5;
  c+=mix(vec3(1.),sx_film(hs2+ang),.6)*facet*step(1.-sparkle*.6,hs)*smoothstep(.5,.1,length(fc))*sparkle*2.5;
  float sp=pow(max(dot(n,H),0.),40.)*gloss*1.6+pow(1.-nz,4.)*gloss*.5;
  vec4 Ls=sx_lights(wp,t);
  c+=vec3(sp)*mix(vec3(1.),fl,.4)+Ls.rgb*(1.-exp(-Ls.a))*(.3+.9*(1.-nz))*fl*gloss;
  float a=h.cov*opacity*h.m;
  return vec4(c*a,a);
}`,
  solid: /* glsl */ `
vec4 shadeSolid(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float shading,float sheen,float opacity){
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow);
  col*=mix(1.,.45+.55*h.n.z,shading);
  col+=mix(pc,vec3(1.),.6)*pow(max(dot(h.n,normalize(vec3(-.4,.5,1.))),0.),24.)*sheen;
  float a=h.cov*opacity*h.m;
  return vec4(col*a,a);
}`,
};

/*
 * Outline as a curve: point at u∈[0,1) in shape space. Lets the 'lit' material integrate the light
 * emitted along the whole outline (spatial glow). Same argument order as the shape functions.
 * Open shapes (ribbon, arc, particles) have none and fall back to the fast nearest-point glow.
 */
export const GLSL_PERIM: Partial<Record<ShapeType, string>> = {
  circle: `vec2 perimCircle(float u,float i,float t,float radius){ float a=TAU*u; return radius*vec2(cos(a),sin(a)); }`,
  box: `vec2 perimBox(float u,float i,float t,float wd,float ht,float corner){
  vec2 b=vec2(wd,ht)*.5; float r=min(corner,min(b.x,b.y)); vec2 e=b-r; float rr=max(r,1e-5);
  float L1=2.*e.x,L2=2.*e.y,La=.5*PI*r; float s=u*(2.*(L1+L2)+4.*La);
  if(s<L1) return vec2(-e.x+s,b.y); s-=L1;
  if(s<La){ float a=.5*PI-s/rr; return e+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L2) return vec2(b.x,e.y-s); s-=L2;
  if(s<La){ float a=-s/rr; return vec2(e.x,-e.y)+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L1) return vec2(e.x-s,-b.y); s-=L1;
  if(s<La){ float a=-.5*PI-s/rr; return -e+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L2) return vec2(-b.x,-e.y+s); s-=L2;
  float a=PI-s/rr; return vec2(-e.x,e.y)+r*vec2(cos(a),sin(a));
}`,
  polygon: `vec2 perimPolygon(float u,float i,float t,float sides,float radius,float roundness){
  float n=max(3.,floor(sides+.5)); float an=PI/n; float R=radius-roundness*.4;
  float s=u*n; float k=floor(s); float f=s-k;
  float a0=.5*PI-an-2.*an*k, a1=a0-2.*an;
  return mix(R*vec2(cos(a0),sin(a0)),R*vec2(cos(a1),sin(a1)),f);
}`,
  orb: `vec2 perimOrb(float u,float i,float t,float cnt,float radius,float spacing,float falloff,float flt,float speed){
  float k=i-(cnt-1.)*.5; float r=radius*pow(falloff,abs(k)+i*.15);
  vec2 c=vec2(k*spacing,sin(t*speed+i*1.7)*flt+cos(i*2.3)*spacing*.12);
  float a=TAU*u; return c+r*vec2(cos(a),sin(a));
}`,
  superformula: `vec2 perimSuperformula(float u,float i,float t,float size,float m,float n1,float n2,float n3){
  float a=TAU*u-PI; return size*sx_sf(a,floor(m+.5),n1,n2,n3)*vec2(cos(a),sin(a));
}`,
  blob: `vec2 perimBlob(float u,float i,float t,float radius,float wobble,float lobes,float speed){
  float a=TAU*u-PI;
  float def=1.+wobble*(.6*sin(lobes*a+t*speed*1.3)+.4*(sx_noise(vec2(a*1.5+t*speed*.4,t*speed*.3))*2.-1.));
  return radius*def*vec2(cos(a),sin(a));
}`,
};
export const PERIM_FN: Partial<Record<ShapeType, string>> = {
  circle: 'perimCircle', box: 'perimBox', polygon: 'perimPolygon', orb: 'perimOrb', blob: 'perimBlob', superformula: 'perimSuperformula',
};

export const SHAPE_FN: Record<ShapeType, string> = {
  circle: 'shapeCircle', box: 'shapeBox', polygon: 'shapePolygon', superformula: 'shapeSuperformula', hopf: 'shapeHopf', knot: 'shapeKnot',
  ribbon: 'shapeRibbon', arc: 'shapeArc', orb: 'shapeOrb', blob: 'shapeBlob', particles: 'shapeParticles', field: 'shapeField', volume: 'shapeVolume', forma: 'shapeForma', escena: 'shapeEscena', accum: 'shapeAccum', weave: 'shapeWeave',
};
export const SHADE_FN: Record<ShadeType, string> = {
  lit: 'shadeLit',
  glow: 'shadeGlow', silk: 'shadeSilk', glass: 'shadeGlass', solid: 'shadeSolid', holo: 'shadeHolo', emit: 'shadeEmit', propio: 'shadePropio',
};

/**
 * GLSL of a procedural form: `field` is `float F(vec3 p,float time)` in program units, `A` maps the
 * form's measured radius to the layer size and `kStep` (1 / Lipschitz bound) keeps the tracer safe.
 */
export function formaGLSL(name: string, field: string, A: number, kStep: number): string {
  const g = (v: number) => { const s = String(+v.toPrecision(6)); return /[.e]/.test(s) ? s : s + '.'; };
  return /* glsl */ `
float ${name}_d(vec3 q,float t,float sz){
  float b=length(q)-sz*1.32;
  if(b>sz*.3) return b;
  float s=${g(A)}/sz;
  return max(${field}(q*s,t)/s*${g(kStep)},b);
}
float ${name}_raw(vec3 q,float t,float sz){ float s=${g(A)}/sz; return ${field}(q*s,t)/s; }
Hit ${name}(vec2 p,float i,float t,float px,float reading,float sz,float tint,float bands,float yaw,float pitch,float spin,float tumble,float fov,float slice,float drift,float relief,float glow,float steps){
  reading=floor(reading+.5); tint=floor(tint+.5);
  mat3 R=sx_rY(yaw+spin*t)*sx_rX(pitch+tumble*sin(t*.7));
  Hit h;
  if(reading>.5&&reading<1.5){
    // 2D cut through the solid: a plane that drifts slowly through it
    float z=(slice+drift*sin(t*.37))*sz*1.1;
    float sd=${name}_raw(R*vec3(p,z),t,sz);
    float e=max(px,.0015);
    vec2 g=vec2(${name}_raw(R*vec3(p+vec2(e,0.),z),t,sz)-${name}_raw(R*vec3(p-vec2(e,0.),z),t,sz),
                ${name}_raw(R*vec3(p+vec2(0.,e),z),t,sz)-${name}_raw(R*vec3(p-vec2(0.,e),z),t,sz));
    g=length(g)>1e-7?normalize(g):vec2(0.,1.);
    h.sd=sd; h.g=g; h.cov=1.-smoothstep(-px,px,sd);
    h.dc=abs(sd); h.w=.004; h.v=clamp(-sd/(sz*.25),0.,1.);
    float rim=exp(max(sd,-sz)/(sz*.08));
    h.n=normalize(vec3(g*relief*rim,1.)); h.m=1.;
    float r=length(p)/(sz*1.3);
    h.t=tint<.5?clamp(.5-.5*p.y/(sz*1.3)+.25*h.v,0.,1.):tint<1.5?clamp(r,0.,1.):tint<2.5?.5+.5*sin(-sd/sz*bands*3.+t*.4):clamp(h.v,0.,1.);
    return h;
  }
  bool halo=reading>1.5;
  vec3 ro=vec3(0.,0.,-fov), rdir=normalize(vec3(p,fov));
  // the form lives inside a sphere of radius Rb: march only across it. A ray that misses it reads the field
  // once at its closest approach, so the distance to the silhouette stays continuous across the sphere's rim
  float Rb=sz*1.32, tc=fov*rdir.z, rc=length(ro+rdir*tc);
  float dmin=1e9, tAt=tc, acc=0., accT=0., d=1e9;
  bool hit=false;
  if(rc>=Rb){
    d=max(${name}_raw(R*(ro+rdir*tc),t,sz),rc-Rb);
    dmin=d/tc;
  } else {
    float hw=sqrt(Rb*Rb-rc*rc), tt=tc-hw, tmax=tc+hw;
    for(int k=0;k<140;k++){
      if(float(k)>=steps) break;
      vec3 q=R*(ro+rdir*tt);
      d=${name}_d(q,t,sz);
      float da=d/max(tt,1e-3);
      if(da<dmin){ dmin=da; tAt=tt; }
      float a=exp(-abs(d)*(halo?36.:60.)/sz)*(halo?.07:.035)*smoothstep(Rb,Rb*.75,length(q));   // fades out before the sphere's rim
      acc+=a; accT+=a*(length(q)/Rb);
      if(!halo&&d<.0005*tt+.0002){ hit=true; tAt=tt; break; }
      tt+=halo?max(abs(d)*.8,sz*.05):d;
      if(tt>tmax) break;
    }
  }
  float tt=tAt;
  vec3 nw=vec3(0.,0.,-1.);
  if(hit){
    vec3 pos=ro+rdir*tt; float e=.0008*max(tt,.2);
    vec2 k=vec2(1.,-1.);
    nw=normalize(k.xyy*${name}_raw(R*(pos+k.xyy*e),t,sz)+k.yyx*${name}_raw(R*(pos+k.yyx*e),t,sz)+k.yxy*${name}_raw(R*(pos+k.yxy*e),t,sz)+k.xxx*${name}_raw(R*(pos+k.xxx*e),t,sz));
    tAt=tt; dmin=0.;
  }
  vec3 n=vec3(nw.x,nw.y,-nw.z);
  vec3 ql=R*(ro+rdir*tAt);
  if(halo){
    float gv=clamp(acc*(.7+glow),0.,1.);
    h.cov=gv; h.sd=sz*(1.-gv)*.3; h.g=length(p)>1e-4?normalize(p):vec2(0.,1.);
    h.n=vec3(h.g*.5,.85); h.dc=h.sd; h.w=sz*.05; h.v=1.-gv; h.m=1.;
    h.t=clamp(accT/max(acc,1e-4),0.,1.);
    if(tint>1.5&&tint<2.5) h.t=.5+.5*sin(h.t*bands*2.+t*.5);
    return h;
  }
  h.cov=hit?1.:1.-smoothstep(0.,px/fov*1.2,dmin);
  float sil=dmin*fov;
  h.sd=hit?-max(n.z,0.)*sz*.35:sil;
  h.g=hit?(length(n.xy)>1e-4?normalize(n.xy):vec2(0.,1.)):(length(p)>1e-4?normalize(p):vec2(0.,1.));
  h.n=hit?n:vec3(h.g*.9,.3);
  h.dc=abs(h.sd); h.w=sz*.02+.002; h.v=1.-max(n.z,0.);
  float rr=length(ql)/(sz*1.32);
  h.t=tint<.5?clamp(.5+.3*n.y+.12*n.x+.1*ql.y/sz,0.,1.):tint<1.5?clamp(rr,0.,1.):tint<2.5?.5+.5*sin(ql.y/sz*bands+rr*2.+t*.4):clamp((tAt-fov+sz*1.32)/(sz*2.64),0.,1.);
  h.m=1.;
  if(glow>0.){ float gv=clamp(acc*glow,0.,1.); h.cov=max(h.cov,gv); if(!hit) h.t=clamp(accT/max(acc,1e-4),0.,1.); }
  return h;
}`;
}
