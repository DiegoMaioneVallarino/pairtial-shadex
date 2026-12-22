/**
 * Escena programable: a layer that is a whole traced scene, assembled from modules and from programs
 * of engine operators. It is what lets Shadex build the kind of shader that lives on Shadertoy:
 *
 *   camera     orbit · flight along a path (the same path the geometry can follow) · fixed (perspective
 *              or orthographic)
 *   geometry   a program of field operators (tunnels, turbulence, log-polar spirals, inversion and folding
 *              fractals, 2D bands around curves…), compiled to GLSL
 *   tracer     solid (sphere tracing) · translucent (light gathered by a ray that passes through the
 *              surfaces) · dense (fixed steps accumulating the fractal's orbit trap) · 2D sheet standing
 *              in space (a plane carrying the band and its patterns)
 *   surface    coordinates (space, tube angle and depth, along/across a curve), kaleidoscope, warps, and
 *              a pattern (Voronoi tiles with bevels and glints, noise, recursive subdivision, bands)
 *   light      environment (light panels, sky with stripes, dark), sun or a lamp travelling with the
 *              camera, soft shadows, Fresnel, highlights, chromatic dispersion, thin film
 *   atmosphere fog with moving colour, pulses that travel along the depth, glow at the end of the
 *              tunnel, a tiled floor
 *
 * Modes (selects) are structural: they choose which GLSL is generated. Every number is a live parameter
 * (animatable). The layer writes its own colour: use it with the "Color propio" material.
 */
import { P, toGLSL, usesTime, type E } from '../engine/expr';
import { buildField, programHash, type ProgNode } from '../engine/program';
import { auxOf } from '../engine/aux';
import type { FieldValue, VFieldValue } from '../engine/types';
import { getOp } from '../engine/registry';
import type { ParamDef } from './primitives';
import { ESCENA_HELPERS2 } from './escenaHelpers2';
import { ESCENA_HELPERS3 } from './escenaHelpers3';
import { ESCENA_HELPERS4 } from './escenaHelpers4';

export interface EscenaProgram {
  /** the geometry: a field program (3D solid, or a 2D band for the sheet tracer) */
  forma: ProgNode;
  /** the camera path; when missing, the path of the first "Seguir camino" in the geometry (or none) */
  camino?: ProgNode;
}

const p = (key: string, label: string, min: number, max: number, def: number, step = 0.01, extra: Partial<ParamDef> = {}): ParamDef =>
  ({ key, label, min, max, step, default: def, ...extra });

/** structural selects (they change the generated code) */
export const ESCENA_MODES = ['camara', 'trazado', 'coords', 'patron', 'colorPor', 'entorno', 'luzModo', 'suelo', 'metrica', 'acabado', 'estrellaModo', 'relGrabado'] as const;

