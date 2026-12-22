# Shadex 0.1

Motor procedural abierto y editor de shaders basado en formas. Licencia Apache 2.0 (ver `LICENSE` y `NOTICE`; las versiones 0.1 se publicaron con MIT).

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
- **Curvas de suavizado** (`anim.ease`, `anim.hold`): cada tramo mín→máx y máx→mín puede ser lineal, suave, Apple (lento–rápido–lento), resorte (rebasa y se asienta), rebote, frenada (`outQuart`) o disparo (`outExpo`), con pausa en los extremos.
- **Bucle** (`anim.loop = true`): en lugar de ida y vuelta, va de `min` a `max` y reinicia. Para pulsos y anillos que se expanden y desaparecen (anima escala y opacidad con la misma velocidad).
- **Transformación** (`layer.morph`): el contorno se mezcla con el de otra forma según `amount`; anímalo con ↔ para que una forma se convierta en otra y regrese.
- **Fusión** (`layer.fusion`): las copias de una forma repetida se funden como líquido (unión suave), y una capa puede fundirse con el contorno de otra (oculta la otra para ver una sola forma).
- **Luz de barrido** (`light.kind = 'sweep'`): un destello que cruza la escena con curva Apple, aparece y se desvanece, y espera. Las luces de escena brillan también sobre seda y vidrio.
- **Deformaciones** (`layer.deform`): remolino con radio, curvar, ondular (amplitud, frecuencia y velocidad) e inflar/pellizcar. Se aplican al espacio de la capa antes de evaluar la forma.
  - `polar` / `polarScale`: coordenadas polares (ángulo, radio), en espejo para que no haya costura. Las bandas se vuelven anillos: una cinta recta pasa a ser un arco.
  - `lens`: lente gravitacional. Curva el espacio alrededor del centro de la capa con radio de Einstein `|lens|`.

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

## Formas complejas

- **Superfórmula** (`superformula`): r(φ) = (|cos(mφ/4)|^n2 + |sin(mφ/4)|^n3)^(−1/n1). Estrellas, flores, gotas y
  polígonos suaves con 5 parámetros animables. Distancia corregida por gradiente y perímetro paramétrico, así que
  recibe el resplandor espacial.
- **Booleanas entre capas** (`fusion.with` + `fusion.op`): unir, restar o intersectar, con borde suave o nítido.
  La emisión del resplandor espacial se recorta con la misma operación.
- **Repetición en la capa** (`layer.repeat`): en círculo, rejilla o panal hexagonal. La forma se evalúa una sola
  vez (mucho más barato que un símbolo con copias) y cada copia lee las luces en su posición real.
- **Láminas de glow** (`layer.stack`): la capa repetida detrás de sí misma, de atrás hacia delante, con
  desplazamiento, escala, giro, desvanecimiento, cambio de tono e iridiscencia de película fina por lámina.
- **Fibración de Hopf** (`hopf`): cada fibra es el círculo de S³ sobre un punto de S² (por latitudes), proyectado
  estereográficamente a R³ (sigue siendo un círculo), rotado y visto como una elipse. La distancia se resuelve con
  el punto más cercano real (Newton), robusta para fibras vistas de canto; el brillo cae con la profundidad y las
  fibras que explotan cerca del polo de la proyección se atenúan. Hasta 64 fibras.
- **Nudo / curva 3D** (`knot`): nudos tóricos (p, q) y Lissajous 3D como polilínea. En los cruces gana el tramo de
  delante, así que se ven por encima y por debajo como un tubo real.

## Color, espectro y acabado

- **Paleta coseno** (`layer.color`): `mode: 'cosine'` lee los tres colores como una paleta de Íñigo Quílez
  (`a + b·cos(2π(freq·t + d))`). `spread` separa los canales (0 = monocromo, 0.33 = arcoíris).
- **Aberración cromática** (`layer.chroma.amount`): rojo, verde y azul leen la capa a escalas ligeramente
  distintas, como una lente. Cuesta 3 evaluaciones de la capa, así que solo se compila cuando es mayor que 0.
- **Espectro entre copias** (`layer.chroma.spectral`): rota el tono de cada copia de una forma repetida. Con
  cintas en polar salen arcoíris.
- **Caída del halo** (material Luz, `falloff`): exponencial (suave), 1/x (cola larga tipo neón, acotada) o
  1/x² (física, núcleo más concentrado).
- **Curva de tono** (`finish.tonemapMode`): 0 suave (por defecto), 1 ACES fílmica, 2 tanh, 3 exponencial
  (1 − e^−x, para luz acumulada). `finish.tonemap` sigue mezclando entre recorte y la curva elegida.

## Campo procedural

`field` (Campo procedural) es ruido fractal: fBm de ruido de valor quíntico, con 1 a 8 octavas, rugosidad,
distorsión de dominio anidada (0, 1 o 2 etapas, al estilo de Quílez) y deriva en el tiempo.

- `level` recorta una **isolínea**: dentro, donde el campo supera el umbral. La distancia al contorno se estima
  como `(level − f)/|∇f|` con una cota inferior, para que los pliegues del ruido no creen contornos falsos lejos
  del borde. Con `level = −1` todo es interior y el campo es un fondo (nebulosas, humo, mármol).
- `bias` añade un gradiente: lineal (`biasAngle`, horizontes y acantilados) o radial (`biasShape = 1`, anillos
  cuyo borde rompe el ruido).
- Normales de relieve a partir del gradiente (`relief`) y `t` = valor del campo (`contrast`), así que funciona
  con luz espacial, luz, sólido y seda.
- El ruido de la distorsión usa como mucho 3 octavas: más pliega el espacio (aspecto de papel arrugado) y
  cuesta mucho en móvil.

Detalles nuevos en otras formas:

- **Partículas**: `spikes`, destellos de difracción (cruz principal y diagonal más corta, afinados en las puntas).
- **Cinta**: `extent` y `taper`, longitud finita con puntas afinadas.
- **Nudo**: `fillets` y `turns`, tres hebras secundarias helicoidales que recorren el tubo y toman el color de luz;
  `colorBy` colorea según el recorrido, la altura o la profundidad.

Plantillas nuevas: **Nebulosa**, **Pulso**, **Arcoíris suave** y **Nudo (3, 5)**. El generador tiene el estilo
**Cosmos** (horizontes, pulsos y nubes de ruido fractal).

## Volumen 3D y materiales holográficos

`volume` (Volumen 3D) traza rayos contra una pequeña biblioteca de SDF dentro de la capa: caja redondeada,
dado (con puntos hundidos), toro, octaedro, celosía, giroide y túnel de marcos. La capa entrega normales 3D
reales en espacio de vista, así que **todos los materiales funcionan encima**: luz espacial, seda, vidrio,
sólido, luz y holofoil.

- Cámara por capa: giro horizontal, inclinación, giro continuo, volteo y focal (`fov`). El túnel pone la
  cámara dentro y avanza con `speed`; `round` gira cada marco un poco más (espiral).
- Cobertura con distancia angular (como un cono por píxel): bordes suaves sin halos falsos cuando el rayo
  roza muchos objetos.
- `glow`: glow volumétrico acumulado a lo largo del rayo. `steps` controla la calidad y el coste (24–120).
- La posición, la escala y los símbolos de la capa siguen funcionando: el objeto se coloca como una forma 2D.

**Holofoil** (`holo`): película fina cuyo tono cambia con el ángulo de la superficie, bandas de difracción
que se deslizan, purpurina que destella cuando su faceta mira a la cámara, y brillo de las luces de escena.
Sirve también en formas 2D con bisel.

**Vidrio · dispersión** (`dispersion`): cada canal de color se refracta un poco distinto, con flecos de arcoíris
donde el vidrio está más inclinado.

Plantillas: **Dado holográfico**, **Celosía de vidrio**, **Túnel de cajas** y **Giroide**. El generador tiene
el estilo **Objeto 3D**.

En móvil, un volumen 3D cuesta como varias capas 2D: deja `steps` en 56–72 y usa una sola capa 3D por escena.

