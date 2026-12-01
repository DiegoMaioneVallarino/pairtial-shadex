# Shadex 0.1

Editor de shaders basado en formas. Licencia MIT.

## Estructura

```
shadex/
  core/            sin dependencias, sin React
    ir.ts          formato de la escena (JSON, versión 0.1)
    primitives.ts  formas y materiales: esquema de parámetros + GLSL
    compiler.ts    escena → GLSL (uniforms para el editor, constantes para exportar)
    runtime.ts     renderer WebGL2: recompila solo si cambia la estructura
    export.ts      Shadertoy, JSON, enlace compartible y snippet para insertar
    presets.ts     Fusión líquida, Flor de luz, Esfera de luz, Emblema biselado, Silvana, Hyprant, Paix, Pairtial, Glass, Lazo
  page/
    page.ts        runtime de página: varias piezas, un solo contexto WebGL
    global.ts      build para <script> (public/shadex-page.js → window.Shadex)
  core/generate.ts   escenas aleatorias coherentes (arquetipos + reglas) y mutaciones, con semilla
  editor/
    library.ts           biblioteca persistente (Claude db / IndexedDB / memoria) y descargas
    editor.ts            editor sin framework
    editor.css
    ShadexEditorView.tsx envoltorio React
    standalone.ts        entrada para editor.html (sitio público)
  index.ts         API pública
```

## Luces espaciales

Las luces (`scene.lights`) viven en la escena, no dentro de una capa. Una forma con el material
**Luz espacial** (`lit`) no tiene volumen real: lo simula leyendo las luces a través de su contorno.

- **Borde, resplandor interior y exterior, rebote**: usan el campo de luz en el punto del contorno más cercano
  (`cw = p - g·sd`). Cuando una luz pasa cerca, se enciende esa parte del borde y el brillo se extiende desde ahí.
- **Bisel**: un perfil de altura a lo largo de `-sd` produce una normal; cada luz la ilumina según su altura.
- **Textura**: relieve de ruido sobre esa normal; los brillos se rompen y se desplazan al moverse la luz.
- **Sombra proyectada**: la misma forma desplazada en dirección contraria al centro de las luces.

Toda forma devuelve `sd` (distancia con signo) y `g` (dirección hacia fuera del contorno) en su `Hit`.

### Resplandor espacial (integral de contorno)

Con **Calidad del resplandor > 0**, los resplandores interior y exterior ya no leen solo el punto de borde más
cercano: se recorren N puntos a lo largo de **todo** el contorno, cada uno emite según la luz que recibe, y esa
emisión se esparce por distancia real (núcleo gaussiano). El tramo iluminado del borde ilumina el interior y el
espacio alrededor como una superficie real: sin cuñas en el centro y con volumen aparente. Es la técnica de
`reference/spatial-gradient-v2.glsl`, generalizada.

- Formas con contorno paramétrico (`GLSL_PERIM`): círculo, rectángulo, polígono, esfera, gota; también con
  transformación (se mezclan los dos contornos) y con copias fundidas. Cintas, arcos y partículas usan el modo rápido.
- Coste: N evaluaciones del campo de luz por píxel cerca de la forma; más allá de 3× el alcance se omite.
  40 muestras suele bastar; 0 = modo rápido (punto más cercano).
- El borde tiene rampa de color (sombra → medio → luz según la luz recibida), núcleo blanco y grosor irregular.

### Roles de luz y campo de luz

- `light.role`: `both` (por defecto), `edge` (solo el borde y sus resplandores) o `surface` (solo el interior:
  focos de color que pintan la superficie, como los degradados interiores de la referencia).
- `scene.field`: deformación orgánica (`warp`), `detail` y `speed` del campo que leen todas las luces.
- `finish.linear`: 1 = luz en espacio lineal (suave, por defecto); 0 = en espacio de pantalla como la mayoría de
  shaders de Shadertoy (negros profundos, resplandores contenidos). Útil para portar looks de Shadertoy.

La plantilla **Esfera Apple** (`PRESETS.esfera`) es el port de la referencia, y el estilo **Orbe** del generador
produce objetos con esa receta en otras paletas y formas. `?preset=esfera` en la URL abre el editor con ella.

## Máscaras, símbolos, animación y deformaciones