export const ESCENA_PARAMS: ParamDef[] = [
  p('camara', 'Cámara', 0, 2, 1, 1, { int: true, options: ['Órbita', 'Vuelo por un camino', 'Fija'], group: 'Módulos' }),
  p('trazado', 'Trazado', 0, 11, 0, 1, { int: true, options: ['Sólido', 'Translúcido (luz acumulada)', 'Denso (acumula la trampa)', 'Lámina 2D en el espacio', 'Pantalla 2D (solo el patrón)', 'Vidrio con espejos interiores', 'Nido de estrellas (volumen kaliset)', 'Brillo fractal (suma 1/d)', 'Relieve extruido (filigrana sobre un suelo)', 'Esmalte (esfera de red y muro giroide)', 'Túnel poligonal con paneles de luz', 'Túnel de lava con cable en espiral'], group: 'Módulos' }),
  p('acabado', 'Acabado del sólido', 0, 4, 0, 1, { int: true, options: ['Estudio (relieve y paneles)', 'Clásico (llave, cielo, contraluz)', 'Vidrio caliente', 'Oclusión por pasos', 'Conteo de pasos'], group: 'Módulos' }),
  p('coords', 'Coordenadas de superficie', 0, 2, 1, 1, { int: true, options: ['Espacio', 'Tubo (ángulo y profundidad)', 'Curva (a lo largo y a través)'], group: 'Módulos' }),
  p('patron', 'Patrón', 0, 18, 1, 1, { int: true, options: ['Liso', 'Azulejos (Voronoi)', 'Ruido', 'Subdivisión', 'Bandas', 'Cáusticas (agua)', 'Cubos isométricos (esferas y píxeles)', 'Cráteres con llamas', 'Aceite (octavas que giran)', 'Remolino de filamentos', 'Orbes que nacen y mueren', 'Kaliset 4D (capas con zoom)', 'Campo de Kali', 'Mandelbox 4D (color en capas)', 'Niebla con dos focos', 'Anillo de luz', 'Pentágonos de El Cairo', 'Bloques en rejilla triangular', 'Disco hiperbólico (Cayley)'], group: 'Módulos' }),
  p('estrellaModo', 'Estrella encima', 0, 2, 0, 1, { int: true, options: ['Sin estrella', 'Sumada', 'Multiplicando'], group: 'Módulos' }),
  p('colorPor', 'Color por', 0, 7, 0, 1, { int: true, options: ['Patrón', 'Trampa de órbita', 'Profundidad', 'Normal', 'Espectro exp·sin', 'Intensidad del patrón', 'Posición', 'Caras y aristas del operador'], group: 'Módulos' }),
  p('entorno', 'Entorno', 0, 4, 0, 1, { int: true, options: ['Paneles de luz', 'Cielo con franjas', 'Oscuro', 'Caja de luz con sol', 'Textura de ruido'], group: 'Módulos' }),
  p('luzModo', 'Luz', 0, 1, 1, 1, { int: true, options: ['Sol (dirección)', 'Lámpara que viaja con la cámara'], group: 'Módulos' }),
  p('suelo', 'Suelo', 0, 1, 0, 1, { int: true, options: ['Sin suelo', 'Baldosas'], group: 'Módulos' }),
  p('metrica', 'Métrica de las celdas', 0, 2, 0, 1, { int: true, options: ['Manhattan (rombos)', 'Euclídea (redondas)', 'Chebyshov (cuadradas)'], group: 'Módulos' }),
  // camera
  p('velocidad', 'Velocidad de vuelo', -6, 6, 1.5, 0.01, { safe: [0.5, 2], group: 'Cámara' }),
  p('tirones', 'Tirones', 0, 2, 0.5, 0.01, { group: 'Cámara' }),
  p('apego', 'Seguir el camino', 0, 1, 1, 0.01, { group: 'Cámara' }),
  p('alabeo', 'Alabeo', 0, 2, 0.22, 0.01, { safe: [0, 0.4], group: 'Cámara' }),
  p('alabeoV', 'Ritmo del alabeo', 0, 4, 0.35, 0.01, { group: 'Cámara' }),
  p('cabeceo', 'Cabeceo', 0, 1, 0, 0.01, { group: 'Cámara' }),
  p('oblicua', 'Proyección oblicua (cizalla)', 0, 1, 0, 0.01, { group: 'Cámara' }),
  p('yaw', 'Giro horizontal', -3.1416, 3.1416, 0, 0.01, { angle: true, group: 'Cámara' }),
  p('pitch', 'Inclinación', -1.5, 1.5, 0.3, 0.01, { group: 'Cámara' }),
  p('giro', 'Giro continuo', -2, 2, 0.15, 0.01, { group: 'Cámara' }),
  p('distancia', 'Distancia', 0.2, 30, 3.5, 0.01, { group: 'Cámara' }),
  p('focal', 'Focal', 0.3, 5, 1, 0.01, { group: 'Cámara' }),
  p('orto', 'Ortográfica', 0, 1, 0, 0.01, { group: 'Cámara' }),
  p('zoom', 'Escala ortográfica', -8, 8, 2, 0.01, { group: 'Cámara' }),
  p('ojoPez', 'Ojo de pez', 0, 2, 0, 0.01, { group: 'Cámara' }),
  p('camX', 'Cámara X', -20, 20, 0, 0.01, { group: 'Cámara' }),
  p('camY', 'Cámara Y', -20, 20, 0, 0.01, { group: 'Cámara' }),
  // tracer
  p('pasos', 'Pasos', 8, 200, 90, 1, { int: true, safe: [60, 110], group: 'Trazado' }),
  p('paso', 'Prudencia del paso', 0.1, 1.2, 0.8, 0.01, { group: 'Trazado' }),
  p('alcance', 'Alcance', 1, 500, 30, 0.1, { group: 'Trazado' }),
  p('umbral', 'Umbral de superficie', 0.0001, 0.02, 0.001, 0.0001, { group: 'Trazado' }),
  p('translucidez', 'Paso translúcido', 0.05, 1.5, 0.6, 0.01, { group: 'Trazado' }),
  p('brillo', 'Brillo acumulado', 0, 5, 1, 0.01, { group: 'Trazado' }),
  p('nucleo', 'Chispas de núcleo', 0, 5, 1, 0.01, { group: 'Trazado' }),
  p('oscurecer', 'Oscurecer lo lejano', 0, 2, 0.3, 0.01, { group: 'Trazado' }),
  p('decaimiento', 'Decaimiento de la densidad', 0, 2, 0.2, 0.001, { group: 'Trazado' }),
  p('densidad', 'Escala de la densidad', 1, 20000, 3750, 1, { group: 'Trazado' }),
  p('fondo', 'Opacidad del fondo', 0, 1, 1, 0.01, { group: 'Trazado' }),
  p('brilloMarcha', 'Brillo acumulado al acercarse', 0, 4, 0, 0.01, { group: 'Trazado' }),
  p('atravesar', 'Atravesar por dentro (translúcido)', 0, 1, 0, 0.01, { group: 'Trazado' }),
  p('panZoom', 'Zoom que respira', 0, 1, 0, 0.01, { group: 'Pantalla' }),
  p('panDistorsion', 'Distorsión de lente', 0, 1, 0, 0.001, { group: 'Pantalla' }),
  p('panVel', 'Desplazamiento', -2, 2, 0, 0.001, { group: 'Pantalla' }),
  p('panOnda', 'Vaivén del desplazamiento', 0, 4, 0, 0.01, { group: 'Pantalla' }),
  p('panGiro', 'Giro de la pantalla', -3.1416, 3.1416, 0, 0.01, { angle: true, group: 'Pantalla' }),
  p('isoCiclo', 'Duración del ciclo (s)', 2, 60, 20, 0.1, { group: 'Cubos isométricos' }),
  p('isoAgujero', 'Radio del agujero', 0.02, 0.5, 0.4, 0.001, { group: 'Cubos isométricos' }),
  p('isoEsfera', 'Radio de la esfera', 0.03, 0.45, 0.2, 0.001, { group: 'Cubos isométricos' }),
  p('isoAltura', 'Altura que sube la esfera', 0, 1, 0.4, 0.001, { group: 'Cubos isométricos' }),
  p('isoPixeles', 'Píxeles por cara', 2, 32, 10, 1, { int: true, group: 'Cubos isométricos' }),
  p('isoActividad', 'Actividad de los píxeles', 0, 3, 1, 0.01, { group: 'Cubos isométricos' }),
  p('isoBrillo', 'Brillo de la esfera', 0, 20, 8, 0.01, { group: 'Cubos isométricos' }),
  p('isoReflejo', 'Reflejo en los píxeles', 0, 1, 0.25, 0.01, { group: 'Cubos isométricos' }),
  p('isoCaras', 'Luz de las caras', 0, 3, 1, 0.01, { group: 'Cubos isométricos' }),
  p('causIter', 'Iteraciones', 1, 8, 5, 1, { int: true, group: 'Cáusticas' }),
  p('causFinura', 'Finura de las líneas', 0.0005, 0.05, 0.005, 0.0001, { group: 'Cáusticas' }),
  p('causCurva', 'Curva de intensidad', 0.3, 3, 1.4, 0.01, { group: 'Cáusticas' }),
  p('causContraste', 'Contraste', 1, 24, 8, 0.1, { group: 'Cáusticas' }),
  p('rebotes', 'Rebotes interiores', 1, 8, 6, 1, { int: true, group: 'Vidrio' }),
  p('ior', 'Índice de refracción', 0.5, 2, 0.9, 0.001, { group: 'Vidrio' }),
  p('esferaInterior', 'Esfera interior', 0, 3, 1, 0.01, { group: 'Vidrio' }),
  p('brilloAristas', 'Brillo de las aristas', 0, 10, 1, 0.01, { group: 'Vidrio' }),
  p('absorcion', 'Absorción (Beer)', 0, 4, 1, 0.01, { group: 'Vidrio' }),
  p('cargas', 'Cargas eléctricas', 0, 4, 0, 0.01, { group: 'Vidrio' }),
  p('cargaPeriodo', 'Separación de las cargas', 1, 40, 8, 0.1, { group: 'Vidrio' }),
  p('cargaVel', 'Velocidad de las cargas', -3, 3, 0.3333, 0.001, { group: 'Vidrio' }),
  p('refraccion', 'Índice del vidrio caliente', 1, 2.5, 1.35, 0.001, { group: 'Vidrio' }),
  p('cuerpo', 'Color propio del vidrio', 0, 0.6, 0.05, 0.001, { group: 'Vidrio' }),
  p('tinteBrillo', 'Brillos con la paleta', 0, 1, 0, 0.01, { group: 'Vidrio' }),
  p('panX', 'Desplazamiento fijo X', -10, 10, 0, 0.001, { group: 'Pantalla' }),
  p('panY', 'Desplazamiento fijo Y', -10, 10, 0, 0.001, { group: 'Pantalla' }),
  // craters
  p('craCapas', 'Capas', 1, 5, 3, 1, { int: true, group: 'Cráteres' }),
  p('craSepCerca', 'Separación (capa cercana)', 0.05, 2, 0.22, 0.001, { group: 'Cráteres' }),
  p('craSepLejos', 'Separación (capa lejana)', 0.05, 2, 0.42, 0.001, { group: 'Cráteres' }),
  p('craFilas', 'Repetir en filas', 0, 1, 0, 1, { int: true, group: 'Cráteres' }),
  p('craTamCerca', 'Tamaño (capa cercana)', 0.02, 1, 0.14, 0.001, { group: 'Cráteres' }),
  p('craTamLejos', 'Tamaño (capa lejana)', 0.02, 1, 0.34, 0.001, { group: 'Cráteres' }),
  p('craTerra', 'Ritmo de la terraformación', 0, 5, 0.8, 0.01, { group: 'Cráteres' }),
  p('craDeriva', 'Deriva de los cráteres', 0, 0.5, 0.05, 0.001, { group: 'Cráteres' }),
  p('craRadio', 'Radio del borde', 0.2, 1.2, 0.7, 0.001, { group: 'Cráteres' }),
  p('craRadioVar', 'Irregularidad del borde', 0, 0.5, 0.12, 0.001, { group: 'Cráteres' }),
  p('craAnillo', 'Finura del borde', 1, 80, 18, 0.1, { group: 'Cráteres' }),
  p('craLlama', 'Núcleo de la llama', 1, 100, 26, 0.1, { group: 'Cráteres' }),
  p('craHalo', 'Halo de la llama', 0.5, 30, 5.5, 0.01, { group: 'Cráteres' }),
  p('craLatido', 'Latido de la llama', 0, 20, 4.2, 0.01, { group: 'Cráteres' }),
  p('craRuido', 'Escala del ruido', 0.1, 5, 1, 0.01, { group: 'Cráteres' }),
  p('craCurvas', 'Curvas de nivel', 0, 30, 8, 0.1, { group: 'Cráteres' }),
  p('craLinea', 'Grosor de las curvas', 0.001, 0.25, 0.04, 0.001, { group: 'Cráteres' }),
  p('craLuzGiro', 'Giro de la luz', -3, 3, 0.5, 0.01, { group: 'Cráteres' }),
  p('craLuzLlama', 'Brillo de las llamas', 0, 4, 1, 0.01, { group: 'Cráteres' }),
  p('craTono', 'Compresión de luces', 0, 2, 0.28, 0.01, { group: 'Cráteres' }),
  // oil
  p('aceOct', 'Octavas', 1, 24, 15, 1, { int: true, group: 'Aceite' }),
  p('aceEscalaIni', 'Escala inicial', 0.2, 8, 2.2, 0.01, { group: 'Aceite' }),
  p('aceGanancia', 'Ganancia', 0.05, 1.5, 0.44, 0.001, { group: 'Aceite' }),
  p('aceCrec', 'Crecimiento de la escala', 0.8, 1.6, 1.07, 0.001, { group: 'Aceite' }),
  p('aceGiro', 'Giro por octava (°)', -180, 180, 30, 0.1, { group: 'Aceite' }),
  p('aceDerivaGiro', 'Giro de la deriva (°)', -90, 90, 5, 0.1, { group: 'Aceite' }),
  p('aceDerivaCrec', 'Crecimiento de la deriva', 0.5, 2, 1.232, 0.001, { group: 'Aceite' }),
  p('acePot', 'Potencia', 0.2, 10, 4.504, 0.001, { group: 'Aceite' }),
  p('aceContraste', 'Contraste', 0.01, 4, 0.5, 0.001, { group: 'Aceite' }),
  p('aceVel', 'Velocidad', -4, 4, 0.8, 0.01, { group: 'Aceite' }),
  p('aceSuave', 'Compresión exponencial', 0, 1, 0, 0.01, { group: 'Aceite' }),
  // whirl
  p('remIter', 'Iteraciones', 2, 40, 19, 1, { int: true, group: 'Remolino' }),
  p('remPaso', 'Crecimiento por vuelta', 0, 0.2, 0.03, 0.0005, { group: 'Remolino' }),
  p('remOnda', 'Frecuencia de la onda', 0, 30, 9, 0.01, { group: 'Remolino' }),
  p('remEmpuje', 'Empuje del vórtice (tanh)', 0, 0.05, 0.005, 0.0001, { group: 'Remolino' }),
  p('remExpansion', 'Expansión', -1, 1, 0.2, 0.001, { group: 'Remolino' }),
  p('remGiro', 'Giro', -0.5, 0.5, 0.02, 0.001, { group: 'Remolino' }),
  p('remBrillo', 'Exposición', 5, 2000, 200, 1, { group: 'Remolino' }),
  p('remVel', 'Velocidad', -2, 2, 0.21, 0.001, { group: 'Remolino' }),
  p('remEscala', 'Escala', 0.02, 2, 0.2, 0.001, { group: 'Remolino' }),
  // orbs
  p('orbN', 'Número de orbes', 1, 96, 45, 1, { int: true, group: 'Orbes' }),
  p('orbTam', 'Tamaño', 0.005, 1, 0.1, 0.001, { group: 'Orbes' }),
  p('orbVida', 'Duración de la vida (s)', 0.2, 20, 2, 0.01, { group: 'Orbes' }),
  p('orbFase', 'Salto entre orbes', 0, 12, 4.5, 0.01, { group: 'Orbes' }),
  p('orbAncho', 'Ancho del recorrido', 0, 3, 0.889, 0.001, { group: 'Orbes' }),
  p('orbAlto', 'Alto del recorrido', 0, 3, 0.5, 0.001, { group: 'Orbes' }),
  p('orbCaida', 'Caída del brillo', -1, 1, 0.1, 0.001, { group: 'Orbes' }),
  p('orbDesfase', 'Desfase de las vidas', 0, 4, 0.5, 0.001, { group: 'Orbes' }),
  p('orbFiltro', 'Filtro cian', 0, 1, 0, 0.01, { group: 'Orbes' }),
  // 4D kaliset
  p('k4Iter', 'Iteraciones', 1, 40, 27, 1, { int: true, group: 'Kaliset 4D' }),
  p('k4Capa', 'Separación de las capas', 0.02, 0.5, 0.06, 0.001, { group: 'Kaliset 4D' }),
  p('k4Zoom', 'Velocidad del zoom', -20, 20, 3, 0.01, { group: 'Kaliset 4D' }),
  p('k4Escala', 'Escala', 1, 100, 28, 0.1, { group: 'Kaliset 4D' }),
  p('k4A', 'Constante A', 0, 14, 7, 0.001, { group: 'Kaliset 4D' }),
  p('k4B', 'Constante B', 0, 14, 6.3, 0.001, { group: 'Kaliset 4D' }),
  p('k4C', 'Constante C', 0, 14, 0.7, 0.001, { group: 'Kaliset 4D' }),
  p('k4Osc', 'Oscilación de A', 0, 2, 0.2, 0.001, { group: 'Kaliset 4D' }),
  p('k4Vel', 'Velocidad', -0.2, 0.2, 0.01, 0.0001, { group: 'Kaliset 4D' }),
  p('k4Brillo', 'Brillo', 0, 10, 1, 0.01, { group: 'Kaliset 4D' }),
  // Kali field
  p('kfIter', 'Iteraciones', 1, 24, 12, 1, { int: true, group: 'Campo de Kali' }),
  p('kfFuerza', 'Fuerza', 0.5, 30, 7, 0.01, { group: 'Campo de Kali' }),
  p('kfPeso', 'Caída del peso', 0.5, 40, 9, 0.01, { group: 'Campo de Kali' }),
  p('kfVel', 'Velocidad del ruido', -1, 1, 0.1, 0.001, { group: 'Campo de Kali' }),
  p('kfX', 'Desplazamiento X', -2, 1, -0.9, 0.001, { group: 'Campo de Kali' }),
  p('kfY', 'Desplazamiento Y', -2, 1, -1, 0.001, { group: 'Campo de Kali' }),
  p('kfZ', 'Desplazamiento Z', -2, 1, -1, 0.001, { group: 'Campo de Kali' }),
  p('kfDiv', 'Divisor del ruido', 0.3, 5, 1.275, 0.001, { group: 'Campo de Kali' }),
  p('kfBrillo', 'Brillo', 0.5, 20, 5, 0.01, { group: 'Campo de Kali' }),
  p('kfCorte', 'Corte', 0, 4, 0.8, 0.01, { group: 'Campo de Kali' }),
  // 4D mandelbox
  p('m4Iter', 'Iteraciones', 1, 20, 11, 1, { int: true, group: 'Mandelbox 4D' }),
  p('m4Giro', 'Giro', -2, 2, 0.2, 0.001, { group: 'Mandelbox 4D' }),
  p('m4Torsion', 'Torsión con la profundidad', -4, 4, 1, 0.01, { group: 'Mandelbox 4D' }),
  p('m4A', 'Escala de xyz', 0.2, 2, 0.8, 0.001, { group: 'Mandelbox 4D' }),
  p('m4B', 'Escala de yzw', 0.2, 2, 0.9, 0.001, { group: 'Mandelbox 4D' }),
  p('m4C', 'Escala de zwx', 0.2, 2.5, 1.3, 0.001, { group: 'Mandelbox 4D' }),
  p('m4Capas', 'Capas', 1, 8, 3, 1, { int: true, group: 'Mandelbox 4D' }),
  p('m4Sep', 'Separación de las capas', 0.05, 3, 0.6, 0.001, { group: 'Mandelbox 4D' }),
  p('m4Dist', 'Distancia de la cámara', 0.5, 12, 4, 0.01, { group: 'Mandelbox 4D' }),
  p('m4Caida', 'Caída entre capas', 0.2, 10, 1.8, 0.01, { group: 'Mandelbox 4D' }),
  p('m4Zoom', 'Zoom', 0.2, 8, 2, 0.01, { group: 'Mandelbox 4D' }),
  p('m4Gamma', 'Gamma', 0.1, 2, 0.45, 0.001, { group: 'Mandelbox 4D' }),
  p('m4Suavizado', 'Suavizado de bordes', 0, 1, 1, 1, { int: true, group: 'Mandelbox 4D' }),
  // focus fog
  p('fcOct', 'Octavas', 1, 8, 4, 1, { int: true, group: 'Focos' }),
  p('fcZoom', 'Zoom', 0.2, 10, 2.5, 0.01, { group: 'Focos' }),
  p('fcGiro', 'Giro', -3, 3, 0.6667, 0.001, { group: 'Focos' }),
  p('fcBajo', 'Graves (latido)', 0.2, 5, 1.5, 0.01, { group: 'Focos' }),
  p('fcVel', 'Velocidad de los focos', -5, 5, 1.5, 0.01, { group: 'Focos' }),
  p('fcAncho', 'Recorrido horizontal', 0, 4, 1.778, 0.001, { group: 'Focos' }),
  p('fcFoco1', 'Foco cálido', 0, 10, 2, 0.01, { group: 'Focos' }),
  p('fcFoco2', 'Foco frío', 0, 10, 4, 0.01, { group: 'Focos' }),
  // light ring
  p('anRadio', 'Radio', 0.05, 1.5, 0.5, 0.001, { group: 'Anillo de luz' }),
  p('anVar', 'Irregularidad', 0, 0.8, 0.25, 0.001, { group: 'Anillo de luz' }),
  p('anRuido', 'Escala del ruido', 0.05, 5, 0.65, 0.001, { group: 'Anillo de luz' }),
  p('anRuidoVel', 'Velocidad del ruido', 0, 60, 23.5, 0.01, { group: 'Anillo de luz' }),
  p('anVaiven', 'Vaivén del radio', 0, 2, 1, 0.01, { group: 'Anillo de luz' }),
  p('anLuz', 'Caída de la luz', 0.5, 60, 10, 0.01, { group: 'Anillo de luz' }),
  p('anPuntoVel', 'Velocidad del destello', -6, 6, -1, 0.01, { group: 'Anillo de luz' }),
  p('anColorGiro', 'Giro del color', -8, 8, 2, 0.01, { group: 'Anillo de luz' }),
  // star nest
  p('snIter', 'Iteraciones', 1, 30, 12, 1, { int: true, group: 'Nido de estrellas' }),
  p('snPliegue', 'Parámetro del pliegue', 0.2, 1, 0.53, 0.001, { group: 'Nido de estrellas' }),
  p('snPasos', 'Pasos de volumen', 1, 40, 20, 1, { int: true, group: 'Nido de estrellas' }),
  p('snPaso', 'Longitud del paso', 0.01, 0.5, 0.1, 0.001, { group: 'Nido de estrellas' }),
  p('snInicio', 'Inicio del rayo', 0, 2, 0.1, 0.001, { group: 'Nido de estrellas' }),
  p('snZoom', 'Zoom', 0.05, 4, 0.8, 0.001, { group: 'Nido de estrellas' }),
  p('snDirZ', 'Profundidad de la mirada', 0.001, 3, 1, 0.001, { group: 'Nido de estrellas' }),
  p('snTesela', 'Tesela', 0.1, 3, 0.85, 0.001, { group: 'Nido de estrellas' }),
  p('snBrillo', 'Brillo de las estrellas', 0, 0.01, 0.0015, 0.00001, { group: 'Nido de estrellas' }),
  p('snMateria', 'Materia oscura', 0, 1, 0.3, 0.001, { group: 'Nido de estrellas' }),
  p('snCorte', 'Paso de la materia oscura', 0.5, 2, 1.2, 0.001, { group: 'Nido de estrellas' }),
  p('snDesvanecer', 'Desvanecer con la distancia', 0.3, 1, 0.73, 0.001, { group: 'Nido de estrellas' }),
  p('snSaturacion', 'Saturación', 0, 2, 0.85, 0.001, { group: 'Nido de estrellas' }),
  p('snGiro', 'Giro del pliegue', -0.5, 0.5, 0.01, 0.0001, { group: 'Nido de estrellas' }),
  p('snExposicion', 'Exposición', 0.001, 0.1, 0.01, 0.0001, { group: 'Nido de estrellas' }),
  p('snX', 'Origen X', -10, 10, 1, 0.001, { group: 'Nido de estrellas' }),
  p('snY', 'Origen Y', -10, 10, 0.5, 0.001, { group: 'Nido de estrellas' }),
  p('snZ', 'Origen Z', -10, 10, 0.5, 0.001, { group: 'Nido de estrellas' }),
  p('snVel', 'Viaje', -0.1, 0.1, 0, 0.0001, { group: 'Nido de estrellas' }),
  p('snSectores', 'Sectores del origen', 0, 12, 0, 1, { int: true, group: 'Nido de estrellas' }),
  p('snSectorEscala', 'Escala de los sectores', 0.2, 4, 2, 0.01, { group: 'Nido de estrellas' }),
  p('snOnda', 'Onda del origen', 0, 0.3, 0, 0.001, { group: 'Nido de estrellas' }),
  p('snOndaFrec', 'Frecuencia de la onda', 0, 40, 8, 0.01, { group: 'Nido de estrellas' }),
  p('snOndaVel', 'Velocidad de la onda', -10, 10, 2, 0.01, { group: 'Nido de estrellas' }),
  p('snDesplaza', 'El patrón desplaza el origen', -2, 2, 0, 0.001, { group: 'Nido de estrellas' }),
  p('snPliegueDesplaza', 'El patrón desplaza el pliegue', -2, 2, 0, 0.001, { group: 'Nido de estrellas' }),
  p('snPatronMult', 'El patrón tiñe el volumen', 0, 1, 0, 0.01, { group: 'Nido de estrellas' }),
  p('snCampo', 'Campo de Kali modula', 0, 1, 0, 0.01, { group: 'Nido de estrellas' }),
  p('snInicioCampo', 'El ruido marca el inicio', 0, 1, 0, 0.01, { group: 'Nido de estrellas' }),
  p('snCenir', 'Ceñir a la geometría', 0, 20, 0, 0.01, { group: 'Nido de estrellas' }),
  p('snPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Nido de estrellas' }),
  // fractal glow
  p('gloDiv', 'Divisor del brillo', 100, 50000, 8000, 1, { group: 'Brillo fractal' }),
  p('gloRitmo', 'Ritmo del color', 0, 1, 0.1, 0.0001, { group: 'Brillo fractal' }),
  p('gloSat', 'Saturación', 0, 1, 0.717, 0.001, { group: 'Brillo fractal' }),
  p('gloRepetir', 'Repetición del espacio', 0, 100, 20, 0.1, { group: 'Brillo fractal' }),
  p('gloPantalla', 'La pantalla dobla el fractal', 0, 1, 0, 0.01, { group: 'Brillo fractal' }),
  p('gloPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Brillo fractal' }),
  p('gloMin', 'Distancia mínima (tope del brillo)', 0.00001, 0.05, 0.00001, 0.00001, { group: 'Brillo fractal' }),
  // screen ripple
  p('ondaAmp', 'Amplitud de la onda', 0, 1, 0, 0.001, { group: 'Onda de pantalla' }),
  p('ondaFrec', 'Frecuencia (× π)', 0.5, 60, 15, 0.01, { group: 'Onda de pantalla' }),
  p('ondaVel', 'Velocidad', -30, 30, 10, 0.01, { group: 'Onda de pantalla' }),
  p('ondaVaiven', 'Vaivén del centro', 0, 0.5, 0, 0.001, { group: 'Onda de pantalla' }),
  p('ondaY', 'Altura del centro', -0.5, 0.5, 0, 0.001, { group: 'Onda de pantalla' }),
  // happy star
  p('estrella', 'Intensidad', 0, 40, 1, 0.0001, { group: 'Estrella' }),
  p('estrellaPatron', 'Teñida por el patrón', 0, 1, 0, 0.01, { group: 'Estrella' }),
  p('estrellaEscala', 'Escala', -10, 10, 1, 0.001, { group: 'Estrella' }),
  p('estrellaAspecto', 'Estiramiento vertical', 0.2, 4, 1, 0.001, { group: 'Estrella' }),
  p('estrellaPulso', 'Pulso del tamaño', -1, 1, 0, 0.001, { group: 'Estrella' }),
  p('estrellaPulsoFrec', 'Ritmo del pulso', 0, 10, 2, 0.01, { group: 'Estrella' }),
  p('estrellaLatido', 'Latido de las puntas', 0, 0.5, 0.1, 0.001, { group: 'Estrella' }),
  p('estrellaFrec', 'Ritmo del latido', 0, 40, 12, 0.01, { group: 'Estrella' }),
  p('estR', 'Rojo', 0, 2, 0.55, 0.001, { group: 'Estrella' }),
  p('estG', 'Verde', 0, 2, 0.17, 0.001, { group: 'Estrella' }),
  p('estB', 'Azul', 0, 2, 0.69, 0.001, { group: 'Estrella' }),
  p('estrellaPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Estrella' }),
  // Cairo pentagons
  p('caiEscala', 'Escala de la teselación', 0.1, 2, 0.5, 0.001, { group: 'Pentágonos de El Cairo' }),
  p('caiSesgo', 'Sesgo de los vértices', 0, 2, 1, 0.001, { group: 'Pentágonos de El Cairo' }),
  p('caiPivote', 'Separación de los pivotes', 0, 3, 1, 0.001, { group: 'Pentágonos de El Cairo' }),
  p('caiRuedas', 'Proporción de ruedas', 0, 1, 0.5, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiRueda', 'Radio de la rueda', 0.01, 0.2, 0.07, 0.001, { group: 'Pentágonos de El Cairo' }),
  p('caiPeriodo', 'Periodo del giro (s)', 0.5, 30, 8, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiSuave', 'Suavizado de las aristas', 0.001, 0.05, 0.008, 0.0005, { group: 'Pentágonos de El Cairo' }),
  p('caiRelieve', 'Relieve', 0, 3, 0.75, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiLuz', 'Vaivén de la luz', 0, 3, 1, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiLineas', 'Densidad de las rayas', 10, 400, 100, 1, { group: 'Pentágonos de El Cairo' }),
  p('caiAmbiente', 'Luz ambiente', 0, 3, 1, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiTonos', 'Dispersión del color (÷)', 1, 12, 4.5, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiTono', 'Tono', -3.2, 3.2, 0, 0.01, { group: 'Pentágonos de El Cairo' }),
  p('caiVel', 'Deriva', -4, 4, 1, 0.01, { group: 'Pentágonos de El Cairo' }),
  // triangle blocks
  p('bloEscala', 'Escala de la rejilla', 0.08, 1.5, 0.3333, 0.001, { group: 'Bloques' }),
  p('bloGiro', 'Giro de los rayos', -0.5, 0.5, -0.0982, 0.001, { group: 'Bloques' }),
  p('bloMenor', 'Bloque pequeño (× lado)', 0.02, 0.5, 0.1667, 0.001, { group: 'Bloques' }),
  p('bloMayor', 'Bloque grande (× lado)', 0.02, 0.6, 0.3077, 0.001, { group: 'Bloques' }),
  p('bloColor', 'Esquema de color', 0, 4, 0, 1, { int: true, options: ['Primarios y gris', 'Secundarios y gris', 'Rojo y colores', 'Tierra', 'Grises'], group: 'Bloques' }),
  p('bloLapiz', 'Trazo de lápiz', 0, 1, 1, 1, { int: true, group: 'Bloques' }),
  p('bloAristas', 'Aristas interiores', 0, 1, 1, 1, { int: true, group: 'Bloques' }),
  p('bloSombra', 'Oclusión falsa', 0, 1, 1, 1, { int: true, group: 'Bloques' }),
  p('bloLatido', 'Ritmo del tamaño', 0, 6, 1, 0.01, { group: 'Bloques' }),
  p('bloVel', 'Deriva', -4, 4, 1, 0.01, { group: 'Bloques' }),
  // extruded relief
  p('relGrabado', 'Dibujo en relieve', 0, 1, 0, 1, { int: true, options: ['Filigrana hexagonal', 'Pentágonos de El Cairo'], group: 'Relieve extruido' }),
  p('relTam', 'Tamaño del hexágono', 0.1, 2, 0.5, 0.001, { group: 'Relieve extruido' }),
  p('relLinea', 'Grosor de las líneas', 0.002, 0.05, 0.01, 0.0005, { group: 'Relieve extruido' }),
  p('relPunto', 'Tamaño de los remaches (× línea)', 0.5, 4, 1.25, 0.01, { group: 'Relieve extruido' }),
  p('relAnillo', 'Anillo central (× radio)', 0.1, 0.9, 0.375, 0.001, { group: 'Relieve extruido' }),
  p('relCurva', 'Curvatura de los arcos', 1.5, 8, 3, 0.01, { group: 'Relieve extruido' }),
  p('relPuntosAnillo', 'Remaches del anillo', 6, 96, 36, 6, { int: true, group: 'Relieve extruido' }),
  p('relPuntosArco', 'Remaches de los arcos', 12, 240, 108, 12, { int: true, group: 'Relieve extruido' }),
  p('relDetalle', 'Detalle interior', 0, 1, 1, 1, { int: true, group: 'Relieve extruido' }),
  p('relAltoLinea', 'Altura de las líneas', 0.005, 0.15, 0.03, 0.001, { group: 'Relieve extruido' }),
  p('relAltoPunto', 'Altura de los remaches', 0.005, 0.15, 0.04, 0.001, { group: 'Relieve extruido' }),
  p('relVel', 'Velocidad de la cámara', -2, 2, 0.25, 0.001, { group: 'Relieve extruido' }),
  p('relRumbo', 'Rumbo (°)', -180, 180, 30, 0.1, { group: 'Relieve extruido' }),
  p('relAltura', 'Altura de la cámara', 0.15, 4, 0.75, 0.001, { group: 'Relieve extruido' }),
  p('relRetroceso', 'Retroceso de la cámara', -2, 2, 0.24, 0.001, { group: 'Relieve extruido' }),
  p('relFOV', 'Campo de visión', 0.3, 3, 1.0718, 0.001, { group: 'Relieve extruido' }),
  p('relLente', 'Distorsión de lente', -0.5, 0.5, 0.1, 0.001, { group: 'Relieve extruido' }),
  p('relCromo', 'Oro → cromo', 0, 1, 0, 0.01, { group: 'Relieve extruido' }),
  p('relPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Relieve extruido' }),
  p('relRugoso', 'Rugosidad', 0.02, 1, 0.25, 0.001, { group: 'Relieve extruido' }),
  p('relSombra', 'Dureza de la sombra', 1, 64, 16, 0.1, { group: 'Relieve extruido' }),
  p('relReflejo', 'Reflejo del metal', 0, 40, 16, 0.1, { group: 'Relieve extruido' }),
  p('relRetro', 'Luz de rebote', 0, 20, 8, 0.01, { group: 'Relieve extruido' }),
  // enamel
  p('esmMuroZ', 'Distancia del muro', 1.5, 8, 3, 0.01, { group: 'Esmalte' }),
  p('esmGiroide', 'Escala del giroide', 0.5, 12, 3.1416, 0.001, { group: 'Esmalte' }),
  p('esmMarco', 'Grosor del marco', 0.02, 0.5, 0.14, 0.001, { group: 'Esmalte' }),
  p('esmVaiven', 'Balanceo del muro', 0, 0.8, 0.0982, 0.001, { group: 'Esmalte' }),
  p('esmBola', 'Radio de la esfera', 0.3, 2, 1.1, 0.001, { group: 'Esmalte' }),
  p('esmRedFrec', 'Frecuencia de la red', 1, 30, 9, 0.01, { group: 'Esmalte' }),
  p('esmRedVel', 'Velocidad de la red', -3, 3, 0.25, 0.001, { group: 'Esmalte' }),
  p('esmRedAncho', 'Grosor de la red', 0.002, 0.1, 0.02, 0.0005, { group: 'Esmalte' }),
  p('esmRedUmbral', 'Umbral de la red', -1, 1, 0.35, 0.001, { group: 'Esmalte' }),
  p('esmCapa', 'Grosor de la capa interior', 0.02, 0.4, 0.1, 0.001, { group: 'Esmalte' }),
  p('esmGiroXY', 'Giro XY', -3, 3, 0.25, 0.001, { group: 'Esmalte' }),
  p('esmGiroYZ', 'Giro YZ', -3, 3, 0.5, 0.001, { group: 'Esmalte' }),
  p('esmForma', 'La geometría del programa sustituye a la esfera', 0, 1, 0, 1, { int: true, group: 'Esmalte' }),
  p('esmDist', 'Distancia de la cámara', 1, 8, 3, 0.01, { group: 'Esmalte' }),
  p('esmFocal', 'Focal', 0.3, 3, 0.9, 0.001, { group: 'Esmalte' }),
  p('esmEsmalte', 'Color del esmalte', 0, 2, 0, 1, { int: true, options: ['Rosa y amarillo', 'Azulado', 'Verdoso'], group: 'Esmalte' }),
  p('esmOro', 'Platino → oro', 0, 1, 0, 0.01, { group: 'Esmalte' }),
  p('esmPaleta', 'Esmalte de la paleta', 0, 1, 0, 0.01, { group: 'Esmalte' }),
  p('esmSSS', 'Dispersión interna', 0, 4, 1, 0.01, { group: 'Esmalte' }),
  p('esmTex', 'Escala de la textura', 0.05, 2, 0.3333, 0.001, { group: 'Esmalte' }),
  // hyperbolic disc
  p('cayAncho', 'Ancho de la baldosa', 0.2, 4, 1.1547, 0.001, { group: 'Disco hiperbólico' }),
  p('cayAlto', 'Alto de la fila', 0.1, 2, 0.57735, 0.001, { group: 'Disco hiperbólico' }),
  p('cayRedondeo', 'Redondeo (× ancho)', 0, 0.5, 0.1, 0.001, { group: 'Disco hiperbólico' }),
  p('cayAgujero', 'Agujero central', 0, 0.3, 0.05, 0.001, { group: 'Disco hiperbólico' }),
  p('cayEspejo', 'Espejo en el eje vertical', 0, 1, 1, 1, { int: true, group: 'Disco hiperbólico' }),
  p('caySemiplano', 'Modelo del semiplano', 0, 1, 0, 1, { int: true, group: 'Disco hiperbólico' }),
  p('cayZoom', 'Periodo del zoom (0 sin zoom)', 0, 4, 0, 0.001, { group: 'Disco hiperbólico' }),
  p('cayVel', 'Velocidad de las filas', -4, 4, 1, 0.01, { group: 'Disco hiperbólico' }),
  p('cayBorde', 'Grosor de la junta', 0.001, 0.05, 0.01, 0.0005, { group: 'Disco hiperbólico' }),
  p('cayDisco', 'Escala del disco', 0.5, 3, 1.1, 0.001, { group: 'Disco hiperbólico' }),
  p('cayColor', 'Color de las filas', 0, 3, 1, 1, { int: true, options: ['Rojo', 'Azul', 'Verde', 'Gris'], group: 'Disco hiperbólico' }),
  p('cayInterior', 'Color solo dentro del disco', 0, 1, 1, 1, { int: true, group: 'Disco hiperbólico' }),
  p('cayVineta', 'Viñeta rectangular', 0, 1, 0.4, 0.01, { group: 'Disco hiperbólico' }),
  // polygon tunnel
  p('tpLados', 'Lados del polígono', 3, 8, 3, 1, { int: true, group: 'Túnel poligonal' }),
  p('tpRadio', 'Radio', 1.5, 6, 3, 0.01, { group: 'Túnel poligonal' }),
  p('tpSegmento', 'Largo del segmento', 0.5, 6, 2, 0.01, { group: 'Túnel poligonal' }),
  p('tpTorsion', 'Giro por segmento', -1.6, 1.6, 0.5236, 0.001, { group: 'Túnel poligonal' }),
  p('tpVentana', 'Celda de los paneles', 0.2, 2, 0.6667, 0.001, { group: 'Túnel poligonal' }),
  p('tpVentanaTam', 'Tamaño de la ventana', 0.05, 0.6, 0.25, 0.001, { group: 'Túnel poligonal' }),
  p('tpSubdiv', 'Paneles subdivididos', 0, 1, 0.5, 0.01, { group: 'Túnel poligonal' }),
  p('tpApagadas', 'Luces apagadas', 0, 1, 0.35, 0.01, { group: 'Túnel poligonal' }),
  p('tpTubos', 'Tubos', 1, 16, 6, 1, { int: true, group: 'Túnel poligonal' }),
  p('tpTuboR', 'Grosor de los tubos', 0.01, 0.3, 0.075, 0.001, { group: 'Túnel poligonal' }),
  p('tpTuboAnillo', 'Distancia de los tubos', 0.5, 4, 1.85, 0.01, { group: 'Túnel poligonal' }),
  p('tpMarco', 'Marco', 0.01, 0.3, 0.05, 0.001, { group: 'Túnel poligonal' }),
  p('tpCurva', 'Curvas del camino', 0, 3, 0, 0.01, { group: 'Túnel poligonal' }),
  p('tpVel', 'Velocidad', -10, 10, 4, 0.01, { group: 'Túnel poligonal' }),
  p('tpFOV', 'Campo de visión', 0.3, 2.5, 1.0472, 0.001, { group: 'Túnel poligonal' }),
  p('tpInclina', 'Inclinación de la mirada', -1.6, 1.6, 1, 0.001, { group: 'Túnel poligonal' }),
  p('tpGiro', 'Giro de la mirada', -2, 2, 0.5, 0.001, { group: 'Túnel poligonal' }),
  p('tpBrillo', 'Brillo de los paneles', 0, 4, 1, 0.01, { group: 'Túnel poligonal' }),
  p('tpPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Túnel poligonal' }),
  p('tpPasos', 'Pasos del rayo', 40, 180, 180, 1, { int: true, group: 'Túnel poligonal' }),
  // lava tunnel
  p('lavSuperficie', 'Superficie', 0, 3, 1, 1, { int: true, options: ['Celular', 'Giroide', 'Dos giroides', 'Giroide inverso'], group: 'Túnel de lava' }),
  p('lavForma', 'Sección del túnel', 0, 4, 0, 1, { int: true, options: ['Redonda', 'Cuadrada', 'Octogonal', 'Hexagonal', 'Rombo'], group: 'Túnel de lava' }),
  p('lavRadio', 'Radio del túnel', 0.3, 3, 1, 0.01, { group: 'Túnel de lava' }),
  p('lavCrater1', 'Cráteres grandes', 0, 1, 1, 0.01, { group: 'Túnel de lava' }),
  p('lavCrater2', 'Cráteres pequeños', 0, 1, 1, 0.01, { group: 'Túnel de lava' }),
  p('lavEspiral', 'Vueltas del cable', -2, 2, 0.5, 0.001, { group: 'Túnel de lava' }),
  p('lavEspiralR', 'Radio de la espiral', 0, 2, 0.95, 0.001, { group: 'Túnel de lava' }),
  p('lavLuces', 'Separación de las luces', 0.1, 2, 0.5, 0.001, { group: 'Túnel de lava' }),
  p('lavCable', 'Grosor del cable', 0.005, 0.15, 0.025, 0.001, { group: 'Túnel de lava' }),
  p('lavBrillo', 'Caída del brillo del cable', 2, 200, 32, 0.1, { group: 'Túnel de lava' }),
  p('lavBrilloInt', 'Caída del brillo interior', 8, 600, 128, 0.1, { group: 'Túnel de lava' }),
  p('lavPulso', 'Ritmo del pulso', -12, 12, 4, 0.01, { group: 'Túnel de lava' }),
  p('lavCurva', 'Curvas del camino', 0, 3, 1, 0.01, { group: 'Túnel de lava' }),
  p('lavVel', 'Velocidad', -10, 10, 4, 0.01, { group: 'Túnel de lava' }),
  p('lavFOV', 'Campo de visión', 0.3, 2.5, 1.0472, 0.001, { group: 'Túnel de lava' }),
  p('lavPaleta', 'Color de la paleta', 0, 1, 0, 0.01, { group: 'Túnel de lava' }),
  p('lavPasos', 'Pasos del rayo', 32, 128, 128, 1, { int: true, group: 'Túnel de lava' }),
  // surface
  p('escala', 'Escala del patrón', 0.05, 20, 1.5, 0.01, { group: 'Superficie' }),
  p('sectores', 'Caleidoscopio (sectores)', 0, 24, 8, 1, { int: true, group: 'Superficie' }),
  p('escalaU', 'Escala a lo largo del ángulo', 0.1, 20, 5, 0.01, { group: 'Superficie' }),
  p('escalaV', 'Escala a lo largo de la profundidad', 0.1, 20, 1.8, 0.01, { group: 'Superficie' }),
  p('torsion', 'Torsión del patrón', -1, 1, 0.12, 0.001, { group: 'Superficie' }),
  p('derivaA', 'Deriva del patrón', -1, 1, 0.06, 0.001, { group: 'Superficie' }),
  p('deformacion', 'Deformación', 0, 1, 0.1, 0.001, { group: 'Superficie' }),
  p('animPatron', 'Animación del patrón', 0, 4, 0.6, 0.01, { group: 'Superficie' }),
  p('relieve', 'Relieve', 0, 3, 1, 0.01, { group: 'Superficie' }),
  p('rugosidad', 'Rugosidad (ruido)', 0, 3, 1, 0.01, { group: 'Superficie' }),
  p('bisel', 'Bisel de las celdas', 0, 3, 1, 0.01, { group: 'Superficie' }),
  p('junta', 'Ancho de la junta', 0.001, 0.6, 0.16, 0.001, { group: 'Superficie' }),
  p('juntaLuz', 'Luz en las juntas', 0, 4, 1.2, 0.01, { group: 'Superficie' }),
  p('destellos', 'Destellos', 0, 4, 1, 0.01, { group: 'Superficie' }),
  p('ondas', 'Ondas expansivas', 0, 3, 1, 0.01, { group: 'Superficie' }),
  p('niveles', 'Niveles de subdivisión', 1, 8, 5, 1, { int: true, group: 'Superficie' }),
  p('coloreadas', 'Regiones de color', 0, 1, 0.3, 0.01, { group: 'Superficie' }),
  p('borde', 'Grosor de los bordes', 0, 4, 1, 0.01, { group: 'Superficie' }),
  p('linea', 'Línea central', 0, 4, 1, 0.01, { group: 'Superficie' }),
  // colour
  p('tono', 'Desplazamiento de paleta', -2, 2, 0, 0.01, { group: 'Color' }),
  p('variedad', 'Variedad de color', 0, 4, 0.6, 0.01, { group: 'Color' }),
  p('blanco', 'Mezcla con blanco', 0, 1, 0.3, 0.01, { group: 'Color' }),
  p('tintePatron', 'Patrones: colores originales → paleta', 0, 1, 0, 0.01, { group: 'Color' }),
  // light
  p('luzX', 'Luz X', -3, 3, 0.6, 0.01, { group: 'Luz' }),
  p('luzY', 'Luz Y', -3, 3, 0.5, 0.01, { group: 'Luz' }),
  p('luzZ', 'Luz Z', -3, 3, -0.3, 0.01, { group: 'Luz' }),
  p('vaiven', 'Vaivén de la lámpara', 0, 4, 1, 0.01, { group: 'Luz' }),
  p('difuso', 'Difusa', 0, 4, 1.1, 0.01, { group: 'Luz' }),
  p('relleno', 'Relleno desde la cámara', 0, 2, 0.35, 0.01, { group: 'Luz' }),
  p('cielo', 'Luz de cielo', 0, 3, 1, 0.01, { group: 'Luz' }),
  p('sombras', 'Sombras', 0, 1, 1, 0.01, { group: 'Luz' }),
  p('sombraSuave', 'Suavidad de la sombra', 0.005, 0.3, 0.06, 0.001, { group: 'Luz' }),
  p('oclusion', 'Oclusión ambiental', 0, 1, 0, 0.01, { group: 'Luz' }),
  p('especular', 'Brillo especular', 0, 6, 2.2, 0.01, { group: 'Luz' }),
  p('brilloEsp', 'Dureza del brillo', 2, 400, 40, 1, { group: 'Luz' }),
  p('fresnel', 'Fresnel', 0, 2, 1, 0.01, { group: 'Luz' }),
  p('entornoInt', 'Reflejo del entorno', 0, 3, 1, 0.01, { group: 'Luz' }),
  p('dispersion', 'Dispersión cromática', 0, 1, 0.2, 0.01, { group: 'Luz' }),
  p('entornoGiro', 'Giro del entorno', -3.1416, 3.1416, 0, 0.01, { angle: true, group: 'Luz' }),
  p('entornoTinte', 'Entorno teñido con la paleta', 0, 1, 0, 0.01, { group: 'Luz' }),
  p('pelicula', 'Película fina (iridiscencia)', 0, 1, 0, 0.01, { group: 'Luz' }),
  p('temperatura', 'Sombras frías, luces cálidas', 0, 1, 1, 0.01, { group: 'Luz' }),
  // atmosphere
  p('niebla', 'Niebla', 0, 1, 0.085, 0.001, { group: 'Atmósfera' }),
  p('nieblaAnim', 'Niebla que se mueve', 0, 1, 1, 0.01, { group: 'Atmósfera' }),
  p('pulsos', 'Pulsos de luz', 0, 3, 1, 0.01, { group: 'Atmósfera' }),
  p('pulsoFrec', 'Separación de los pulsos', 0.05, 3, 0.55, 0.01, { group: 'Atmósfera' }),
  p('pulsoVel', 'Velocidad de los pulsos', -10, 10, 4, 0.01, { group: 'Atmósfera' }),
  p('pulsoNitidez', 'Nitidez de los pulsos (translúcido)', 0.5, 30, 7, 0.1, { group: 'Atmósfera' }),
  p('pulsoForma', 'Escala del frente de los pulsos (translúcido)', 0.05, 5, 1, 0.01, { group: 'Atmósfera' }),
  p('resplandor', 'Resplandor del fondo', 0, 4, 1, 0.01, { group: 'Atmósfera' }),
  p('sueloY', 'Altura del suelo', -5, 5, -0.62, 0.01, { group: 'Atmósfera' }),
  p('sueloEscala', 'Escala de las baldosas', 0.2, 20, 4, 0.01, { group: 'Atmósfera' }),
];