## Viaje fractal: el paradigma de luz acumulada

`accum` (Viaje fractal) generaliza la estética del shader "Happy Accident": luz que se acumula a lo largo del
rayo, espacio que se retuerce con la profundidad, reflejo de espejo y compresión tanh. Ya no son cuatro modos
cerrados, sino tres ejes independientes más unos extras, y cualquier combinación es válida:

**Espacio** (cómo se dobla el mundo antes de leerlo)
- `twist`: torsión con la profundidad. 1 = el original (`2 + z`).
- `glitch`: la matriz "rota" del accidente.
- `wave`: oleaje del mar aplicado al espacio.
- `fold`: plegado kaliset de Star Nest, aplicado dentro de cada celda.

**Geometría** (lo que se atraviesa)
- `geoA`: tubos y planos, celosía doble (Shane), giroide, cajas, toros, octaedros, dados, marcos, prismas de
  superfórmula u oleaje.
- `geoB` + `morph` + `union`: segunda geometría para transformar A → B o fusionarlas (animable).
- `repeat`: repetida (viaje infinito) u objeto único en órbita, por ejemplo un dado leído "en espejo".

**Lectura** (cómo el rayo ve la geometría)
- `0`, espejo acumulado: el rayo nunca se detiene y suma luz ∝ 1/d.
- `1`, membranas de luz (Shane): solo brilla una capa fina alrededor de la superficie, con luz puntual.
- `2`, nido de estrellas: densidad kaliset. `tighten` la ciñe a la geometría.
- `3`, superficie sólida: trazado clásico con brillo en el borde.

**Extras** (del mar, sobre cualquier combinación): `shafts` (rayos de luz) y `bubbles` (burbujas que deforman
la vista).

**Cámara** (`path`):
- recta;
- pasillo serpenteante, que sigue la misma curva que talla el túnel;
- recorrido por puntos: una curva Catmull-Rom por 16 cruces del Menger (Fractal Flythrough);
- sobrevuelo: alto, mirando abajo a 45° (Random Subdivision).

`blur` hace variar el rayo al azar para conseguir el desenfoque de Cube Field.

**Geometrías nuevas:**
- Menger multicapa: madera, metal y oro, que van al color de sombra, medio y luz de la paleta.
- Pasillo facetado: ruido triangular de Nimitz y suelo.
- Cajas con desorden: Cube Field.
- Bloques subdivididos: subdivisión aleatoria extruida, con cúpulas y huecos (`disorder`).
- `facet` aplica la rugosidad facetada a cualquier geometría.

**Superficie completa:** luz puntual junto a la cámara o sol con cielo (`light`), y además `ao` (oclusión),
`shadow` (sombras suaves), `sss` (translucidez), `reflect` (un rebote) y `edges` (líneas de curvatura de Nimitz).
Todas las consultas posteriores al impacto pasan por una sola llamada a la función de distancia. El compilador
GLSL copia cada llamada, así que pocas llamadas mantienen el shader pequeño y rápido de compilar en móvil.

**Membranas:** `memMode` elige entre la luz puntual de Lattice y la acumulación suave sin luz de Cube Field.

`mirrorGain` (×2ⁿ) ajusta la exposición del espejo para geometrías lejanas, como el pasillo, cuya acumulación
1/d es mucho menor que la de los tubos del original.

Reglas que conviene respetar (el generador ya las aplica):
- Membranas y superficie necesitan distancias honestas. Con ellas, deja `twist`, `glitch` y `fold` bajos.
- El espejo tolera todo, pero los toros y el plegado producen grano con la lectura 1/d. Las otras geometrías
  llevan un pico suavizado para evitarlo.
- Las normales "rápidas" del espejo son analíticas para los tubos del original y aproximadas para el resto. Las
  "precisas" cuestan cuatro veces más.

**Emisión** (`emit`) es el material que lee luz acumulada:
- Mezcla el color de paleta (`base`) y un entorno falso que va del color medio al de luz (`mirror`).
- Añade el brillo especular (`spec`) y comprime con tanh.
- **Gradación** (`grade`, `gradeMode`, `gradeAngle`), después de comprimir:
  - **Borde de fuego**: la luz tenue arde en rojo y la intensa pasa a oro y blanco.
  - **Por dirección (Lattice)**: como en las celosías de Shane, los canales se intercambian a lo largo de la vista
    y un tono cálido pasa a frío en la dirección elegida, incluso sobre luz gris.
  - Plantillas: **Celosía graduada** y **Espejo de fuego**. El generador la aplica a la mitad de las membranas y
    a una de cada cinco del resto.

Las escenas guardadas con el formato anterior (`kind` 0–3) se migran solas a su combinación equivalente.

Plantillas: **Espejo fractal**, **Celosía translúcida**, **Nido de estrellas**, **Mar desde abajo** y las mezclas
**Accidente en celosía**, **Dado en espejo**, **Tubos ↔ cajas**, **Membranas del mar** y **Estrellas en giroide**.
El generador tiene el estilo **Viaje fractal**, que combina los ejes con esas reglas.

## Tejido 2D: el paradigma en el plano

`weave` (Tejido 2D) lleva la misma idea al plano. Funciona con cualquier material (seda, holofoil, vidrio,
Emisión, Luz).

- **Motivo:**
  - anillos espectrales (el "metaglsl" de 238 caracteres);
  - celdas Voronoi con telaraña (Perspex Web Lattice);
  - hebras de flujo (Noise Flow Lines);
  - subdivisión aleatoria (Random Subdivision).
- **Espacio:**
  - `iterate`/`drift`: cada pasada desplaza el espacio según lo que acaba de ver y se queda con el máximo,
    la versión 2D del "accidente";
  - `flow`: arrastre por un campo de ruido;
  - `scroll`: desplazamiento.
- **Relieve:**
  - `relief`: normales a partir de la altura del motivo;
  - `ink`: contornos de tinta por curvatura;
  - `coverage`: campo completo o solo líneas y figuras, para el material Luz.

En los anillos, el brillo sale del canal de frecuencia baja y el color del máximo por canal, como en el original:
núcleos blancos y azul profundo entre celdas con su paleta.

Plantillas nuevas: **Vuelo por el fractal**, **Pasillo abstracto**, **Campo de cubos translúcidos**, **Bloques
subdivididos**, **Pasillo en espejo**, **Anillos espectrales**, **Telaraña de perspex**, **Hebras de flujo**,
**Subdivisión holográfica** y **Telaraña iterada**. El generador tiene el estilo **Tejido 2D**, y el de **Viaje**
incluye ahora vuelos, pasillos, cubos y bloques.

## Influencias y Crisol: combinar todo para obtener lo imprevisto

Las capas ya no solo se apilan: cada una puede **leer lo que hay debajo** y usarlo píxel a píxel.
Admite hasta dos influencias por capa (`layer.influences`).

- **Lee** (`source`): `below`, la capa justo debajo; `scene`, toda la escena compuesta hasta ese punto; o
  `layer` con `from: <id>`, **cualquier capa anterior** (no solo la de debajo). Si esa capa desaparece o queda
  encima, la influencia vuelve a leer la de debajo.
- **Su** (`channel`): `luz` (brillo), `tono` (coordenada de paleta), `relieve` (inclinación de su normal) o
  `cobertura` (dónde hay forma).
- **Y la usa para** (`target`):
  - `warp`: desplazar el espacio. Con relieve funciona como una refracción a través de la capa de abajo.
  - `remap`: lo de abajo pasa a ser las coordenadas de esta capa (brillo → x, tono → y). Produce patrones que
    no existen en ninguna de las dos.
  - `time`: adelantar o retrasar su tiempo.
  - `scale`: escalar.
  - `tint`: desplazar la paleta.
  - `mask`: recortarse. Con cantidad negativa, invertido.
  - `param`: modular cualquier parámetro de la forma. Por ejemplo, la torsión del accidente según el relieve de
    un Voronoi.