- **Máscara** (`layer.mask`): la capa solo se ve dentro (o fuera) del contorno de otra capa, que puede estar oculta. Tiene suavizado de borde.
- **Símbolo** (`scene.groups`, `layer.group`): agrupa capas que se mueven, giran y escalan juntas. Se puede repetir hasta 12 veces, en círculo o en fila, con escala por copia y giro continuo. Se dibuja en la posición de su capa más baja de la pila.
- **Animación de ida y vuelta** (`scene.anims`): cualquier parámetro numérico, direccionado por ruta (`<id>.shape.width`, `<id>.deform.twist`, `<id-luz>.x`, `finish.exposure`…), va de `min` a `max` y regresa a `speed` ciclos por segundo. En el editor es el botón ↔ junto a cada slider.
- **Curvas de suavizado** (`anim.ease`, `anim.hold`): cada tramo mín→máx y máx→mín puede ser lineal, suave, Apple (lento–rápido–lento), resorte (rebasa y se asienta) o rebote, con pausa en los extremos.
- **Transformación** (`layer.morph`): el contorno se mezcla con el de otra forma según `amount`; anímalo con ↔ para que una forma se convierta en otra y regrese.
- **Fusión** (`layer.fusion`): las copias de una forma repetida se funden como líquido (unión suave), y una capa puede fundirse con el contorno de otra (oculta la otra para ver una sola forma).
- **Luz de barrido** (`light.kind = 'sweep'`): un destello que cruza la escena con curva Apple, aparece y se desvanece, y espera. Las luces de escena brillan también sobre seda y vidrio.
- **Deformaciones** (`layer.deform`): remolino con radio, curvar, ondular (amplitud, frecuencia y velocidad) e inflar/pellizcar. Se aplican al espacio de la capa antes de evaluar la forma.

## Añadir una forma o un material

1. En `primitives.ts`, añade la entrada a `SHAPES` (o `SHADES`) con sus parámetros: etiqueta, rango, valor por defecto y rango seguro para «Aleatorio».
2. Escribe su función GLSL en `GLSL_SHAPES` (o `GLSL_SHADES`). Los argumentos `float` van **en el mismo orden que el esquema**.
3. Regístrala en `SHAPE_FN` (o `SHADE_FN`).

El editor genera los controles solo. El compilador no necesita cambios.

Firmas:

```glsl
Hit  shapeX(vec2 p, float i, float t, float px, <parámetros…>);              // rellena h.sd y h.g
vec4 shadeX(Hit h, vec2 wp, vec2 cw, vec3 pa, vec3 pb, vec3 pc, float t, <parámetros…>); // color premultiplicado
```

## Generar y explorar

`generate(seed?, archetype?)` crea una escena aleatoria pero coherente a partir de un **arquetipo**
(`luz`, `seda`, `vidrio`, `volumen`, `liquido`, `simbolo`, `claro`) y reglas fijas:

- color: un tono base de familias agradables + una armonía (análoga, complementaria dividida, triádica, monocroma); el fondo siempre teñido por la paleta
- composición: el elemento principal en un tercio; luces y elementos secundarios lo equilibran
- ritmo: un tempo común escala todas las velocidades y animaciones (curvas Apple/resorte con pausa)
- materiales solo donde tienen sentido para la forma

La misma semilla da siempre la misma escena (`rng(seed)`), y queda en `scene.meta`.
`mutate(scene, seed?, amount)` explora alrededor de una escena sin romperla: mueve parámetros dentro de
sus rangos seguros, gira un poco la paleta, recoloca luces y cambia el tempo; conserva la estructura.
En el editor: **Generar** (una escena al instante) y **Explorar** (seis propuestas → «Variar esta» → seis más).

## Biblioteca

`detectStore()` elige dónde guardar: en una página publicada en Claude usa el almacenamiento privado del
usuario (`data/users/<id>/…`, sincronizado entre sus dispositivos); en cualquier otro sitio, IndexedDB;
si no hay nada disponible, memoria (y lo avisa). Para otro backend, implementa `LibraryStore`
(`list`, `put`, `remove`) y pásalo como `new ShadexEditor(host, { store })`.

## Usar piezas en una web

**Una sola pieza:** Exportar → *Insertar en web* y pegar el bloque. Autónomo, sin instalar nada.

**Varias piezas en la misma página (heros de Pairtial):** usar el runtime de página, que dibuja todas con
**un solo contexto WebGL** y copia cada imagen a un canvas 2D dentro de su elemento:

```js
import { ShadexPage } from './shadex/page/page';
import silvana from './scenes/silvana.json';   // exportado desde el editor (JSON)
import glass from './scenes/glass.json';

const page = new ShadexPage({ debug: location.search.includes('shadex-debug') });
page.scan({ silvana, glass });                 // <div data-shadex="silvana"> … <div data-shadex="glass">
```

- El fondo actual del elemento (la imagen de hoy) se queda como respaldo hasta que el shader compila, y luego aparece con un fundido.
- Las piezas fuera de pantalla no se dibujan; la pestaña en segundo plano tampoco.
- `quality: 'auto'` baja la resolución interna si faltan frames y la recupera despacio (máx. 0.6 en pantallas táctiles, 0.85 en escritorio).
- Compila en segundo plano cuando la GPU lo permite (`KHR_parallel_shader_compile`).
- `prefers-reduced-motion` → un solo fotograma fijo.
- `debug: true` muestra GPU, fps, escala y tiempos de compilación por pieza.
- Sin bundler: `<script src="/shadex-page.js">` y `new Shadex.ShadexPage().scan(scenes)`; el editor genera el bloque en Exportar → *Página con varias piezas*.

## Límites de GPU

En el editor todos los valores van empacados en dos arreglos de uniforms (`u_pk`, `u_pc`), y la barra inferior
muestra `vectores usados / máximo de la GPU · ms de compilación`. En la página y en las exportaciones los
valores van fijados en el shader, así que no consumen uniforms.