/** which parameter groups the modes use: the others are neither sent to the GPU nor shown */
const PATTERN_GROUPS: Record<string, number> = { 'Cáusticas': 5, 'Cubos isométricos': 6, 'Cráteres': 7, 'Aceite': 8, 'Remolino': 9, 'Orbes': 10, 'Kaliset 4D': 11, 'Mandelbox 4D': 13, 'Focos': 14, 'Anillo de luz': 15 };
const GROUP_OF = new Map(ESCENA_PARAMS.map(d => [d.key, d.group]));
export function escenaGroupUsed(group: string | undefined, modes: Record<string, number>): boolean {
  if (!group) return true;
  const m = (k: string) => Math.round(modes[k] ?? ESCENA_PARAMS.find(d => d.key === k)?.default ?? 0);
  const tr = m('trazado'), pat = m('patron');
  if (group in PATTERN_GROUPS) return pat === PATTERN_GROUPS[group];
  switch (group) {
    case 'Campo de Kali': return pat === 12 || tr === 6;
    case 'Pentágonos de El Cairo': return pat === 16 || (tr === 8 && m('relGrabado') === 1);
    case 'Bloques': return pat === 17;
    case 'Relieve extruido': return tr === 8;
    case 'Esmalte': return tr === 9;
    case 'Disco hiperbólico': return pat === 18;
    case 'Túnel poligonal': return tr === 10;
    case 'Túnel de lava': return tr === 11;
    case 'Pantalla': return tr === 4 || tr === 6;
    case 'Vidrio': return tr === 5 || m('acabado') === 2;
    case 'Nido de estrellas': return tr === 6;
    case 'Brillo fractal': return tr === 7;
    case 'Onda de pantalla': return tr === 7 || m('estrellaModo') > 0;
    case 'Estrella': return m('estrellaModo') > 0;
    // the screen tracers ignore the 3D camera (unless the tube coordinates read its speed), the volume
    // and the glow ignore lights and fog
    case 'Cámara': return (tr !== 4 || m('coords') === 1) && tr < 8;
    case 'Trazado': return tr !== 4 && tr !== 6 && tr < 8;
    case 'Luz': case 'Atmósfera': return tr !== 4 && tr !== 6 && tr < 7;
    default: return true;
  }
}
export const escenaParamUsed = (key: string, modes: Record<string, number>) => escenaGroupUsed(GROUP_OF.get(key), modes);

/** the module libraries a scene's modes need (emitted once per shader, only when some layer uses them) */
export function escenaLibraries(modes: Record<string, number>): string[] {
  const m = (k: string) => Math.round(modes[k] ?? ESCENA_PARAMS.find(d => d.key === k)?.default ?? 0);
  const tr = m('trazado'), pat = m('patron'), libs: string[] = [];
  if ((pat >= 7 && pat <= 15) || tr === 6 || tr === 7 || m('estrellaModo') > 0) libs.push('h2');
  if (pat >= 16 || tr >= 8) libs.push('h3');
  if (pat === 18 || tr === 10 || tr === 11) libs.push('h4');
  return libs;
}
export const ESCENA_LIBRARY: Record<string, string> = { h2: ESCENA_HELPERS2, h3: ESCENA_HELPERS3, h4: ESCENA_HELPERS4 };