- **Respuesta** (`curve`): cómo se traduce lo leído antes de usarlo. `lineal` (por defecto), `suave`, `umbral`
  (corte limpio), `pulso` (solo los valores medios), `invertida`, `ondas` (tres bandas) o `escalones` (cuatro
  niveles). La misma conexión con otra respuesta da otra imagen.
- `amount` es animable, como cualquier otro valor.

**Grafo de influencias** (botón en el panel de capas): las capas como nodos, en orden de dibujo, y las
influencias como arcos con su etiqueta. Arrastra desde la salida de una capa hasta otra superior para
conectarlas. Pulsa un arco para editarlo debajo del grafo. «Conexión al azar» y «Recablear todo» sortean el
cableado.

**Crisol** (estilo del generador, y un tercio de las veces en "Cualquier estilo") construye híbridos:
- Toma la capa principal de escenas generadas en familias distintas: el suelo y la capa media salen de texturas
  (viajes, tejidos, campos, cintas), y como mucho hay un objeto encima.
- Respeta un presupuesto de coste: como mucho una capa pesada, como un viaje o un volumen 3D.
- Pone abajo la capa que llena el encuadre.
- Conecta cada capa superior con lo de abajo mediante influencias. La primera siempre es estructural (espacio,
  remapeo, tiempo o parámetro) y la segunda colorea o recorta. Las influencias van en cascada: la tercera capa
  lee a la segunda, que ya leyó a la primera.
- Si dos capas llenan el encuadre, la de arriba se mezcla en pantalla, suma o multiplicación.

**Cruzar** mete capas de otra escena en la tuya, conectadas con influencias. Si no caben, sustituye una de las
superiores, y siempre recablea algo. **Variar esta** también deriva las cantidades y a veces recablea.

En Explorar, las propuestas que salen planas, quemadas o con grano (contraste, exposición y salto entre píxeles
medidos en la miniatura) se descartan y se regeneran solas, hasta tres veces.

Plantillas de ejemplo: **Crisol · Escamas en marea**, **Corredor de bloques**, **Cristal tallado** y **Túnel de
membranas**. La semilla las reproduce exactas: se generan siempre sin gusto aplicado y con respuestas lineales.

## Evolución, gusto y novedad

Explorar deja de ser un sorteo y pasa a ser un proceso que aprende.

- **Criar** (`breed(a, b, seed, generation)`): marca dos propuestas como «Padre» y pulsa «Criar 6 hijos».
  - Cada hijo toma el suelo de un progenitor y capas superiores de ambos, con su cableado, dentro del
    presupuesto de coste. Las influencias que apuntaban a capas que el hijo no heredó pasan a leer la de debajo.
  - Un 20 % de las conexiones se resortea.
  - El color sale de un progenitor, del otro o de la mezcla de ambos.
  - Encima va una mutación leve, que se descarta si encarece la escena por encima del presupuesto.
  - Los hijos pueden volver a ser padres. El contador muestra la generación.
- **Gusto** (`core/taste.ts`): cada escena se reduce a rasgos: estilo, formas, materiales, lectura y geometría
  del viaje, motivo del tejido, destinos, canales y respuestas de las influencias, mezclas y tono de la
  paleta.
  - Usar suma +2, guardar (♥) +3, elegir como padre +1,5, y variar o cruzar +1. Las demás propuestas de esa
    tanda bajan −0,25.
  - Las puntuaciones decaen poco a poco. El generador elige con pesos `exp(puntuación·0,42)`: arquetipo,
    orden de familias en Crisol, destino, canal y respuesta. Lo que te gusta sale más, pero nada desaparece.
  - Con «Según mi gusto» activado, la misma semilla puede dar otra escena. Desactívalo para reproducir
    semillas exactas.
  - «Olvidar» borra lo aprendido. Se guarda en este navegador (`shadex:taste:v1`).
- **Buscar lo nuevo**: cada miniatura se resume en una huella de 48 números (rejilla de brillo 8×5, seis
  tonos ponderados por saturación, saturación y luz medias).
  - Por cada hueco se prueban dos candidatas y se muestra la que más dista, de media, de las cinco más
    parecidas ya vistas.
  - El archivo guarda las últimas 400 huellas (`shadex:seen:v1`).

## Calidad y rendimiento

**Niveles de calidad** (`core/quality.ts`, `applyQuality(scene, tier)`): la misma escena, más barata donde menos se
nota.
- `alta`: tal como se diseñó.
- `media`:
  - Viaje con un 25 % menos de pasos, sin sombras suaves ni translucidez, y la mitad de reflejo;
  - volumen con un 20 % menos de pasos;
  - campos con 5 octavas como máximo;
  - Hopf y nudos más ligeros;
  - Luz espacial con 24 muestras como máximo;
  - láminas de glow, 6 como máximo.
- `baja`:
  - la mitad de pasos y ningún extra tras el impacto;
  - Luz espacial por el camino rápido y sin aberración cromática;
  - campos con 4 octavas y una etapa de distorsión;
  - tejidos con 2 iteraciones, hebras más cortas y sin tinta;
  - láminas de glow, 3 como máximo.

Cada nivel sugiere también un techo de resolución (1 · 0.85 · 0.7).

**Runtime de página:** `new ShadexPage({ tier: 'auto' })` elige el nivel inicial según la GPU, la memoria y el tipo de
dispositivo. Primero adapta la resolución. Si aun en la mínima llega tarde durante unos 3 intervalos, baja un nivel:
recompila en segundo plano y sigue dibujando la versión actual hasta tener lista la nueva, así que nunca hay un
fotograma negro (como mucho dos bajadas). `page.setTier('media')` lo fija a mano, y el panel de diagnóstico
muestra el nivel.

**Editor:**
- En la barra del escenario, "Calidad alta/media/baja" muestra cómo se verá en dispositivos que bajen de nivel.
- El diagnóstico muestra el **coste estimado** de la escena (en naranja si supera el presupuesto).
- **Medir dispositivo** (o `?bench` en la URL) recorre todas las plantillas como una página real: valores fijados en
  el shader y la misma resolución interna. Mide la compilación, los fps y el percentil 95 del tiempo por fotograma.
  El modo completo vuelve a medir las pesadas en calidad media y baja. Los resultados se guardan en tu cuenta
  (cuando corre dentro de Claude), se descargan o se copian.

**Coste estimado** (`sceneCost`): un modelo lineal por características (pasos, extras, oleaje, hebras, muestras de
glow × instancias…) ajustado por mínimos cuadrados contra tiempos medidos de cada plantilla. La correlación es de
0.88 (0.93 en escala logarítmica); la unidad equivale a unos 10 ms en el banco de referencia. `COST_BUDGET = 6` es
provisional y se recalibra con mediciones en teléfonos reales. Crisol usa este mismo modelo para su presupuesto.

**Pruebas:**
- `node test/visual.mjs` compara cada plantilla con su imagen de referencia en `test/refs/`.
  `node test/visual.mjs update` regenera las referencias.
- `test/budget.ts` comprueba que toda plantilla cabe en el presupuesto al menos en calidad baja y que su shader no
  pasa de 96 KB. También lista las pesadas.
- `test/perf.mjs` mide el coste relativo de cada plantilla por nivel. Con eso se recalibran los pesos.

Las semillas de Crisol ahora reproducen la misma escena en cualquier navegador: el barajado usa Fisher-Yates con
la semilla, en lugar de un comparador aleatorio que cada motor JavaScript resuelve distinto.

## Generar y explorar

`generate(seed?, archetype?)` crea una escena aleatoria pero coherente a partir de un **arquetipo**
(`collage`, `escena`, `forma`, `crisol`, `orbe`, `fibras`, `luz`, `cosmos`, `viaje`, `tejido`, `objeto3d`, `seda`, `vidrio`, `volumen`, `liquido`, `simbolo`, `claro`) y reglas fijas:

- color: un tono base de familias agradables + una armonía (análoga, complementaria dividida, triádica, monocroma); el fondo siempre teñido por la paleta
- composición: el elemento principal en un tercio; luces y elementos secundarios lo equilibran
- ritmo: un tempo común escala todas las velocidades y animaciones (curvas Apple/resorte con pausa)
- materiales solo donde tienen sentido para la forma