/* GLSL helpers shared by every scene ------------------------------------------------------------ */
export const ESCENA_HELPERS = /* glsl */ `
float sxe_h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float sxe_h2(vec2 g){ g=fract(g*vec2(123.34,456.21)); g+=dot(g,g+45.32); return fract(g.x*g.y); }
float sxe_catrom(float t){
  float f=floor(t), x=t-f;
  float v0=sxe_h11(f), v1=sxe_h11(f+1.), v2=sxe_h11(f+2.), v3=sxe_h11(f+3.);
  float c2=-.5*v0+.5*v2, c3=v0-2.5*v1+2.*v2-.5*v3, c4=-.5*v0+1.5*v1-1.5*v2+.5*v3;
  return clamp(((c4*x+c3)*x+c2)*x+v1,0.,1.);
}
float sxe_vn(vec2 w){
  float r=0., A=.5;
  for(int i=0;i<3;i++){
    vec2 x=floor(w), f=fract(w); f=f*f*f*(f*(f*6.-15.)+10.);
    r+=A*mix(mix(sxe_h2(x),sxe_h2(x+vec2(1.,0.)),f.x),mix(sxe_h2(x+vec2(0.,1.)),sxe_h2(x+vec2(1.,1.)),f.x),f.y);
    w=mat2(.8,-.6,.6,.8)*w*1.9+vec2(1.7,9.2); A*=.45;
  }
  return r;
}
mat3 sxe_rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
mat3 sxe_rotX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
// isometric cubes on a hexagonal grid: a sphere that rises from a hole on each top face, blinking voxel
// pixels on the sides reflecting it (after "Memory spheres": Shane's minimal hex grid)
float sxe_h21(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float sxe_n2(vec2 f){ vec2 i=floor(f); f-=i; vec2 u=f*f*(3.-2.*f);
  return mix(mix(sxe_h21(i),sxe_h21(i+vec2(1.,0.)),u.x),mix(sxe_h21(i+vec2(0.,1.)),sxe_h21(i+vec2(1.,1.)),u.x),u.y); }
vec4 sxe_hex(vec2 p){ vec2 s=vec2(1.,1.7320508); vec4 hC=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;
  vec4 h=vec4(p-hC.xy*s,p-(hC.zw+.5)*s); return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,hC.xy):vec4(h.zw,hC.zw+.5); }
vec3 sxe_hexSqr(vec2 st,inout vec2 uf){
  vec3 r; uf=vec2(st.x+st.y*1.73,st.x-st.y*1.73)-.5;
  if(st.y>-abs(st.x)*.57777){ if(st.x>0.) r=vec3(fract(vec2(-st.x,(st.y+st.x/1.73)*.86)*2.),2.); else r=vec3(fract(vec2(st.x,(st.y-st.x/1.73)*.86)*2.),3.); }
  else r=vec3(fract(uf+.5),1.);
  return r;
}
vec4 sxe_isoSphere(vec4 hx,vec2 st,float sm,float t,vec3 BC,vec4 A,vec4 Bv){
  float k=A.x/20.;   // the timeline scales with the cycle
  float T=mod(t+sxe_h21(hx.zw*20.)*A.x,A.x)/k;
  float d=A.y*((T<3.)?sin(T*.52):((T<6.)?1.:((T<9.)?sin((9.-T)*.52):0.)));
  float y=A.w*((T<4.)?sin((T-1.)*.52):((T<5.5)?1.:((T<8.5)?sin((8.5-T)*.52):0.)))-.06;
  float f=(.9+sxe_n2(vec2(hx.x*50.+t*4.))*.3)*smoothstep(-.57,1.7,st.y-st.x);
  vec4 R=mix(vec4(0.),vec4(BC*f,1.),smoothstep(d+sm,d-sm,length(st)));
  R=mix(R,vec4(BC*.5,1.),smoothstep(sm,-sm,abs(length(st)-d)-.02)*smoothstep(0.,.02,d));
  f=sxe_n2(hx.xy*vec2(12.,7.)+vec2(0.,t*-4.))*.25+.5;
  float rs=A.z, rr=rs*.5;
  R=mix(R,vec4(mix(BC*Bv.z*f,vec3(.15,.1,.1),sin(T*.48-1.8))*(smoothstep(rr,rs,length(hx.xy+vec2(0.,y)))*.5+.5)*smoothstep(-.02,-.52,hx.y),1.),
    smoothstep(rs+sm,rs-sm,length(hx.xy+vec2(0.,y)))*((st.y-st.x>0.)?1.:smoothstep(d-.02+sm,d-.02-sm,abs(length(st)))));
  return R;
}
void sxe_isoPixel(float hh,float sm,vec2 st,vec2 s,float n,vec4 R,float t,vec3 BC,vec4 A,vec4 Bv,float faces,inout vec4 C){
  st=vec2(st.x,1.-st.y);
  float N=Bv.x, c=(N-1.)*.5, k=A.x/20.;
  vec2 lc=1.-fract(st*N), id=floor(st*N)+s;
  float b=((4.-n)*2.2+.8)*.05*faces, th=.05, T=mod(t+hh*A.x,A.x)/k;
  float d=((T<3.)?sin(T*.52):((T<6.5)?1.:((T<9.5)?sin((9.5-T)*.52):0.)))*A.y/.4;
  float f=min((pow(sxe_n2(id*hh*n+t*(.75+sxe_h21(id)*.15)),8.)*2.+(sxe_n2(id*.2+t*(.5+hh*n)*.5)-.1))*Bv.y
    *smoothstep(c*1.33,c*.44,length(id-c))*((n==1.)?smoothstep(d*N*.5,d*N*.5+N*.2,length(id-c)+.5):1.),.95);
  vec4 P=vec4(BC*(1.+hh*.75)*b,1.);
  if(s==vec2(0.)) C=mix(P*.7,P*.9,step(0.,lc.x-lc.y));
  vec2 m=s*2.-1.;
  if(s.x!=s.y) C=mix(C,mix(P*.7,P*.9,step(lc.x-lc.y,0.)),step(lc.x+lc.y,f+f)*((m.y==-1.)?step(lc.x-lc.y+1.,1.):step(1.,lc.x-lc.y+1.)));
  C=mix(C,P,smoothstep(f+sm*m.x,f-sm*m.x,lc.x)*smoothstep(f+sm*m.y,f-sm*m.y,lc.y));
  C=mix(C,mix(P*(.4+(f+pow(f,2.))*4.),R,Bv.w),smoothstep(f-(th-sm)*m.x,f-(th+sm)*m.x,lc.x)*smoothstep(f-(th-sm)*m.y,f-(th+sm)*m.y,lc.y));
}
vec4 sxe_iso(vec2 uv,float t,float sm,vec3 BC,vec4 A,vec4 Bv,float faces){
  vec4 C=vec4(0.), hx=sxe_hex(uv); vec2 s=vec2(0.);
  vec3 sqr=sxe_hexSqr(hx.xy,s);
  float n=sqr.z, hh=sxe_h21(hx.zw*20.);
  vec2 st=sqr.xy;
  vec4 R=n==1.?sxe_isoSphere(hx,st-vec2(.5),sm,t,BC,A,Bv):n==2.?sxe_isoSphere(hx+vec4(0.,-.6,.5,.5),s+vec2(0.,1.),.01,t,BC,A,Bv):sxe_isoSphere(hx+vec4(0.,-.6,-.5,.5),s+vec2(0.,1.),.01,t,BC,A,Bv);
  sxe_isoPixel(hh,sm,st,vec2(0.,0.),n,R,t,BC,A,Bv,faces,C); sxe_isoPixel(hh,sm,st,vec2(1.,0.),n,R,t,BC,A,Bv,faces,C);
  sxe_isoPixel(hh,sm,st,vec2(0.,1.),n,R,t,BC,A,Bv,faces,C); sxe_isoPixel(hh,sm,st,vec2(1.,1.),n,R,t,BC,A,Bv,faces,C);
  if(n==1.) C=mix(C,R,R.a);
  return C;
}
// environments, looked up by a reflected direction (view space: z towards the viewer is -z)
vec3 sxe_env(vec3 B,float mode,vec3 pa,vec3 pb,vec3 pc,float t);
/** the environment turned around the vertical and pulled toward the palette */
vec3 sxe_envX(vec3 B,float mode,vec3 pa,vec3 pb,vec3 pc,float t,float turn,float tint){
  float c=cos(turn), s=sin(turn);
  vec3 e=sxe_env(vec3(c*B.x-s*B.z,B.y,s*B.x+c*B.z),mode,pa,pb,pc,t);
  float l=dot(e,vec3(.3,.5,.2));
  return mix(e,sx_pal(pa,pb,pc,clamp(l*.8,0.,1.))*max(l,.05)*1.6,tint);
}
vec3 sxe_env(vec3 B,float mode,vec3 pa,vec3 pb,vec3 pc,float t){
  if(mode<.5){                                     // light panels (three soft boxes over a dim gradient)
    vec3 e=vec3(.02,.02,.05)+vec3(.15,.18,.35)*smoothstep(-.7,.9,B.y);
    vec3 v0=vec3(.14,.07,.26), v1=vec3(.04,.26,.22), v2=vec3(.3,.03,.2);
    vec2 w0=abs(B.xy-vec2(-.35+.1*sin(t*.2),.45))-v0.xy, w1=abs(B.xy-vec2(.5,.1+.05*cos(t*.17)))-v1.xy, w2=abs(B.xy-vec2(-.1,-.55))-v2.xy;
    e+=vec3(3.4,2.4,3.)*(1.-smoothstep(-v0.z,v0.z,max(w0.x,w0.y)));
    e+=vec3(3.2,2.7,2.8)*(1.-smoothstep(-v1.z,v1.z,max(w1.x,w1.y)));
    e+=vec3(3.,3.2,2.5)*(1.-smoothstep(-v2.z,v2.z,max(w2.x,w2.y)));
    return e;
  }
  if(mode<1.5){                                    // sky with two bright stripes
    vec3 e=mix(vec3(.12,.16,.25),vec3(.85,.92,1.),smoothstep(-.6,.8,B.y));
    e+=.8*smoothstep(.18,.02,abs(B.x*1.3+B.y*.7-.35))+.4*smoothstep(.1,.0,abs(B.x*.8-B.y*1.1+.5));
    return e;
  }
  if(mode<2.5) return mix(pa*.3,pb*.6,smoothstep(-.5,1.,B.y));    // dark: just the palette, low
  if(mode<3.5){                                    // a light box: glowing floor, a ceiling panel and a sun
    vec3 c=vec3(0.); float tp=6./max(abs(B.y),1e-3);
    if(B.y<0.) c+=pb*.5*exp(-.5*length((B*tp).xz));
    else { vec2 d2=abs((B*tp).xz)-vec2(5.,9.); float db=length(max(d2,0.))+min(max(d2.x,d2.y),0.)-3.;
      c+=pc*B.y*B.y*smoothstep(.25,0.,db)+.2*pc*exp(-.5*max(db,0.))+.05*sqrt(pc)*max(-db,0.); }
    c+=pa*vec3(1.,.45,.1)*.01/(1.001-dot(normalize(vec3(0.,-.196,.98)),B));
    return c;
  }
  vec3 n=max(abs(B)-.2,.001); n/=dot(n,vec3(1.));    // a noise texture seen triplanar, in palette colours
  float v=sxe_vn(B.zy*4.)*n.x+sxe_vn(B.xz*4.)*n.y+sxe_vn(B.xy*4.)*n.z;
  vec3 c=sx_pal(pa,pb,pc,v*1.6-.2);
  return smoothstep(0.,1.,c*c*1.6);
}
`;

/* program helpers ------------------------------------------------------------------------------- */
export const parseEscena = (s: string | undefined): EscenaProgram | null => {
  if (!s) return null;
  try { const v = JSON.parse(s); return v && v.forma && typeof v.forma.op === 'string' ? v : null; } catch { return null; }
};
/** the camera path: explicit, or the one feeding the first "Seguir camino" */
export function pathOf(prog: EscenaProgram): ProgNode | undefined {
  if (prog.camino) return prog.camino;
  const walk = (n: ProgNode): ProgNode | undefined => {
    if (n.op === 'dom.camino' && n.k?.[1]) return n.k[1];
    for (const c of n.k ?? []) { const r = walk(c); if (r) return r; }
    return undefined;
  };
  return walk(prog.forma);
}
/** cheaper copy for shadows and dense normals: fractals keep a share of their iterations */
function lodProgram(n: ProgNode, share: number): ProgNode {
  const p = { ...(n.p ?? {}) };
  if ((n.op === 'sdf.kifs' || n.op === 'sdf.inversion')) {
    const it = (p.iteraciones as number | undefined) ?? (n.op === 'sdf.kifs' ? 20 : 9);
    p.iteraciones = Math.max(2, Math.round(it * share));
  }
  return { ...n, p, ...(n.k ? { k: n.k.map(c => lodProgram(c, share)) } : {}) };
}
const withTime = (code: string, name: string, root: E, ret: string) =>
  usesTime(root) ? code : code.replace(`${ret} ${name}(vec3 p)`, `${ret} ${name}(vec3 p,float time)`);
const fieldFn = (f: FieldValue | null, name: string, fallback: string) => {
  if (!f) return `float ${name}(vec3 p,float time){ return ${fallback}; }`;
  const root = f.at(P);
  return withTime(toGLSL(root, name), name, root, 'float');
};
const exprFn = (root: E | undefined, name: string, fallback: string) =>
  root ? withTime(toGLSL(root, name), name, root, 'float') : `float ${name}(vec3 p,float time){ return ${fallback}; }`;

const g = (v: number) => { const s = String(+v.toPrecision(6)); return /[.e]/.test(s) ? s : s + '.'; };

/** a description for the inspector */
export function describeEscena(prog: EscenaProgram): string {
  const d = (n: ProgNode, depth = 0): string => {
    const label = getOp(n.op)?.label ?? n.op;
    return !n.k?.length || depth > 2 ? label : `${label} (${n.k.map(k => d(k, depth + 1)).join(', ')})`;
  };
  return d(prog.forma);
}

/* the generator --------------------------------------------------------------------------------- */
const cache = new Map<string, { name: string; code: string }>();
export const escenaKey = (text: string, modes: Record<string, number>) =>
  programHash(text + '|' + ESCENA_MODES.map(k => Math.round(modes[k] ?? 0)).join(','));

export function escenaFunction(text: string, modes: Record<string, number>): { name: string; code: string } {
  const key = escenaKey(text, modes);
  let c = cache.get(key);
  if (c) return c;
  const prog = parseEscena(text) ?? DEFAULT_ESCENA;
  const name = `shapeEscena_${key}`;
  c = { name, code: generate(name, prog, modes) };
  if (cache.size > 48) cache.delete(cache.keys().next().value!);
  cache.set(key, c);
  return c;
}