La misma semilla da siempre la misma escena (`rng(seed)`), y queda en `scene.meta`.
`mutate(scene, seed?, amount)` explora alrededor de una escena sin romperla: mueve parámetros dentro de
sus rangos seguros, gira un poco la paleta, recoloca luces y cambia el tempo; conserva la estructura.
En el editor: **Generar** (una escena al instante) y **Explorar** (seis propuestas → «Variar esta» → seis más).

## Motor procedural abierto (Fase I)

Shadex ya no produce solo shaders. El motor (`src/shadex/engine`, exportado como `engine`) es un grafo de
operaciones con tipos que puede producir campos, mallas 3D o escenas de shader. Funciona sin el editor.

- **Tipos** (`types.ts`): `number`, `vec3`, `color`, `field`, `sdf` (un campo de distancia es un campo),
  `mesh`, `scene` y `layer`.
  - Las mallas llevan atributos por punto (`P`, `N`, `Cd` y cualquier otro), por primitiva y de objeto.
- **Expresiones con dos backends** (`expr.ts`): un campo se escribe una sola vez como expresión.
  - De la misma expresión salen GLSL (vista previa y export) y JavaScript escalarizado (CPU, mallas).
  - Las subexpresiones repetidas se comparten y se convierten en temporales.
  - Se comprueba la paridad CPU ↔ GPU leyendo texturas float (`test/engine_gpu.mjs`). Las 9 geometrías del
    Viaje fractal coinciden con el `sx_geo` original con un error de ~1e-7.
  - El ruido usa un hash de permutación polinómica que da el mismo valor en float32 y en float64.
- **Registro de operadores** (`registry.ts`): cada operador declara un contrato:
  - entradas y salida con tipo;
  - parámetros con rango;
  - dominio y backends;
  - comportamiento temporal;
  - coste y memoria;
  - validación (bloquea la cocción) y avisos (no la bloquean).

  Hay 30 operadores en seis familias:
  - **Campos**: esfera, caja, toro, cilindro, octaedro, giroide, esponja de Menger, ruido fractal y la
    geometría del Viaje (A/B, transformación, unión suave, pliegue).
  - **Combinar**: unión, intersección y resta, con suavidad opcional; transformar A → B.
  - **Dominio**: mover, rotar, escalar, torcer, repetir, espejo y plegar (kaliset).
  - **Deformar**: desplazar por un campo, cáscara, inflar y ondas.
  - **Malla**: superficie, suavizar (Taubin), color por atributo y material PBR.
  - **Escena de shader**.
- **Grafo** (`graph.ts`): documento JSON versionado (`format: 'shadex-graph'`, `v`), con migración.
  - La validación detecta operadores desconocidos, enlaces rotos, tipos incompatibles, entradas que faltan y
    ciclos. El tiempo nunca se expresa como ciclo.
  - La **cocción incremental** usa una caché por hash de contenido: operador, parámetros, semilla y claves de
    las entradas. Si cambias la paleta, solo se recocinan color y material. Si cambias la esfera, se recocina
    lo que depende de ella y nada más.
  - La cocción se puede cancelar entre nodos y dentro de los pesados.
  - Con los mismos parámetros, el resultado es el mismo archivo byte a byte.
- **Campo → malla** (`mesh.ts`): Surface Nets, la variante dual de Marching Cubes.
  - Da mallas cerradas y orientadas hacia fuera, con normales del gradiente del campo.
  - La esfera de radio 1 a 64 celdas da un volumen con un error del 0,2 %.
  - `inspectMesh` informa de bordes abiertos, aristas no-variedad (donde la forma es más fina que una
    celda), NaN y volumen.
- **Exportadores** (`exporters.ts`): glTF 2.0 binario (`.glb`, con normales, color de vértice y material
  metallic-roughness) y OBJ. Hay también un lector GLB para los tests.
  - Dentro de Claude las descargas no admiten `.glb`, así que el archivo llega dentro de un `.zip` sin
    compresión.
- **Escena ↔ grafo** (`ops/scene.ts`): cualquier escena de shader se convierte en grafo (una capa por
  nodo, y las influencias entre capas como enlaces) y vuelve sin pérdidas. Las 49 plantillas dan el mismo
  GLSL al cocinar el grafo: preview = export se mantiene.
- **Sin editor**:
  - `node dist/shadex-engine.mjs plantillas`
  - `node dist/shadex-engine.mjs giroide giroide.glb`
  - `node dist/shadex-engine.mjs grafo.json salida.obj --resolucion 128`

  ```ts
  import { engine } from 'shadex';
  const doc = engine.template('celosia');           // o engine.migrateGraph(json)
  const { value } = await new engine.Cooker().cook(doc);
  const glb = engine.toGLB(value as engine.Mesh);
  ```

## Motor de campos (Fase II)

Los campos ya no son solo distancias a una forma. Todo se escribe una sola vez como expresión y corre igual
en CPU y GPU. `test/engine_gpu.mjs` compara 42 casos leyendo texturas float.

- **Campos vectoriales** (`vfield`):
  - **Generadores**: curl noise, viento uniforme, atractor/repulsor y vórtice (giro, subida, aspiración).
  - **Álgebra**: sumar con pesos, escalar por un número o por un campo, magnitud, componente.
  - **Rodear un sólido**: cerca de la superficie el flujo pierde la componente que la atraviesa.
- **Operadores diferenciales**: gradiente, divergencia, rotacional y laplaciano por diferencias centrales,
  también como expresiones. Sobre polinomios dan el valor exacto con un error de 1e-11 a 1e-13.
  - El curl noise es solenoidal: su divergencia media es un 0,2 % de la de un gradiente de ruido.
  - Un vórtice puro tiene divergencia ~1e-6.
- **Ruidos**: Perlin, Simplex y Worley (F1, F2, F2 − F1, celdas planas), en capas o con crestas.
  - Admiten «evolución»: el campo fluye con el tiempo.
  - Todos usan el hash de permutación sobre enteros, así que dan el mismo valor en float32 y float64.
  - Además: operar dos campos, remapear y terreno (`y = altura · campo(x, z)`).
- **Tiempo**: cualquier campo puede leer `time`.
  - El corte del laboratorio lo anima en vivo.
  - La superficie, la rejilla y las líneas de flujo lo congelan en el instante elegido.
- **Rejillas muestreadas** (`grid`): muestrear un campo escalar o vectorial, desenfocar (filtro [1 2 1]
  separable) y sacar la isosuperficie de la rejilla.
- **Muestreo adaptativo**: los bloques de 4 celdas cuyas esquinas están lejos de la superficie (más que la
  diagonal ×1,25) se interpolan en lugar de evaluarse.
  - En las 14 plantillas que generan superficie, la malla es idéntica a la del muestreo completo, comprobado
    vértice a vértice.
  - Ahorra entre un 17 % y un 34 % de evaluaciones según la forma.
- **Curvas y barridos**:
  - Líneas de flujo con Runge-Kutta 4. Las semillas pueden ser aleatorias, en rejilla o en la superficie de
    un sólido, y la línea se detiene al tocar un sólido.
  - Tubos con marcos de transporte paralelo, extremos cerrados, grosor y color según la velocidad.
  - Unir mallas.
- **Otros operadores nuevos**: estirar (escala por eje) e invertir (complemento).
- **Geometrías del Viaje**: las 13 están portadas. El pasillo y el campo de cubos coinciden con el shader
  original con un error de ~1e-7. El mar y la subdivisión conservan la estructura, pero su azar usa el hash
  exacto del motor.
- **Laboratorio**: el botón «Ver» de cada nodo muestra su resultado:
  - **Malla**: el visor 3D.
  - **Curvas**: tubos finos.
  - **Campo, campo vectorial o rejilla**: un **corte en la GPU** con plano XY/XZ/YZ desplazable. Los campos de
    distancia se ven con bandas y la superficie en blanco; los escalares, con mapa de color e isolíneas; los
    vectoriales, con color por dirección y flechas. Si el campo depende del tiempo, se anima.

Ahora son 58 operadores en nueve familias y 16 plantillas.

Plantillas nuevas: **Flujo alrededor de una escultura**, **Piedra celular**, **Isla de ruido simplex**, **Galaxia de
flujo**, **Nube muestreada**, **Ciudad de bloques**, **Pasillo tallado**, **Campo de cubos** y **Mar del Viaje**.

## Motor de geometría (Fase III)

La geometría ya no solo nace de campos: se construye y se edita directamente, como en los SOP de Houdini.

- **Malla de caras** (`geo.ts`): polígonos de cualquier tamaño.
  - La malla siempre lleva su triangulación (lo que se dibuja y exporta). Los cuadriláteros se parten por la
    diagonal corta; los n-gonos, por recorte de orejas en su plano.
  - Atributos libres en puntos, caras y objeto.
  - Los grupos son atributos 0/1 llamados `grupo:<nombre>`.
  - Las superficies de campos ya salen en cuadriláteros.
- **Primitivas** con UV y normales exactas: rejilla, caja (caras subdivididas, aristas duras), esfera UV,
  cilindro o cono con tapas, y toro. Los volúmenes coinciden con los analíticos (caja 6,0000; cono 0,5235 frente
  a 0,5236) y la característica de Euler es 2 en las cerradas y 0 en el toro.
- **Curvas**:
  - por puntos escritos en texto: polilínea, Bézier (tramos cúbicos), Catmull-Rom centrípeta (pasa por los
    puntos) y B-spline;
  - círculo y estrella, hélice;
  - remuestreo por cantidad o por longitud de tramo;
  - transformar.
- **Generadores**:
  - **revolución**: un perfil con los extremos en el eje se cierra solo;
  - **loft** entre secciones, recto o suave;
  - **barrido** con marcos de rotación mínima (doble reflexión), estrechamiento y torsión;
  - **extruir caras** de forma individual, con borde hacia dentro y repeticiones. Genera los grupos
    `extruidas` y `lados`.
- **Selección y edición**:
  - Grupos por azar, rango en un eje, normal, dentro de un sólido, valor de un campo o de un atributo. Se
    combinan con el grupo existente (unir, quitar, intersecar).
  - Transformar todo, un grupo o cada cara alrededor de su centro.
  - Desplazar puntos con un campo escalar (por la normal) o vectorial.
  - Crear atributos (constante, campo, posición, normal, azar, área, índice) y promoverlos entre puntos y caras.
  - Color por cualquier atributo.
- **Instancias**:
  - Dispersar puntos uniformes por área, con normal, `pscale` y giro.
  - Copiar una pieza a puntos, orientada por la normal.
  - Al exportar, las copias pueden ir como instancias reales de GPU (`EXT_mesh_gpu_instancing`), y la
    geometría unida a ellas va como un segundo nodo. El erizo pesa 129 KB así, frente a 486 KB fusionado.
- **Normales y UV**:
  - Normales con ángulo de corte (aristas duras sin romper costuras).
  - Proyecciones plana, de caja, cilíndrica y esférica, que parten puntos solo donde hace falta.
  - Al exportar se calculan las tangentes, ya ortogonalizadas.
- **Importar**: OBJ (polígonos, UV, normales, grupos, color de vértice) y glTF 2.0 (`.glb` o `.gltf` con los datos
  incrustados; todas las mallas de la escena con sus transformaciones). El archivo queda guardado dentro del
  documento (`assets`), así que el grafo sigue siendo autosuficiente.
- **Reducir polígonos** (métrica de error cuádrica, Garland-Heckbert):
  - Se rechazan los colapsos que voltean triángulos o rompen la variedad.
  - Los bordes abiertos se sujetan con planos de restricción y los puntos de costura no se mueven.
  - Resultados: una esfera al 10 % se desvía 0,0007 del radio; el Flythrough baja de 268 k a 67 k triángulos
    con el mismo volumen, cerrado.
- **El laboratorio edita el grafo**:
  - Cada nodo tiene selectores de entrada (qué nodo alimenta cada una), «+ Añadir después…» con los operadores
    compatibles, «×» para quitarlo (lo que lo leía pasa a leer su entrada) y «Hacer salida».
  - Hay un selector para añadir generadores sueltos.
  - Los parámetros de texto (curvas) se editan en su campo.
  - «Importar modelo» abre un OBJ o glTF como un grafo nuevo.
  - «Aristas» muestra los polígonos.
  - Las nubes de puntos se ven como puntos.
- **Integridad**: los puntos en la misma posición (costuras de UV) cuentan como uno al comprobar si una malla
  está cerrada.

Ahora son 83 operadores en once familias y 21 plantillas. Las nuevas son **Jarrón con relieve**, **Bloque de
paneles**, **Erizo de conos**, **Columna salomónica** y **Lámpara loft**.

## Geometría avanzada (Fase IV)

Mallas, campos y atributos ya se combinan en cualquier dirección.

- **Malla → campo** (`sdfmesh.ts`, `bvh.ts`): distancia con signo a una malla cerrada.
  - La distancia es exacta al triángulo más cercano, con un BVH.
  - El signo sale de la paridad de rayos en los tres ejes, por mayoría, así que un agujero pequeño no lo voltea.
  - En una esfera, el error máximo es 0,01 con celda de 0,05, y el signo es correcto en 400 de 400 puntos.
  - En superficies abiertas, el campo puede ser sin signo y con grosor.
  - El campo se guarda como rejilla (`gridstore.ts`) y entra en las expresiones con un nodo propio. Se lee igual en
    CPU y GPU (`texelFetch` y la misma interpolación trilineal), con un error de ~5e-7 entre ambos.
  - Así, un modelo importado admite unión suave, desplazamiento por ruido, pliegues, flujos… Además: campo desde
    cualquier rejilla.
- **Booleanas de mallas**:
  - **Exacta**: CSG con árboles BSP sin recursión. Al soldar, los puntos que quedan a un pelo se unifican y se
    reparan las uniones en T, así que el resultado queda cerrado por índices. Las caras de B quedan en el grupo
    `de_b`.
    - Caja menos caja = 7,000000; unión de cajas solapadas = 12; caja con taladro = valor exacto del prisma.
    - Lente de dos esferas: error del 0,7 %.
  - **Por campo**: robusta, con fusión suave, pero rehace la malla.
- **Subdivisión** (`subdiv.ts`): Catmull-Clark (cualquier polígono → cuadriláteros) y Loop (triángulos).
  - Trabaja sobre la topología soldada, así que las costuras de UV no se pliegan.
  - UV y color se llevan por esquina.
  - Las aristas más agudas que un ángulo se conservan: un cubo con aristas vivas sigue midiendo 1.
- **Remallar por vóxeles** (campo → Surface Nets → suavizado → reducción opcional) y **relajar** sobre la
  superficie (los puntos vuelven a la malla original por BVH).
- **Chaflán** de todas las aristas de una malla cerrada: un cubo pasa a 6 + 12 + 8 = 26 caras. **Dar grosor**: lámina
  → sólido (0,4 exacto) o sólido → hueco.
- **Deformadores de malla**: torcer (conserva el volumen), estrechar (da el tronco exacto), doblar, y jaula FFD de
  Bernstein movida por un campo vectorial o por azar.
- **Transferir atributos** por el punto más cercano de otra superficie (interpolación baricéntrica).
- **Fractura Voronoi**: celdas convexas recortadas por bisectores e intersecadas con la malla de forma exacta.
  - Los trozos son cerrados y suman el volumen original (diferencia de 1e-4).
  - Llevan el atributo `pieza`, y las caras de corte el grupo `interior`.
  - Con «Color por pieza», un tono por trozo.
- **Superficie desde puntos** (Hoppe 1992): distancia al plano tangente de los K vecinos más cercanos.
  - Las zonas sin puntos cerca toman el signo de su región por inundación.
  - Con 3000 puntos de una esfera, el volumen sale con un error inferior al 5 %.