function generate(name: string, prog: EscenaProgram, M: Record<string, number>): string {
  const m = (k: typeof ESCENA_MODES[number]) => Math.round(M[k] ?? ESCENA_PARAMS.find(d => d.key === k)!.default);
  const camara = m('camara'), trazado = m('trazado'), coords = m('coords'), patron = m('patron'), colorPor = m('colorPor'),
    entorno = m('entorno'), luzModo = m('luzModo'), suelo = m('suelo'), metrica = m('metrica'), acabado = m('acabado'), estrellaModo = m('estrellaModo'), relGrabado = m('relGrabado');

  let field: FieldValue | null = null, lod: FieldValue | null = null;
  try { field = buildField(prog.forma); } catch { field = null; }
  try { lod = buildField(lodProgram(prog.forma, 0.3)); } catch { lod = field; }
  const root = field?.at(P);
  const pathNode = pathOf(prog);
  let path: VFieldValue | null = null;
  try { if (pathNode) { const v = buildField(pathNode as ProgNode) as unknown as VFieldValue; path = v.kind === 'vfield' ? v : null; } } catch { path = null; }
  const F = `${name}_f`, FL = `${name}_fl`, TR = `${name}_trap`, CU = `${name}_cu`, CV = `${name}_cv`, CW = `${name}_cw`, CR = `${name}_cr`, PT = `${name}_path`;
  const PL = `${name}_plane`, ED = `${name}_edge`, CO = `${name}_corner`, FA = `${name}_face`;
  const parts: string[] = [];
  parts.push(fieldFn(field, F, 'length(p)-1.'));
  parts.push(fieldFn(lod, FL, `${F}(p,time)`));
  parts.push(exprFn(root && auxOf(root, 'trap'), TR, '0.'));
  parts.push(exprFn(root && auxOf(root, 'u'), CU, 'p.x'));
  parts.push(exprFn(root && auxOf(root, 'v'), CV, `abs(${F}(p,time))`));
  parts.push(exprFn(root && auxOf(root, 'uw'), CW, '1.'));
  parts.push(exprFn(root && auxOf(root, 'vr'), CR, '1.'));
  parts.push(exprFn(root && auxOf(root, 'plane'), PL, `${F}(p,time)`));
  parts.push(exprFn(root && auxOf(root, 'edge'), ED, '1e3'));
  parts.push(exprFn(root && auxOf(root, 'corner'), CO, '1e3'));
  parts.push(exprFn(root && auxOf(root, 'face'), FA, '0.'));
  if (path) {
    const pr = path.at(P);
    const pv = withTime(toGLSL(pr, `${PT}v`), `${PT}v`, pr, 'vec3');
    parts.push(pv, `vec2 ${PT}(float z,float time){ return ${PT}v(vec3(0.,0.,z),time).xy; }`);
  } else parts.push(`vec2 ${PT}(float z,float time){ return vec2(0.); }`);
  if (trazado === 5) parts.push(`float ${name}_in(vec3 q,float time,float esf){ return min(min(-${PL}(q,time),${ED}(q,time)-5e-3),length(q)-esf); }`);

  const args = ESCENA_PARAMS.filter(d => escenaParamUsed(d.key, M)).map(d => `float P_${d.key}`).join(',');
  const unusedConsts = ESCENA_PARAMS.filter(d => !escenaParamUsed(d.key, M)).map(d => `const float P_${d.key}=${g(d.default)};`).join('');

  /* camera */
  const camera = camara === 0 ? `
  mat3 Rc=sxe_rotY(P_yaw+P_giro*t)*sxe_rotX(P_pitch);
  cf=Rc*vec3(0.,0.,1.); cr=Rc*vec3(1.,0.,0.); cu=Rc*vec3(0.,1.,0.);
  ro=-cf*P_distancia+(cr*P_camX+cu*P_camY)+(cr*u.x+cu*u.y)*P_zoom*P_orto;
  rd=normalize(mix(normalize(u.x*cr+u.y*cu+(P_focal-P_ojoPez*dot(u,u))*cf),cf,P_orto));`
    : camara === 1 ? `
  Q=t*P_velocidad+P_tirones*sin(t*.6);
  vec2 W=${PT}(Q,t), D=(${PT}(Q+.05,t)-${PT}(Q-.05,t))*10.;
  float rl=P_alabeo*(sin(t*P_alabeoV)+.3*sin(t*P_alabeoV*3.7));
  u*=mat2(cos(rl),-sin(rl),sin(rl),cos(rl));
  ro=vec3(W*P_apego+vec2(P_camX,P_camY),Q);
  cf=normalize(vec3(D*P_apego,1.)+vec3(-sin(t*.3)*P_cabeceo*1.33,cos(t*.4)*P_cabeceo,0.));
  cr=normalize(cross(vec3(0.,1.,0.),cf)); cu=cross(cf,cr);
  rd=normalize(u.x*cr+u.y*cu+(P_focal-P_ojoPez*dot(u,u))*cf);
  // oblique: the image plane stays across the world's depth axis and only its centre follows the path
  rd=normalize(mix(rd,normalize(vec3(u+D*P_apego*P_focal,P_focal)),P_oblicua));`
      : `
  ro=vec3(P_camX,P_camY,-P_distancia);
  cf=normalize(vec3(P_camX,P_camY,0.)*P_orto-ro);
  cf=sxe_rotY(P_yaw)*sxe_rotX(P_pitch)*cf;
  cr=normalize(cross(vec3(0.,1.,0.),cf)); cu=cross(cf,cr);
  vec3 pdir=normalize(u.x*cr+u.y*cu+(P_focal-P_ojoPez*dot(u,u))*cf);
  ro+=(u.x*cr+u.y*cu)*P_zoom*P_orto;
  rd=normalize(mix(pdir,cf,P_orto));`;

  /* light */
  const lightAt = luzModo === 0
    ? `vec3 Ld=normalize(vec3(P_luzX,P_luzY,P_luzZ)); float Ldist=6.;`
    : `vec3 lp=ro+cr*P_luzX*sin(.4*t*P_vaiven)+cu*P_luzY*cos(.33*t*P_vaiven)+cf*P_luzZ; vec3 Ld=lp-pos; float Ldist=length(Ld); Ld/=max(Ldist,1e-4);`;

  /* floor */
  const floor = suelo === 1 ? `
  if(rd.y<-1e-3){
    float tf=(P_sueloY-ro.y)/rd.y;
    if(tf>0.){
      tF=tf; vec3 Pf=ro+tf*rd; float ef=px*tf*2./max(P_focal,.3)*P_sueloEscala;
      vec2 tg2=Pf.xz*P_sueloEscala, tid=floor(tg2), tfr=fract(tg2)-.5;
      float td=max(abs(tfr.x),abs(tfr.y));
      float grout=smoothstep(.49-ef*6.,.49+ef*6.,td);
      float sheen=.03*smoothstep(2.,-.3,length(Pf.xz-vec2(-.3,.2)));
      vec3 tile=vec3(.012+.01*sxe_h11(tid.x*13.+tid.y*29.))*mix(vec3(1.),pa*4.,.25)+sheen;
      floorCol=mix(vec3(.004),mix(tile,vec3(.05),grout),exp(-.06*tf));
    }
  }` : '';

  /* coordinates of a surface point → sc (pattern space), Zabs (absolute depth), ang (raw angle) */
  const coordCode = coords === 1 ? `
    vec2 wv=pos.xy-${PT}(pos.z,t);
    ang=atan(wv.y,wv.x);
    float a=ang+t*P_derivaA+.3*sin(t*.21)*P_derivaA*5.+.35*sin(pos.z*.5-t*.3)*P_torsion*3.+P_torsion*sin(t*.17)*(pos.z-Q);
    ${''}if(P_sectores>.5){ float sec=6.2831853/P_sectores; a=abs(mod(a,sec)-sec*.5); }
    aK=a;
    sc=vec2(a*P_escalaU+2.*P_deformacion*sin(pos.z*.7+t*.5),pos.z*P_escalaV+1.5*P_deformacion*sin(a*9.+t*.7));`
    : coords === 2 ? `
    sc=vec2(${CU}(pos,t),${CV}(pos,t))*P_escala;`
    : `
    sc=vec2(pos.x+pos.z*.7,pos.y-pos.z*.3)*P_escala;`;
  const warp = `
    sc+=P_deformacion*vec2(sin(sc.y*3.+t*.5),sin(sc.x*3.-t*.4));
    sc+=P_deformacion*.4*vec2(sin(sc.y*5.-t*.3+sc.x),sin(sc.x*5.+t*.35-sc.y));`;

  /* patterns → hgt, grad, K, edge, qn, rid */
  const fbm = `
    vec2 fl=vec2(0.,t*.054);
    vec2 q2=vec2(sxe_vn(sc+fl),sxe_vn(sc+vec2(5.2,1.3)-fl*.78));
    hgt=sxe_vn(sc+1.8*q2+fl*.55);
    grad=vec2(sxe_vn(sc+vec2(.01,0.)+1.8*q2+fl*.55)-hgt,sxe_vn(sc+vec2(0.,.01)+1.8*q2+fl*.55)-hgt)/.01*.3*P_rugosidad;`;
  const metric = metrica === 0 ? 'dot(abs(y),vec2(1.))*.8' : metrica === 1 ? 'length(y)' : 'max(abs(y.x),abs(y.y))';
  const voronoi = `
    { vec2 wv2=sc*1.5; vec2 xv=floor(wv2), fv=fract(wv2); float b=9., d2=9.; vec2 pn=vec2(0.);
      for(int k=0;k<9;k++){
        vec2 y=vec2(float(k%3-1),float(k/3-1));
        vec2 s=vec2(sxe_h2(xv+y),sxe_h2(xv+y+7.3));
        y+=.5+.4*sin(t*P_animPatron+6.2831*s)-fv;
        float o=${metric};
        if(o<b){ d2=b; pn=qn; b=o; qn=y; K=s; } else if(o<d2){ d2=o; pn=y; }
      }
      edge=d2-b;
      grad+=(.4*sign(qn)+1.2*(K-.5))*P_bisel;
      float eb=min(edge/.16,1.);
      grad+=6.*eb*(1.-eb)*(sign(qn)-sign(pn))*P_bisel;
      hgt+=.6*min(edge,.5);
      edgeScale=1.5; }`;
  const ripples = coords === 1 ? `
    if(P_ondas>0.){
      vec2 sr=vec2(0.);
      for(float k=0.;k<3.;k++){
        float b=t*.12+k/3., dd=floor(b), e=b-dd, a=dd*3.+k;
        float o=6.2831853*fract(sin(a*91.7+3.1)*43758.5453);
        float tb=(dd-k/3.)/.12;
        float mz=tb*P_velocidad+P_tirones*sin(tb*.6)+3.+9.*fract(sin(a*47.3+1.3)*12543.123);
        float x=mod(ang-o+3.1415927,6.2831853)-3.1415927, f=pos.z-mz, gg=length(vec2(x,f));
        float r=gg-e*5.;
        sr+=vec2(x,f)/(gg+1e-4)*(cos(r*14.)*smoothstep(.6,-.1,r)*exp(r*1.2)*(1.-e)*smoothstep(0.,.04,e)*smoothstep(0.,.15,gg));
      }
      grad+=sr*.8*P_ondas;
    }` : '';
  const subdiv = `
    { vec2 su=sc; vec4 Bb=vec4(-1.,1.,-1.,1.); float id=0.;
      ${coords === 2 ? `float uw=${CW}(pos,t)*P_escala, vr=${CR}(pos,t)*P_escala; Bb=vec4(-uw,uw,-vr,vr);` : 'vec2 cell=floor(su*.5+.5); su=(fract(su*.5+.5)*2.-1.); id=sxe_h2(cell)*64.;'}
      float tS=t*P_animPatron*.5+id;
      vec4 B0=Bb;
      for(int k=0;k<8;k++){
        if(float(k)>=P_niveles) break;
        tS+=100.*sxe_h11(id);
        float x=mix(Bb.x,Bb.y,.1+.8*sxe_catrom(tS)), y=mix(Bb.z,Bb.w,.1+.8*sxe_catrom(tS+100.));
        if(su.x<x) Bb.y=x; else { Bb.x=x; id+=1.; }
        if(su.y<y) Bb.w=y; else { Bb.z=y; id+=2.; }
        id*=4.;
      }
      rid=sxe_h11(id);
      float eu=min(Bb.x>B0.x+1e-4?su.x-Bb.x:9.,Bb.y<B0.y-1e-4?Bb.y-su.x:9.);
      float ev=min(Bb.z>B0.z+1e-4?su.y-Bb.z:9.,Bb.w<B0.w-1e-4?Bb.w-su.y:9.);
      edgeU=eu; edgeV=ev; edge=min(eu,ev); K=vec2(rid,sxe_h11(id+7.)); }`;
  const bands = `
    hgt=.5+.5*sin(sc.y*6.2831853); grad=vec2(0.,cos(sc.y*6.2831853))*.5; K=vec2(sxe_h11(floor(sc.y)),.0); rid=K.x;
    edge=abs(fract(sc.y)-.5)*2.; edge=min(edge,1.-edge+1.)*.5; edgeScale=1.;`;
  const caustics = `
    { vec2 cp=sc*6.2831853-250., ci=cp; float cc=1., tc=t*P_animPatron+23.;
      for(int k=0;k<8;k++){
        if(float(k)>=P_causIter) break;
        float tn=tc*(1.-3.5/float(k+1));
        ci=cp+vec2(cos(tn-ci.x)+sin(tn+ci.y),sin(tn-ci.y)+cos(tn+ci.x));
        cc+=1./length(vec2(cp.x/(sin(ci.x+tn)/P_causFinura),cp.y/(cos(ci.y+tn)/P_causFinura)));
      }
      cc=1.17-pow(cc/P_causIter,P_causCurva); hgt=pow(abs(cc),P_causContraste); K=vec2(hgt,.0); rid=hgt; }`;
  const iso = `
    { vec4 ic=sxe_iso(sc,t*P_animPatron/.6,max(px*P_escala*3.,.003),pb,vec4(P_isoCiclo,P_isoAgujero,P_isoEsfera,P_isoAltura),vec4(P_isoPixeles,P_isoActividad,P_isoBrillo,P_isoReflejo),P_isoCaras); ownCol=ic.rgb; hasOwn=true; hgt=dot(ic.rgb,vec3(.3,.5,.2)); K=vec2(hgt,0.); }`;
  // fifth batch: screen patterns that write their own colour (every constant is a parameter)
  const tP = 't*P_animPatron/.6';
  const own = (code: string) => `
    { ${code}
      hasOwn=true; hgt=clamp(dot(max(ownCol,0.),vec3(.3,.5,.2)),0.,2.); K=vec2(hgt,0.); rid=hgt; }`;
  const lum = (v: string) => `dot(max(${v},0.),vec3(.33))`;
  const newPatterns: Record<number, string> = {
    7: own(`vec3 cc=sxe_craters(sc,${tP},vec4(P_craCapas,P_craSepCerca,P_craSepLejos,P_craFilas),vec4(P_craTamCerca,P_craTamLejos,P_craTerra,P_craDeriva),vec4(P_craRadio,P_craRadioVar,P_craAnillo,P_craLlama),vec4(P_craHalo,P_craLatido,P_craRuido,0.),vec4(P_craCurvas,P_craLinea,P_craLuzGiro,P_craLuzLlama),pa,pb,pc,P_tintePatron);
      ownCol=cc/(1.+cc*P_craTono);`),
    8: own(`vec3 oc=sxe_oil(sc,${tP},vec4(P_aceOct,P_aceEscalaIni,P_aceGanancia,P_aceCrec),vec4(P_aceGiro,P_aceDerivaGiro,P_aceDerivaCrec,P_acePot),vec2(P_aceContraste,P_aceVel),mix(vec3(.3,.8,1.2),sx_pal(pa,pb,pc,.75)*1.3,P_tintePatron));
      ownCol=mix(oc,1.-exp(-oc),P_aceSuave);`),
    9: own(`vec3 wc=sxe_whirl(sc*P_remEscala,${tP}*P_remVel,vec4(P_remIter,P_remPaso,P_remOnda,P_remEmpuje),vec4(P_remExpansion,P_remGiro,P_remBrillo,0.));
      ownCol=mix(wc,sx_pal(pa,pb,pc,${lum('wc')}*P_variedad+P_tono)*${lum('wc')}*1.5,P_tintePatron);`),
    10: own(`ownCol=sxe_orbs(sc,${tP},vec4(P_orbN,P_orbTam,P_orbVida,P_orbFase),vec4(P_orbAncho,P_orbAlto,P_orbCaida,P_orbDesfase),pa,pb,pc,P_tintePatron)*mix(vec3(1.),vec3(.4,1.,1.),P_orbFiltro);`),
    11: own(`vec3 kc=sxe_k4(sc,${tP}*P_k4Vel,vec4(P_k4Iter,P_k4Capa,P_k4Zoom,P_k4Escala),vec4(P_k4A,P_k4B,P_k4C,P_k4Osc))*P_k4Brillo;
      ownCol=mix(kc,sx_pal(pa,pb,pc,${lum('kc')}*.3*P_variedad+P_tono)*${lum('kc')},P_tintePatron);`),
    12: own(`vec2 kf2=sxe_kfield(sc,${tP},vec4(P_kfIter,P_kfFuerza,P_kfPeso,P_kfVel),vec4(P_kfX,P_kfY,P_kfZ,P_kfDiv),vec2(P_kfBrillo,P_kfCorte)); float kv=kf2.x;
      ownCol=max(mix(vec3(kv*.1,kv*kv*.2,kv*kv*kv*.79-.3),sx_pal(pa,pb,pc,kv*.25*P_variedad+P_tono)*min(kv*.3,1.5),P_tintePatron),0.);`),
    13: own(`vec2 U4=sc*P_m4Zoom; vec4 A4=vec4(P_m4Iter,P_m4Giro,P_m4Torsion,0.), B4=vec4(P_m4A,P_m4B,P_m4C,0.), C4=vec4(P_m4Capas,P_m4Sep,P_m4Dist,P_m4Caida);
      float tm4=${tP};
      vec3 mc=pow(sxe_m4(U4,tm4,A4,B4,C4),vec3(P_m4Gamma));
      if(P_m4Suavizado>.5&&length(mc)>.01){
        float e3=px*.8/3.*P_escala*P_m4Zoom;
        for(int k=0;k<9;k++){ if(k==4) continue; mc+=pow(sxe_m4(U4+vec2(float(k-k/3*3-1),float(k/3-1))*e3,tm4,A4,B4,C4),vec3(P_m4Gamma)); }
        mc/=9.;
      }
      ownCol=mix(mc,sx_pal(pa,pb,pc,${lum('mc')}*P_variedad+P_tono)*length(mc)*.8,P_tintePatron);`),
    14: own(`ownCol=sxe_focus(sc,${tP},vec4(P_fcOct,P_fcZoom,P_fcGiro,P_fcBajo),vec4(P_fcVel,P_fcAncho,P_fcFoco1,P_fcFoco2),pa,pb,pc,P_tintePatron);`),
    16: own(`ownCol=pow(max(sxk_cairoCol(sc+vec2(.7071)*t*P_caiVel/16.,u,${tP},px*.8*P_escala,vec4(P_caiEscala,P_caiSesgo,P_caiPivote,P_caiRuedas),vec4(P_caiRueda,P_caiPeriodo,P_caiSuave,0.),vec4(P_caiRelieve,P_caiLuz,P_caiLineas,P_caiAmbiente),vec4(P_caiTonos,P_caiTono,0.,0.),pa,pb,pc,P_tintePatron),0.),vec3(1./2.2));`),
    17: own(`ownCol=sxk_blocks(sc+vec2(.8660254,.5)*t*P_bloVel*P_bloEscala/3.,${tP},px*.8*P_escala,vec4(P_bloEscala,P_bloGiro,P_bloMenor,P_bloMayor),vec4(P_bloColor,P_bloLapiz,P_bloAristas,P_bloSombra),vec4(P_bloLatido,0.,0.,0.),pa,pb,pc,P_tintePatron);`),
    18: own(`ownCol=pow(max(sxl_cayCol(sc,${tP},vec4(P_cayAncho,P_cayAlto,P_cayRedondeo,P_cayAgujero),vec4(P_cayEspejo,P_caySemiplano,P_cayZoom,P_cayVel),vec4(P_cayBorde,P_cayDisco,P_cayColor,P_cayInterior),vec4(P_cayVineta,0.,0.,0.),pa,pb,pc,P_tintePatron),0.),vec3(1./2.2));`),
    15: own(`ownCol=sxe_ringLight(sc,${tP},vec4(P_anRadio,P_anVar,P_anRuido,P_anRuidoVel),vec4(P_anVaiven,P_anLuz,P_anPuntoVel,P_anColorGiro),pa,pb,pc,P_tintePatron);`),
  };
  const pattern = newPatterns[patron] ? newPatterns[patron] : patron === 1 ? fbm + voronoi + ripples : patron === 2 ? fbm + ripples : patron === 3 ? subdiv : patron === 4 ? bands : patron === 5 ? caustics + ripples : patron === 6 ? iso : ripples;

  /* colour index → albedo */
  const albedo = patron === 3
    ? `vec3 ab=sx_pal(pa,pb,pc,rid*.9+P_tono); ab=rid<1.-P_coloreadas?vec3(dot(ab,vec3(.3,.5,.2)))/1.5:ab*1.5; float edgeGlow=0.;`
    : colorPor === 6 ? `vec3 ab=(cos(pos*P_variedad+P_tono*6.2831853)+2.)/3.; ab=mix(ab,ab*sx_pal(pa,pb,pc,.5)*2.,P_blanco); float edgeGlow=0.;`
    : colorPor === 7 ? `float fav=${FA}(pos,t), edv=${ED}(pos,t);
    float edgeGlow=smoothstep(.04,.005,abs(edv));
    vec3 ab=mix(mix(pc,vec3(.9,.9,1.),P_blanco),pa*.6,step(.5,fav));
    ab=mix(ab,.5+.5*cos(6.28318*(trapv*P_variedad+P_tono+vec3(0.,.33,.67))),edgeGlow);`
    : `float r=${colorPor === 0 ? 'hgt*1.6+K.x*1.7+Zabs*.06+aK*.3+t*.05' : colorPor === 1 ? 'trapv' : colorPor === 2 ? 'tt*.1' : colorPor === 3 ? '.5+.5*nrm.y' : colorPor === 5 ? 'hgt' : 'trapv'};
    vec3 ab=${colorPor === 4 ? '.5*exp(-sin(vec3(4.,5.,1.)+P_tono*6.2831853+P_variedad*6.6667/max(abs(trapv),1e-3)))' : 'sx_pal(pa,pb,pc,r*P_variedad+P_tono)'};
    ab=mix(ab,vec3(1.),P_blanco); float edgeGlow=0.;`;

  /* the surface module (used by the solid tracer) */
  const surfaceDecls = `vec2 sc=vec2(0.), grad=vec2(0.), K=vec2(.5), qn=vec2(0.); float hgt=.5, edge=9., edgeU=9., edgeV=9., edgeScale=1., rid=0., ang=0., aK=0.; vec3 ownCol=vec3(0.); bool hasOwn=false;`;
  const surfaceBase = `
    ${surfaceDecls}
    ${coordCode}
    ${coords === 1 ? '' : warp}
    ${coords === 1 ? warp : ''}
    ${pattern}
    ${albedo}
    if(hasOwn) ab=ownCol;`;
  const studio = `
    // lighting: a real 3D light with soft shadows, plus a tangent-space bump read against the environment
    ${lightAt}
    float sh=1.;
    if(P_sombras>0.){
      float st=.03;
      for(int k=0;k<24;k++){
        float dd=${FL}(pos+nrm*.002+Ld*st,t);
        sh=min(sh,smoothstep(0.,P_sombraSuave*st+.002,dd));
        st+=clamp(dd,.02,.3);
        if(st>Ldist||sh<.01) break;
      }
      sh=mix(1.,sh,P_sombras);
    }
    float att=1./(1.+.05*Ldist*Ldist${luzModo === 0 ? '*0.' : ''});
    float G=.1+P_difuso*max(dot(nrm,Ld),0.)*sh*att+P_relleno*max(dot(nrm,-rd),0.)/(1.+.12*tt);
    vec3 nt=normalize(vec3(-grad*P_relieve,1.));
    vec3 env;
    for(int k=0;k<3;k++){
      vec3 B=reflect(vec3(0.,0.,-1.),normalize(vec3(-grad*P_relieve*(1.+P_dispersion*float(k-1)),1.)));
      env[k]=sxe_env(B,${g(entorno)},pa,pb,pc,t)[k];
    }
    vec3 Lc=mix(ab,vec3(1.),.6);
    vec3 Lv=normalize(vec3(-.45+.2*sin(t*.25),.6,.75));
    float A2=max(dot(nt,normalize(Lv+vec3(0.,0.,1.))),0.);
    col=env*P_entornoInt*(ab+(1.-ab)*pow(1.-nt.z,5.)*P_fresnel)*(.7+.6*smoothstep(.2,.8,hgt))*(.8+.4*fract(K.x*7.))
       +(pow(A2,300.)*3.+pow(A2,50.)*.25)*mix(ab,vec3(1.),.5)*P_especular/2.2;
    vec2 qa=abs(qn);
    col+=P_destellos*step(.5,K.y)*(exp(-qa.x*30.-qa.y*4.)+exp(-qa.y*30.-qa.x*4.))*pow(.5+.5*sin(t*2.+K.x*50.),8.)*2.5*Lc;
    if(P_pelicula>0.){ vec3 film=.5+.5*cos(6.2832*(nt.z*1.5+t*.02+vec3(0.,.33,.67))); col=mix(col,col*vec3(.85,.95,1.05)+film*.12,.6*P_pelicula); }
    col*=G*1.4;
    col*=mix(vec3(1.),mix(vec3(.55,.62,1.15),vec3(1.08,1.,.92),smoothstep(.05,.6,G)),P_temperatura);
    col+=pow(max(dot(reflect(rd,nrm),Ld),0.),P_brilloEsp)*sh*att*P_especular*Lc;
    float mp=pow(.5+.5*sin(Zabs*P_pulsoFrec-t*P_pulsoVel),40.)*smoothstep(2.,7.,tt)*(1.-smoothstep(18.,26.,tt))*P_pulsos;
    col+=mp*.5*mix(ab,vec3(1.),.3)*(.3+G);
    float ew=edge/edgeScale;
    col=col*mix(.08,1.,smoothstep(0.,P_junta,ew))+Lc*P_juntaLuz*exp(-70.*ew*.16/P_junta)*(.25+.75*G)*(1.+2.5*mp)*step(edge,8.);`;
  const shadowAO = `
    ${lightAt}
    float sh=1.;
    if(P_sombras>0.){
      float st=.04;
      for(int k=0;k<24;k++){
        float dd=${FL}(pos+nrm*.002+Ld*st,t);
        sh=min(sh,smoothstep(0.,P_sombraSuave*st+.002,dd));
        st+=clamp(dd,.02,.3);
        if(st>Ldist||sh<.01) break;
      }
      sh=mix(1.,sh,P_sombras);
    }
    float ao=1.;
    if(P_oclusion>0.){
      float sca=1., occ=0.;
      for(int k=0;k<5;k++){ float hr=.01+float(k)*.0875; occ+=(hr-${F}(pos+nrm*hr,t))*sca; sca*=.7; }
      ao=mix(1.,clamp(1.-occ,0.,1.),P_oclusion);
    }`;
  const classic = `${shadowAO}
    // key light, sky, back light and a rim: the classic lighting of so many shaders
    float dif=clamp(dot(nrm,Ld),0.,1.)*sh;
    float amb=clamp((nrm.y+1.)*.5,0.,1.);
    float bac=pow(clamp(dot(nrm,normalize(vec3(-Ld.x,-Ld.y*.6,-Ld.z))),0.,1.),1.5);
    float fre=pow(clamp(1.+dot(nrm,rd),0.,1.),2.);
    vec3 lin=1.2*dif*vec3(.9)*P_difuso/1.1+.8*amb*vec3(.5,.7,.8)*P_cielo+.3*bac*vec3(.25)+.2*fre*P_fresnel;
    col=mix(ab*lin*ao,ab,edgeGlow);
    col+=pow(max(dot(reflect(rd,nrm),Ld),0.),P_brilloEsp)*sh*P_especular*.1;
    col+=P_entornoInt*.15*fre*sxe_env(reflect(rd,nrm),${g(entorno)},pa,pb,pc,t);`;
  const hotGlass = `${shadowAO}
    // glass full of glowing liquid: a dark body that only shows what it reflects and refracts
    vec3 nb=nrm;
    if(P_relieve>0.) nb=normalize(nrm+P_relieve*.25*(vec3(sxe_vn(pos.yz*3.),sxe_vn(pos.zx*3.),sxe_vn(pos.xy*3.))-.5));
    float at2=1./(1.+Ldist*.05+Ldist*Ldist*.0125);
    float di=max(dot(Ld,nb),0.), sp=pow(max(dot(reflect(rd,nb),Ld),0.),64.), fr=clamp(1.+dot(rd,nb),0.,1.);
    vec3 hot=mix(vec3(1.,.3,.1),pc,P_tinteBrillo), cold=mix(vec3(.5,.7,1.),pb,P_tinteBrillo);
    col=mix(vec3(P_cuerpo),ab*P_cuerpo*4.,P_tinteBrillo)*(di*.1+ao*.25)+cold*sp*2.*P_especular/2.2+mix(vec3(1.,.7,.4),pc,P_tinteBrillo)*pow(fr,8.)*.25*P_fresnel;
    vec3 nm=normalize(nrm*.5+nb*.5);
    vec3 refl=sxe_env(normalize(reflect(rd,nm)),${g(entorno)},pa,pb,pc,t), refr=sxe_env(normalize(refract(rd,nm,1./P_refraccion)),${g(entorno)},pa,pb,pc,t);
    col+=mix(refr,refl,pow(fr,5.))*((di*di*.25+.75)+ao*.25)*1.5*P_entornoInt;
    col=mix(col.xzy,col,di*.85+.15);
    vec3 accC=hot*acc;
    vec3 gc=pow(min(vec3(1.5,1.,1.)*acc,1.),vec3(1.,2.5,12.))*.5+accC*.5;
    col+=col*gc*12.*P_brilloMarcha;
    float hi=abs(mod(tt+t*P_cargaVel,P_cargaPeriodo)-P_cargaPeriodo*.5)*2.;
    vec3 cC=mix(vec3(.01,.05,1.),pb,P_tinteBrillo)*col/(.001+hi*hi*.2);
    col+=mix(cC.yxz,cC,sxe_vn(pos.xy*3.+pos.z*1.7))*P_cargas;
    col*=ao*min(sh+.4,1.)*at2;`;
  const stepAO = `
    // occlusion read from how many steps the ray needed, light from facing the viewer
    float aoS=1.-ks/P_pasos, what=pow(max(dot(nrm,-rd),0.),2.);
    vec3 rr=reflect(rd,nrm);
    col=ab*aoS*what*1.4*P_difuso/1.1+.1*P_entornoInt*sxe_env(rr*rr*rr,${g(entorno)},pa,pb,pc,t);`;
  const lighting = acabado === 1 ? classic : acabado === 2 ? hotGlass : acabado === 3 ? stepAO : studio;

  /* tracers */
  // the screen camera: turn, a zoom that breathes, a lens bend, a drifting pan and a fixed offset
  const screenSU = `vec2 su=mat2(cos(P_panGiro),-sin(P_panGiro),sin(P_panGiro),cos(P_panGiro))*u*(1.+P_panZoom*sin(t*.3));
  su-=su*pow(length(su),2.5-sin(t*.3)*.5)*P_panDistorsion+vec2(t*P_panVel,cos(t*P_panVel)*P_panOnda);
  su+=vec2(P_panX,P_panY);`;
  const fog = `vec3 fogC(float Zf,float t,vec3 pa,vec3 pb,float anim){ return mix(pa,pb,.5+.5*sin(Zf*.08+t*.15)*anim)*(1.-.4*anim+.4*anim*sin(Zf*.3-t)); }`;
  let trace: string;
  if (trazado === 0) trace = `
  float tt=0., d=1., ks=P_pasos, acc=0.; bool hit=false;
  for(int k=0;k<200;k++){
    if(float(k)>=P_pasos) break;
    d=${F}(ro+rd*tt,t);
    if(abs(d)<P_umbral*(1.+tt*.25)){ hit=true; ks=float(k); break; }
    tt+=d*P_paso;
    if(abs(d)<.35) acc+=(.35-abs(d))/24.;
    if(tt>P_alcance||tt>tF){ ks=float(k); break; }
  }
  if(tt>=tF) hit=false;
  vec3 col=vec3(0.); float alpha=P_fondo;
  float Zabs=tt+Q;
  if(hit){
    vec3 pos=ro+rd*tt;
    float e=.0006*(1.+tt); vec2 kk=vec2(1.,-1.);
    vec3 nrm=normalize(kk.xyy*${F}(pos+kk.xyy*e,t)+kk.yyx*${F}(pos+kk.yyx*e,t)+kk.yxy*${F}(pos+kk.yxy*e,t)+kk.xxx*${F}(pos+kk.xxx*e,t));
    float trapv=${TR}(pos,t);
    ${surfaceBase}
    ${lighting}
    col=mix(fogC(Zabs,t,pa,pb,P_nieblaAnim),col,exp(-tt*P_niebla));
    alpha=1.; sx_D=min(sx_D,tt);
  } else if(tF<1e8){ col=floorCol; alpha=1.; tt=tF; sx_D=min(sx_D,tt); }
  else { col=fogC(Zabs,t,pa,pb,P_nieblaAnim)*step(.001,P_niebla); }
  float UU=max(1./max(tt,1e-3)-.04,0.);
  col+=mix(pc,vec3(1.),.5)*(.5*exp(-UU*9.)+1.5*exp(-UU*40.))*(.8+.2*sin(t*3.))*P_resplandor*${camara === 1 ? '1.' : 'step(.5,P_fondo)'};
  ${acabado === 4 ? `{ // colour by the number of steps the ray took: the classic look of early raymarchers
    float cs=hit?ks/P_pasos:1.;
    col=sx_pal(pa,pb,pc,cs*P_variedad+P_tono)*min(cs*4.,1.);
    col=mix(col,vec3(1.),smoothstep(.8,1.,cs)*P_blanco); alpha=1.; }` : ''}
  h.n=col*alpha; h.cov=alpha;`;
  else if (trazado === 1) trace = `
  float gg=0., e=1., lastZ=0.; vec3 o=vec3(0.);
  for(int k=0;k<200;k++){
    if(float(k)>=P_pasos) break;
    vec3 q=ro+rd*gg;
    e=${F}(q,t);
    float trapv=${TR}(q,t);
    vec3 v=${colorPor === 5 ? 'vec3(1.)' : colorPor === 4 || colorPor === 1 ? (colorPor === 4 ? '.5*exp(-sin(vec3(4.,5.,1.)+P_tono*6.2831853+P_variedad*6.6667/max(abs(trapv),1e-3)))' : 'sx_pal(pa,pb,pc,trapv*P_variedad+P_tono)') : colorPor === 2 ? 'sx_pal(pa,pb,pc,gg*.1*P_variedad+P_tono)' : 'sx_pal(pa,pb,pc,(q.z+t)*.05*P_variedad+P_tono)'};
    ${camara === 1 ? `vec2 wq=q.xy-${PT}(q.z,t); float s=1.-abs(dot(wq,rd.xy))/max(length(wq),1e-4); s*=s*s*exp(-gg*.3);` : 'float s=0.;'}
    v=mix(v,mix(pc,vec3(.6,.85,1.),.6),s*.8);
    e=mix(abs(e),max(e,0.),P_atravesar)*P_translucidez+P_umbral*3.;
    gg+=e;
    lastZ=q.z;
    o+=exp(-e*9.)*(1.+s)/70.*P_brillo*v+exp(-e*600.)*P_nucleo/vec3(3.,6.,12.)/100.;
    // light pulses running through the space, strongest where the ray grazes the geometry
    if(P_pulsos>0.) o+=v*exp(-P_pulsoNitidez*fract(t*P_pulsoVel+q.y*P_pulsoFrec-abs(.5+.5*dot(cos(q.xz*P_pulsoForma),sin(q.zx*.7*P_pulsoForma)))))*.07*P_pulsos/exp(4.*float(k)*e*e);
    if(gg>P_alcance) break;
  }
  o=max(o-log(1.+abs(e))*P_oscurecer,0.);
  ${colorPor === 5 ? `{ float iv=sqrt(max(o.r,0.)); o=sx_pal(pa,pb,pc,clamp(iv*P_variedad+P_tono,0.,1.))+pc*max(iv-1.,0.); }` : ''}
  if(P_dispersion>0.) o=mix(o,o+cross(sin(o),cos(o.yzx*5.))*.3,(sin(lastZ*.15)*.5+.5)*P_dispersion);
  float alpha=mix(clamp(max(o.r,max(o.g,o.b))*1.5,0.,1.),1.,P_fondo);
  h.n=o; h.cov=alpha;`;
  else if (trazado === 2) trace = `
  float gg=0., cden=0., d=1.;
  for(int k=0;k<200;k++){
    if(float(k)>=P_pasos) break;
    vec3 q=ro+rd*gg;
    d=${F}(q,t);
    gg+=d*P_paso;
    cden+=pow(max(${TR}(q,t)-gg*P_decaimiento,0.),1.6);
  }
  vec3 pos=ro+rd*gg;
  float en=.02; vec3 nrm=vec3(0.);
  nrm+=vec3(1.,1.,1.)*${FL}(pos+vec3(1.,1.,1.)*en,t); nrm+=vec3(1.,-1.,-1.)*${FL}(pos+vec3(1.,-1.,-1.)*en,t);
  nrm+=vec3(-1.,1.,-1.)*${FL}(pos+vec3(-1.,1.,-1.)*en,t); nrm+=vec3(-1.,-1.,1.)*${FL}(pos+vec3(-1.,-1.,1.)*en,t);
  nrm=normalize(nrm+1e-6);
  ${lightAt}
  float sh=1., st=.1;
  if(P_sombras>0.){
    for(int k=0;k<40;k++){
      float dd=${FL}(pos+nrm*.08+Ld*st,t);
      sh=min(sh,smoothstep(0.,P_sombraSuave*.2*st,dd));
      if(sh<.001||st>2.5) break;
      st+=clamp(dd,.02,.15);
    }
    sh=mix(1.,sh,P_sombras);
  }
  float cd=.9-exp(-cden/P_densidad);
  float tq=smoothstep(.08,.62,cd);
  vec3 ab=mix(pa,pb,smoothstep(0.,.6,tq)); ab=mix(ab,pc,smoothstep(.55,1.,tq));
  vec3 col=ab*(vec3(1.6,1.5,1.15)*P_difuso/1.1*clamp(dot(nrm,Ld)*.6+.4,0.,1.)*(.25+.75*sh)
            +vec3(.2,.3,.42)*P_cielo*(.55+.45*clamp(dot(nrm,-rd),0.,1.)))*(.35+1.1*smoothstep(.02,.6,cd));
  col+=pow(max(dot(reflect(rd,nrm),Ld),0.),P_brilloEsp)*sh*P_especular*.1*mix(pc,vec3(1.),.5);
  float alpha=mix(smoothstep(.08,.38,cd),1.,step(.5,P_fondo)*0.);
  h.n=col*alpha; h.cov=alpha;`;
  else if (trazado === 4) trace = `
  ${screenSU}
  vec3 pos=vec3(su,0.); float tt=1., Zabs=0., trapv=${TR}(pos,t); vec3 nrm=vec3(0.,0.,-1.);
  ${surfaceBase}
  vec3 col=ab; patCol=ab;
  if(P_relieve>0.&&length(grad)>0.){ vec3 nt=normalize(vec3(-grad*P_relieve,1.)); col*=.75+.35*max(dot(nt,normalize(vec3(-.4,.5,.8))),0.); }
  h.n=col; h.cov=1.;`;
  else if (trazado === 5) trace = `
  // glass with mirrored walls inside: the outside reflects, the inside bounces between the faces,
  // glowing at the edges and tinted by what it absorbs on the way
  vec3 col=sxe_env(rd,${g(entorno)},pa,pb,pc,t)*P_entornoInt; float alpha=1.;
  float t1=.1, gE=1e3, gC=1e3, it=P_pasos; bool hit=false;
  for(int k=0;k<200;k++){
    if(float(k)>=P_pasos) break;
    vec3 q=ro+rd*t1;
    float d=${F}(q,t);
    gE=min(gE,${ED}(q,t)); gC=min(gC,${CO}(q,t));
    if(d<P_umbral){ hit=true; it=float(k); break; }
    t1+=d;
    if(t1>P_alcance) break;
  }
  vec3 glow0=mix(pa,vec3(1.,.45,.2),.5)*1e-3*P_brilloAristas;
  float fre1=0.;
  if(hit){
    vec3 p1=ro+rd*t1; float e=.005; vec2 kk=vec2(1.,-1.);
    vec3 n1=normalize(kk.xyy*${F}(p1+kk.xyy*e,t)+kk.yyx*${F}(p1+kk.yyx*e,t)+kk.yxy*${F}(p1+kk.yxy*e,t)+kk.xxx*${F}(p1+kk.xxx*e,t));
    vec3 r1=reflect(rd,n1), rr1=refract(rd,n1,P_ior);
    fre1=1.+dot(rd,n1); fre1*=fre1;
    float ifo=mix(.5,1.,smoothstep(1.,.9,it/P_pasos));
    col=sxe_env(r1,${g(entorno)},pa,pb,pc,t)*P_entornoInt*(.5+.5*fre1)*ifo;
    vec3 agg=vec3(0.), ro2=p1, rd2=rr1; float ragg=1., tagg=0., db=gE;
    vec3 beerCol=-(vec3(1.)-pa)*2.*P_absorcion;
    for(int b=0;b<8;b++){
      if(float(b)>=P_rebotes||ragg<.1) break;
      float t2=min(db+.05,.3), ge=1e3, gs=1e3, dmin=1e10, tmin=t2; bool done=false;
      for(int k=0;k<50;k++){
        vec3 q=ro2+rd2*t2;
        float ed=${ED}(q,t)-5e-3, spd=length(q)-P_esferaInterior;
        float dd=min(min(-${PL}(q,t),ed),spd);
        ge=min(ge,ed); gs=min(gs,spd);
        if(dd<dmin){ dmin=dd; tmin=t2; }
        if(dd<.0005){ done=true; break; }
        t2+=dd;
      }
      if(!done) t2=tmin;
      tagg+=t2;
      vec3 p2=ro2+rd2*t2;
      vec3 n2=normalize(kk.xyy*${name}_in(p2+kk.xyy*e,t,P_esferaInterior)+kk.yyx*${name}_in(p2+kk.yyx*e,t,P_esferaInterior)+kk.yxy*${name}_in(p2+kk.yxy*e,t,P_esferaInterior)+kk.xxx*${name}_in(p2+kk.xxx*e,t,P_esferaInterior));
      vec3 r2=reflect(rd2,n2), rr2=refract(rd2,n2,1./P_ior);
      float fre2=1.+dot(n2,rd2);
      vec3 beer=ragg*exp(.2*beerCol*tagg);
      agg+=mix(vec3(1.,.2,.45),pa,.5+.5*P_tinteBrillo)*1e-3*P_brilloAristas*beer*((1.+tagg*tagg*4e-2)*6./max(ge,5e-4+tagg*tagg*2e-4/ragg));
      vec3 ocol=.2*beer*sxe_env(rr2,${g(entorno)},pa,pb,pc,t);
      if(gs<=.0005) ragg*=1.-.9*fre2; else { agg+=ocol; ragg*=.8; }
      ro2=p2; rd2=r2; db=ge;
    }
    if(gE>P_umbral&&gC>P_umbral&&dot(rr1,rr1)>0.) col+=agg*(1.-.75*fre1)*ifo;
  }
  col+=(glow0+fre1*glow0)/max(gE,3e-4);
  h.n=col; h.cov=1.;`;
  else if (trazado === 6) trace = `
  // Star Nest (Kali): a volume of kaliset orbits read at fixed steps. The screen pattern can displace
  // its origin and its fold, modulate it with Kali's field, tint it; the geometry can gather it
  ${screenSU}
  vec3 pos=vec3(su,0.); float tt=1., Zabs=0., trapv=0.; vec3 nrm=vec3(0.,0.,-1.);
  ${patron === 0 ? 'vec3 ab=vec3(1.);' : surfaceBase}
  patCol=ab;
  vec2 kf=vec2(1.,P_snInicio);
  if(P_snCampo>0.||P_snInicioCampo>0.){
    vec2 kk=sxe_kfield(u*2.,t,vec4(P_kfIter,P_kfFuerza,P_kfPeso,P_kfVel),vec4(P_kfX,P_kfY,P_kfZ,P_kfDiv),vec2(P_kfBrillo,P_kfCorte));
    kf=vec2(mix(1.,kk.x,P_snCampo),mix(P_snInicio,kk.y,P_snInicioCampo));
  }
  vec3 dir=sxe_rotY(P_yaw+P_giro*t)*sxe_rotX(P_pitch)*vec3(u*.5625*P_snZoom,P_snDirZ);
  vec3 from=vec3(P_snX,P_snY,P_snZ)+vec3(2.,1.,-2.)*t*P_snVel;
  if(P_snSectores>.5){ float qa=floor(atan(from.x,from.y)*P_snSectores+.5)/P_snSectores; from.xy=from.xy*mat2(cos(qa),-sin(qa),sin(qa),cos(qa))*P_snSectorEscala; }
  if(P_snOnda>0.){ vec2 cp=2.*u*vec2(.5625,1.); float cl=max(length(cp),1e-4); from.xy+=cp/cl*cos(cl*P_snOndaFrec-t*P_snOndaVel)*P_snOnda; }
  from+=ab*P_snDesplaza;
  float sN=kf.y, fade=1.; vec3 vN=vec3(0.);
  float rr=t*P_snGiro; mat2 Rm=mat2(cos(rr),sin(rr),-sin(rr),cos(rr));
  for(int ir=0;ir<40;ir++){
    if(float(ir)>=P_snPasos) break;
    vec3 q0=from+sN*dir*.5;
    vec3 p3=abs(vec3(P_snTesela)-mod(q0,vec3(P_snTesela*2.)))+ab*P_snPliegueDesplaza;
    float pl=0., aN=0.;
    for(int i=0;i<30;i++){
      if(float(i)>=P_snIter) break;
      p3=abs(p3)/max(dot(p3,p3),1e-6)-P_snPliegue;
      p3.xy*=Rm;
      float lp=length(p3); aN+=abs(lp-pl); pl=lp;
    }
    float dm=max(0.,P_snMateria-aN*aN*.001);
    aN*=aN*aN;
    if(P_snCenir>0.) aN*=exp(-max(${F}(q0,t),0.)*P_snCenir);
    if(ir>6) fade*=P_snCorte-dm*kf.x;
    vN+=fade;
    vN+=mix(vec3(sN,sN*sN*kf.x,sN*sN*sN*sN),sx_pal(pa,pb,pc,sN*P_variedad+P_tono)*sN*sN*2.,P_snPaleta)*aN*P_snBrillo*fade;
    fade*=P_snDesvanecer;
    sN+=P_snPaso;
  }
  vN=mix(vec3(length(vN)),vN,P_snSaturacion);
  vec3 col=vN*P_snExposicion*kf.x*mix(vec3(1.),ab,P_snPatronMult);
  h.n=col; h.cov=1.;`;
  else if (trazado === 7) trace = `
  // fractal glow: the ray never stops and adds light ∝ 1/d; the space can repeat, and the screen (with
  // its ripple) can bend the fractal's cross-section
  vec2 suv=sxe_onda(u,t,vec4(P_ondaAmp,P_ondaFrec,P_ondaVel,P_ondaVaiven),P_ondaY); suv.y*=1.77778;
  vec3 O=vec3(0.); float g2=0., e=1.;
  for(int k=0;k<200;k++){
    if(float(k)>=P_pasos) break;
    vec3 q=ro+rd*g2;
    if(P_gloRepetir>0.) q=mod(q-P_gloRepetir,P_gloRepetir*2.)-P_gloRepetir;
    q.xy*=mix(vec2(1.),suv,P_gloPantalla);
    e=max(abs(${F}(q,t)),P_gloMin);
    g2+=e*P_paso;
    vec3 Hc=mix(cos((g2*P_gloRitmo+P_tono)*6.3+vec3(20.,43.,21.))*1.5+.5,sx_pal(pa,pb,pc,g2*P_gloRitmo*P_variedad+P_tono)*1.5,P_gloPaleta);
    O+=mix(vec3(1.),Hc,P_gloSat)/e/P_gloDiv;
    if(g2>P_alcance) break;
  }
  h.n=O; h.cov=1.;`;
  else if (trazado === 8) trace = `
  // extruded relief (after Shane): a 2D drawing raised over a coloured floor, seen by a camera gliding over it
  vec4 RA=vec4(P_relTam,P_relLinea,P_relPunto,P_relAnillo), RB=vec4(P_relCurva,P_relPuntosAnillo,P_relPuntosArco,P_relDetalle), RH=vec4(P_relAltoLinea,P_relAltoPunto,0.,0.);
  vec4 CA=vec4(${relGrabado === 1 ? 'P_caiEscala,P_caiSesgo,P_caiPivote,P_caiRuedas' : '.5,1.,1.,.5'}), CB=vec4(${relGrabado === 1 ? 'P_caiRueda,P_caiPeriodo,P_caiSuave' : '.07,8.,.008'},0.);
  float gm=${g(relGrabado)};
  vec4 ob, gv, ob2, gv2;
#define SXR(P) sxk_reliefMap(P,t,gm,RA,RB,RH,CA,CB,ob2,gv2)
  vec2 uv=u*(.95+dot(u,u)*P_relLente);
  float rb=P_relRumbo*.0174533;
  vec3 lk=vec3(cos(rb),0.,sin(rb))*t*P_relVel+vec3(0.,0.,-.02);
  vec3 ro2=lk+vec3(0.,P_relAltura,-P_relRetroceso);
  vec3 lp=ro2+vec3(.75,0.,1.5);
  vec3 kd=normalize(lk-ro2), kr=normalize(cross(vec3(0.,0.,1.),kd)), ku=cross(kd,kr);
  vec3 rd2=normalize(kr*uv.x+ku*uv.y+kd/P_relFOV);
  float top=max(RH.x,RH.y)+.02;
  float T=rd2.y<0.?max((top-ro2.y)/rd2.y,0.):0., dd=1.;
  for(int i=0;i<80;i++){
    dd=sxk_reliefMap(ro2+rd2*T,t,gm,RA,RB,RH,CA,CB,ob,gv);
    if(abs(dd)<.001||T>20.) break;
    T+=dd*.9;
  }
  T=min(T,20.);
  int oid=0; float md=1e5;
  for(int i=0;i<4;i++){ if(ob[i]<md){ md=ob[i]; oid=i; } }
  vec3 col=vec3(0.);
  if(T<20.){
    vec3 sp=ro2+rd2*T;
    vec2 ek=vec2(.001,0.);
    vec3 sn=normalize(vec3(SXR(sp+ek.xyy)-SXR(sp-ek.xyy),SXR(sp+ek.yxy)-SXR(sp-ek.yxy),SXR(sp+ek.yyx)-SXR(sp-ek.yyx)));
    vec3 ld=lp-sp; float lDist=max(length(ld),.001); ld/=lDist;
    float sh=1.;
    { vec3 r0=sp+sn*.0015+ld*sxk_h31(sp+ld+sn)*.005; float lD=ld.y>0.?(top-r0.y)/ld.y:lDist, st=0.;
      for(int i=0;i<48;i++){ float d=SXR(r0+ld*st); sh=min(sh,P_relSombra*d/max(st,1e-4)); if(d<0.||st>lD) break; st+=clamp(d,.005,.25); }
      sh=max(sh,0.); }
    float sca=2., occ=0.;
    for(int i=0;i<5;i++){ float hr=float(i+1)*.03; occ+=(hr-SXR(sp+sn*hr))*sca; sca*=.75; }
    float ao=clamp(1.-occ,0.,1.);
    vec3 e3=vec3(2./450.,0.,0.); float cv=-SXR(sp)*6., sg=1.;
    for(int i=0;i<6;i++){ cv+=SXR(sp+sg*e3); sg=-sg; if(i%2==1) e3=e3.zxy; }
    float crv=clamp(cv/e3.x/e3.x/16.,-1.,1.)*.5+.5;
    float atten=1./(1.+lDist*.05);
    vec3 tc;
    if(oid>=1){
      tc=oid==1?vec3(.14,.07,.025):vec3(.2,.12,.04);
      tc=mix(tc,mix(tc.zyx,vec3(dot(tc,vec3(.299,.587,.114))),.75),P_relCromo);
      tc=mix(tc,sx_pal(pa,pb,pc,.75+float(oid)*.1)*(oid==1?.18:.26),P_relPaleta);
    } else {
      float rnd=sxk_h21(gv.yz+.11);
      tc=.5+.45*cos(6.2831853*rnd/12.+vec3(1.5,2.,0.)+.5);
      tc=mix(tc*.7,tc.zyx*.7,(uv.y+.7)*.7);
      tc=mix(tc,sx_pal(pa,pb,pc,rnd*.5+(uv.y+.7)*.3)*.7,P_relPaleta);
      tc=mix(tc,vec3(.065,.08,.1),P_relCromo);
    }
    float bac=clamp(dot(sn,-normalize(vec3(ld.x,0.,ld.z))),0.,1.);
    tc+=tc*vec3(1.,.3,.1)*bac*P_relRetro;
    float amb=length(sin(sn*2.)*.5+.5)/1.7320508*smoothstep(-1.,1.,sn.y);
    float type=oid>=1?.8:.2, fresRef=oid>=1?.75:.5;
    vec3 hv=normalize(ld-rd2);
    float nl=clamp(dot(sn,ld),0.,1.), nr=clamp(dot(sn,-rd2),0.,1.), nh=clamp(dot(sn,hv),0.,1.), vh=clamp(dot(-rd2,hv),0.,1.);
    vec3 f0=mix(vec3(.16*fresRef*fresRef),tc,type);
    vec3 FS=f0+(1.-f0)*pow(1.-vh,5.);
    col=tc*(sxk_diff(FS,nl,type)*sh+sxk_spec(FS,nh,nr,nl,P_relRugoso)*sh+amb*(sh*.5+.5));
    col*=crv+.2;
    col*=ao*atten;
    vec3 rTx=sxk_env(reflect(rd2,sn)); rTx*=rTx;
    col=col+col*pow(nh,5.)*rTx*(oid>=1?P_relReflejo:.5);
  }
#undef SXR
  col=mix(col,vec3(0.),smoothstep(0.,.99,T/20.));
  sx_D=min(sx_D,T);
  h.n=col; h.cov=1.;`;
  else if (trazado === 9) trace = `
  // enamel (after Shane): a netted sphere of enamel and platinum before a framed gyroid wall
  vec4 EW=vec4(P_esmMuroZ,P_esmGiroide,P_esmMarco,P_esmVaiven), EN=vec4(P_esmBola,P_esmRedFrec,P_esmRedVel,P_esmRedAncho), ER=vec4(P_esmRedUmbral,P_esmCapa,P_esmGiroXY,P_esmGiroYZ);
  vec3 eo, eo2;
#define SXE(P) sxk_enamelMap(P,t,EW,EN,ER,P_esmForma,P_esmForma>.5?${F}(sxk_objRot(P,t,ER),t):0.,eo2)
  vec3 ro2=vec3(0.,0.,-P_esmDist), rd2=normalize(vec3(u,P_esmFocal)), lp=ro2+vec3(1.,3.,-1.);
  float T=0., dd=1.;
  for(int i=0;i<128;i++){ dd=SXE(ro2+rd2*T); if(abs(dd)<.001||T>20.) break; T+=dd*.8; }
  T=min(T,20.); eo=eo2;
  int oid=1; float md=eo.x; if(eo.y<md){ md=eo.y; oid=2; } if(eo.z<md){ md=eo.z; oid=3; }
  vec3 col=mix(vec3(.8,.6,1.),vec3(.1,.3,.6),clamp(rd2.y*2.,0.,1.));
  if(T<20.){
    vec3 pq=ro2+rd2*T;
    vec2 ek=vec2(.001,0.);
    vec3 n=normalize(vec3(SXE(pq+ek.xyy)-SXE(pq-ek.xyy),SXE(pq+ek.yxy)-SXE(pq-ek.yxy),SXE(pq+ek.yyx)-SXE(pq-ek.yyx)));
    vec3 an=abs(n.x)<.99?vec3(1.,0.,0.):vec3(0.,1.,0.);
    vec3 t1=normalize(cross(an,n)), t2=cross(n,t1);
    float spr=2./450., cv=-SXE(pq)*4.;
    for(int i=0;i<4;i++){ if(i==2) t1=t2; cv+=SXE(pq+t1*spr); spr=-spr; }
    float crv=clamp(cv/spr/spr/16.+.5,0.,1.);
    vec3 ld=lp-pq; float lDist=length(ld); ld/=lDist;
    float atten=1./(1.+lDist*.05);
    vec3 mc=oid==1?vec3(.5,.05,.07):mix(vec3(.22,.2,.18),vec3(.35,.22,.14),P_esmOro);
    float nY=smoothstep(.2,.7,n.y), gloss=mix(32.,128.,nY);
    mc=mix(mc,mc*4.,nY*.6);
    if(oid==1) mc=mix(mc.xzy,mc.zxy,(-u.y+.5)*.5)*1.25; else mc*=.25;
    vec3 svm=mc;
    float sch=P_esmEsmalte;
    if(oid==1){
      if(sch<.5){ svm=svm.xzy; mc=mc.xzy; }
      else if(sch<1.5){ svm=svm.zyx; svm*=svm*3.; mc=mc.zyx; }
      else { svm=svm.yxz; svm*=svm*2.; mc=mc.yxz*.8+.02; }
      vec3 pal=sx_pal(pa,pb,pc,.5-u.y*.4);
      mc=mix(mc,pal*.35,P_esmPaleta); svm=mix(svm,pal*pal*.4,P_esmPaleta);
    }
    vec3 txP=pq, txN=n;
    mat2 mR=sxk_rot(P_esmVaiven*sin(t/4.));
    vec3 tmp=pq; tmp.xz*=mR;
    if(tmp.z<P_esmMuroZ*.5){
      txP=sxk_objRot(txP,t,ER); txN=sxk_objRot(txN,t,ER);
      if((P_esmOro<.5||oid==1)&&sch<.5&&P_esmPaleta<.5) mc=mc.xxy*.7;
    } else { txP.xz*=mR; txN.xz*=mR; }
    vec3 tx=sxk_tex3(txP*P_esmTex,txN);
    mc*=tx*4.;
    float sh=1.;
    { vec3 r0=pq+n*.0015+ld*sxk_h31(pq+ld+n)*.05; float st=0.;
      for(int i=0;i<64;i++){ float d=SXE(r0+ld*st); sh=min(sh,24.*d/max(st,1e-4)); if(d<0.||st>lDist) break; st+=clamp(d,.005,.15); }
      sh=max(sh,0.); }
    float sca=2., occ=0.;
    for(int i=0;i<5;i++){ float hr=float(i+1)*.025; occ+=(hr-SXE(pq+n*hr))*sca; sca*=.7; }
    float ao=clamp(1.-occ,0.,1.);
    float type=oid<=1?.1:1., rough=dot(tx,vec3(.299,.587,.114)), fresRef=rough*4.;
    if(type>.5){ rough*=2.; fresRef*=2.; } else { rough*=.2; fresRef=min(fresRef*2.,1.); }
    float amb=pow(length(sin(n*2.)*.5+.5),2.);
    vec3 hv=normalize(ld-rd2);
    float nl=clamp(dot(n,ld),0.,1.), nr=clamp(dot(n,-rd2),0.,1.), nh=clamp(dot(n,hv),0.,1.), vh=clamp(dot(-rd2,hv),0.,1.);
    vec3 f0=mix(vec3(.16*fresRef*fresRef),mc,type);
    vec3 FS=f0+(1.-f0)*pow(1.-vh,5.);
    vec3 spec=sxk_spec(FS,nh,nr,nl,rough), dif=sxk_diff(FS,nl,type);
    vec3 sunCol=vec3(1.,.97,.92)*1.5;
    float sss=0.;
    if(oid==1){
      vec3 so=pq-n*.005, sp2=so; float oc=0.;
      for(int i=0;i<16;i++){
        vec3 dir=normalize(-n+(sxk_h33(so+vec3(float(i)))-.5)*.25); dir*=sign(dot(dir,-n));
        float mm=-SXE(sp2); if(mm<0.) break;
        sp2+=dir*.05; oc+=mm/4.;
      }
      sss=smoothstep(0.,1.,1.-oc);
    }
    col=mc*(dif*sh+amb*(sh*.5+.5))+spec*sh;
    col+=col*pow(clamp(1.+dot(n,rd2),0.,1.),2.)*sunCol*.7;
    if(oid==1) col+=sunCol*svm*sss*vec3(1.,.3,.1)*(1.-dif)*4.8*P_esmSSS;
    col*=ao;
    vec3 refTx=sxk_env(reflect(rd2,n)); refTx*=refTx;
    col=col+col*pow(nh,gloss/2.)*refTx*(oid<=1?8.:64.)*ao;
    col*=crv*1.1+.2;
    col*=atten;
  }
#undef SXE
  col=mix(col,vec3(0.),smoothstep(.2,.9,T/20.));
  sx_D=min(sx_D,T);
  h.n=col; h.cov=1.;`;
  else if (trazado === 10) trace = `
  // polygon tunnel (after Shane): spiralling polygon segments with sunken panel lights that glow
  vec4 TA=vec4(P_tpLados,P_tpRadio,P_tpSegmento,P_tpTorsion), TB=vec4(P_tpVentana,P_tpVentanaTam,P_tpSubdiv,P_tpApagadas), TC=vec4(P_tpTubos,P_tpTuboR,P_tpTuboAnillo,P_tpMarco), TP=vec4(4.,1.5,1.7,1.5)*P_tpCurva;
  vec4 vD; vec3 lC; float pd, cdz, gRdz, gDirz;
#define SXT(P) sxl_polyMap(P,TA,TB,TC,TP,gRdz,gDirz,vD,lC,pd,cdz,pa,pb,pc,P_tpPaleta)
  float tz=t*P_tpVel;
  vec3 lookAt=vec3(0.,0.,tz), camPos=lookAt+vec3(0.,0.,-.2), lightPos=camPos+vec3(0.,0.,5.);
  lookAt.xy+=sxl_path(lookAt.z,TP); camPos.xy+=sxl_path(camPos.z,TP); lightPos.xy+=sxl_path(lightPos.z,TP);
  vec3 fw=normalize(lookAt-camPos), rt=normalize(vec3(fw.z,0.,-fw.x)), up=cross(fw,rt);
  vec2 sp2=u*3.14159265*.7/P_tpFOV; float kk=1./(1.+dot(sp2,sp2)/3.);
  vec3 rd2=mat3(rt,up,fw)*vec3(sp2*kk,2.*kk-1.);
  rd2.xy=sxk_rot(-sxl_path(lookAt.z,TP).x/16.)*rd2.xy;
  rd2.xz*=sxk_rot(P_tpInclina); rd2.xy*=sxk_rot(t*P_tpGiro);
  gRdz=rd2.z; gDirz=step(0.,rd2.z)-.5;
  vec3 glow=vec3(0.);
  float T=sxl_h3S(fract(camPos*89.567)*7.+rd2)*.5, dd=1.;
  for(int i=0;i<180;i++){
    if(float(i)>=P_tpPasos) break;
    dd=SXT(camPos+rd2*T);
    if(pd<vD.x) glow+=lC/(.01+pd*pd*8.);
    if(abs(dd)<.001||T>50.) break;
    T+=min(dd*.8,cdz);
  }
  T=min(T,50.);
  vec4 sv=vD;
  float gid=sv.x<sv.y&&sv.x<sv.z&&sv.x<sv.w?0.:sv.y<sv.z&&sv.y<sv.w?1.:sv.z<sv.w?2.:3.;
  vec3 sky=mix(vec3(.5,.7,1.)*2.,pc*2.,P_tpPaleta);
  vec3 col=sky;
  if(T<50.){
    vec3 sp=camPos+T*rd2;
    vec2 ek=vec2(.001,0.);
    vec3 sn=normalize(vec3(SXT(sp+ek.xyy)-SXT(sp-ek.xyy),SXT(sp+ek.yxy)-SXT(sp-ek.yxy),SXT(sp+ek.yyx)-SXT(sp-ek.yyx)));
    vec3 ld=lightPos-sp; float lDist=max(length(ld),1e-5); ld/=lDist;
    float atten=1./(1.+lDist*lDist*.05);
    float sca=2., occ=0.;
    for(int i=0;i<5;i++){ float hr=float(i+1)*.03; occ+=(hr-SXT(sp+sn*hr))*sca; sca*=.75; }
    float ao=clamp(1.-occ,0.,1.);
    float sh=1.;
    { vec3 r0=sp+sn*.0015; r0+=ld*sxl_h3S(r0+sn*57.13)*.01; gDirz=step(0.,ld.z)-.5; gRdz=ld.z; float st=0.;
      for(int i=0;i<64;i++){ float d=SXT(r0+ld*st); sh=min(sh,8.*d/max(st,1e-4)); if(d<0.||st>lDist) break; st+=clamp(min(d,cdz),.01,.15); }
      sh=max(sh,0.); }
    vec3 e3=vec3(5./450.,0.,0.); float cv=-SXT(sp)*6., sg=1.;
    for(int i=0;i<6;i++){ cv+=SXT(sp+sg*e3); sg=-sg; if(i%2==1) e3=e3.zxy; }
    float crv=clamp(cv/e3.x/e3.x/16.,-1.,1.)*.5+.5;
    vec3 tx=sxk_tex3(sp/6.,sn); float gr=dot(tx,vec3(.299,.587,.114));
    vec3 tc=vec3(sxl_hS(vec2(1.1))*.1+.1);
    if(gid>2.5) tc+=glow*.02*P_tpBrillo;
    tc*=tx;
    float amb=length(sin(sn*2.)*.5+.5)/1.7320508*smoothstep(-1.,1.,sn.y);
    float fresRef=gid>.5?.7:.5, type=.2, rough=min(gr*2.,1.);
    vec3 hv=normalize(ld-rd2);
    float nl=clamp(dot(sn,ld),0.,1.), nr=clamp(dot(sn,-rd2),0.,1.), nh=clamp(dot(sn,hv),0.,1.), vh=clamp(dot(-rd2,hv),0.,1.);
    vec3 f0=mix(vec3(.16*fresRef*fresRef),tc,type);
    vec3 FS=f0+(1.-f0)*pow(1.-vh,5.);
    vec3 spec=sxk_spec(FS,nh,nr,nl,rough), dif=sxk_diff(FS,nl,type);
    tc+=tc*sky*max(dot(-normalize(vec3(ld.x,0.,ld.z)),sn),0.)*2.;
    tc+=tc*sky*(sn.y*.35+.65)*.5;
    col=tc*(dif*sh+amb*(sh*.5+.5)+vec3(4.)*spec*sh);
    vec3 rTx=sxk_env(reflect(rd2,sn)); rTx*=rTx;
    col=col+col*pow(max(dot(normalize(ld-rd2),sn),0.),8.)*rTx*(gid<.5?4.:32.);
    col*=crv+.5;
    col*=atten*ao;
  }
#undef SXT
  col+=(col+.002)*glow*.5*P_tpBrillo;
  col=mix(col,sky,smoothstep(.2,1.,T/50.));
  sx_D=min(sx_D,T);
  h.n=col; h.cov=1.;`;
  else if (trazado === 11) trace = `
  // lava tunnel (after Shane): a rocky tunnel along a curving path with a spiral cable of glowing lights
  vec4 LL=vec4(P_lavSuperficie,P_lavRadio,P_lavCrater1,P_lavCrater2), LM=vec4(P_lavEspiral,P_lavEspiralR,P_lavLuces,P_lavCable), LN=vec4(P_lavForma,P_lavBrillo,P_lavBrilloInt,P_lavPulso), LP=vec4(4.,1.5,1.7,1.5)*P_lavCurva;
  vec3 ga, ga2; float gid, gid2;
#define SXV(P) sxl_lavaMap(P,t,LL,LM,LN,LP,ga2,gid2)
  float tz=t*P_lavVel;
  vec3 lookAt=vec3(0.,0.,tz), camPos=lookAt+vec3(0.,0.,-.2), lightPos=camPos+vec3(0.,.25,5.);
  lookAt.xy+=sxl_path(lookAt.z,LP); camPos.xy+=sxl_path(camPos.z,LP); lightPos.xy+=sxl_path(lightPos.z,LP);
  vec3 fw=normalize(lookAt-camPos), rt=normalize(vec3(fw.z,0.,-fw.x)), up=cross(fw,rt);
  vec3 rd2=normalize(u.x*rt+u.y*up+fw/P_lavFOV);
  rd2.xy=sxk_rot(-sxl_path(lookAt.z,LP).x/16.)*rd2.xy;
  vec3 glow=vec3(0.);
  float T=sxl_h3S(fract(camPos*88.567)*7.+rd2)*.25, dd=1.;
  for(int i=0;i<128;i++){
    if(float(i)>=P_lavPasos) break;
    dd=sxl_lavaMap(camPos+rd2*T,t,LL,LM,LN,LP,ga,gid);
    glow+=ga;
    if(abs(dd)<.001||T>50.) break;
    T+=min(dd*.9,.2);
  }
  T=min(T,50.);
  vec3 sky=vec3(1.,.8,.55);
  vec3 gP=camPos+rd2*T; vec2 pth=gP.xy-sxl_path(gP.z,LP);
  glow=mix(glow.xzy,glow,.5+clamp(pth.y/.2,0.,1.)*.5);
  sky=mix(sky.xzy,sky,.5+clamp(pth.y/2.,0.,1.)*.5);
  glow=mix(glow,vec3(dot(glow,vec3(.5,.3,.2)))*pc*1.6,P_lavPaleta);
  sky=mix(sky,mix(pb,pc,.5)*1.2,P_lavPaleta);
  vec3 col=sky;
  if(T<50.){
    vec3 sp=camPos+T*rd2;
    vec2 ek=vec2(.001,0.);
    vec3 sn=normalize(vec3(SXV(sp+ek.xyy)-SXV(sp-ek.xyy),SXV(sp+ek.yxy)-SXV(sp-ek.yxy),SXV(sp+ek.yyx)-SXV(sp-ek.yyx)));
    float sca=2., occ=0.;
    for(int i=0;i<5;i++){ float hr=float(i+1)*.03; occ+=(hr-SXV(sp+sn*hr))*sca; sca*=.75; }
    float ao=clamp(1.-occ,0.,1.);
    float sh=1.;
    { vec3 r0=sp+sn*.002, rr=lightPos-r0; float end=max(length(rr),1e-5), st=0.; rr/=end;
      for(int i=0;i<32;i++){ float d=SXV(r0+rr*st); sh=min(sh,4.*d/max(st,1e-4)); if(d<0.||st>end) break; st+=clamp(d,.01,.5); }
      sh=max(sh,0.); }
    float spr=4./450., c0=SXV(sp);
    float crv=smoothstep(-.05,.05,(SXV(sp+vec3(spr,0.,0.))+SXV(sp-vec3(spr,0.,0.))+SXV(sp+vec3(0.,spr,0.))+SXV(sp-vec3(0.,spr,0.))+SXV(sp+vec3(0.,0.,spr))+SXV(sp-vec3(0.,0.,spr))-c0*6.)/spr/2.);
    vec3 ld=lightPos-sp; float dl=max(length(ld),.001); ld/=dl;
    float atten=1./(1.+dl*.25);
    float diff=max(dot(sn,ld),0.), spec=pow(max(dot((ld-rd2)/2.,sn),0.),8.);
    vec3 tc=mix(vec3(.5,.4,.3),vec3(0.,.1,.2),sxl_n3(sp*32.)*.66+sxl_n3(sp*64.)*.34);
    tc*=mix(vec3(.16,.1,0.),vec3(.8,.9,.96),1.-sxl_cell(sp*4.5)*.75);
    tc*=mix(vec3(.9,.95,1.),vec3(.1,0.,0.),.75-smoothstep(-.1,.5,sxl_cell(sp*.5))*.75);
    tc=mix(tc,dot(tc,vec3(.3,.5,.2))*pa*2.,P_lavPaleta*.7);
    if(gid>1.5){ tc=mix(tc,vec3(.03),.5); tc+=tc*glow*.1; }
    if(gid>.5&&gid<1.5) tc+=tc*glow*.1;
    tc+=tc*sky*max(dot(-ld,sn),0.)*8.;
    tc+=tc*sky*(sn.y*.5+.5);
    col=tc*(diff*sh+.5+vec3(.2)*spec*sh);
    col*=crv+.5;
    col*=atten*ao;
  }
#undef SXV
  col+=col*glow;
  col=mix(sky,col,1./(T*T/2500.*5.+1.));
  sx_D=min(sx_D,T);
  h.n=sqrt(max(col,0.)); h.cov=1.;`;
  else trace = `
  vec3 col=vec3(0.); float alpha=0.;
  if(tF<1e8){ col=floorCol; alpha=1.; }
  float tp=-ro.z/rd.z;
  vec3 P3=ro+tp*rd;
  if(tp>0.${suelo === 1 ? ' && P3.y>=P_sueloY-.003' : ''}){
    vec3 pos=vec3(P3.xy,0.);
    float ee=px*tp/max(P_focal,.3)*1.5;
    float d=${F}(pos,t);
    float mk=smoothstep(ee,0.,d);
    if(mk>0.){
      float vr=${CR}(pos,t), vv=${CV}(pos,t);
      // scale of the pattern coordinates per plane unit (for borders measured in pixels)
      float hx=max(ee,.0005);
      vec2 gu=vec2(${CU}(pos+vec3(hx,0.,0.),t)-${CU}(pos-vec3(hx,0.,0.),t),${CU}(pos+vec3(0.,hx,0.),t)-${CU}(pos-vec3(0.,hx,0.),t))/(2.*hx);
      vec2 gv=vec2(${CV}(pos+vec3(hx,0.,0.),t)-${CV}(pos-vec3(hx,0.,0.),t),${CV}(pos+vec3(0.,hx,0.),t)-${CV}(pos-vec3(0.,hx,0.),t))/(2.*hx);
      float Zabs=0., tt=tp, trapv=${TR}(pos,t);
      vec3 nrm=vec3(0.,0.,-1.);
      ${surfaceDecls}
      ${coords === 2 ? `sc=vec2(${CU}(pos,t),vv)*P_escala;` : `sc=pos.xy*P_escala;`}
      ${coords === 2 ? '' : warp}
      ${pattern}
      ${albedo}
      vec3 o3=ab;
      // borders of the pattern, measured in pixels on the plane
      float su=max(length(gu)*P_escala,1e-4), sv=max(length(gv)*P_escala,1e-4);
      float bw=ee*P_borde;
      o3=mix(o3,vec3(.1),smoothstep(bw,0.,edgeU/su)*step(.5,P_borde));
      o3=mix(o3,vec3(.05),smoothstep(bw,0.,edgeV/sv)*step(.5,P_borde));
      ${patron !== 3 ? 'o3=mix(o3,vec3(.08),smoothstep(bw,0.,edge/max(su,sv))*step(.5,P_borde)*step(edge,8.));' : ''}
      o3=mix(o3,vec3(1.),smoothstep(ee,0.,abs(vv)-.002*P_linea)*step(.01,P_linea));
      o3=mix(o3,vec3(.1),smoothstep(ee,0.,abs(vv-vr))*step(.5,P_borde));
      // a pipe: the band seen as a tube, its normal from the distance to the centre line
      float kq=clamp(vv/max(vr,1e-4),0.,1.);
      vec2 g2=length(gv)>1e-5?normalize(gv):vec2(0.,1.);
      vec3 n=normalize(vec3(g2*kq*P_relieve,.05+.9*sqrt(max(1.-kq*kq,0.))));
      vec3 r2=reflect(vec3(0.,0.,-1.),n);
      float fr=(.04+.96*pow(1.-n.z,3.))*P_fresnel;
      vec3 env=sxe_env(r2,${g(entorno)},pa,pb,pc,t);
      float spec=pow(max(dot(r2,normalize(vec3(-.4,.6,.7))),0.),80.)*P_especular/2.2;
      vec3 film=.5+.5*cos(6.2832*(n.z*1.5+t*.02+vec3(0.,.33,.67)));
      vec3 gl=o3*(.7+.3*n.z);
      gl=mix(gl,gl*vec3(.85,.95,1.05)+film*.12,.6*P_pelicula);
      gl+=env*fr*.9*P_entornoInt;
      gl+=spec;
      gl*=1.-.35*smoothstep(.85,1.,kq);
      gl+=.25*smoothstep(.9,.97,kq)*smoothstep(1.,.94,kq);
      col=mix(col,gl,mk); alpha=max(alpha,mk);
    }
  }
  h.n=col*alpha; h.cov=alpha;`;

  /* the happy star on top: added, or multiplying what is below (optionally tinted by the pattern) */
  const star = estrellaModo === 0 ? '' : `
  { vec2 eu=sxe_onda(u,t,vec4(P_ondaAmp,P_ondaFrec,P_ondaVel,P_ondaVaiven),P_ondaY);
    eu.y*=P_estrellaAspecto;
    eu*=P_estrellaEscala*(1.+P_estrellaPulso*cos(t*P_estrellaPulsoFrec));
    float S=sxe_star(eu,sin(t*P_estrellaFrec)*P_estrellaLatido+1.)*P_estrella;
    vec3 sc3=mix(vec3(P_estR,P_estG,P_estB),pc,P_estrellaPaleta)*S*mix(vec3(1.),patCol,P_estrellaPatron);
    ${estrellaModo === 1 ? 'h.n+=sc3; h.cov=max(h.cov,clamp(max(sc3.r,max(sc3.g,sc3.b)),0.,1.));' : 'h.n*=sc3;'}
  }`;
  const envCall = `,${g(entorno)},pa,pb,pc,t)`;
  trace = trace.split(envCall).join(`,${g(entorno)},pa,pb,pc,t,P_entornoGiro,P_entornoTinte)`).split('sxe_env(').join('sxe_envX(');
  return `${parts.join('\n')}
${fog}
Hit ${name}(vec2 p,float i,float t,float px,${args},vec3 pa,vec3 pb,vec3 pc){
  ${unusedConsts}
  Hit h; h.dc=0.; h.w=.01; h.v=0.; h.t=0.; h.m=1.; h.sd=-1.; h.g=vec2(0.,1.); h.n=vec3(0.); h.cov=0.;
  vec2 u=p;
  vec3 ro=vec3(0.), rd=vec3(0.,0.,1.), cf=vec3(0.,0.,1.), cr=vec3(1.,0.,0.), cu=vec3(0.,1.,0.);
  float Q=0.;
  ${camera}
  float tF=1e9; vec3 floorCol=vec3(0.); vec3 patCol=vec3(1.);
  ${floor}
  ${trace}
  ${star}
  return h;
}`.replace(/fogC\(/g, `${name}_fog(`).replace('vec3 fogC(', `vec3 ${name}_fog(`);
}

/* the default program and templates ------------------------------------------------------------- */
const tunnelA: EscenaProgram = {
  forma: { op: 'dom.camino', p: { seguridad: 0.8 }, k: [
    { op: 'sdf.tubo', p: { radio: 1, ondA: 0.06, ondF: 1.9, ondV: 2.2, ond2: 0.03 } },
    { op: 'camino.puntos', p: { rmin: 2.6, rmax: 5.4, tramo: 4.5, semilla: 0 } },
  ] },
};
export const DEFAULT_ESCENA = tunnelA;
export const DEFAULT_ESCENA_TEXT = JSON.stringify(tunnelA);

/** the fixed set of the four reference scenes: their programs (the params live in the templates) */
export const ESCENA_PROGRAMS: Record<string, EscenaProgram> = {
  azulejos: tunnelA,
  espiral: {
    forma: { op: 'dom.camino', p: { seguridad: 1 }, k: [
      { op: 'comb.interseccion', p: { suavidad: 0 }, k: [
        { op: 'sdf.tubo', p: { radio: 2.5, ondA: 0, ond2: 0 } },
        { op: 'def.invertir', k: [
          { op: 'dom.rotarEje', p: { ex: 0, ey: 0, ez: 1, angulo: 0, oscila: 1, velocidad: 1 }, k: [
            { op: 'dom.camino', p: { seguridad: 1 }, k: [
              { op: 'dom.estirar', p: { x: 1, y: 1, z: 2 }, k: [
                { op: 'dom.turbulencia', p: { octavas: 4, frecuencia: 0.6, amplitud: 0.6, velocidad: 0.5, compensar: false }, k: [
                  { op: 'dom.espiralLog', p: { torsion: 0.3183, giro: 1, avance: 1, lobulos: 5, ondulacion: 0.5, mezclaZ: 0.6, desfase: 0.5, porRadio: true }, k: [
                    { op: 'sdf.inversion', p: { iteraciones: 9, k: 0.25, escala: 8 } },
                  ] },
                ] },
              ] },
              { op: 'camino.seno', p: { ax: 0.35, fx: 0.5, ay: 0.35, fy: 0.4, a2: 0, deriva: 0 } },
            ] },
          ] },
        ] },
      ] },
      { op: 'camino.seno', p: { ax: 1, fx: 0.3, ay: 1, fy: 0.2, a2: 0, deriva: 1, vderiva: 1 } },
    ] },
  },
  musgo: {
    forma: { op: 'dom.rotarEje', p: { ex: 2, ey: 40, ez: -7, angulo: -2.6, oscila: 0.1, velocidad: 0.5, sesgo: 0.3 }, k: [
      { op: 'sdf.kifs', p: { iteraciones: 20, numerador: 6.7, a: 0.55, b: 0.24, pulso: 0.005, ox: 2.2, oy: 3.6, oz: 3.1, tx: 0, ty: 3.5, tz: 0, escala: 3 } },
    ] },
  },
  parabola: {
    forma: { op: 'sdf2.parabola', p: { ancho: 0.4, alto: 0.25, grosor: 0.25, vancho: 0.1, valto: 1, vgrosor: 0.1, velocidad: 0.5 } },
  },
  espejos: {
    forma: { op: 'dom.girar', p: { eje: 'y', velocidad: 0.25 }, k: [{ op: 'dom.girar', p: { eje: 'x', velocidad: 0.18, angulo: 0.6 }, k: [
      { op: 'sdf.poliedro', p: { tipo: 3, u: 1, v: 0.5, w: 1, tamano: 2, arista: 0.002, vertice: 0.0125, aristas: 'sí' } },
    ] }] },
  },
  cupula: {
    forma: { op: 'dom.girar', p: { eje: 'y', velocidad: 0.196 }, k: [{ op: 'dom.rotar', p: { x: 45, y: 108, z: 0 }, k: [
      { op: 'sdf.geodesica', p: { subdiv: 2.9, subdivAmp: 0.5, subdivVel: 3.1416, altura: 2, ondaAltura: 0.25, grosor: 1, separacion: 0.005, frecOnda: 30, velOnda: 9.42, ejeOnda: 'la cara', redondeo: 0.05, esquina: 0.1 } },
    ] }] },
  },
  vidrio: {
    forma: { op: 'dom.camino', p: { seguridad: 1 }, k: [
      { op: 'dom.cosenoidal', p: { a: 0.39375, b: 1.09375, factor: 1.33 }, k: [{ op: 'sdf.esfera', p: { radio: 1.025 } }] },
      { op: 'camino.seno', p: { ax: -4, fx: 0.11, ay: -1.7, fy: 0.14, bx: -1.5, by: 1.5, a2: 0, deriva: 0 } },
    ] },
  },
  causticas: { forma: { op: 'sdf.esfera', p: { radio: 1 } } },
  truchet: {
    forma: { op: 'sdf.truchet3d', p: { escala: 1, grosor: 0.1, potencia: 8, semilla: 0 } },
  },
  anillos: { forma: { op: 'sdf.anillos', p: {} } },
  pliegueorden: { forma: { op: 'sdf.pliegueOrden', p: { iteraciones: 8, pliegue: 0.3, escala: 1.2, escalaOnda: 0.1, escalaVel: 0.234, ox: 5, oxOnda: 3, oxVel: 0.3, oy: 40, oz: 7, ozOnda: 5, ozVel: 0.5, s0: 3, medida: 'líneas' } } },
  reticula: {
    forma: { op: 'dom.plieguePlano', p: { eje: 'y', a: 2.2, c: 2.5 }, k: [{ op: 'dom.cruzAsin', p: { a: 0.5, b: 0.7, amplitud: 0.25 }, k: [{ op: 'sdf.barras', p: { periodo: 1, radio: 0.01 } }] }] },
    camino: { op: 'camino.seno', p: { ax: 0, fx: 0.25, ay: -1.8, fy: 0.25, a2: 0, deriva: 0 } },
  },
};