- **Niveles de detalle en el `.glb`** (`MSFT_lod`): dos versiones reducidas (35 % y 10 %) referenciadas desde el
  nodo principal. Los visores que no conocen la extensión muestran la completa.

Ahora son 99 operadores y 27 plantillas. Las nuevas son **Pieza mecanizada**, **Criatura de subdivisión**,
**Esfera fracturada**, **Malla fundida con campos**, **Lámina doblada** y **Superficie desde puntos**.

**Laboratorio de geometría** (botón «Geometría» en el editor):
- Elige una plantilla, una capa de Viaje fractal de tu escena o un grafo importado. Los parámetros de cada
  nodo salen de su contrato.
- Cada cambio recocina solo lo afectado (el contador lo muestra) y cancela la cocción anterior.
- El visor orbital usa luz de estudio con el material PBR de la malla.
- Exporta `.glb`, `.obj` o el grafo `.json`.
- Mientras está abierto, la vista previa del shader deja de dibujar para dejarle la GPU.

Plantillas: **Giroide en esfera**, **Celosía del Viaje**, **Esponja de Menger**, **Columna retorcida**,
**Escultura de ruido**, **Octaedros plegados** y **Bloque del Flythrough**.

## Escena programable: herramientas para shaders de escena completa

Esta forma de capa (`shape.type = 'escena'`) es una escena entera trazada por el shader. Se arma con módulos y con
un programa de operadores del motor.

El programa vive en `shape.program` como JSON: `{ forma, camino? }`.
- Los módulos son selectores estructurales: eligen qué GLSL se genera.
- Cada número es un parámetro vivo y se puede animar.
- La capa pinta su propio color con el material **Color propio**.

El generador está en `core/escena.ts`.

**Módulos**
- **Cámara**:
  - órbita;
  - vuelo por un camino, con tirones, alabeo, cabeceo y proyección oblicua (cizalla, como en los túneles por spline);
  - fija, en perspectiva u ortográfica.
- **Trazado**:
  - **Sólido**: trazado por esferas;
  - **Translúcido**: el rayo atraviesa las superficies y acumula luz;
  - **Denso**: pasos fijos que acumulan la trampa de órbita del fractal, con normales y sombras en una versión
    barata del fractal;
  - **Lámina 2D en el espacio**: un plano que lleva una banda y sus patrones, de pie sobre un suelo.
- **Superficie**:
  - coordenadas de espacio, de tubo (ángulo y profundidad) o de curva (a lo largo y a través);
  - caleidoscopio, torsión, deriva y deformación;
  - patrones: azulejos Voronoi (Manhattan, euclídea o Chebyshov) con bisel, juntas luminosas y destellos;
    ruido fbm con deformación de dominio; subdivisión recursiva animada; bandas;
  - ondas expansivas en la pared del túnel.
- **Luz**:
  - entornos de paneles de luz, cielo con franjas u oscuro;
  - sol, o lámpara que viaja con la cámara;
  - sombras suaves, Fresnel, especular, dispersión cromática, película fina, y la mezcla de sombras frías con
    luces cálidas.
- **Atmósfera**: niebla de color móvil, pulsos de luz en profundidad, resplandor al fondo del túnel y suelo de
  baldosas.

**Operadores nuevos** (`engine/ops/escena.ts`, 124 en total):
- Caminos: senoidal con deriva, y por puntos (secuencias de baja discrepancia, idénticas en CPU y GPU).
- «Seguir camino».
- Tubo interior: redondo o poligonal, con giro y respiración.
- Rotar sobre un eje, con oscilación y sesgo.
- Turbulencia.
- Espiral logarítmica (publica el radio).
- Fractal de inversión.
- Fractal de pliegues (KIFS, publica log2 de su escala).
- Bandas 2D alrededor de una parábola (distancia exacta de Quílez), una onda o un anillo. Publican sus coordenadas.

**Segunda tanda** (`engine/ops/escena2.ts`, 129 operadores en total). Añade estas herramientas, cada una con su
plantilla en la galería:

- **Poliedro (Wythoff)**:
  - pliegues de simetría de knighty (tipos 2–5, vértice U, V, W);
  - publica su cara, sus aristas y sus vértices;
  - va con el trazado nuevo **Vidrio con espejos interiores**: refleja por fuera; por dentro rebota entre las
    caras con absorción de Beer, una esfera interior y aristas que brillan;
  - entorno «caja de luz con sol».
- **Cúpula geodésica**:
  - espejos del icosaedro y una malla triangular proyectada en la esfera;
  - piezas que suben, se separan o se adelgazan con una onda;
  - publica el borde, la cara interior y un color por pieza;
  - va con el acabado **Clásico** (llave, cielo, contraluz, Fresnel) y con «Color por caras y aristas».
- **Mutación senoidal**:
  - un campo de burbujas que se puede atravesar;
  - va con el acabado **Vidrio caliente**: reflejo y refracción falsos sobre un entorno de ruido, brillo acumulado
    durante la marcha y cargas eléctricas;
  - además: oclusión ambiental, lámpara viajera y ojo de pez.
- **Cáusticas**:
  - un patrón de agua iterado;
  - se ve en el trazado nuevo **Pantalla 2D** o sobre cualquier superficie;
  - color por la intensidad del patrón.
- **Truchet 3D**:
  - arcos superelípticos orientados al azar en cada celda;
  - va con el acabado **Oclusión por pasos** y con color por posición.
- **Anillos periódicos**:
  - celdas en coordenadas cilíndricas que giran y laten;
  - van con el acabado **Conteo de pasos**, el color de los primeros raymarchers.

El camino senoidal acepta ahora términos cruzados. La varita tiene seis familias nuevas: poliedros de espejos,
cúpulas, burbujas de vidrio, patrones en pantalla, Truchet y anillos.

**Tercera tanda** (`engine/ops/escena3.ts`, 132 operadores):

- **Pliegue en capas**, **torsión triangular** (asin∘sin) y **retícula de barras**. Juntas forman la plantilla
  «Retícula de luz».
- El trazado translúcido gana tres cosas:
  - poder atravesar el interior;
  - pulsos de luz que recorren el espacio;
  - color por la intensidad acumulada, con torsión cromática.
- **Patrón «Cubos isométricos»**: rejilla hexagonal con tres caras por celda, esferas que suben de un agujero y
  píxeles 3D que parpadean y las reflejan (plantilla «Cubos de memoria»).
- **Cámara de pantalla** para el trazado 2D: giro, zoom que respira, distorsión de lente y desplazamiento con
  vaivén.

**Híbridos y mezclas.** La varita combina ahora todo lo anterior:

- **Escena híbrida**: geometría, cámara, trazado y superficie sacados de familias distintas.
  - Objetos: dos piezas de familias diferentes (poliedro, cúpula, forma procedural, giroide, Truchet, burbujas,
    retícula) unidas, intersecadas, talladas, mezcladas o latiendo entre sí. Se recorren con cualquier acabado y
    patrón.
  - Vuelos: un espacio para volar (túnel, burbujas, Truchet, retícula, anillos) habitado por otra familia.
  - Antes de aceptar un vuelo se comprueba en la CPU que la cámara no atraviese nada durante el recorrido.
- **Arquetipo «Mezcla de escenas»** (sale aproximadamente un 12 % de las veces):
  - un mundo de fondo;
  - un objeto que vive en él, encuadrado en un tercio;
  - a veces una luz encima (cáusticas en modo suma o el halo de una forma procedural);
  - si se pasa del presupuesto, se le quitan pasos de trazado.

**Todo es paramétrico, también lo que venía de las plantillas.** Las plantillas son solo un punto de partida.
Nada de lo que recrean queda fijo:

- **Geometría** (sección «Geometría (parámetros del programa)» del inspector):
  - cada nodo del programa, y el camino si lo hay, muestra sus números como deslizadores, sus opciones como
    desplegables y sus interruptores como casillas;
  - el cambio se escribe en el programa al soltar (recompila);
  - la estructura (añadir, quitar o cambiar nodos) se sigue editando en el laboratorio o como texto.
- **Módulos de superficie**, con deslizadores en vivo y animables. Cada grupo solo aparece cuando su módulo está
  en uso. Los valores por defecto reproducen la plantilla:
  - Cubos isométricos: ciclo, agujero, esfera, altura, píxeles, actividad, brillo, reflejo, caras.
  - Cáusticas: iteraciones, finura, curvatura, contraste.
  - Vidrio: periodo y velocidad de las cargas, índice de refracción, cuerpo, tinte del brillo (del rojo/azul
    original hacia la paleta).
  - Atmósfera: nitidez y forma de los pulsos.
  - Luz: giro y tinte del entorno.
- **Varita**: también sortea estas constantes. Dos cubos isométricos o dos cáusticas generados no comparten ya
  ciclo, densidad ni contraste.

**Quinta tanda: nido de estrellas, cráteres y brillo fractal.** Cinco plantillas nuevas:
- Cráteres con llamas.
- Nido de estrellas deformado.
- Nido con orbes.
- Nido y mandelbox 4D.
- Brillo fractal con onda.

Se construyen con módulos nuevos. Cada constante de los originales es un parámetro, y la varita las sortea.

- **Trazado «Nido de estrellas»** (volumen kaliset de Kali):
  - iteraciones, pliegue, pasos, tesela, materia oscura, desvanecimiento, saturación, giro, exposición, origen y viaje;
  - el origen se puede cortar en sectores o rizar con una onda;
  - el patrón de pantalla puede desplazar el origen o el pliegue, teñir el volumen o, con el campo de Kali, modular la materia oscura y el inicio del rayo;
  - «Ceñir a la geometría» concentra las estrellas alrededor del programa.
- **Trazado «Brillo fractal»**: el rayo nunca se para y suma luz ∝ 1/d.
  - Se ajustan el divisor, el ritmo del color, la saturación, la repetición del espacio y la distancia mínima.
  - «La pantalla dobla el fractal» multiplica la sección del fractal por la coordenada de pantalla, con su onda.
  - La varita mide el brillo en la CPU (la misma marcha, en 48 rayos). Así elige el divisor y descarta los que salen como niebla plana.
- **Operador `sdf.pliegueOrden`** (fractal de pliegues ordenados): pliegue d − |p|, tres intercambios de ejes, escala que respira y desplazamiento con vaivén. La distancia se mide a líneas, puntos o planos.
- **Patrones de pantalla** (también sirven como superficie del sólido):
  - Cráteres con llamas: capas, separación, tamaño, borde, llama, curvas de nivel, luz, filas.
  - Aceite: octavas que giran.
  - Remolino de filamentos.
  - Orbes que nacen y mueren.
  - Kaliset 4D con zoom.
  - Campo de Kali.
  - Mandelbox 4D en capas (con suavizado opcional).
  - Niebla con dos focos.
  - Anillo de luz.
  - «Patrones: colores originales → paleta» lleva sus colores fijos hacia la paleta de la capa.
- **Estrella encima** (módulo `estrellaModo`): la estrella de cuatro puntas, sumada o multiplicando, con escala, aspecto, pulso, latido y color. Puede ir teñida por el patrón y deformada por la onda de pantalla.
- **Composición por capas.** Las plantillas de varias capas reproducen la aritmética del original con modos de fusión. Por ejemplo, el nido con orbes es (orbes + remolino) × nido + aceite.
- **Solo se envía lo que se usa.** La función de una escena solo recibe los parámetros de sus módulos activos, y el inspector solo muestra esos grupos. Esto deja una escena de cuatro capas en unos 120 vectores de uniforms.
- **Varita:**
  - familias «nido» y «brillo»;
  - la pantalla sortea los nueve patrones nuevos;
  - la «Mezcla de escenas» puede poner encima orbes, filamentos, focos o un anillo (suma), o un nido de estrellas (trama).

**Sexta tanda: relieve extruido, esmalte, teselaciones y post-proceso** (cuatro shaders de Shane y su pase de imagen). Los originales venían sin su pestaña Common. Las funciones que faltaban se reconstruyeron:
- la rejilla hexagonal;
- la circunferencia por tres puntos;
- la rejilla triangular;
- el BRDF;
- el lápiz;
- las texturas, que pasan a ser procedurales.

Plantillas: Filigrana de oro en relieve, Pentágonos de El Cairo, Bloques a lápiz, Esfera de esmalte y giroide.

- **Trazado «Relieve extruido»**: un dibujo 2D levantado sobre un suelo de color, visto por una cámara que se desliza.
  - El dibujo (modo `relGrabado`) puede ser:
    - la filigrana hexagonal: anillo con remaches, arcos por los puntos medios con curvatura ajustable, líneas dobles, remaches;
    - los pentágonos de El Cairo, partidos en triángulos.
  - Se ajustan las alturas y la cámara: velocidad, rumbo, altura, retroceso, campo de visión y lente.
  - Material: oro → cromo, paleta, rugosidad, sombra, reflejo y luz de rebote.
- **Trazado «Esmalte»**: una esfera de red (esmalte y platino) ante un muro giroide enmarcado.
  - Se ajustan la frecuencia, el grosor y el umbral de la red, la capa interior, los giros, la escala del giroide, el marco y el balanceo.
  - Color: esquema de esmalte, platino → oro, paleta, dispersión interna y escala de la textura.
  - «La geometría del programa sustituye a la esfera» pone la red sobre cualquier programa.
- **Patrón «Pentágonos de El Cairo»**:
  - geometría de la teselación: escala, sesgo de los vértices, separación de los pivotes;
  - ruedas que giran: proporción, radio y periodo;
  - acabado: relieve con mapa de normales, rayas aleatorias y color.
- **Patrón «Bloques en rejilla triangular»**:
  - forma: escala, giro de los rayos, bloque pequeño y grande con su latido;
  - aspecto: cinco esquemas de color, trazo de lápiz, aristas interiores y oclusión falsa.
- **Post-proceso** (`core/post.ts`, sección «Post-proceso» del acabado):
  - La pieza se dibuja en una textura (media precisión si la GPU lo admite) y un segundo pase hace la profundidad de campo y el resplandor.
  - Profundidad de campo: 25 muestras según la distancia al foco. Las escenas trazadas escriben su distancia en `sx_D`. También desenfoca arriba y abajo.
  - Resplandor: 8 muestras de niveles mip cada vez más borrosos, con un hombro suave para que no se queme.
  - Funciona en el editor, en la página (`ShadexPage`) y en el HTML incrustado.
  - En la exportación a Shadertoy, el pase va comentado al final: escena en Buffer A, el pase en Image.
  - En calidad baja se quita la profundidad de campo.
- **Las bibliotecas de módulos se emiten solo si alguna capa las usa.** Así el shader de una escena no crece con cada tanda.
- **Varita:**
  - familias «relieve» (a veces con post-proceso) y «esmalte»;
  - la pantalla sortea también pentágonos y bloques.

**Séptima tanda: disco hiperbólico, túnel poligonal y túnel de lava** (otros tres de Shane, con su Common y su pase de profundidad de campo). Esta vez llegó la pestaña Common real. Su BRDF (GGX con la remapeada de Disney) sustituye al reconstruido, también en la filigrana y el esmalte. Plantillas: Disco hiperbólico, Túnel poligonal, Túnel de lava en espiral.

- **Patrón «Disco hiperbólico (Cayley)»**: filas de baldosas redondeadas en el disco de Cayley, con filas logarítmicas que se estrechan hacia el borde y se deslizan cada una a su velocidad. Se ajustan:
  - ancho y alto de la baldosa, redondeo, agujero;
  - espejo en el eje vertical, modelo del semiplano, zoom periódico (el original dividía por log(1) = 0: aquí 0 es «sin zoom»), velocidad de las filas;
  - junta, escala del disco, cuatro esquemas de color (solo dentro o en todo el plano), viñeta rectangular.
- **Trazado «Túnel poligonal»**: segmentos poligonales que giran a lo largo del túnel, con paneles de luz hundidos que brillan, marcos y tubos, y una lente casi esférica. Se ajustan:
  - geometría: lados, radio, largo y giro por segmento;
  - paneles: celda, tamaño, subdivisión, luces apagadas;
  - tubos: número, grosor, distancia; y el marco;
  - camino y mirada: curvas, velocidad, campo de visión, inclinación y giro;
  - brillo, paleta y pasos del rayo.
- **Trazado «Túnel de lava»**: un túnel de roca que sigue un camino curvo, con un cable en espiral de luces y una capa interior que brilla.
  - Superficie: celular, giroide, dos giroides o giroide inverso.
  - Sección: redonda, cuadrada, octogonal, hexagonal o rombo.
  - Se ajustan el radio, los cráteres grandes y pequeños, las vueltas y el radio de la espiral, la separación de las luces y el grosor del cable.
  - También la caída de los dos brillos, el ritmo del pulso, las curvas, la velocidad, el campo de visión, la paleta y los pasos del rayo.
- **Brillo (glow) dentro del recorrido del rayo**: lo suma solo el recorrido principal, como en el original. El túnel poligonal limita cada paso a la distancia hasta el segmento siguiente.
- **Calidad**: los pasos del rayo bajan en media y baja.
- **Varita**: familias «túnel poligonal» (a veces con profundidad de campo o resplandor) y «lava»; la pantalla sortea también el disco.

**Canales laterales** (`engine/aux.ts`): un operador marca la distancia que devuelve con datos extra (trampa de
órbita, coordenadas de curva). Quien compila los encuentra bajo cualquier envoltura: escalas, uniones,
complementos.

**Plantillas.** Hay cuatro en la galería. Cada una recrea un tipo de shader de Shadertoy usando solo estas
herramientas:
- Túnel de azulejos.
- Espiral fractal.
- Musgo fractal.
- Parábola de vidrio.

**Varita.** El arquetipo **Escena programable** sale aproximadamente un 30 % de las veces con «cualquier estilo».
Combina cinco familias, cada una con todos sus números sorteados:
- túneles en vuelo;
- nebulosas de espacio plegado;
- jardines fractales, comprobados en la CPU para que no salgan vacíos;
- objetos en órbita;
- láminas sobre suelo.

Si una escena se pasa del presupuesto, se le recortan los pasos.

**Editor.** En el inspector de la capa:
- plantilla, **Escena nueva** y **Variar**;
- **Editar programa** como texto;
- **Abrir en el laboratorio**: la geometría se abre como grafo de nodos; se edita allí y el botón **Usar en «capa»**
  de un nodo la devuelve a la capa (`graphToProgram`).

**Coste.** El modelo está ajustado con tiempos medidos. Los trazados translúcido y denso recorren todos sus pasos;
el sólido para antes. Las calidades media y baja reducen pasos y sombras.

**Pruebas.**
- `test/escena.mjs`: 80 combinaciones de módulos al azar más las plantillas compilan y dibujan.
- `test/ui20.mjs`: recorrido del editor y del laboratorio.
- Paridad CPU/GPU de cada operador y de sus canales en `test/engine_gpu.ts`.

## Catálogo ampliado: formas procedurales

La varita ya no elige solo entre recetas fijas: la mayoría de las veces **escribe un programa nuevo**. Una
**Forma procedural** (`shape.type = 'forma'`) es un árbol de operadores del motor guardado como JSON en
`shape.program` (`{ op, p, k }`: operador, parámetros e hijos en el orden de sus entradas). El compilador lo
convierte en una función GLSL propia por programa, así que cada forma es un shader distinto, no otro valor del
mismo.

**Operadores nuevos** (`engine/ops/shapes.ts`, 112 operadores en total):
- Primitivas: cápsula, cono truncado, prisma hexagonal, eslabón, cruz 3D y superelipsoide (de estrella a cubo).
- Dominio: doblar (arco), repetición polar (coronas, pétalos), girar en el tiempo, ondular (ondas viajeras) y flotar.
- Combinar y deformar: pulso entre formas (A → B → A en bucle) y capas de cebolla.

**Gramática** (`engine/program.ts`, `randomProgram`). Profundidad de 2 a 5 niveles, con:
- Hojas: primitivas, giroides, Menger, células de Worley, y las 11 geometrías del Viaje fractal recortadas por
  un sólido.
- Transformaciones: torsión, arco, corona, retícula, simetrías, pliegue kaliset, rotación, giro animado,
  estiramiento, ondulación, flotación, erosión por ruido Perlin, Simplex o Worley (animado o no), ondas, cáscaras y
  cebollas abiertas por un corte.
- Combinaciones: uniones suaves, tallas (resta de otra forma, de agujeros en corona, de una retícula de esferas o de
  láminas), intersecciones, híbridos y latidos.

Cada candidato se mide en la CPU antes de aceptarlo (`measureProgram`). La medida da:
- el radio que lo contiene;
- la cota de Lipschitz, con la que el trazador divide su paso para no atravesar la superficie;
- el centro de masa, para recentrar el programa;
- la ocupación;
- el tamaño del GLSL;
- una firma de ocupación de 64 bits.

Se rechazan los vacíos, los macizos, los diminutos y los demasiado caros (más de 14 000 caracteres de GLSL).

**Tres lecturas del mismo programa** (`formaGLSL`):
- **Sólido 3D**: trazado por esferas con normales reales.
- **Corte 2D**: un plano que deriva lentamente por dentro, con relieve en el borde.
- **Halo**: la luz acumulada por el rayo al atravesarlo.

Además, «Color por» puede ser luz, distancia al centro, bandas o profundidad.

**Escena de forma** (`formScene`). Combina:
- material holofoil, seda, vidrio, glow, sólido o Luz espacial (solo en corte), con sus ajustes sorteados dentro de
  los rangos seguros;
- cámara, encuadre y paleta;
- a veces un aura del mismo programa en modo halo;
- a veces un fondo prestado de Cosmos, Tejido, Seda o Viaje;
- una animación lenta de cámara o del corte.

Crisol también puede usar formas como objeto. Lo decide un flujo aleatorio propio, así que las plantillas de
Crisol siguen siendo idénticas.

**Varita.** «Cualquier estilo» sale como forma procedural un 55 % de las veces, como Crisol un 20 %, y como uno
de los demás arquetipos el resto. Ese reparto se mueve con el gusto aprendido.

Antes de mostrar una escena, «Generar» la compara con las 24 últimas. Compara sus rasgos (Jaccard) y, si son
formas, sus firmas de ocupación. Si se parece demasiado, prueba con otra semilla (hasta seis).

**Medido** con `test/diversity.ts`, sobre 300 tiradas. Una tirada se cuenta como «casi repetición» si se parece a
alguna de las 10 anteriores.

| | esqueletos distintos | dos tiradas con el mismo esqueleto | casi repeticiones |
|---|---|---|---|
| Antes | 119 | 2,3 % | 5,3 % |
| Ahora | 244 | 0,64 % | 0,3 % |
| Solo formas | 300 | 0,33 % (el mínimo posible con 300 tiradas: ninguna coincide) | 0 % |

El esqueleto es el tipo, el material, la lectura y los operadores de cada capa, sin contar ningún número.

**Editor.** En el inspector de una forma:
- Se ve de qué está hecho el programa.
- **Forma nueva** escribe otro.
- **Variar** da un pariente: mismos operadores con otros valores y, a veces, una rama nueva.
- **Abrir en el laboratorio** lo convierte en un grafo de nodos (`programToGraph`), que se exporta como malla `.glb`.

`mutate` también varía los programas.

**Coste.** La característica `forma` del modelo de coste es pasos × tamaño del programa, con peso provisional 0,25
hasta recalibrarlo con mediciones. En calidad media y baja bajan los pasos y el glow.

El runtime de página crece unos 38 KB, porque incluye los operadores de campo para compilar programas.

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
