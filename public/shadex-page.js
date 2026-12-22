"use strict";(()=>{var EASES=["linear","smooth","apple","spring","bounce","outQuart","outExpo"],INFL_CURVES=["lineal","suave","umbral","pulso","invertida","ondas","escalones"];var defaultDeform=()=>({twist:0,twistRadius:.5,bend:0,wave:0,waveFreq:6,waveSpeed:1,pinch:0,polar:0,polarScale:1,lens:0}),defaultMask=()=>({source:null,invert:!1,feather:0}),defaultMorph=()=>({to:null,params:{},amount:0}),defaultFusion=()=>({copies:!1,with:null,op:"union",smooth:.08}),defaultChroma=()=>({amount:0,spectral:0}),defaultColor=()=>({mode:"ramp",freq:1,spread:.33}),defaultRepeat=()=>({mode:"none",count:6,radius:.25,spacing:.3,spacingY:.3,limit:0}),defaultStack=()=>({count:1,dx:.02,dy:-.015,scale:1.04,rotate:0,fade:.7,hue:.25,irid:0,iridScale:6,iridSpeed:.3});function migrate(s){s.lights??=[];for(let l of s.lights)l.role??="both";s.field=Object.assign({warp:0,detail:0,speed:1},s.field),s.groups??=[],s.anims??={};for(let l of s.layers){if(l.deform={...defaultDeform(),...l.deform},l.mask={...defaultMask(),...l.mask},l.morph={...defaultMorph(),...l.morph},l.fusion={...defaultFusion(),...l.fusion},l.repeat={...defaultRepeat(),...l.repeat},l.stack={...defaultStack(),...l.stack},l.chroma={...defaultChroma(),...l.chroma},l.shape.type==="accum"&&l.shape.params.kind!==void 0){let k=Math.round(l.shape.params.kind),sp=l.shape.params;delete sp.kind,k===0?Object.assign(sp,{reading:0,geoA:0,shafts:0,bubbles:0}):k===1?Object.assign(sp,{reading:1,geoA:1,shafts:0,bubbles:0}):k===2?Object.assign(sp,{reading:2,geoA:0,tighten:0,shafts:0,bubbles:0}):Object.assign(sp,{reading:3,geoA:9,twist:0,glitch:0,shafts:sp.shafts??1,bubbles:sp.bubbles??1})}l.color={...defaultColor(),...l.color},l.group===void 0&&(l.group=null),l.group&&!s.groups.some(g=>g.id===l.group)&&(l.group=null)}s.finish.linear??=1,s.finish.tonemapMode??=0;for(let a of Object.values(s.anims))a.ease??="linear",a.hold??=0;return s}var clone=v=>JSON.parse(JSON.stringify(v)),counter=0,newId=()=>`L${Date.now().toString(36).slice(-4)}${(counter++).toString(36)}`;var p=(key,label,min,max,def,step=.01,extra={})=>({key,label,min,max,step,default:def,...extra}),SHAPES={circle:{label:"C\xEDrculo",hint:"Disco plano 2D: la luz le da volumen",instanced:!1,params:[p("radius","Radio",.03,.9,.32,.005,{safe:[.2,.42]})]},box:{label:"Rect\xE1ngulo",hint:"Rect\xE1ngulo con esquinas redondeadas: tarjetas, botones, paneles",instanced:!1,params:[p("width","Ancho",.02,1.6,.5,.005,{safe:[.3,.7]}),p("height","Alto",.02,1,.32,.005,{safe:[.2,.45]}),p("corner","Esquinas",0,.5,.08,.005,{safe:[.03,.15]})]},polygon:{label:"Pol\xEDgono",hint:"Tri\xE1ngulo, rombo, hex\xE1gono\u2026 con esquinas suaves",instanced:!1,params:[p("sides","Lados",3,12,4,1,{int:!0,safe:[3,8]}),p("radius","Tama\xF1o",.03,.9,.34,.005,{safe:[.22,.42]}),p("roundness","Redondeo",0,.3,.04,.005,{safe:[0,.1]})]},superformula:{label:"Superf\xF3rmula",hint:"Una f\xF3rmula, infinitas siluetas: estrellas, flores, gotas, conchas",instanced:!1,params:[p("size","Tama\xF1o",.05,.8,.3,.005,{safe:[.2,.36]}),p("m","Simetr\xEDa",1,16,5,1,{int:!0,safe:[3,8]}),p("n1","Redondez",.1,12,2,.05,{safe:[.6,4]}),p("n2","P\xE9talo",.1,12,4,.05,{safe:[1,6]}),p("n3","Contrap\xE9talo",.1,12,4,.05,{safe:[1,6]})]},ribbon:{label:"Cinta",hint:"Bandas onduladas que se tuercen: seda, luz, aurora",instanced:!0,params:[p("count","Cantidad",1,8,3,1,{int:!0,safe:[1,5]}),p("width","Grosor",.005,.5,.08,.005,{safe:[.02,.22]}),p("frequency","Ondulaci\xF3n",.1,6,1.6,.05,{safe:[.6,3]}),p("amplitude","Altura de onda",0,.8,.18,.01,{safe:[.05,.35]}),p("spread","Separaci\xF3n",0,.5,.07,.005,{safe:[.01,.15]}),p("twist","Torsi\xF3n",0,1,.6,.01),p("speed","Velocidad",0,2,.25,.01,{safe:[.05,.5]}),p("seed","Variante",0,100,1,1,{int:!0}),p("extent","Extensi\xF3n",.05,3,3,.01,{safe:[3,3]}),p("taper","Afinado en las puntas",0,1,0,.01,{safe:[0,0]})]},arc:{label:"Arco",hint:"Anillos y estelas de luz alrededor de un centro",instanced:!0,params:[p("count","Cantidad",1,8,3,1,{int:!0,safe:[1,5]}),p("radius","Radio",.05,1.5,.45,.01,{safe:[.25,.8]}),p("thickness","Grosor",.001,.2,.012,.001,{safe:[.004,.04]}),p("spacing","Separaci\xF3n",0,.4,.06,.005,{safe:[.02,.15]}),p("length","Longitud",.05,1,.55,.01,{safe:[.25,.9]}),p("speed","Giro",-2,2,.08,.01,{safe:[-.3,.3]}),p("seed","Variante",0,100,3,1,{int:!0})]},orb:{label:"Esfera",hint:"Esferas con volumen: vidrio, perlas, burbujas",instanced:!0,params:[p("count","Cantidad",1,6,3,1,{int:!0,safe:[1,4]}),p("radius","Tama\xF1o",.03,.8,.24,.01,{safe:[.12,.35]}),p("spacing","Separaci\xF3n",0,.8,.3,.01,{safe:[.15,.4]}),p("falloff","Reducci\xF3n",.4,1.3,.82,.01,{safe:[.6,1]}),p("float","Flotaci\xF3n",0,.15,.02,.005,{safe:[0,.05]}),p("speed","Velocidad",0,2,.4,.01,{safe:[.1,.8]})]},blob:{label:"Gota",hint:"Forma org\xE1nica que respira",instanced:!1,params:[p("radius","Tama\xF1o",.05,.9,.3,.01,{safe:[.15,.45]}),p("wobble","Deformaci\xF3n",0,.6,.18,.01,{safe:[.05,.3]}),p("lobes","L\xF3bulos",1,8,3,1,{int:!0,safe:[2,5]}),p("speed","Velocidad",0,2,.35,.01,{safe:[.1,.7]})]},hopf:{label:"Fibraci\xF3n de Hopf",hint:"C\xEDrculos entrelazados de la 3-esfera, proyectados: toros de anillos que giran",instanced:!0,maxInstances:64,params:[p("count","Fibras",1,64,32,1,{int:!0,safe:[18,40]}),p("rings","Anillos de latitud",1,4,2,1,{int:!0,safe:[1,3]}),p("latitude","Latitud",.2,2.6,.95,.01,{safe:[.75,1.25]}),p("spread","Separaci\xF3n de latitudes",0,1.2,.35,.01,{safe:[.2,.45]}),p("size","Tama\xF1o",.03,.6,.13,.005,{safe:[.1,.16]}),p("thickness","Grosor",5e-4,.03,.003,5e-4,{safe:[.002,.0045]}),p("tilt","Inclinaci\xF3n",-1.6,1.6,.6,.01,{safe:[.3,1]}),p("spin","Giro",-2,2,.15,.01,{safe:[-.3,.3]}),p("flow","Flujo de fibras",-2,2,.1,.01,{safe:[-.2,.2]}),p("depth","Profundidad (atenuaci\xF3n)",0,1,.65,.01,{safe:[.4,.8]})]},knot:{label:"Nudo / curva 3D",hint:"Nudos t\xF3ricos y Lissajous en 3D con cruces por delante y por detr\xE1s",instanced:!1,params:[p("family","Familia",0,1,0,1,{int:!0,options:["Nudo t\xF3rico (p, q)","Lissajous 3D"]}),p("p","p",1,9,3,1,{int:!0,safe:[2,5]}),p("q","q",1,9,2,1,{int:!0,safe:[2,5]}),p("c","c (Lissajous)",1,9,3,1,{int:!0,safe:[1,5]}),p("size","Tama\xF1o",.05,.8,.26,.005,{safe:[.2,.32]}),p("tube","Proporci\xF3n del tubo",.1,.8,.42,.01,{safe:[.3,.55]}),p("thickness","Grosor",.001,.06,.012,5e-4,{safe:[.006,.02]}),p("tilt","Inclinaci\xF3n",-1.6,1.6,.5,.01,{safe:[.2,.9]}),p("spin","Giro",-2,2,.2,.01,{safe:[-.35,.35]}),p("phase","Fase (Lissajous)",0,6.283,.8,.01,{angle:!0}),p("segments","Calidad",24,200,110,2,{int:!0,safe:[90,130]}),p("fillets","Filetes (hebras secundarias)",0,1.5,0,.01,{safe:[0,0]}),p("turns","Vueltas de los filetes",0,12,4,.5,{safe:[2,6]}),p("colorBy","Color seg\xFAn",0,2,0,1,{int:!0,options:["Recorrido","Altura","Profundidad"]})]},particles:{label:"Part\xEDculas",hint:"Polvo de estrellas y destellos",instanced:!1,params:[p("density","Densidad",4,120,40,1,{int:!0,safe:[20,70]}),p("size","Tama\xF1o",.1,4,1,.05,{safe:[.5,1.5]}),p("amount","Cantidad",0,1,.35,.01,{safe:[.15,.5]}),p("twinkle","Destello",0,1,.6,.01),p("speed","Deriva",0,1,.05,.01,{safe:[0,.15]}),p("seed","Variante",0,100,5,1,{int:!0}),p("spikes","Destellos de difracci\xF3n",0,2,0,.01,{safe:[0,0]})]},volume:{label:"Volumen 3D",hint:"Objeto 3D trazado por rayos: caja, dado, toro, octaedro, celos\xEDa, giroide o t\xFAnel de cajas. Los materiales leen sus normales reales",instanced:!1,params:[p("kind","Objeto",0,6,0,1,{int:!0,options:["Caja redondeada","Dado","Toro","Octaedro","Celos\xEDa","Giroide","T\xFAnel de cajas"],group:"Objeto"}),p("size","Tama\xF1o",.05,.6,.24,.005,{safe:[.18,.3],group:"Objeto"}),p("round","Redondeo / tubo / giro por marco",0,1,.25,.01,{safe:[.15,.45],group:"Objeto"}),p("thick","Grosor (celos\xEDa, giroide, t\xFAnel)",.01,.4,.1,.005,{safe:[.06,.16],group:"Objeto"}),p("cells","Celdas",1,8,3,1,{int:!0,safe:[2,4],group:"Objeto"}),p("yaw","Giro horizontal",0,6.283,.6,.01,{angle:!0,group:"C\xE1mara"}),p("pitch","Inclinaci\xF3n",-1.5,1.5,.45,.01,{safe:[.25,.6],group:"C\xE1mara"}),p("spin","Giro continuo",-2,2,.25,.01,{safe:[.1,.4],group:"C\xE1mara"}),p("tumble","Volteo",0,1,.15,.01,{safe:[0,.3],group:"C\xE1mara"}),p("fov","Perspectiva (focal)",.6,5,2,.01,{safe:[1.6,2.6],group:"C\xE1mara"}),p("speed","Avance (t\xFAnel)",0,3,.6,.01,{safe:[.3,1],group:"C\xE1mara"}),p("glow","Glow volum\xE9trico",0,3,0,.01,{safe:[0,.6],group:"Trazado"}),p("steps","Calidad (pasos)",24,120,64,1,{int:!0,safe:[56,72],group:"Trazado"})]},accum:{label:"Viaje fractal",hint:"Paradigma de luz acumulada: elige c\xE1mara, c\xF3mo se dobla el espacio, qu\xE9 geometr\xEDa se atraviesa y c\xF3mo la lee el rayo. \xDAsalo con el material Emisi\xF3n",instanced:!1,params:[p("repeat","Disposici\xF3n",0,1,0,1,{int:!0,options:["Repetida (viaje infinito)","Objeto \xFAnico (en \xF3rbita)"],group:"Viaje"}),p("path","Recorrido de c\xE1mara",0,3,0,1,{int:!0,options:["Recta","Pasillo serpenteante","Recorrido por puntos (spline)","Sobrevuelo (mirando abajo)"],group:"Viaje"}),p("steps","Pasos (calidad y coste)",16,120,60,1,{int:!0,safe:[48,70],group:"Viaje"}),p("speed","Velocidad de viaje",0,3,1,.01,{safe:[.5,1.2],group:"Viaje"}),p("scale","Escala de celda",.2,3,1,.01,{safe:[.8,1.3],group:"Viaje"}),p("camX","C\xE1mara horizontal",-.8,.8,0,.01,{safe:[-.4,.4],group:"Viaje"}),p("camY","C\xE1mara vertical",-.8,.8,0,.01,{safe:[-.3,.3],group:"Viaje"}),p("fisheye","Ojo de pez",0,1,0,.01,{safe:[0,1],group:"Viaje"}),p("spin","Giro de c\xE1mara / del objeto",-2,2,0,.005,{safe:[.1,.4],group:"Viaje"}),p("blur","Desenfoque del rayo",0,1,0,.01,{safe:[0,.4],group:"Viaje"}),p("twist","Torsi\xF3n con la profundidad",-3,3,1,.01,{safe:[.7,1.3],group:"Espacio"}),p("glitch","Matriz rota (el \u201Caccidente\u201D)",0,1,1,.01,{safe:[.7,1],group:"Espacio"}),p("wave","Oleaje del espacio",0,2,0,.01,{safe:[0,.6],group:"Espacio"}),p("facet","Rugosidad facetada",0,1,0,.01,{safe:[0,.5],group:"Espacio"}),p("fold","Plegado fractal (kaliset)",0,5,0,1,{int:!0,safe:[0,2],group:"Espacio"}),p("form","Forma del plegado",.3,.8,.53,.005,{safe:[.5,.56],group:"Espacio"}),p("geoA","Geometr\xEDa",0,13,0,1,{int:!0,options:["Tubos y planos (Happy Accident)","Celos\xEDa doble (Shane)","Giroide","Cajas","Toros","Octaedros","Dados","Marcos","Prismas de superf\xF3rmula","Oleaje","Menger multicapa (madera, metal, oro)","Pasillo facetado","Cajas con desorden","Bloques subdivididos"],group:"Geometr\xEDa"}),p("geoB","Segunda geometr\xEDa",0,14,0,1,{int:!0,options:["Ninguna","Tubos y planos (Happy Accident)","Celos\xEDa doble (Shane)","Giroide","Cajas","Toros","Octaedros","Dados","Marcos","Prismas de superf\xF3rmula","Oleaje","Menger multicapa (madera, metal, oro)","Pasillo facetado","Cajas con desorden","Bloques subdivididos"],group:"Geometr\xEDa"}),p("morph","Transformaci\xF3n A \u2192 B",0,1,.5,.01,{safe:[.3,.7],group:"Geometr\xEDa"}),p("union","Fusi\xF3n A + B",0,1,0,.01,{safe:[0,.6],group:"Geometr\xEDa"}),p("size","Tama\xF1o del objeto",.05,.45,.24,.005,{safe:[.18,.3],group:"Geometr\xEDa"}),p("radius","Grosor (tubos, barras, l\xE1minas)",.02,.45,.175,.005,{safe:[.12,.24],group:"Geometr\xEDa"}),p("planes","Planos entre tubos",0,1,1,.01,{safe:[.6,1],group:"Geometr\xEDa"}),p("disorder","Desorden / huecos",0,1,.5,.01,{safe:[.3,.7],group:"Geometr\xEDa"}),p("sfM","Puntas de la superf\xF3rmula",0,12,5,.5,{safe:[3,7],group:"Geometr\xEDa"}),p("sfN","Curvatura de la superf\xF3rmula",.2,8,1.5,.05,{safe:[.8,3],group:"Geometr\xEDa"}),p("reading","Lectura del rayo",0,3,0,1,{int:!0,options:["Espejo acumulado (Happy Accident)","Membranas de luz (Shane)","Nido de estrellas (kaliset)","Superficie s\xF3lida"],group:"Lectura"}),p("normals","Normales del espejo",0,1,0,1,{int:!0,options:["R\xE1pidas","Precisas (m\xE1s coste)"],group:"Lectura"}),p("mirrorGain","Exposici\xF3n del espejo (\xD72\u207F)",-4,8,0,.1,{safe:[0,0],group:"Lectura"}),p("memMode","Membranas",0,1,0,1,{int:!0,options:["Con luz puntual (Lattice)","Acumulaci\xF3n suave (Cube Field)"],group:"Lectura"}),p("thick","Grosor de membrana",.003,.06,.0125,5e-4,{safe:[.01,.018],group:"Lectura"}),p("iter","Iteraciones de estrellas",4,16,13,1,{int:!0,safe:[11,14],group:"Lectura"}),p("fade","Desvanecido de estrellas",.5,.9,.73,.005,{safe:[.7,.76],group:"Lectura"}),p("tighten","Estrellas ce\xF1idas a la geometr\xEDa",0,1,0,.01,{safe:[0,.6],group:"Lectura"}),p("light","Luz de la superficie",0,1,0,1,{int:!0,options:["Puntual junto a la c\xE1mara","Sol con cielo"],group:"Superficie"}),p("ao","Oclusi\xF3n ambiental",0,1,.6,.01,{safe:[.4,.9],group:"Superficie"}),p("shadow","Sombras suaves",0,1,0,.01,{safe:[0,.8],group:"Superficie"}),p("sss","Translucidez (subsuperficie)",0,1,0,.01,{safe:[0,.8],group:"Superficie"}),p("reflect","Reflejo (un rebote)",0,1,0,.01,{safe:[0,.6],group:"Superficie"}),p("edges","L\xEDneas de curvatura",0,1,0,.01,{safe:[0,.8],group:"Superficie"}),p("shafts","Rayos de luz",0,2,0,.01,{safe:[0,1],group:"Extras"}),p("bubbles","Burbujas",0,1,0,.01,{safe:[0,.8],group:"Extras"})]},weave:{label:"Tejido 2D",hint:"Paradigma 2D: un motivo (anillos, Voronoi con telara\xF1a, hebras de flujo, subdivisi\xF3n) en un espacio que se itera, se arrastra y se desplaza. Con relieve y contornos funciona con cualquier material",instanced:!1,params:[p("motif","Motivo",0,3,0,1,{int:!0,options:["Anillos espectrales","Celdas Voronoi con telara\xF1a","Hebras de flujo","Subdivisi\xF3n aleatoria"],group:"Motivo"}),p("scale","Escala",1,40,8,.1,{safe:[5,12],group:"Motivo"}),p("width","Grosor de l\xEDnea",.005,.3,.06,.001,{safe:[.03,.1],group:"Motivo"}),p("web","Telara\xF1a (Voronoi)",0,.3,.07,.005,{safe:[.05,.1],group:"Motivo"}),p("strands","Largo de hebras",2,8,5,1,{int:!0,safe:[4,6],group:"Motivo"}),p("margin","Margen de subdivisi\xF3n",.1,.45,.35,.005,{safe:[.25,.4],group:"Motivo"}),p("anim","Animaci\xF3n del motivo",0,2,1,.01,{safe:[.5,1.2],group:"Motivo"}),p("seed","Variante",0,100,3,1,{int:!0,group:"Motivo"}),p("iterate","Iteraciones del espacio",1,4,1,1,{int:!0,safe:[1,3],group:"Espacio"}),p("drift","Deriva entre iteraciones",0,1,.25,.01,{safe:[.15,.35],group:"Espacio"}),p("flow","Arrastre por flujo",0,1,0,.01,{safe:[0,.4],group:"Espacio"}),p("scroll","Desplazamiento",0,2,.3,.01,{safe:[.1,.6],group:"Espacio"}),p("coverage","Cobertura",0,1,0,1,{int:!0,options:["Campo completo","Solo l\xEDneas y figuras"],group:"Relieve"}),p("relief","Relieve",0,4,1,.01,{safe:[.5,1.5],group:"Relieve"}),p("ink","Contornos de tinta",0,1,0,.01,{safe:[0,.6],group:"Relieve"})]},field:{label:"Campo procedural",hint:"Ruido fractal con distorsi\xF3n: nebulosas, humo, m\xE1rmol, horizontes. El umbral recorta una isol\xEDnea",instanced:!1,params:[p("scale","Escala",.3,12,2.5,.05,{safe:[1.5,4],group:"Ruido"}),p("octaves","Octavas (detalle)",1,8,5,1,{int:!0,safe:[4,6],group:"Ruido"}),p("gain","Rugosidad",.3,.75,.5,.01,{safe:[.45,.55],group:"Ruido"}),p("warp","Distorsi\xF3n",0,2,.6,.01,{safe:[.3,1],group:"Distorsi\xF3n"}),p("stages","Etapas de distorsi\xF3n",0,2,1,1,{int:!0,options:["Ninguna","Una","Dos (anidada)"],group:"Distorsi\xF3n"}),p("speed","Deriva",0,1,.05,.005,{safe:[.02,.12],group:"Distorsi\xF3n"}),p("level","Umbral (isol\xEDnea)",-1,1.5,-1,.01,{safe:[-1,-1],group:"Forma"}),p("contrast","Contraste",.2,4,1.2,.01,{safe:[.8,1.8],group:"Forma"}),p("relief","Relieve",0,4,1,.01,{safe:[.5,1.6],group:"Forma"}),p("bias","Gradiente direccional",-3,3,0,.01,{safe:[-.5,.5],group:"Forma"}),p("biasAngle","Direcci\xF3n del gradiente",0,6.283,1.571,.01,{angle:!0,group:"Forma"}),p("seed","Variante",0,100,7,1,{int:!0,group:"Forma"}),p("biasShape","Forma del gradiente",0,1,0,1,{int:!0,options:["Lineal (horizonte)","Radial (anillo)"],group:"Forma"})]}},flow=p("flow","Flujo de color",0,1,.08,.01,{safe:[0,.2]}),SHADES={lit:{label:"Luz espacial",hint:"La forma lee las luces de la escena: el borde se enciende donde llega la luz y su resplandor se esparce dentro y fuera como en una superficie real",params:[{...flow,group:"Superficie"},p("opacity","Opacidad del cuerpo",0,1,1,.01,{safe:[.7,1],group:"Superficie"}),p("surface","Reflectancia superficial",0,3,.9,.01,{safe:[.5,1.4],group:"Superficie"}),p("ambient","Luz ambiente",0,1,.2,.01,{safe:[.1,.35],group:"Superficie"}),p("lightTint","Color de las luces en la superficie",0,2,.35,.01,{safe:[.2,.8],group:"Superficie"}),p("bevel","Tama\xF1o del bisel",0,.3,.06,.002,{safe:[.02,.12],group:"Bisel y relieve"}),p("depth","Profundidad",0,4,1.2,.01,{safe:[.6,2],group:"Bisel y relieve"}),p("volume","Volumen esf\xE9rico",0,1,.3,.01,{safe:[0,.8],group:"Bisel y relieve"}),p("texture","Textura",0,2,0,.01,{safe:[0,.5],group:"Bisel y relieve"}),p("texScale","Escala de textura",1,80,18,.5,{safe:[8,40],group:"Bisel y relieve"}),p("specular","Brillo especular",0,3,.9,.01,{safe:[.4,1.4],group:"Bisel y relieve"}),p("gloss","Pulido",2,128,28,1,{safe:[12,60],group:"Bisel y relieve"}),p("edge","Reflectancia de borde",0,3,1,.01,{safe:[.6,1.6],group:"Borde"}),p("edgeWidth","Grosor de borde",.001,.1,.012,.001,{safe:[.005,.025],group:"Borde"}),p("rimVar","Grosor irregular",0,1,.4,.01,{safe:[.2,.8],group:"Borde"}),p("rimHot","N\xFAcleo blanco del borde",0,2,.6,.01,{safe:[.3,1],group:"Borde"}),p("bands","Ciclos en el borde",0,16,0,1,{int:!0,safe:[0,0],group:"Borde"}),p("glowSamples","Calidad del resplandor (0 = r\xE1pido)",0,96,40,8,{int:!0,safe:[32,48],group:"Resplandor espacial"}),p("glowInner","Resplandor interior",0,4,1,.01,{safe:[.6,1.6],group:"Resplandor espacial"}),p("inner","Alcance interior",.005,.6,.12,.005,{safe:[.08,.2],group:"Resplandor espacial"}),p("glowOuter","Resplandor exterior",0,4,1.2,.01,{safe:[.8,2],group:"Resplandor espacial"}),p("outer","Alcance exterior",.005,.8,.16,.005,{safe:[.1,.25],group:"Resplandor espacial"}),p("emission","Emisi\xF3n (modo r\xE1pido)",0,3,.85,.01,{safe:[.5,1.3],group:"Resplandor espacial"}),p("bounce","Rebote al fondo (modo r\xE1pido)",0,2,.5,.01,{safe:[.2,.9],group:"Resplandor espacial"}),p("shadow","Sombra proyectada",0,1,.35,.01,{safe:[.15,.6],group:"Sombra"}),p("shadowDist","Distancia de sombra",0,.3,.05,.002,{safe:[.02,.1],group:"Sombra"})]},glow:{label:"Luz",hint:"Emite luz: n\xFAcleo brillante y halo suave",params:[flow,p("intensity","Intensidad",0,4,1.2,.01,{safe:[.7,2]}),p("core","N\xFAcleo",0,3,1,.01,{safe:[.4,1.6]}),p("fill","Relleno",0,1,.3,.01,{safe:[.05,.5]}),p("halo","Halo",0,2,.5,.01,{safe:[.2,.9]}),p("edge","Borde",0,2,.6,.01,{safe:[.2,1.2]}),p("falloff","Ca\xEDda del halo",0,2,0,1,{int:!0,options:["Exponencial (suave)","1/x (larga, tipo ne\xF3n)","1/x\xB2 (f\xEDsica)"]})]},silk:{label:"Seda",hint:"Superficie satinada con sombra y brillo",params:[flow,p("light","Direcci\xF3n de luz",0,6.283,.9,.01,{angle:!0}),p("sheen","Brillo",0,3,1,.01,{safe:[.4,1.6]}),p("gloss","Pulido",2,96,18,1,{safe:[8,40]}),p("shadow","Sombra",0,1,.55,.01,{safe:[.3,.8]}),p("rim","Borde",0,2,.5,.01,{safe:[.2,1]}),p("opacity","Opacidad",0,1,1,.01,{safe:[.7,1]})]},glass:{label:"Vidrio",hint:"Refracta el fondo, refleja el entorno, brillo especular",params:[flow,p("transparency","Transparencia",0,1,.75,.01,{safe:[.5,.95]}),p("refraction","Refracci\xF3n",0,.4,.1,.005,{safe:[.04,.2]}),p("fresnel","Reflejo de borde",0,3,1.2,.01,{safe:[.7,1.8]}),p("highlight","Brillo especular",0,3,1,.01,{safe:[.5,1.5]}),p("iridescence","Iridiscencia",0,1,.15,.01,{safe:[0,.6]}),p("tint","Tinte",0,1,.3,.01,{safe:[.1,.6]}),p("dispersion","Dispersi\xF3n (arco\xEDris en el borde)",0,1,0,.01,{safe:[0,.5]})]},emit:{label:"Emisi\xF3n",hint:"Luz acumulada: pensado para Viaje fractal (reflejo de espejo, brillo especular, compresi\xF3n tanh). En otras formas emite su color",params:[flow,p("intensity","Exposici\xF3n",0,4,1,.01,{safe:[.8,1.4]}),p("base","Color de paleta",0,2,.2,.01,{safe:[.1,.4]}),p("mirror","Reflejo de espejo",0,1.5,.9,.01,{safe:[.6,1]}),p("spec","Brillo especular",0,3,1.2,.01,{safe:[.8,1.6]}),p("grade","Gradaci\xF3n",0,1,0,.01,{safe:[0,.7],group:"Gradaci\xF3n"}),p("gradeMode","Tipo de gradaci\xF3n",0,1,0,1,{int:!0,options:["Borde de fuego","Por direcci\xF3n (Lattice)"],group:"Gradaci\xF3n"}),p("gradeAngle","Direcci\xF3n",0,6.283,1.57,.01,{angle:!0,group:"Gradaci\xF3n"}),p("opacity","Opacidad",0,1,1,.01,{safe:[1,1]})]},holo:{label:"Holofoil",hint:"L\xE1mina hologr\xE1fica: pel\xEDcula fina que cambia con el \xE1ngulo, bandas de difracci\xF3n y purpurina",params:[flow,p("base","Color base",0,1,.35,.01,{safe:[.2,.5],group:"L\xE1mina"}),p("film","Pel\xEDcula (holo)",0,1,.75,.01,{safe:[.5,.9],group:"L\xE1mina"}),p("thickness","Grosor de pel\xEDcula",.2,4,1.4,.01,{safe:[.9,2],group:"L\xE1mina"}),p("bands","Bandas de difracci\xF3n",0,1,.4,.01,{safe:[.2,.6],group:"Difracci\xF3n"}),p("bandFreq","Densidad de bandas",1,40,9,.1,{safe:[5,14],group:"Difracci\xF3n"}),p("bandAngle","Direcci\xF3n de bandas",0,6.283,.8,.01,{angle:!0,group:"Difracci\xF3n"}),p("sparkle","Purpurina",0,1,.5,.01,{safe:[.25,.7],group:"Purpurina"}),p("sparkleSize","Tama\xF1o de purpurina",.002,.03,.006,5e-4,{safe:[.004,.01],group:"Purpurina"}),p("gloss","Brillo especular",0,2,1,.01,{safe:[.6,1.4],group:"Purpurina"}),p("opacity","Opacidad",0,1,1,.01,{safe:[1,1]})]},solid:{label:"S\xF3lido",hint:"Relleno plano con volumen sutil",params:[flow,p("shading","Volumen",0,1,.35,.01),p("sheen","Brillo",0,2,.3,.01,{safe:[0,.8]}),p("opacity","Opacidad",0,1,1,.01,{safe:[.6,1]})]}},defaults=defs=>Object.fromEntries(defs.map(d=>[d.key,d.default])),GLSL_COMMON=`
#define PI 3.14159265359
#define TAU 6.28318530718
struct Hit { float cov; float dc; float w; float v; float t; vec3 n; float m; float sd; vec2 g; };
// sd: signed distance to the outline (<0 inside) \xB7 g: unit direction away from the outline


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
  // polar: (angle, radius) \u2192 horizontal bands become rings. Mirrored about the layer's x axis so there is no seam.
  if(polar>0.){ float a=abs(atan(p.y,p.x)); vec2 q=vec2(a/PI*.9*max(pk,.01),length(p)-.3); p=mix(p,q,clamp(polar,0.,1.)); }
  if(tw!=0.){ float r=length(p); float k=max(0.,1.-r/max(twr,.01)); p=sx_rot(-tw*k*k)*p; }
  if(bend!=0.) p.y-=bend*p.x*p.x;
  if(wv!=0.) p.y+=wv*sin(p.x*wf+t*ws);
  if(pinch!=0.){ float r=length(p); p*=pow(max(r,1e-4)/.4,clamp(pinch,-.9,.9)); }
  return p;
}
// Easing (0 linear \xB7 1 smooth \xB7 2 apple: quint in-out \xB7 3 spring: overshoot \xB7 4 bounce \xB7 5 out-quart \xB7 6 out-expo)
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
// Ping-pong 0\u21921\u21920 (period 2) with easing on each stretch and a rest at both ends.
// loop: 0\u21921 then restart (period 1), resting at the end \u2014 pulses, rings that expand and vanish
float sx_anim(float ph,float hold,float m,float lp){
  if(lp>.5){ float x=clamp(fract(ph)/max(1.-hold,1e-3),0.,1.); return sx_ease(x,m); }
  float c=fract(ph*.5)*2.;
  bool up=c<1.;
  float x=up?c:c-1.;
  x=clamp((x-hold*.5)/max(1.-hold,1e-3),0.,1.);
  float e=sx_ease(x,m);
  return up?e:1.-e;
}
// Smooth union of two outlines (liquid merge). k=0 \u2192 plain union.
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
// Boolean ops between outlines. op: 0 union \xB7 1 subtract (a minus b) \xB7 2 intersect. k = smoothness.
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
// mode: 0 none \xB7 1 polar \xB7 2 grid \xB7 3 hex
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
// palette mode, set by each layer before it shades: 0 ramp a\u2192b\u2192c \xB7 1 cosine (IQ) built from the 3 colours
float sx_PM=0., sx_PF=1., sx_PS=.33;
// influences: what the previous layer left (premultiplied colour, last normal and palette coordinate), the scene
// composited so far, and this layer's palette offset / per-parameter modulation
vec4 sx_IN=vec4(0.); vec3 sx_INN=vec3(0.,0.,1.); float sx_INT=0.; vec3 sx_COL=vec3(0.);
vec3 sx_HN=vec3(0.,0.,1.); float sx_HT=0.; float sx_TOFF=0., sx_IV0=0., sx_IV1=0.;
// response curves for influences: 0 linear \xB7 1 smooth \xB7 2 threshold \xB7 3 pulse \xB7 4 inverted \xB7 5 waves \xB7 6 steps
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
`,flat2D=cov=>`
  Hit h;
  h.sd=sd; h.g=g; h.cov=${cov};
  h.dc=abs(sd); h.w=.004; h.v=clamp(-sd/.1,0.,1.);
  h.n=vec3(0.,0.,1.); h.m=1.;`,GLSL_SHAPES={circle:`
Hit shapeCircle(vec2 p,float i,float t,float px,float radius){
  float l=length(p);
  float sd=l-radius; vec2 g=p/max(l,1e-5);${flat2D("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/radius;
  return h;
}`,box:`
float sx_sdBox(vec2 p,vec2 b,float r){ r=min(r,min(b.x,b.y)); vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
Hit shapeBox(vec2 p,float i,float t,float px,float wd,float ht,float corner){
  vec2 b=vec2(wd,ht)*.5;
  float sd=sx_sdBox(p,b,corner);
  float e=.0015;
  vec2 g=normalize(vec2(sx_sdBox(p+vec2(e,0.),b,corner)-sx_sdBox(p-vec2(e,0.),b,corner),
                        sx_sdBox(p+vec2(0.,e),b,corner)-sx_sdBox(p-vec2(0.,e),b,corner))+1e-6);${flat2D("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/max(b.y,1e-3);
  return h;
}`,polygon:`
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
                        sx_sdPoly(p+vec2(0.,e),radius,n,roundness)-sx_sdPoly(p-vec2(0.,e),radius,n,roundness))+1e-6);${flat2D("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/radius;
  return h;
}`,superformula:`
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
  vec2 g=normalize(gr+1e-6);${flat2D("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/max(size,1e-3);
  return h;
}`,ribbon:`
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
}`,arc:`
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
}`,orb:`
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
}`,blob:`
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
}`,hopf:`
// Hopf fibration: fibre i = circle in S3 over a base point of S2 \u2192 stereographic projection to R3 (still a circle)
// \u2192 3D rotation \u2192 orthographic view: an ellipse. Drawn as a tube; brightness falls off with depth.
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
}`,knot:`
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
}`,volume:`
// ---- Volume 3D: sphere tracing of a small SDF library, normals in view space (z toward the viewer)
mat3 sx_rX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
mat3 sx_rY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
float sx_rbox(vec3 q,vec3 b,float r){ vec3 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-r; }
float sx_pips(vec2 uv,float a,float s,float pr,float mode){
  // pip layouts on one face: 0 \u2192 1, 1 \u2192 4, 2 \u2192 5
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
}`,accum:`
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
// distance in already-warped world space: fold \u2192 geometry A/B \u2192 facets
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
    } else {                 // fly-over: high camera looking down at 45\xB0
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
      // Happy Accident: every step adds light \u221D 1/d, the ray never stops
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
      // 0-5 normal \xB7 6-10 occlusion \xB7 11-34 soft shadow \xB7 35-42 subsurface \xB7 43-58 reflection \xB7 59-62 curvature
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
`,weave:`
// ---- Tejido 2D: motif \xD7 iterated space. returns (height 0..1, palette t, distance to the motif's lines, radial l)
vec4 sx_motif(vec2 P,float motif,float T,float web,float strands,float mgn,float seed,float sc){
  if(motif<.5){
    // spectral rings (after the 238-char "metaglsl"): rings per cell with an angular ripple
    vec2 d=fract(P)-.5; float l=length(d);
    float mod1=1.+sin(max(atan(d.y,d.x)+1.57,0.)/.1)*.05;
    float k=l*mod1*(2.+cos(T+(P.x+P.y)*3./8.));
    // the original's channels run at frequencies 3, 2, 1: the slow one sets the brightness, and
    // centre \u2192 edge maps to the palette (light colour in the middle, as the white cores of the original)
    float hh=clamp(cos(k),0.,1.);
    float ph=.5*clamp(cos(k*3.),0.,1.)+.5*clamp(cos(k*2.),0.,1.);   // red + green: what whitens the cores
    return vec4(hh,ph,abs(fract(k*3./TAU)-.5)/(3.*mod1),l);
  }
  if(motif<1.5){
    // 2nd-order Voronoi (after Shane's Perspex Web Lattice): cells + dark web where F2\u2248F1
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
}`,field:`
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
  // (level-f)/|\u2207f| is only valid near the contour; far away, steep folds would collapse it to 0 and light up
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
}`,particles:`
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
}`},GLSL_SHADES={lit:`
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
  // normal: shape normal \u2192 optional dome \u2192 bevel \u2192 texture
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
  // rim: colour ramp dark \u2192 mid \u2192 highlight by received light, white-hot core, irregular thickness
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
}`,glow:`
float sx_fall(float d,float k,float m){
  if(m<.5) return exp(-d/k);
  float x=k/(d+k);            // 1/x: long neon tail (bounded) \xB7 1/x\xB2: physical, tighter core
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
}`,silk:`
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
}`,glass:`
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
}`,emit:`
vec4 shadeEmit(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float intensity,float base,float mirror,float spec,float grade,float gmode,float gang,float opacity){
  bool acc=h.w<0.;                                   // accumulated light from Viaje fractal
  float I=acc?h.m:h.cov*h.m;
  float bw=acc?h.g.y:1.;
  float sp=acc?h.g.x:pow(max(dot(h.n,normalize(vec3(.3,.5,1.))),0.),32.);
  vec3 env=mix(pb,pc,.5+.5*h.n.y);                   // fake environment: lower colour \u2192 highlight colour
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
}`,holo:`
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
}`,solid:`
vec4 shadeSolid(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float shading,float sheen,float opacity){
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow);
  col*=mix(1.,.45+.55*h.n.z,shading);
  col+=mix(pc,vec3(1.),.6)*pow(max(dot(h.n,normalize(vec3(-.4,.5,1.))),0.),24.)*sheen;
  float a=h.cov*opacity*h.m;
  return vec4(col*a,a);
}`},GLSL_PERIM={circle:"vec2 perimCircle(float u,float i,float t,float radius){ float a=TAU*u; return radius*vec2(cos(a),sin(a)); }",box:`vec2 perimBox(float u,float i,float t,float wd,float ht,float corner){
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
}`,polygon:`vec2 perimPolygon(float u,float i,float t,float sides,float radius,float roundness){
  float n=max(3.,floor(sides+.5)); float an=PI/n; float R=radius-roundness*.4;
  float s=u*n; float k=floor(s); float f=s-k;
  float a0=.5*PI-an-2.*an*k, a1=a0-2.*an;
  return mix(R*vec2(cos(a0),sin(a0)),R*vec2(cos(a1),sin(a1)),f);
}`,orb:`vec2 perimOrb(float u,float i,float t,float cnt,float radius,float spacing,float falloff,float flt,float speed){
  float k=i-(cnt-1.)*.5; float r=radius*pow(falloff,abs(k)+i*.15);
  vec2 c=vec2(k*spacing,sin(t*speed+i*1.7)*flt+cos(i*2.3)*spacing*.12);
  float a=TAU*u; return c+r*vec2(cos(a),sin(a));
}`,superformula:`vec2 perimSuperformula(float u,float i,float t,float size,float m,float n1,float n2,float n3){
  float a=TAU*u-PI; return size*sx_sf(a,floor(m+.5),n1,n2,n3)*vec2(cos(a),sin(a));
}`,blob:`vec2 perimBlob(float u,float i,float t,float radius,float wobble,float lobes,float speed){
  float a=TAU*u-PI;
  float def=1.+wobble*(.6*sin(lobes*a+t*speed*1.3)+.4*(sx_noise(vec2(a*1.5+t*speed*.4,t*speed*.3))*2.-1.));
  return radius*def*vec2(cos(a),sin(a));
}`},PERIM_FN={circle:"perimCircle",box:"perimBox",polygon:"perimPolygon",orb:"perimOrb",blob:"perimBlob",superformula:"perimSuperformula"},SHAPE_FN={circle:"shapeCircle",box:"shapeBox",polygon:"shapePolygon",superformula:"shapeSuperformula",hopf:"shapeHopf",knot:"shapeKnot",ribbon:"shapeRibbon",arc:"shapeArc",orb:"shapeOrb",blob:"shapeBlob",particles:"shapeParticles",field:"shapeField",volume:"shapeVolume",accum:"shapeAccum",weave:"shapeWeave"},SHADE_FN={lit:"shadeLit",glow:"shadeGlow",silk:"shadeSilk",glass:"shadeGlass",solid:"shadeSolid",holo:"shadeHolo",emit:"shadeEmit"};var num=x=>{if(!Number.isFinite(x))return"0.0";let v=Number(x.toFixed(5)),s=Math.abs(v).toString(),lit=s.includes(".")||s.includes("e")?s:`${s}.0`;return v<0?`(-${lit})`:lit},hexToLinear=(hex,linear=1)=>{let h=/^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1]??"000000",g=1+1.2*Math.min(1,Math.max(0,linear));return[0,2,4].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,g))},easeIndex=e=>Math.max(0,EASES.indexOf(e??"linear"));var stacked=l=>!!l.stack&&(l.stack.count>1||l.stack.irid>0),chromatic=l=>(l.chroma?.amount??0)>0,infls=l=>(l.influences??[]).slice(0,2),inflKey=l=>infls(l).map(i=>`${i.source[0]}${i.source==="layer"?"@"+(i.from??""):""}${i.channel[0]}${i.target[0]}${i.curve&&i.curve!=="lineal"?"~"+i.curve:""}${i.target==="param"?":"+(i.param??""):""}`).join(",");function structureKey(s){let lights=(s.lights??[]).slice(0,8).map(l=>l.enabled?l.kind[0]+(l.role??"both")[0]:"-").join(""),groups=(s.groups??[]).map(g=>`${g.id}:${g.mode}`).join(","),layers=s.layers.map(l=>l.visible?`${l.id}/${l.shape.type}/${l.shade.type}/${l.blend}/${l.group??""}/${l.mask?.source??""}/${l.morph?.to??""}/${l.fusion?.copies?1:0}/${l.fusion?.with??""}/${stacked(l)?"s":""}${chromatic(l)?"c":""}/${inflKey(l)}`:"-").join("|"),anims=Object.keys(s.anims??{}).sort().join(",");return`${lights}#${groups}#${layers}#${anims}`}var safeComment=s=>s.replace(/[^\w áéíóúñÁÉÍÓÚÑ-]/g,"");function compile(scene2,mode="runtime"){let uniforms=[],anims=scene2.anims??{},used=new Set,exprOf=new Map,nf=0,nc=0,uni=(name,type,get)=>{if(!used.has(name)){used.add(name);let slot=type==="f"?nf++:nc++;uniforms.push({name,type,slot,get}),exprOf.set(name,type==="f"?`u_pk[${slot>>2}].${"xyzw"[slot&3]}`:`u_pc[${slot}]`)}return exprOf.get(name)},f=(name,get,path)=>{let a=path?anims[path]:void 0;if(a&&path){let A=k=>mode==="export"?num(a[k]??0):uni(`${name}_a${k[0]}${k[1]}`,"f",s=>s.anims[path]?.[k]??0),E=mode==="export"?num(easeIndex(a.ease)):uni(`${name}_aea`,"f",s=>easeIndex(s.anims[path]?.ease)),LP=mode==="export"?num(a.loop?1:0):uni(`${name}_alp`,"f",s=>s.anims[path]?.loop?1:0);return`mix(${A("min")},${A("max")},sx_anim(${A("phase")}+sx_T*${A("speed")},${A("hold")},${E},${LP}))`}return mode==="export"?num(get(scene2)):uni(name,"f",get)},c=(name,get)=>mode==="export"?`vec3(${hexToLinear(get(scene2),scene2.finish.linear??1).map(num).join(",")})`:uni(name,"v3",s=>hexToLinear(get(s),s.finish.linear??1)),drift=f("u_bg_drift",s=>s.background.drift,"bg.drift"),pts=[0,1,2,3].map(k=>{let P=`bg.p${k}`,px=f(`u_bg_p${k}x`,s=>s.background.points[k].x,`${P}.x`),py=f(`u_bg_p${k}y`,s=>s.background.points[k].y,`${P}.y`),pr=f(`u_bg_p${k}r`,s=>s.background.points[k].radius,`${P}.radius`),pc=c(`u_bg_p${k}c`,s=>s.background.points[k].color);return`  { vec2 c=vec2(${px},${py})+vec2(sin(t*${drift}+${num(k*1.7)}),cos(t*${drift}*.8+${num(k*2.3)}))*.09;
    float r=max(${pr},1e-4); vec2 d=p-c; col=mix(col,${pc},exp(-dot(d,d)/(r*r))*step(.0005,${pr})); }`}).join(`
`),background=`
vec3 sx_background(vec2 p,float t){
  vec3 col=${c("u_bg_base",s=>s.background.base)};
  p+=(vec2(sx_noise(p*1.3+t*${drift}*.3),sx_noise(p*1.3-t*${drift}*.3+4.1))-.5)*.18;
${pts}
  return col;
}`,lightIdx=(scene2.lights??[]).slice(0,8).map((l,i)=>({l,i})).filter(x=>x.l.enabled),lightFns=lightIdx.map(({l,i})=>{let g=(k,short)=>f(`u_li${i}_${short}`,s=>s.lights[i][k],`${l.id}.${k}`),x=g("x","x"),y=g("y","y"),r=g("radius","r"),asp=g("aspect","asp"),rot=g("rotation","rot"),it=g("intensity","int"),hh=g("height","h"),orb=g("orbit","orb"),sp=g("speed","sp"),ph=g("phase","ph"),col=c(`u_li${i}_col`,s=>s.lights[i].color);if(l.kind==="sweep")return`void sx_L${i}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  float cyc=fract(t*${sp}+${ph}/6.2831853);
  float x=clamp(cyc/max(1.-clamp(${asp},0.,.9),.05),0.,1.);
  float e=sx_ease(x,2.);
  pos=vec2(${x},${y})+sx_rot(${rot})*vec2(0.,mix(-1.,1.,e)*${orb});
  vec2 d=p-pos; float cr=cos(${rot}),sr=sin(${rot}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${r},.01);
  I=${it}*sin(3.14159265*x); w=I*exp(-2.3*pow(q.y/r,2.)); col=${col}; H=${hh};
}`;let e=l.kind==="radial"?`vec2 k=q/vec2(r,r*max(.15,${asp})); float e=dot(k,k);`:"float e=pow(q.y/r,2.);";return`void sx_L${i}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  pos=vec2(${x},${y})+vec2(cos(t*${sp}+${ph}),sin(t*${sp}+${ph})*.75)*${orb};
  vec2 d=p-pos; float cr=cos(${rot}),sr=sin(${rot}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${r},.02); ${e}
  I=${it}; w=I*exp(-2.3*e); col=${col}; H=${hh};
}`}),FW=f("u_fw",s=>s.field?.warp??0,"field.warp"),FD=f("u_fd",s=>s.field?.detail??0,"field.detail"),FS=f("u_fsp",s=>s.field?.speed??1,"field.speed"),roleOf=i=>scene2.lights[i].role??"both",edgeSet=lightIdx.filter(({i})=>roleOf(i)!=="surface"),surfSet=lightIdx.filter(({i})=>roleOf(i)!=="edge"),callEach=(set,body)=>set.map(({i})=>`  sx_L${i}(t,fp,pos,w,col,H,I); w*=fd; ${body}`).join(`
`),fieldHead="vec2 fp=sx_fieldP(p,t); float fd=sx_fieldD(p,t);",lights=`
vec2 sx_fieldP(vec2 p,float t){
  if(${FW}<=0.) return p;
  float tf=t*${FS}; vec2 q=p*7.6;
  return p+${FW}*(vec2(sx_noise(q+vec2(tf*.07,-tf*.04)),sx_noise(q+vec2(13.7,8.3)+vec2(-tf*.05,tf*.06)))-.5)*2.;
}
float sx_fieldD(vec2 p,float t){ return ${FD}>0.?mix(1.,.65+.7*sx_noise(p*8.6+vec2(t*${FS}*.025)),${FD}):1.; }
${lightFns.join(`
`)}
// rim & glow field (lights with role both/edge)
vec4 sx_lights(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(edgeSet,"sum+=w; rgb+=w*col;")}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
// surface field (lights with role both/surface: includes interior foci)
vec4 sx_lightsS(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(surfSet,"sum+=w; rgb+=w*col;")}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
void sx_litLights(vec2 p,vec3 n,float gloss,float t,out vec3 dif,out vec3 spc){
  dif=vec3(0.); spc=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(surfSet,"{ vec3 L=normalize(vec3(pos-p,max(H,.01))); float att=w+.15*I; dif+=col*max(dot(n,L),0.)*att; vec3 hv=normalize(L+vec3(0.,0.,1.)); spc+=col*pow(max(dot(n,hv),0.),gloss)*att; }")}
}
vec3 sx_lightCenter(float t){
  vec2 p=vec2(0.); vec3 acc=vec3(0.); vec2 pos; float w,H,I; vec3 col; vec2 fp=p; float fd=1.;
${callEach(lightIdx,"acc+=vec3(pos*I,I);")}
  return acc.z>1e-5?vec3(acc.xy/acc.z,acc.z):vec3(-.6,.8,0.);
}`,layerSpace=(layer,idx,prefix)=>{let L=s=>s.layers[idx],id=layer.id,u=k=>`${prefix}${idx}_${k}`,T=k=>f(u(`t${k}`),s=>L(s).transform[k],`${id}.transform.${k}`),D=k=>f(u(`d${k}`),s=>L(s).deform[k],`${id}.deform.${k}`),W=k=>f(u(`w${k}`),s=>L(s).warp[k],`${id}.warp.${k}`),RPM={none:0,polar:1,grid:2,hex:3},RP=k=>k==="mode"?f(u("rpm"),s=>RPM[L(s).repeat?.mode??"none"]??0):f(u(`rp${k}`),s=>L(s).repeat?.[k]??0,`${id}.repeat.${k}`),shapeArgs=SHAPES[layer.shape.type].params.map(d=>{let base=f(u(`s_${d.key}`),s=>L(s).shape.params[d.key]??d.default,`${id}.shape.${d.key}`);if(prefix!=="u_l")return base;let k=infls(layer).findIndex(i=>i.target==="param"&&i.param===d.key);return k<0?base:`(${base}+sx_IV${k}*${num(d.max-d.min)})`}),tx=T("x"),ty=T("y"),rot=T("rotation"),scl=T("scale"),blur=T("blur"),morphTo=layer.morph?.to??null,morphArgs=morphTo?SHAPES[morphTo].params.map(d=>f(u(`g_${d.key}`),s=>L(s).morph.params[d.key]??d.default,`${id}.morph.${d.key}`)):[],morphAmt=morphTo?f(u("mamt"),s=>L(s).morph.amount,`${id}.morph.amount`):"0.",fuseK=f(u("fk"),s=>L(s).fusion.smooth,`${id}.fusion.smooth`),code=`  float sc=max(${scl},.01);
  vec2 q=sx_rot(-gr)*(wp-go)/gs;
  vec2 p=sx_rot(-${rot})*(q-vec2(${tx},${ty}))/sc;
  vec2 rpO; float rpR;
  p=sx_repeat(p,${RP("mode")},${RP("count")},${RP("radius")},${RP("spacing")},${RP("spacingY")},${RP("limit")},rpO,rpR);
  float S=sc*gs, R=${rot}+gr+rpR;
  float lpx=(px+${blur})/S;
  p=sx_deform(p,t,${D("twist")},${D("twistRadius")},${D("bend")},${D("wave")},${D("waveFreq")},${D("waveSpeed")},${D("pinch")},${D("polar")},${D("polarScale")},${D("lens")});
  p=sx_warp(p,${W("amount")},${W("scale")},${W("speed")},t);`,raw=(i,at)=>`${SHAPE_FN[layer.shape.type]}(${at},${i},t,lpx${shapeArgs.length?","+shapeArgs.join(","):""})`,shapeCall=(i,at="p")=>morphTo?`sx_morph(${raw(i,at)},${SHAPE_FN[morphTo]}(${at},${i},t,lpx${morphArgs.length?","+morphArgs.join(","):""}),${morphAmt},lpx)`:raw(i,at),inst=SHAPES[layer.shape.type].instanced,maxI=SHAPES[layer.shape.type].maxInstances??8,unionInto=(name,at,k)=>inst?`Hit ${name}; for(int i=0;i<${maxI};i++){ if(float(i)>=${shapeArgs[0]}) break; Hit hi=${shapeCall("float(i)",at)}; if(i==0) ${name}=hi; else ${name}=sx_smin(${name},hi,${k},lpx); }`:`Hit ${name}=${shapeCall("0.",at)};`,OPS={union:0,subtract:1,intersect:2},fuseOp=f(u("fop"),s=>OPS[L(s).fusion?.op??"union"]??0);return{code,shapeCall,shapeArgs,tx,ty,rot,scl,unionInto,fuseK,fuseOp,inst,maxI,morphTo,morphArgs,morphAmt}},hitSources=new Set;for(let l of scene2.layers)l.visible&&(l.mask?.source&&hitSources.add(l.mask.source),l.fusion?.with&&l.fusion.with!==l.id&&hitSources.add(l.fusion.with));let hitFns=[],readByLayer=new Set(scene2.layers.flatMap(l=>(l.visible?infls(l):[]).filter(i=>i.source==="layer"&&i.from).map(i=>i.from)));scene2.layers.forEach((layer,idx)=>{if(!hitSources.has(layer.id))return;let sp=layerSpace(layer,idx,"u_k");hitFns.push(`
// outline of "${safeComment(layer.name)}" (for masks and fusion)
Hit sx_hit${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs,out float SO,out float RO){
${sp.code}
  ${sp.unionInto("h","p",layer.fusion?.copies?sp.fuseK:"0.")}
  SO=S; RO=R;
  return h;
}`)});let layerFns=[],layerCall=new Map;scene2.layers.forEach((layer,idx)=>{if(!layer.visible)return;let L=s=>s.layers[idx],id=layer.id,u=k=>`u_l${idx}_${k}`,shape=SHAPES[layer.shape.type],shade=SHADES[layer.shade.type],sp=layerSpace(layer,idx,"u_l"),shadeArgs=shade.params.map(d=>f(u(`m_${d.key}`),s=>L(s).shade.params[d.key]??d.default,`${id}.shade.${d.key}`)),shadeArg=Object.fromEntries(shade.params.map((d,k)=>[d.key,shadeArgs[k]])),[pa,pb,pc]=[0,1,2].map(k=>c(u(`pal${k}`),s=>L(s).shade.palette[k])),additive=layer.blend==="add"||layer.blend==="screen",accumulate=additive?"acc+=s;":"acc=acc*(1.-s.a)+s;",withIdx=layer.fusion?.with?scene2.layers.findIndex(l=>l.id===layer.fusion.with):-1,isLit=layer.shade.type==="lit",shadeCall=`${SHADE_FN[layer.shade.type]}(h,wp,cw,${pa},${pb},${pc},t,${isLit?"gI,gO,":""}${shadeArgs.join(",")})`,perimFn=PERIM_FN[layer.shape.type],perimTo=sp.morphTo?PERIM_FN[sp.morphTo]:void 0,perimCall=(u2,i)=>{let a=`${perimFn}(${u2},${i},t${sp.shapeArgs.length?","+sp.shapeArgs.join(","):""})`;return perimTo?`mix(${a},${perimTo}(${u2},${i},t${sp.morphArgs.length?","+sp.morphArgs.join(","):""}),clamp(${sp.morphAmt},0.,1.))`:a},glowCode=(instExpr,cntExpr)=>isLit?perimFn?`vec4 gI=vec4(0.),gO=vec4(0.);
    { float GS=floor(${shadeArg.glowSamples}+.5);
      float ri=max(${shadeArg.inner},1e-3), ro=max(${shadeArg.outer},1e-3);
      // early out: beyond 3\xD7 the widest reach the kernel contributes ~nothing (huge win on small/repeated shapes)
      if(GS>.5 && h.sd*S<3.*max(ri,ro)){
        float cn=max(${cntExpr},1.), spi=max(GS/cn,1.);
        for(int k=0;k<96;k++){
          if(float(k)>=GS) break;
          float ug=(float(k)+.5)/GS*cn; float ii=floor(ug); float u=fract(ug);
          vec2 b=${perimCall("u",instExpr("ii"))};
          vec2 b2=${perimCall("u+1./spi",instExpr("ii"))};
          float ds=length(b2-b)*S;
          vec2 bw=go+sx_rot(gr)*((vec2(${sp.tx},${sp.ty})+sx_rot(${sp.rot})*((rpO+sx_rot(rpR)*b)*sc))*gs);
          vec4 L=sx_lights(bw,t);
          float em=pow(clamp(1.-exp(-L.a*1.1),0.,1.),1.7)*ds;
          ${withIdx>=0&&withIdx!==idx?`{ float S3,R3; float od=sx_hit${withIdx}(bw,t,px,go,gr,gs,S3,R3).sd*S3; float kk=max(${sp.fuseK},.004);
            em*=${sp.fuseOp}>1.5?smoothstep(kk,-kk,od):smoothstep(-kk,kk,od); }`:""}
          vec2 dv=(p-b)*S; float d2=dot(dv,dv);
          float wi=em*exp(-d2/(2.*ri*ri))/(2.5066*ri), wo=em*exp(-d2/(2.*ro*ro))/(2.5066*ro);
          gI+=vec4(L.rgb*wi,wi); gO+=vec4(L.rgb*wo,wo);
        }
      }
    }`:"vec4 gI=vec4(0.),gO=vec4(0.);":"",castsShadow=layer.shade.type==="lit"&&!additive,shadowPre=castsShadow?`  vec3 lc=sx_lightCenter(t);
  vec2 lcl=sx_rot(-${sp.rot})*((sx_rot(-gr)*(lc.xy-go)/gs)-vec2(${sp.tx},${sp.ty}))/sc;
  vec2 so=sx_rot(-rpR)*(-normalize(lcl+vec2(1e-4)))*${shadeArg.shadowDist}/S;
`:"",shadowOf=i=>castsShadow?`{ Hit hs=${sp.shapeCall(i,"p-so")};
      float sa=${shadeArg.shadow}*(1.-smoothstep(-${shadeArg.shadowDist}*.5-.004,${shadeArg.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }`:"",fuseWith=hn=>withIdx>=0&&withIdx!==idx?`{ float S2,R2; Hit o=sx_hit${withIdx}(wp,t,px,go,gr,gs,S2,R2); ${hn}=sx_bool(${hn},sx_rebase(o,S2,R2,S,R),${sp.fuseK},lpx,${sp.fuseOp}); }`:"",spectral=f(u("csp"),s=>L(s).chroma?.spectral??0,`${id}.chroma.spectral`),shadeHit=i=>`vec2 cw=wp-(sx_rot(R)*h.g)*h.sd*S;
    vec4 s=${shadeCall};
    if(s.a>.02){ sx_HN=h.n; sx_HT=h.t; }
    ${shape.instanced&&i!=="0."?`if(${spectral}!=0.) s.rgb=max(sx_hue(s.rgb,${spectral}*TAU*${i}/max(${sp.shapeArgs[0]},1.)),0.);`:""}
    ${accumulate}`,hitAndShade=i=>`${shadowOf(i)}
    Hit h=${sp.shapeCall(i)};
    ${fuseWith("h")}
    ${glowCode(()=>i,"1.")}
    ${shadeHit(i)}`,body=shape.instanced&&!!layer.fusion?.copies?`${shadowPre}  {
    ${castsShadow?`{ ${sp.unionInto("hs","p-so",sp.fuseK)}
      float sa=${shadeArg.shadow}*(1.-smoothstep(-${shadeArg.shadowDist}*.5-.004,${shadeArg.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }`:""}
    ${sp.unionInto("h","p",sp.fuseK)}
    ${fuseWith("h")}
    ${glowCode(ii=>ii,sp.shapeArgs[0])}
    ${shadeHit("0.")}
  }`:shape.instanced?`${shadowPre}  for(int i=0;i<${sp.maxI};i++){
    if(float(i)>=${sp.shapeArgs[0]}) break;
    ${hitAndShade("float(i)")}
  }`:`${shadowPre}  {${hitAndShade("0.")}
  }`,srcIdx=layer.mask?.source?scene2.layers.findIndex(l=>l.id===layer.mask.source):-1,masking=srcIdx>=0&&srcIdx!==idx?`  { float S2,R2; float mk=sx_hit${srcIdx}(wp,t,px+${f(u("mf"),s=>L(s).mask.feather,`${id}.mask.feather`)},go,gr,gs,S2,R2).cov;
    acc*=mix(mk,1.-mk,${f(u("mi"),s=>L(s).mask.invert?1:0)}); }`:"",IF=infls(layer),fromIdx=i=>{if(i.source!=="layer"||!i.from)return-1;let j=scene2.layers.findIndex(x=>x.id===i.from);return j>=0&&j<idx&&scene2.layers[j].visible?j:-1},ivRaw=i=>{let j=fromIdx(i),src=i.source==="scene"?"vec4(sx_COL,1.)":j>=0?`sx_LO[${j}]`:"sx_IN";switch(i.channel){case"cobertura":return`clamp(${src}.a,0.,1.)`;case"tono":return i.source==="scene"?"fract(atan(sx_COL.g-sx_COL.b,sx_COL.r-sx_COL.g)/TAU+.5)":j>=0?`sx_LT[${j}]`:"sx_INT";case"relieve":return j>=0?`length(sx_LN[${j}].xy)`:"length(sx_INN.xy)";default:return`dot(${src}.rgb,vec3(.3,.59,.11))`}},ivExpr=i=>{let m=Math.max(0,INFL_CURVES.indexOf(i.curve??"lineal"));return m?`sx_curve(${ivRaw(i)},${m}.)`:ivRaw(i)},nrmOf=i=>{let j=fromIdx(i);return j>=0?`sx_LN[${j}].xy`:"sx_INN.xy"},inflPre=[],inflPost=[],inflEnd=[];IF.forEach((inf,k)=>{let A=f(u(`if${k}`),s=>L(s).influences?.[k]?.amount??0,`${id}.infl${k}.amount`);switch(inflPre.push(`float iv${k}=${ivExpr(inf)}; float ia${k}=${A};`),inf.target){case"time":inflPre.push(`t+=iv${k}*ia${k}*3.;`);break;case"scale":inflPre.push(`gs*=max(1.+iv${k}*ia${k},.05);`);break;case"tint":inflPre.push(`sx_TOFF+=iv${k}*ia${k};`);break;case"param":inflPre.push(`sx_IV${k}=iv${k}*ia${k};`);break;case"warp":inflPost.push(inf.channel==="relieve"?`p+=sx_rot(-R)*${nrmOf(inf)}*ia${k}*.15;`:`p+=vec2(cos(iv${k}*TAU*2.),sin(iv${k}*TAU*2.))*iv${k}*ia${k}*.15;`);break;case"remap":{let j=fromIdx(inf),lum=j>=0?`dot(sx_LO[${j}].rgb,vec3(.3,.59,.11))`:"dot(sx_IN.rgb,vec3(.3,.59,.11))",tone=j>=0?`sx_LT[${j}]`:"sx_INT";inflPost.push(`p=mix(p,p+(vec2(iv${k},${inf.channel==="tono"?lum:tone})-.5)*2.,clamp(abs(ia${k}),0.,2.))*(ia${k}<0.?vec2(-1.,1.):vec2(1.));`);break}case"mask":inflEnd.push(`acc*=ia${k}>=0.?mix(1.,clamp(iv${k},0.,1.),ia${k}):mix(1.,1.-clamp(iv${k},0.,1.),-ia${k});`);break}}),layerFns.push(`
// ${safeComment(layer.name)} \u2014 ${shape.label} \xB7 ${shade.label}
vec4 sx_layer${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs){
  ${inflPre.join(`
  `)}
  sx_HN=vec3(0.,0.,1.); sx_HT=0.;
  sx_PM=${f(u("cpm"),s=>L(s).color?.mode==="cosine"?1:0)}; sx_PF=${f(u("cpf"),s=>L(s).color?.freq??1,`${id}.color.freq`)}; sx_PS=${f(u("cps"),s=>L(s).color?.spread??.33,`${id}.color.spread`)};
${sp.code}
  ${inflPost.join(`
  `)}
  vec4 acc=vec4(0.);
${body}
${masking}
  ${inflEnd.join(`
  `)}
  sx_TOFF=0.;
  return acc;
}`);let fn=`sx_layer${idx}`;if(chromatic(layer)){let ca=f(u("cam"),s=>L(s).chroma.amount,`${id}.chroma.amount`);layerFns.push(`
vec4 sx_layerC${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs){
  float e=${ca}*.08;
  vec4 r=sx_layer${idx}(wp,t,px,go,gr,gs*(1.+e)), g=sx_layer${idx}(wp,t,px,go,gr,gs), b=sx_layer${idx}(wp,t,px,go,gr,gs*(1.-e));
  return vec4(r.r,g.g,b.b,(r.a+g.a+b.a)/3.);
}`),fn=`sx_layerC${idx}`}let op=f(u("op"),s=>L(s).opacity,`${id}.opacity`),publish=readByLayer.has(layer.id)?` sx_LO[${idx}]=L; sx_LN[${idx}]=sx_HN; sx_LT[${idx}]=sx_HT;`:"",blend={normal:`col=col*(1.-L.a*${op})+L.rgb*${op};`,add:`col+=L.rgb*${op};`,screen:`{ vec3 a=L.rgb*${op}; col=col+a-col*min(a,vec3(1.)); }`,multiply:`col=mix(col,col*(L.rgb/max(L.a,1e-4)),clamp(L.a*${op},0.,1.));`}[layer.blend];if(!stacked(layer))layerCall.set(layer.id,(go,gr,gs)=>`{ vec4 L=${fn}(p,t,px,${go},${gr},${gs}); ${blend} sx_IN=L; sx_INN=sx_HN; sx_INT=sx_HT; sx_COL=col;${publish} }`);else{let ST=k=>f(u(`st${k}`),s=>L(s).stack[k],`${id}.stack.${k}`);layerCall.set(layer.id,(go,gr,gs)=>`for(int sh=${7};sh>=0;sh--){
    float fs=float(sh); if(fs>=floor(${ST("count")}+.5)) continue;
    vec2 sgo=${go}+sx_rot(${gr})*(vec2(${ST("dx")},${ST("dy")})*fs)*${gs};
    vec4 L=${fn}(p,t,px,sgo,${gr}+${ST("rotate")}*fs,${gs}*pow(${ST("scale")},fs));
    L.rgb=sx_hue(L.rgb,${ST("hue")}*fs);
    float ir=${ST("irid")};
    if(ir>0.) L.rgb=mix(L.rgb,L.rgb*sx_film(dot(p,vec2(.8,.45))*${ST("iridScale")}*.25+fs*.17+t*${ST("iridSpeed")})*1.9,ir);
    L*=pow(${ST("fade")},fs);
    ${blend}
    sx_IN=L; sx_INN=sx_HN; sx_INT=sx_HT; sx_COL=col;${publish}
  }`)}});let calls=[],emitted=new Set;for(let layer of scene2.layers){if(!layer.visible||!layerCall.has(layer.id))continue;let gi=layer.group?scene2.groups.findIndex(g2=>g2.id===layer.group):-1;if(gi<0){calls.push(`  ${layerCall.get(layer.id)("vec2(0.)","0.","1.")}`);continue}let g=scene2.groups[gi];if(emitted.has(g.id))continue;emitted.add(g.id);let G=(k,short)=>f(`u_g${gi}_${short}`,s=>s.groups[gi][k],`${g.id}.${k}`),members=scene2.layers.filter(l=>l.group===g.id&&l.visible&&layerCall.has(l.id)),count=G("count","n"),place=g.mode==="radial"?`vec2 go=vec2(${G("x","x")},${G("y","y")}); float gr=${G("rotation","r")}+t*${G("spin","sp")}+fk*TAU/max(${count},1.);`:`float gr=${G("rotation","r")}+t*${G("spin","sp")}; vec2 go=vec2(${G("x","x")},${G("y","y")})+sx_rot(${G("rotation","r")})*vec2((fk-(max(${count},1.)-1.)*.5)*${G("spacing","gap")},0.);`;calls.push(`  // symbol "${safeComment(g.name)}"
  for(int k=0;k<${12};k++){
    float fk=float(k);
    if(fk>=floor(${count}+.5)) break;
    ${place}
    float gs=${G("scale","s")}*pow(${G("scaleStep","ss")},fk);
${members.map(m=>`    ${layerCall.get(m.id)("go","gr","gs")}`).join(`
`)}
  }`)}let F=k=>f(`u_fin_${k}`,s=>s.finish[k],`finish.${k}`),TM=f("u_fin_tmm",s=>s.finish.tonemapMode??0),finish2=`
vec3 sx_finish(vec3 c,vec2 fc){
  c*=${F("exposure")};
  vec3 tm;
  float m=${TM};
  if(m<.5) tm=c*(1.+c/4.)/(1.+c);                                        // soft roll-off
  else if(m<1.5) tm=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);    // ACES (Narkowicz)
  else if(m<2.5){ vec3 e2=exp(-2.*c); tm=(1.-e2)/(1.+e2); }              // tanh
  else tm=1.-exp(-c);                                                    // exponential
  c=mix(min(c,vec3(1.)),tm,${F("tonemap")});
  c=pow(max(c,0.),vec3(1./(1.+1.2*clamp(${F("linear")},0.,1.))));
  c=(c-.5)*${F("contrast")}+.5;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,${F("saturation")});
  vec2 uv=fc/iResolution.xy-.5;
  c*=1.-${F("vignette")}*dot(uv,uv)*1.8;
  c+=(sx_hash(fc+fract(iTime*7.)*91.)-.5)*(${F("grain")}*.12+1.5/255.);
  return clamp(c,0.,1.);
}`,speed=mode==="export"?num(scene2.speed):uni("u_speed","f",s=>s.speed),pkVec=Math.max(1,Math.ceil(nf/4)),pcVec=Math.max(1,nc),decls=mode==="runtime"?`uniform vec4 u_pk[${pkVec}];
uniform vec3 u_pc[${pcVec}];`:"",visible=scene2.layers.filter(l=>l.visible||hitSources.has(l.id)),usedTypes=new Set(visible.flatMap(l=>l.morph?.to?[l.shape.type,l.morph.to]:[l.shape.type])),needAccum=usedTypes.has("accum")||usedTypes.has("weave"),shapeTypes=new Set([...needAccum?["volume","accum"]:[],...usedTypes]);return{source:`// Shadex 0.2 \u2014 "${safeComment(scene2.name)}"
// Generated shader. Shadertoy-compatible: paste into the Image tab.
${decls}
float sx_T; // scene time, drives ping-pong animations
${GLSL_COMMON}
${readByLayer.size?`vec4 sx_LO[${scene2.layers.length}]; vec3 sx_LN[${scene2.layers.length}]; float sx_LT[${scene2.layers.length}];`:""}
${background}
${lights}
${[...shapeTypes].map(t=>GLSL_SHAPES[t]).join(`
`)}
${[...shapeTypes].map(t=>GLSL_PERIM[t]??"").join(`
`)}
${[...new Set(scene2.layers.filter(l=>l.visible).map(l=>GLSL_SHADES[l.shade.type]))].join(`
`)}
${hitFns.join(`
`)}
${layerFns.join(`
`)}
${finish2}
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 p=(fragCoord-.5*iResolution.xy)/iResolution.y;
  float t=iTime*${speed};
  sx_T=t;
  float px=1.25/iResolution.y;
  vec3 col=sx_background(p,t);
${readByLayer.size?`  for(int k=0;k<${scene2.layers.length};k++){ sx_LO[k]=vec4(0.); sx_LN[k]=vec3(0.,0.,1.); sx_LT[k]=0.; }`:""}
${calls.join(`
`)}
  fragColor=vec4(sx_finish(col,fragCoord),1.);
}
`,uniforms,floats:nf,colors:nc,vectors:mode==="runtime"?pkVec+pcVec:0,key:structureKey(scene2)}}var TIERS=["alta","media","baja"];var TIER_SCALE={alta:1,media:.85,baja:.7},cap=(o,k,f)=>{typeof o[k]=="number"&&(o[k]=f(o[k]))};function layerQuality(l,tier){let s=l.shape.params,h=l.shade.params,med=tier==="media";switch(l.shape.type){case"accum":cap(s,"steps",v=>Math.max(med?36:24,Math.round(v*(med?.75:.5)))),cap(s,"shadow",()=>0),cap(s,"sss",()=>0),cap(s,"reflect",v=>med?v*.5:0),cap(s,"edges",v=>med?v:0),cap(s,"ao",v=>med?v:0),cap(s,"normals",()=>0),cap(s,"iter",v=>Math.min(v,med?12:10));break;case"volume":cap(s,"steps",v=>Math.max(med?40:28,Math.round(v*(med?.8:.6)))),cap(s,"glow",v=>med?v:v*.5);break;case"field":cap(s,"octaves",v=>Math.min(v,med?5:4)),med||cap(s,"stages",v=>Math.min(v,1));break;case"weave":cap(s,"iterate",v=>Math.min(v,med?3:2)),cap(s,"strands",v=>Math.min(v,med?5:3)),med||cap(s,"ink",()=>0);break;case"hopf":cap(s,"count",v=>Math.max(3,Math.round(v*(med?.75:.5)))),cap(s,"rings",v=>Math.max(2,Math.round(v*(med?.75:.5))));break;case"knot":cap(s,"segments",v=>Math.max(48,Math.round(v*(med?.8:.6))));break}cap(h,"glowSamples",v=>med?Math.min(v,24):0),med||(l.chroma={...l.chroma,amount:0}),l.stack&&(l.stack={...l.stack,count:Math.min(l.stack.count,med?6:3)})}function applyQuality(scene2,tier){if(tier==="alta")return scene2;let out=clone(scene2);for(let l of out.layers)layerQuality(l,tier);for(let[path,a]of Object.entries(out.anims??{})){let[id,...rest]=path.split("."),l=out.layers.find(x=>x.id===id);if(!l||rest[0]!=="shape"||!["steps","octaves","iterate","strands","segments"].includes(rest[1]))continue;let v=l.shape.params[rest[1]];out.anims[path]={...a,min:Math.min(a.min,v),max:Math.min(a.max,v)}}return out}function guessTier(gpu){let g=gpu.toLowerCase(),nav=navigator,phone=matchMedia("(pointer: coarse)").matches;return/swiftshader|llvmpipe|software|mali-[gt][0-9]{1,2}\b|mali-4|adreno \(tm\) [2-5][0-9]{2}|powervr|intel\(r\) (hd|uhd) graphics [0-9]{3}\b/.test(g)||(nav.deviceMemory??8)<=3||(navigator.hardwareConcurrency??8)<=4?"baja":phone?"media":"alta"}var wrapFragment=src=>`#version 300 es
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
out vec4 sx_out;
${src}
void main(){ mainImage(sx_out, gl_FragCoord.xy); }`;var VERT=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`,STYLE_ID="shadex-page-style",CSS=`
.shadex-piece{isolation:isolate}
.shadex-piece>canvas.shadex-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:inherit;
  pointer-events:none;z-index:-1;opacity:0;transition:opacity var(--shadex-fade,600ms) ease}
.shadex-piece.shadex-live>canvas.shadex-canvas{opacity:1}
.shadex-hud{position:fixed;left:10px;bottom:10px;z-index:2147483000;max-width:min(360px,calc(100vw - 20px));
  padding:10px 12px;border-radius:12px;background:rgba(10,11,18,.86);color:#e9ecf6;backdrop-filter:blur(10px);
  font:11.5px/1.45 ui-monospace,Menlo,monospace;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:auto}
.shadex-hud b{color:#fff}.shadex-hud .w{color:#ffb36b}.shadex-hud .e{color:#ff7a8a}.shadex-hud .ok{color:#7dffb0}
.shadex-hud button{all:unset;cursor:pointer;float:right;margin-left:8px;color:#9aa3c0}
`,ShadexPage=class{constructor(options={}){this.pieces=[];this.progs=new Map;this.parallel=null;this.vao=null;this.raf=0;this.t0=performance.now();this.still=matchMedia("(prefers-reduced-motion: reduce)").matches;this.tier="alta";this.slowWindows=0;this.tierChanges=0;this.frameTimes=[];this.lastFrame=0;this.lastDrop=0;this.fps=0;this.fpsFrames=0;this.fpsT=0;this.hud=null;this.gpu="";this.lost=!1;this.stillDrawn=!1;this.frame=now=>{this.raf=requestAnimationFrame(this.frame);let gl=this.gl;if(!gl||this.lost||document.hidden){this.lastFrame=0;return}if(this.poll(),this.still&&this.stillDrawn)return;let dt=this.lastFrame?now-this.lastFrame:0;this.lastFrame=now,this.adapt(dt,now);let dpr=Math.min(window.devicePixelRatio||1,this.opts.maxDpr),t=this.still?8:(now-this.t0)/1e3,drawn=0;for(let p2 of this.pieces){if(p2.next&&p2.next.state!=="compiling"&&((p2.next.state==="ready"||p2.prog.state!=="ready")&&(p2.prog=p2.next),p2.next=void 0),!p2.visible||p2.prog.state!=="ready"||p2.cssW<2||p2.cssH<2)continue;let k=dpr*this.scale*p2.scale,w=Math.max(1,Math.round(p2.cssW*k)),h=Math.max(1,Math.round(p2.cssH*k));(this.glCanvas.width<w||this.glCanvas.height<h)&&(this.glCanvas.width=Math.max(this.glCanvas.width,w),this.glCanvas.height=Math.max(this.glCanvas.height,h)),(p2.canvas.width!==w||p2.canvas.height!==h)&&(p2.canvas.width=w,p2.canvas.height=h),gl.viewport(0,0,w,h),gl.useProgram(p2.prog.program),gl.uniform1f(p2.prog.uTime,t),gl.uniform3f(p2.prog.uRes,w,h,1),gl.bindVertexArray(this.vao),gl.drawArrays(gl.TRIANGLES,0,3),p2.ctx.drawImage(this.glCanvas,0,this.glCanvas.height-h,w,h,0,0,w,h),p2.shown||(p2.shown=!0,p2.el.classList.add("shadex-live")),drawn++}this.still&&drawn&&(this.stillDrawn=this.pieces.every(p2=>!p2.visible||p2.shown||p2.prog.state==="error")),this.fpsFrames++,now-this.fpsT>500&&(this.fps=Math.round(this.fpsFrames*1e3/(now-this.fpsT)),this.fpsFrames=0,this.fpsT=now,this.renderHud())};let coarse=matchMedia("(pointer: coarse)").matches;if(this.opts={quality:options.quality??"auto",minScale:options.minScale??.35,maxScale:options.maxScale??(coarse?.6:.85),maxDpr:options.maxDpr??2,targetFps:options.targetFps??60,debug:options.debug??!1,fadeMs:options.fadeMs??600,tier:options.tier??"auto"},this.scale=typeof this.opts.quality=="number"?this.opts.quality:this.opts.maxScale,!document.getElementById(STYLE_ID)){let st=document.createElement("style");st.id=STYLE_ID,st.textContent=CSS,document.head.append(st)}document.documentElement.style.setProperty("--shadex-fade",`${this.opts.fadeMs}ms`),this.glCanvas=document.createElement("canvas"),this.gl=this.glCanvas.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!1,powerPreference:"high-performance"}),this.gl&&this.initGL(),this.tier=this.opts.tier==="auto"?guessTier(this.gpu):this.opts.tier,typeof this.opts.quality!="number"&&(this.scale=this.maxScale()),this.glCanvas.addEventListener("webglcontextlost",e=>{e.preventDefault(),this.lost=!0;for(let p2 of this.pieces)p2.el.classList.remove("shadex-live")}),this.glCanvas.addEventListener("webglcontextrestored",()=>{this.lost=!1,this.initGL(),this.progs.clear();for(let p2 of this.pieces)p2.prog=this.program(p2.scene),p2.shown=!1}),this.io=new IntersectionObserver(entries=>{for(let e of entries){let p2=this.pieces.find(x=>x.el===e.target);p2&&(p2.visible=e.isIntersecting)}},{rootMargin:"120px"}),this.ro=new ResizeObserver(entries=>{for(let e of entries){let p2=this.pieces.find(x=>x.el===e.target);p2&&(p2.cssW=p2.el.clientWidth,p2.cssH=p2.el.clientHeight)}this.stillDrawn=!1}),this.opts.debug&&this.showHud(!0),this.raf=requestAnimationFrame(this.frame)}initGL(){let gl=this.gl;this.parallel=gl.getExtension("KHR_parallel_shader_compile");let dbg=gl.getExtension("WEBGL_debug_renderer_info");this.gpu=String(dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)),this.vao=gl.createVertexArray(),gl.bindVertexArray(this.vao),gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()),gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW),gl.enableVertexAttribArray(0),gl.vertexAttribPointer(0,2,gl.FLOAT,!1,0,0)}add(el,scene2,opts={}){this.remove(el),getComputedStyle(el).position==="static"&&(el.style.position="relative"),el.classList.add("shadex-piece");let canvas=document.createElement("canvas");canvas.className="shadex-canvas",canvas.setAttribute("aria-hidden","true"),el.prepend(canvas);let ctx=canvas.getContext("2d",{alpha:!1}),piece={el,name:opts.name??scene2.name,scene:scene2,prog:this.program(scene2),canvas,ctx,visible:!1,scale:opts.scale??1,cssW:el.clientWidth,cssH:el.clientHeight,shown:!1};return this.pieces.push(piece),this.io.observe(el),this.ro.observe(el),this.stillDrawn=!1,piece}scan(scenes,root=document){root.querySelectorAll("[data-shadex]").forEach(el=>{let s=scenes[el.dataset.shadex??""];s&&this.add(el,s,{name:el.dataset.shadex,scale:el.dataset.shadexScale?parseFloat(el.dataset.shadexScale):void 0})})}remove(el){let i=this.pieces.findIndex(p3=>p3.el===el);if(i<0)return;this.pieces[i].canvas.remove(),el.classList.remove("shadex-piece","shadex-live"),this.io.unobserve(el),this.ro.unobserve(el),this.pieces.splice(i,1)}destroy(){cancelAnimationFrame(this.raf);for(let p2 of[...this.pieces])this.remove(p2.el);this.io.disconnect(),this.ro.disconnect(),this.hud?.remove();let gl=this.gl;if(gl)for(let pr of this.progs.values())pr.program&&gl.deleteProgram(pr.program);this.progs.clear()}maxScale(){return+(this.opts.maxScale*TIER_SCALE[this.tier]).toFixed(2)}get currentTier(){return this.tier}setTier(t){if(t!==this.tier){this.tier=t,this.tierChanges++,this.scale=Math.min(this.scale,this.maxScale());for(let p2 of this.pieces){let n=this.program(p2.scene);n!==p2.prog&&(p2.next=n)}this.stillDrawn=!1}}program(scene2){let source=wrapFragment(compile(applyQuality(scene2,this.tier),"export").source),cached=this.progs.get(source);if(cached)return cached;let prog={key:source,program:null,state:"compiling",started:performance.now(),ms:0,uTime:null,uRes:null,source};this.progs.set(source,prog);let gl=this.gl;if(!gl)return prog.state="error",prog.error="WebGL2 no disponible",prog;let sh=(type,src)=>{let s=gl.createShader(type);return gl.shaderSource(s,src),gl.compileShader(s),s},vs=sh(gl.VERTEX_SHADER,VERT),fs=sh(gl.FRAGMENT_SHADER,source),p2=gl.createProgram();return gl.bindAttribLocation(p2,0,"a"),gl.attachShader(p2,vs),gl.attachShader(p2,fs),gl.linkProgram(p2),prog.program=p2,this.parallel?prog.shaders=[vs,fs]:this.finish(prog,vs,fs),prog}finish(prog,vs,fs){let gl=this.gl,p2=prog.program;gl.getProgramParameter(p2,gl.LINK_STATUS)?(prog.state="ready",prog.uTime=gl.getUniformLocation(p2,"iTime"),prog.uRes=gl.getUniformLocation(p2,"iResolution")):(prog.state="error",prog.error=fs&&gl.getShaderInfoLog(fs)||gl.getProgramInfoLog(p2)||"Error de compilaci\xF3n",console.error("[shadex] ",prog.error)),prog.ms=Math.round(performance.now()-prog.started),vs&&gl.deleteShader(vs),fs&&gl.deleteShader(fs)}poll(){if(!(!this.parallel||!this.gl)){for(let prog of this.progs.values())if(!(prog.state!=="compiling"||!prog.program)&&this.gl.getProgramParameter(prog.program,this.parallel.COMPLETION_STATUS_KHR)){let sh=prog.shaders??[];this.finish(prog,sh[0],sh[1])}}}adapt(dt,now){if(this.opts.quality!=="auto"||!dt||dt>250)return;let budget=1e3/this.opts.targetFps;if(this.frameTimes.push(dt),this.frameTimes.length<30)return;let avg=this.frameTimes.reduce((a,b)=>a+b,0)/this.frameTimes.length;if(this.frameTimes=[],avg>budget*1.3&&this.scale>this.opts.minScale)this.scale=Math.max(this.opts.minScale,+(this.scale-.1).toFixed(2)),this.lastDrop=now,this.slowWindows=0;else if(avg>budget*1.3){if(++this.slowWindows>=3&&this.opts.tier==="auto"&&this.tierChanges<2){let i=TIERS.indexOf(this.tier);i<TIERS.length-1&&(this.setTier(TIERS[i+1]),this.scale=Math.min(this.maxScale(),this.opts.minScale+.15)),this.slowWindows=0}}else avg<budget*1.08&&this.scale<this.maxScale()&&now-this.lastDrop>6e3?(this.scale=Math.min(this.maxScale(),+(this.scale+.05).toFixed(2)),this.slowWindows=0):this.slowWindows=0}stats(){return{gpu:this.gpu,fps:this.fps,scale:this.scale,tier:this.tier,dpr:Math.min(window.devicePixelRatio||1,this.opts.maxDpr),parallelCompile:!!this.parallel,maxFragmentUniformVectors:this.gl?this.gl.getParameter(this.gl.MAX_FRAGMENT_UNIFORM_VECTORS):0,pieces:this.pieces.map(p2=>({name:p2.name,visible:p2.visible,state:p2.prog.state,compileMs:p2.prog.ms,px:[p2.canvas.width,p2.canvas.height],error:p2.prog.error}))}}showHud(on){if(!on){this.hud?.remove(),this.hud=null;return}this.hud||(this.hud=document.createElement("div"),this.hud.className="shadex-hud",document.body.append(this.hud),this.renderHud())}renderHud(){if(!this.hud)return;let s=this.stats(),esc=x=>x.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),fpsCls=s.fps>=this.opts.targetFps*.9?"ok":s.fps>=30?"w":"e";this.hud.innerHTML=`<button type="button" aria-label="Ocultar diagn\xF3stico">\u2715</button><b>Shadex</b> \xB7 <span class="${fpsCls}">${s.fps} fps</span> \xB7 calidad ${s.tier} \xB7 escala ${s.scale.toFixed(2)} \xB7 dpr ${s.dpr}<br>GPU: ${esc(s.gpu||"\u2014")}<br>compilaci\xF3n ${s.parallelCompile?"en segundo plano":"bloqueante"} \xB7 m\xE1x. uniforms ${s.maxFragmentUniformVectors}<br>`+s.pieces.map(p2=>`${p2.visible?"\u25CF":"\u25CB"} ${esc(p2.name)}: ${p2.state==="ready"?`<span class="ok">${p2.compileMs} ms</span> \xB7 ${p2.px[0]}\xD7${p2.px[1]}`:p2.state==="error"?'<span class="e">error</span>':'<span class="w">compilando\u2026</span>'}`).join("<br>"),this.hud.querySelector("button")?.addEventListener("click",()=>this.showHud(!1))}};function makeLayer(shape,shade,o={}){return{id:newId(),name:o.name??`${SHAPES[shape].label} ${SHADES[shade].label.toLowerCase()}`,visible:o.visible??!0,shape:{type:shape,params:{...defaults(SHAPES[shape].params),...o.shape}},shade:{type:shade,params:{...defaults(SHADES[shade].params),...o.shade},palette:o.palette??["#2f6bff","#7fd4ff","#ffffff"]},warp:o.warp??{amount:.04,scale:1.5,speed:.15},deform:{...defaultDeform(),...o.deform},mask:{...defaultMask(),...o.mask},morph:{...defaultMorph(),...o.morph},fusion:{...defaultFusion(),...o.fusion},repeat:{...defaultRepeat(),...o.repeat},stack:{...defaultStack(),...o.stack},chroma:{...defaultChroma(),...o.chroma},color:{...defaultColor(),...o.color},group:o.group??null,transform:{x:0,y:0,rotation:0,scale:1,blur:0,...o.transform},blend:o.blend??(shade==="glow"?"add":"normal"),opacity:o.opacity??1}}function makeLight(o={}){return{id:newId(),name:"Luz",enabled:!0,kind:"radial",x:.3,y:.3,radius:.45,aspect:1,rotation:0,intensity:1.2,color:"#bfe9ff",height:.35,orbit:.12,speed:.35,phase:0,role:"both",...o}}function makeGroup(o={}){return{id:newId(),name:"S\xEDmbolo",x:0,y:0,rotation:0,scale:1,spin:0,count:1,mode:"radial",spacing:.3,scaleStep:1,...o}}var pt=(x,y,radius,color)=>({x,y,radius,color}),off=pt(0,0,0,"#000000"),finish=(f={})=>({exposure:1,tonemap:.8,contrast:1.04,saturation:1.05,vignette:.18,grain:.22,linear:1,tonemapMode:0,...f}),scene=(name,aspect,bg,layers,f,speed=1,lights=[])=>({shadex:"0.1",name,speed,aspect,radius:22,background:bg,lights,field:{warp:0,detail:0,speed:1},groups:[],layers,anims:{},finish:finish(f)}),PRESETS={hopf:()=>{let fib=makeLayer("hopf","glow",{name:"Fibras de Hopf",palette:["#5b2bff","#38c8ff","#eef8ff"],warp:{amount:0,scale:1,speed:0},shape:{count:40,rings:2,latitude:.95,spread:.35,size:.13,thickness:.0028,tilt:.7,spin:.12,flow:.06,depth:.75},shade:{intensity:.85,core:1.1,fill:.15,halo:.12,edge:.15,flow:.04}}),sc=scene("Fibraci\xF3n de Hopf",1.6,{base:"#03020a",drift:.06,points:[pt(.1,.1,.55,"#160a3a"),pt(-.5,-.3,.4,"#06142e"),off,off]},[fib],{vignette:.3,tonemap:.85,grain:.16});return sc.anims={[`${fib.id}.shape.latitude`]:{min:.7,max:1.25,speed:.08,phase:.4,ease:"apple",hold:.2}},sc},nudo:()=>{let knot=makeLayer("knot","silk",{name:"Nudo (3, 2)",palette:["#4a0b3a","#ff4f8a","#ffd9a8"],warp:{amount:0,scale:1,speed:0},shape:{family:0,p:3,q:2,c:3,size:.27,tube:.42,thickness:.022,tilt:.55,spin:.22,phase:.8,segments:120},shade:{light:.9,sheen:1.4,gloss:34,shadow:.75,rim:.7,opacity:1,flow:.05}});return scene("Nudo t\xF3rico",1.6,{base:"#07030a",drift:.08,points:[pt(.3,.3,.5,"#2a0a24"),pt(-.45,-.3,.45,"#120a2a"),off,off]},[knot],{vignette:.3,tonemap:.8},1,[makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.05,rotation:-.6,intensity:1.6,color:"#ffffff",height:.5,orbit:.9,speed:.2,aspect:.5}),makeLight({name:"C\xE1lida",x:-.35,y:.3,radius:.5,intensity:.8,color:"#ffc6a0",orbit:.1,speed:.3})])},nebulosa:()=>{let sky=makeLayer("field","solid",{name:"Cielo (campo)",palette:["#010208","#0b1c46","#3f6cbc"],warp:{amount:0,scale:1,speed:0},shape:{scale:1.1,octaves:4,gain:.5,warp:.3,stages:1,speed:.025,level:-1,contrast:1.7,relief:.15,bias:.25,biasAngle:1.571,seed:11},shade:{shading:.15,sheen:.05,opacity:1,flow:0}}),stars=makeLayer("particles","glow",{name:"Estrellas",palette:["#6f8fff","#cfe0ff","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{density:26,size:.75,amount:.2,twinkle:.5,speed:.01,seed:4,spikes:1.1},shade:{intensity:1.4,core:1.6,fill:.2,halo:.06,edge:0,flow:0,falloff:2}}),cliffs=makeLayer("field","lit",{name:"Acantilados (campo)",palette:["#3a1407","#d8682a","#ffe2b8"],warp:{amount:0,scale:1,speed:0},transform:{x:0,y:-.06,rotation:0,scale:1,blur:0},shape:{scale:2.2,octaves:7,gain:.52,warp:.22,stages:2,speed:.02,level:.5,contrast:1.4,relief:1.6,bias:-1.5,biasAngle:1.571,seed:3},shade:{flow:0,opacity:1,surface:1.3,ambient:.45,lightTint:.4,bevel:.05,depth:1.2,volume:0,texture:.35,texScale:26,specular:.5,gloss:20,edge:1.4,edgeWidth:.01,rimVar:.7,rimHot:.9,bands:0,glowSamples:0,emission:1.1,inner:.08,outer:.1,bounce:.45,shadow:0,shadowDist:.05}});return scene("Nebulosa",1.8,{base:"#02030a",drift:.04,points:[pt(0,.4,.6,"#0a1840"),off,off,off]},[sky,stars,cliffs],{vignette:.32,tonemap:1,tonemapMode:1,exposure:1,grain:.18},1,[makeLight({name:"Brillo del borde",x:.1,y:.25,radius:.9,aspect:.45,intensity:1.6,color:"#ffc58a",height:.6,orbit:.25,speed:.12}),makeLight({name:"Azul",x:-.5,y:.2,radius:.5,intensity:.7,color:"#8fb6ff",orbit:.1,speed:.2})])},pulso:()=>{let ring=makeLayer("field","glow",{name:"Anillo fractal",palette:["#2a0b6a","#7a5cff","#c9f6ff"],warp:{amount:0,scale:1,speed:0},shape:{scale:3.2,octaves:5,gain:.55,warp:.35,stages:1,speed:.2,level:.5,contrast:1,relief:0,bias:-2.2,biasAngle:1.571,seed:21,biasShape:1},shade:{intensity:1.5,core:1.3,fill:0,halo:.45,edge:0,flow:.15,falloff:2},chroma:{amount:.45,spectral:0},color:{mode:"cosine",freq:1,spread:.33}}),sc=scene("Pulso",1.6,{base:"#020108",drift:.05,points:[pt(0,0,.35,"#0e0630"),off,off,off]},[ring],{vignette:.35,tonemap:1,tonemapMode:2,exposure:1.2,grain:.14}),loop={speed:.35,phase:0,ease:"outQuart",hold:.15,loop:!0};return sc.anims={[`${ring.id}.transform.scale`]:{min:.2,max:1.7,...loop},[`${ring.id}.opacity`]:{min:1,max:0,...loop,ease:"linear"}},sc},arcoiris:()=>{let bow=makeLayer("ribbon","glow",{name:"Arco\xEDris",palette:["#ff2a3c","#ff6a4a","#ffd6c8"],warp:{amount:.01,scale:1.2,speed:.1},transform:{x:0,y:-.28,rotation:1.571,scale:1.35,blur:0},deform:{polar:1,polarScale:1},shape:{count:7,width:.011,frequency:0,amplitude:0,spread:.026,twist:0,speed:0,seed:0,extent:.45,taper:.9},shade:{intensity:1,core:1,fill:.2,halo:.25,edge:0,flow:0,falloff:1},chroma:{amount:.25,spectral:.8}}),sc=scene("Arco\xEDris suave",1.6,{base:"#06070f",drift:.05,points:[pt(0,-.2,.55,"#141a3a"),pt(.5,.35,.35,"#1a0f2a"),off,off]},[bow],{vignette:.28,tonemap:1,tonemapMode:3,exposure:1.3,grain:.15});return sc.anims={[`${bow.id}.shape.extent`]:{min:.12,max:.47,speed:.12,phase:.2,ease:"apple",hold:.35}},sc},nudo35:()=>{let knot=makeLayer("knot","silk",{name:"Nudo (3, 5)",palette:["#06243a","#1fa3c4","#e6fbff"],warp:{amount:0,scale:1,speed:0},shape:{family:0,p:3,q:5,c:3,size:.28,tube:.36,thickness:.02,tilt:.45,spin:.16,phase:.8,segments:170,fillets:.9,turns:3,colorBy:2},shade:{light:1.1,sheen:1.3,gloss:40,shadow:.7,rim:.8,opacity:1,flow:0}});return scene("Nudo (3, 5)",1.6,{base:"#02070c",drift:.06,points:[pt(-.3,.25,.5,"#06202e"),pt(.45,-.3,.4,"#0a0f24"),off,off]},[knot],{vignette:.3,tonemap:.9,tonemapMode:1},1,[makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.06,rotation:.7,intensity:1.5,color:"#ffffff",height:.5,orbit:.9,speed:.18,aspect:.5}),makeLight({name:"Cian",x:.3,y:.3,radius:.5,intensity:.8,color:"#9be8ff",orbit:.12,speed:.25})])},espejo:()=>{let trip=makeLayer("accum","emit",{name:"Espejo fractal",palette:["#3a1a6a","#cc66cc","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:0,geoA:0,geoB:0,steps:64,speed:1,scale:1,camX:-.36,camY:-.2,fisheye:0,spin:0,radius:.175,twist:1,glitch:1,planes:1},shade:{flow:0,intensity:1.15,base:.22,mirror:.9,spec:1.2,opacity:1},color:{mode:"cosine",freq:1,spread:.3}});return scene("Espejo fractal",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1,saturation:1.05,vignette:0,grain:.06,linear:0})},membranas:()=>{let trip=makeLayer("accum","emit",{name:"Celos\xEDa transl\xFAcida",palette:["#0a0705","#b9a48c","#fff1dc"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:1,geoA:1,geoB:0,steps:64,speed:1.5,scale:1,camX:0,camY:0,fisheye:1,spin:.375,thick:.0125,twist:0,glitch:0},shade:{flow:0,intensity:1.4,base:1,mirror:.25,spec:1.1,opacity:1}});return scene("Celos\xEDa transl\xFAcida",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1.05,tonemap:.4,contrast:1.05,saturation:1,vignette:.35,grain:.08,linear:0})},celosiagrad:()=>{let trip=makeLayer("accum","emit",{name:"Celos\xEDa graduada",palette:["#06070c","#9fb4c8","#fff4e2"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:1,geoA:1,geoB:0,steps:64,speed:1.3,scale:1,camX:0,camY:0,fisheye:1,spin:.3,thick:.0125,twist:.15,glitch:0},shade:{flow:0,intensity:1.45,base:1,mirror:.25,spec:1.1,grade:.75,gradeMode:1,gradeAngle:2.2,opacity:1}});return scene("Celos\xEDa graduada",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1.05,tonemap:.4,contrast:1.08,saturation:1.1,vignette:.35,grain:.07,linear:0})},espejofuego:()=>{let trip=makeLayer("accum","emit",{name:"Espejo de fuego",palette:["#120402","#c2401a","#ffe2a8"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:0,geoA:0,geoB:0,steps:64,speed:.8,scale:1.1,camX:-.3,camY:-.15,spin:.2,twist:1,glitch:.7,size:.24,radius:.15,planes:.8,thick:.013},shade:{flow:.02,intensity:1.2,base:.25,mirror:.9,spec:1.2,grade:.65,gradeMode:0,gradeAngle:1.57,opacity:1},color:{mode:"cosine",freq:1,spread:.3}});return scene("Espejo de fuego",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1.05,tonemap:.4,contrast:1.05,saturation:1.05,vignette:.3,grain:.07,linear:0})},estrellas:()=>{let trip=makeLayer("accum","emit",{name:"Nido de estrellas",palette:["#0a0f30","#7d97ff","#fff3dd"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:2,geoA:0,geoB:0,steps:60,speed:1,scale:1,camX:0,camY:0,spin:.1,iter:13,fade:.73,tighten:0,twist:0,glitch:0},shade:{flow:0,intensity:1.1,base:1,mirror:.1,spec:.6,opacity:1}});return scene("Nido de estrellas",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.05,saturation:1.05,vignette:.2,grain:.06,linear:0})},marabajo:()=>{let sea=makeLayer("accum","emit",{name:"Mar desde abajo",palette:["#06345e","#0f7898","#f5fadc"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:3,geoA:9,geoB:0,steps:70,speed:.6,scale:1,camX:0,camY:.22,twist:0,glitch:0,bubbles:1,shafts:1},shade:{flow:0,intensity:1.25,base:1,mirror:0,spec:.8,opacity:1}});return scene("Mar desde abajo",1.6,{base:"#041a30",drift:0,points:[off,off,off,off]},[sea],{exposure:1,tonemap:.3,contrast:1.05,saturation:1.05,vignette:.3,grain:.06,linear:0})},celosiaespejo:()=>{let trip=makeLayer("accum","emit",{name:"Accidente en celos\xEDa",palette:["#0c2a4a","#5fb0d8","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:0,geoA:1,geoB:0,steps:64,speed:.8,scale:.4,camX:-.3,camY:-.15,twist:.8,glitch:.85,radius:.15},shade:{flow:.02,intensity:1.1,base:.25,mirror:.9,spec:1.3,opacity:1},color:{mode:"cosine",freq:1,spread:.25}});return scene("Accidente en celos\xEDa",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1,saturation:1.05,vignette:.1,grain:.06,linear:0})},dadoespejo:()=>{let trip=makeLayer("accum","emit",{name:"Dado en espejo",palette:["#4a1f0a","#e0a050","#fff6e8"],warp:{amount:0,scale:1,speed:0},shape:{repeat:1,reading:0,geoA:6,geoB:0,steps:64,speed:1,scale:1,size:.3,spin:.25,twist:2.4,glitch:.35,radius:.1},shade:{flow:.03,intensity:1.2,base:.3,mirror:.85,spec:1.4,opacity:1},color:{mode:"cosine",freq:1.2,spread:.2}});return scene("Dado en espejo",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1,saturation:1.05,vignette:.1,grain:.06,linear:0})},transmuta:()=>{let trip=makeLayer("accum","emit",{name:"Tubos \u2194 cajas",palette:["#20103a","#9a6cf0","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:0,geoA:0,geoB:4,morph:.5,union:.3,fold:0,form:.55,steps:64,speed:.8,scale:1.1,camX:-.3,camY:-.15,twist:1,glitch:.9,size:.26,radius:.16,shafts:.7},shade:{flow:.02,intensity:1.15,base:.3,mirror:.85,spec:1.2,opacity:1},color:{mode:"cosine",freq:1,spread:.33}}),sc=scene("Tubos \u2194 cajas",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1,saturation:1.05,vignette:.1,grain:.06,linear:0});return sc.anims={[`${trip.id}.shape.morph`]:{min:0,max:1,speed:.12,phase:0,ease:"apple",hold:.25}},sc},membranasmar:()=>{let trip=makeLayer("accum","emit",{name:"Membranas del mar",palette:["#02121e","#2e8fb0","#f2fbe0"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:1,geoA:0,geoB:0,steps:64,speed:1,scale:1.3,fisheye:.6,spin:.2,twist:.4,glitch:0,wave:.9,radius:.15,thick:.014,bubbles:.7,shafts:1.1},shade:{flow:0,intensity:1.4,base:1,mirror:.3,spec:1.1,opacity:1}});return scene("Membranas del mar",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1.05,tonemap:.4,contrast:1.05,saturation:1.05,vignette:.3,grain:.07,linear:0})},nidogiroide:()=>{let trip=makeLayer("accum","emit",{name:"Estrellas en giroide",palette:["#0b0a2a","#ff7ad1","#fff3dd"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,reading:2,geoA:2,geoB:0,steps:60,speed:1,scale:1.4,spin:.15,twist:.6,glitch:.3,radius:.12,iter:13,fade:.74,tighten:.8},shade:{flow:0,intensity:1.2,base:1,mirror:.1,spec:.6,opacity:1}});return scene("Estrellas en giroide",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.05,saturation:1.05,vignette:.2,grain:.06,linear:0})},vuelo:()=>{let trip=makeLayer("accum","emit",{name:"Vuelo por el fractal",palette:["#5e3618","#97a0aa","#f2c457"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,path:2,reading:3,geoA:10,geoB:0,steps:92,speed:1,scale:1,twist:0,glitch:0,light:0,ao:.8,reflect:.45,edges:0,fisheye:0},shade:{flow:0,intensity:1.25,base:1,mirror:.25,spec:1.2,opacity:1}});return scene("Vuelo por el fractal",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},pasillo:()=>{let trip=makeLayer("accum","emit",{name:"Pasillo abstracto",palette:["#140a05","#b5784a","#ffe2b4"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,path:1,reading:3,geoA:11,geoB:0,steps:100,speed:1,scale:1,twist:0,glitch:0,light:0,ao:.7,edges:.9,reflect:0},shade:{flow:0,intensity:1.3,base:1,mirror:.3,spec:1.4,opacity:1}});return scene("Pasillo abstracto",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},cubos:()=>{let trip=makeLayer("accum","emit",{name:"Campo de cubos transl\xFAcidos",palette:["#000000","#c8642a","#ffe8a8"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,path:0,reading:1,memMode:1,geoA:12,geoB:0,steps:56,speed:3,scale:1,size:.24,disorder:.5,thick:.035,blur:.6,fisheye:1,spin:.375,twist:0,glitch:0},shade:{flow:0,intensity:1.5,base:1,mirror:.15,spec:.5,opacity:1}});return scene("Campo de cubos transl\xFAcidos",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},bloques:()=>{let trip=makeLayer("accum","emit",{name:"Bloques subdivididos",palette:["#1a0e06","#d9733a","#ffd9b0"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,path:3,reading:3,geoA:13,geoB:0,steps:96,speed:1,scale:1,disorder:.5,twist:0,glitch:0,light:1,ao:.8,shadow:.8,sss:.8,reflect:.3,fisheye:.35},shade:{flow:0,intensity:1.15,base:1,mirror:.2,spec:1.1,opacity:1}});return scene("Bloques subdivididos",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},pasilloespejo:()=>{let trip=makeLayer("accum","emit",{name:"Pasillo en espejo",palette:["#1a0d3a","#b46cd8","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{repeat:0,path:1,reading:0,geoA:11,geoB:0,steps:64,speed:.6,scale:.8,twist:.25,glitch:.35,facet:.4,mirrorGain:4.5},shade:{flow:.02,intensity:1.15,base:.3,mirror:.9,spec:1.2,opacity:1},color:{mode:"cosine",freq:1,spread:.3}});return scene("Pasillo en espejo",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[trip],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},anillos:()=>{let w=makeLayer("weave","emit",{name:"Anillos espectrales",palette:["#08108a","#3f8cff","#ffffff"],warp:{amount:0,scale:1,speed:0},shape:{motif:0,scale:8,iterate:3,drift:.25,scroll:.5,flow:0,coverage:0,relief:0,ink:0,anim:1},shade:{flow:0,intensity:1.6,base:1,mirror:0,spec:0,opacity:1}});return scene("Anillos espectrales",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[w],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},perspex:()=>{let w=makeLayer("weave","silk",{name:"Telara\xF1a de perspex",palette:["#0a0302","#d0461a","#ffd27a"],warp:{amount:0,scale:1,speed:0},shape:{motif:1,scale:4,web:.07,iterate:1,scroll:0,coverage:0,relief:2.5,ink:.7,anim:1},shade:{light:1.3,sheen:1,gloss:32,shadow:.6,rim:.5,opacity:1,flow:0}}),sc=scene("Telara\xF1a de perspex",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[w],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0});return sc.anims={[`${w.id}.transform.rotation`]:{min:0,max:6.283,speed:.02,phase:0,ease:"linear",hold:0,loop:!0}},sc},flujo:()=>{let w=makeLayer("weave","glow",{name:"Hebras de flujo",palette:["#3a1a7a","#ff7a59","#ffe9a8"],warp:{amount:0,scale:1,speed:0},shape:{motif:2,scale:30,width:.04,strands:5,iterate:1,scroll:.05,coverage:1,relief:0,ink:0,anim:1},shade:{intensity:1.2,core:1.1,fill:.7,halo:.15,edge:0,flow:0,falloff:0},color:{mode:"cosine",freq:3,spread:.4}});return scene("Hebras de flujo",1.6,{base:"#05030a",drift:0,points:[off,off,off,off]},[w],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},subdivision:()=>{let w=makeLayer("weave","holo",{name:"Subdivisi\xF3n aleatoria",palette:["#2a1a3a","#9a8ce0","#fff4ea"],warp:{amount:0,scale:1,speed:0},shape:{motif:3,scale:3,margin:.35,iterate:1,scroll:.1,coverage:0,relief:2,ink:.4,anim:.5},shade:{flow:.03,base:.3,film:.75,thickness:1.4,bands:.35,bandFreq:9,bandAngle:.8,sparkle:.4,sparkleSize:.005,gloss:1,opacity:1}});return scene("Subdivisi\xF3n aleatoria",1.6,{base:"#07060c",drift:0,points:[off,off,off,off]},[w],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0},1,[makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.08,rotation:.7,intensity:1.3,color:"#ffffff",height:.5,orbit:.9,speed:.2,aspect:.5})])},telarana:()=>{let w=makeLayer("weave","emit",{name:"Telara\xF1a iterada",palette:["#06121e","#2fa3c4","#f4fbff"],warp:{amount:0,scale:1,speed:0},shape:{motif:1,scale:5,web:.08,iterate:3,drift:.18,scroll:.2,flow:.3,coverage:0,relief:1.5,ink:.5,anim:.7},shade:{flow:0,intensity:1.2,base:1,mirror:.4,spec:1,opacity:1}});return scene("Telara\xF1a iterada",1.6,{base:"#000000",drift:0,points:[off,off,off,off]},[w],{exposure:1,tonemap:.3,contrast:1.02,saturation:1.05,vignette:.2,grain:.06,linear:0})},dado:()=>{let die=makeLayer("volume","holo",{name:"Dado hologr\xE1fico",palette:["#1d1a3a","#8c8fd8","#f4f2ff"],warp:{amount:0,scale:1,speed:0},shape:{kind:1,size:.2,round:.22,thick:.1,cells:3,yaw:.7,pitch:.55,spin:.35,tumble:.25,fov:2.2,speed:0,glow:0,steps:64},shade:{flow:.05,base:.25,film:.85,thickness:1.5,bands:.45,bandFreq:10,bandAngle:.8,sparkle:.55,sparkleSize:.005,gloss:1.1,opacity:1}});return scene("Dado hologr\xE1fico",1.6,{base:"#07070f",drift:.05,points:[pt(-.35,.25,.45,"#1c1640"),pt(.4,-.3,.4,"#0d2232"),off,off]},[die],{vignette:.28,tonemap:.9,tonemapMode:1},1,[makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.08,rotation:.6,intensity:1.4,color:"#ffffff",height:.5,orbit:.9,speed:.2,aspect:.5})])},celosia:()=>{let lat=makeLayer("volume","glass",{name:"Celos\xEDa de vidrio",palette:["#03060c","#1f3d58","#cfe8ff"],warp:{amount:0,scale:1,speed:0},shape:{kind:4,size:.22,round:.3,thick:.22,cells:3,yaw:.6,pitch:.5,spin:.2,tumble:.15,fov:2.2,speed:0,glow:0,steps:80},shade:{flow:0,transparency:.3,refraction:.3,fresnel:1,highlight:1.5,iridescence:.15,tint:.1,dispersion:.9}});return scene("Celos\xEDa de vidrio",1.6,{base:"#0a0c14",drift:.12,points:[pt(-.45,.3,.45,"#ff6a3d"),pt(.5,-.25,.45,"#3d7bff"),pt(.1,.45,.3,"#ffd34d"),pt(-.2,-.45,.35,"#b44dff")]},[lat],{vignette:.22,tonemap:.85})},tunel:()=>{let tun=makeLayer("volume","glow",{name:"T\xFAnel de cajas",palette:["#2a0006","#ff2436","#ffd7cc"],warp:{amount:0,scale:1,speed:0},shape:{kind:6,size:.2,round:.35,thick:.05,cells:3,yaw:0,pitch:0,spin:.08,tumble:0,fov:1.6,speed:.5,glow:.18,steps:72},shade:{intensity:1.3,core:.5,fill:.9,halo:.2,edge:.2,flow:0,falloff:0}});return scene("T\xFAnel de cajas",1.6,{base:"#040103",drift:.03,points:[pt(0,0,.3,"#200208"),off,off,off]},[tun],{vignette:.35,tonemap:1,tonemapMode:2,exposure:1.1})},giroide:()=>{let gy=makeLayer("volume","silk",{name:"Giroide",palette:["#2b0f2a","#d4568f","#ffe1ee"],warp:{amount:0,scale:1,speed:0},shape:{kind:5,size:.24,round:.2,thick:.12,cells:2,yaw:.3,pitch:.4,spin:.2,tumble:.2,fov:2.2,speed:0,glow:0,steps:80},shade:{light:2.2,sheen:1.1,gloss:30,shadow:.8,rim:.9,opacity:1,flow:.05}});return scene("Giroide",1.6,{base:"#0c050c",drift:.05,points:[pt(.3,.3,.45,"#2a0c24"),pt(-.4,-.3,.4,"#140a24"),off,off]},[gy],{vignette:.3,tonemap:.85,tonemapMode:1},1,[makeLight({name:"Rosa",x:.3,y:.3,radius:.5,intensity:.9,color:"#ffb3d1",orbit:.15,speed:.25})])},laminas:()=>{let hole=makeLayer("circle","solid",{name:"Hueco",visible:!1,shape:{radius:.075},warp:{amount:0,scale:1,speed:0}}),flower=makeLayer("superformula","lit",{name:"Flor en l\xE1minas",palette:["#14062e","#7a5cff","#e9e2ff"],warp:{amount:0,scale:1,speed:0},shape:{size:.27,m:6,n1:.9,n2:3,n3:3},shade:{surface:1.1,ambient:.16,lightTint:.5,bevel:.025,depth:1.4,volume:.25,specular:.9,gloss:40,edge:1,edgeWidth:.006,rimVar:.4,rimHot:.5,glowSamples:40,glowInner:.9,inner:.07,glowOuter:.9,outer:.08,shadow:0},fusion:{with:hole.id,op:"subtract",smooth:.02},stack:{count:6,dx:.016,dy:-.012,scale:1.07,rotate:.07,fade:.62,hue:.32,irid:.55,iridScale:6,iridSpeed:.25}}),sc=scene("L\xE1minas iridiscentes",1.6,{base:"#05030d",drift:.07,points:[pt(.35,.25,.5,"#1c0f45"),pt(-.45,-.3,.45,"#0a1433"),off,off]},[hole,flower],{vignette:.28,tonemap:.85},1,[makeLight({name:"Principal",x:.3,y:.3,radius:.5,intensity:1.3,color:"#e6e0ff",orbit:.12,speed:.3}),makeLight({name:"Rosa",x:-.35,y:-.25,radius:.4,intensity:.8,color:"#ff5fb0",orbit:.1,speed:-.35,phase:2}),makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.04,rotation:-.5,intensity:1.4,color:"#ffffff",height:.5,orbit:.85,speed:.18,aspect:.55})]);return sc.anims={[`${flower.id}.stack.rotate`]:{min:-.12,max:.12,speed:.1,phase:.5,ease:"apple",hold:.15},[`${flower.id}.shape.n1`]:{min:.5,max:2.2,speed:.14,phase:0,ease:"spring",hold:.25}},sc},mosaico:()=>{let cell=makeLayer("superformula","lit",{name:"Teselas",palette:["#03181c","#1fb5a8","#d8fff6"],warp:{amount:0,scale:1,speed:0},shape:{size:.062,m:6,n1:1.6,n2:2.2,n3:2.2},shade:{surface:1.2,ambient:.15,lightTint:.6,bevel:.012,depth:1.6,volume:.5,specular:1,gloss:48,edge:1,edgeWidth:.004,rimVar:.3,rimHot:.5,glowSamples:24,glowInner:.8,inner:.03,glowOuter:.7,outer:.035,shadow:.35,shadowDist:.012},repeat:{mode:"hex",spacing:.15,limit:0}}),sc=scene("Mosaico hexagonal",1.6,{base:"#010a0c",drift:.06,points:[pt(.3,.2,.6,"#04262a"),pt(-.5,-.3,.5,"#06121f"),off,off]},[cell],{vignette:.35,tonemap:.85},1,[makeLight({name:"Turquesa",x:.25,y:.2,radius:.35,intensity:1.4,color:"#8ffff0",orbit:.3,speed:.25}),makeLight({name:"\xC1mbar",x:-.3,y:-.2,radius:.3,intensity:1,color:"#ffb46b",orbit:.25,speed:-.2,phase:3})]);return sc.field={warp:.03,detail:.2,speed:.6},sc.anims={[`${cell.id}.shape.n1`]:{min:.8,max:2.4,speed:.12,phase:.3,ease:"apple",hold:.25}},sc},esfera:()=>{let PX=.0024330900243309003,K=1.2383*PX,focus=(name,x,y,sx,sy,rot,int,color,role,orbit=0,speed=0)=>makeLight({name,x:+(x*PX).toFixed(4),y:+(y*PX).toFixed(4),radius:+(sx*K).toFixed(4),aspect:+(sy/sx).toFixed(3),rotation:-rot,intensity:int,color,height:.3,orbit,speed,phase:0,role}),sphere=makeLayer("circle","lit",{name:"Esfera",palette:["#04132f","#179efa","#8ce6ff"],warp:{amount:0,scale:1,speed:0},shape:{radius:+(145*PX).toFixed(4)},shade:{flow:0,opacity:1,surface:.35,ambient:.08,lightTint:1.5,bevel:0,depth:0,volume:0,texture:0,texScale:18,specular:0,gloss:30,edge:.75,edgeWidth:+(1.7*PX).toFixed(4),rimVar:.7,rimHot:.3,bands:0,glowSamples:48,glowInner:2.2,inner:+(52*PX).toFixed(4),glowOuter:4.4,outer:+(74*PX).toFixed(4),emission:.85,bounce:.5,shadow:0,shadowDist:.03}}),sc=scene("Esfera Apple",734/411,{base:"#010205",drift:0,points:[pt(0,0,0,"#000000"),pt(0,0,0,"#000000"),pt(0,0,0,"#000000"),pt(0,0,0,"#000000")]},[sphere],{tonemap:.9,vignette:0,grain:.1,contrast:1,saturation:1.05,linear:0,exposure:1.2},1,[focus("Foco A",96,91,86,43,-.55,1.75,"#0a61f2","edge",11*PX,.45*.18),focus("Foco B",-112,-45,52,81,.85,.55,"#0a61f2","edge",8*PX,.24*.18),focus("Foco C",20,-108,110,32,.2,.25,"#0a61f2","edge"),focus("Interior 1",68,58,100,75,-.45,1,"#032e8a","surface"),focus("Interior 2",-70,-30,115,55,.7,1,"#021440","surface"),focus("Interior 3",25,-92,58,90,-.25,1,"#033357","surface")]);return sc.field={warp:+(15*PX).toFixed(4),detail:.25,speed:.18},sc},liquido:()=>{let lit=o=>({surface:1.25,ambient:.2,bevel:.02,depth:1.2,volume:.6,texture:0,texScale:18,specular:1.2,gloss:64,edge:1,edgeWidth:.008,bands:0,emission:.85,inner:.08,outer:.06,bounce:.5,shadow:.3,shadowDist:.03,flow:0,opacity:1,...o}),drops=makeLayer("orb","lit",{name:"Gotas",palette:["#0a0c2a","#5a6bff","#eef1ff"],shape:{count:4,radius:.13,spacing:.2,falloff:.9,float:.04,speed:.6},shade:lit({volume:0,bevel:0}),fusion:{copies:!0,smooth:.11},transform:{x:-.32,y:0,rotation:.15,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),morph=makeLayer("polygon","lit",{name:"Tri\xE1ngulo \u2192 c\xEDrculo",palette:["#2a0a24","#ff4f9a","#ffe0ee"],shape:{sides:3,radius:.2,roundness:.03},shade:lit({bevel:.035,depth:1.8,volume:.3,texture:.15,texScale:30}),morph:{to:"circle",params:{radius:.17},amount:0},transform:{x:.45,y:.02,rotation:0,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),sc=scene("Fusi\xF3n l\xEDquida",1.6,{base:"#04040d",drift:.08,points:[pt(-.3,.3,.5,"#121a4a"),pt(.45,-.25,.45,"#2a0b2a"),off,off]},[drops,morph],{tonemap:.85,vignette:.28,grain:.18},1,[makeLight({name:"Principal",x:-.35,y:.38,radius:.55,intensity:1.3,color:"#dfe8ff",height:.35,orbit:.12,speed:.3}),makeLight({name:"Magenta",x:.5,y:-.32,radius:.4,intensity:.9,color:"#ff4fa8",height:.25,orbit:.12,speed:-.35,phase:2}),makeLight({name:"Barrido",kind:"sweep",x:0,y:0,radius:.045,rotation:-.55,intensity:1.7,color:"#ffffff",height:.5,orbit:.95,speed:.2,aspect:.5,phase:0})]);return sc.anims={[`${drops.id}.shape.spacing`]:{min:.1,max:.3,speed:.22,phase:0,ease:"spring",hold:.25},[`${morph.id}.morph.amount`]:{min:0,max:1,speed:.2,phase:0,ease:"apple",hold:.35},[`${morph.id}.transform.rotation`]:{min:-.4,max:.4,speed:.1,phase:.5,ease:"smooth",hold:0}},sc},flor:()=>{let g=makeGroup({name:"P\xE9talos",count:8,mode:"radial",spin:.12}),maskSrc=makeLayer("circle","solid",{name:"M\xE1scara (c\xEDrculo)",visible:!1,shape:{radius:.44},warp:{amount:0,scale:1,speed:0}}),ribbon=makeLayer("ribbon","glow",{name:"Cinta enmascarada",palette:["#3d1bff","#b04bff","#ffd1f4"],shape:{count:3,width:.05,frequency:2.2,amplitude:.16,spread:.09,twist:.7,speed:.3,seed:8},shade:{intensity:1.1,core:.9,fill:.35,halo:.5,edge:.9,flow:.1},deform:{twist:1.6,twistRadius:.5},mask:{source:maskSrc.id,feather:.01},warp:{amount:.02,scale:1.5,speed:.1},opacity:.9}),petal=makeLayer("box","lit",{name:"P\xE9talo",palette:["#1a0b2e","#ff5aa8","#ffe1f0"],group:g.id,shape:{width:.2,height:.075,corner:.037},shade:{surface:1.2,ambient:.2,bevel:.03,depth:1.6,volume:.3,texture:0,specular:1,gloss:36,edge:1.1,edgeWidth:.006,bands:0,emission:.8,inner:.05,outer:.05,bounce:.4,shadow:.35,shadowDist:.025,flow:0,opacity:1},transform:{x:.25,y:0,rotation:0,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),core=makeLayer("circle","lit",{name:"Centro",palette:["#20103a","#ffb347","#fff4d6"],shape:{radius:.085},shade:{surface:1.3,ambient:.25,bevel:.02,depth:1.5,volume:.9,texture:.4,texScale:50,specular:1.2,gloss:48,edge:1,edgeWidth:.006,bands:0,emission:.9,inner:.04,outer:.06,bounce:.6,shadow:.4,shadowDist:.02,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}}),sc=scene("Flor de luz",1,{base:"#07040f",drift:.08,points:[pt(.3,.35,.5,"#2a0f45"),pt(-.4,-.35,.45,"#0c0f2e"),off,off]},[maskSrc,ribbon,petal,core],{tonemap:.85,vignette:.3,grain:.18},1,[makeLight({name:"Rosa",x:.3,y:.3,radius:.5,intensity:1.3,color:"#ffc2e6",height:.3,orbit:.2,speed:.4}),makeLight({name:"Azul",x:-.3,y:-.25,radius:.45,intensity:1,color:"#7fa8ff",height:.25,orbit:.15,speed:-.3,phase:3})]);return sc.groups=[g],sc.anims={[`${ribbon.id}.deform.twist`]:{min:-2.2,max:2.2,speed:.12,phase:.85,ease:"apple",hold:.15},[`${petal.id}.shape.width`]:{min:.14,max:.26,speed:.25,phase:0,ease:"spring",hold:.2}},sc},materiallab:()=>scene("Esfera de luz",1,{base:"#020309",drift:.08,points:[pt(.3,.35,.45,"#081430"),pt(-.4,-.35,.4,"#060a1a"),off,off]},[makeLayer("circle","lit",{name:"Esfera",palette:["#060a1e","#2a62ff","#d4f3ff"],shape:{radius:.3},shade:{surface:1.5,ambient:.16,bevel:0,depth:0,volume:.85,texture:0,specular:.7,gloss:24,edge:1.2,edgeWidth:.011,bands:0,emission:.85,inner:.2,outer:.07,bounce:.45,shadow:0,shadowDist:.05,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}})],{tonemap:.9,vignette:.25,grain:.18},1,[makeLight({name:"Luz principal",x:.22,y:.24,radius:.42,intensity:1.4,color:"#cfeeff",height:.3,orbit:.12,speed:.3}),makeLight({name:"Franja verde",kind:"linear",x:.05,y:-.05,radius:.06,rotation:.85,intensity:.9,color:"#2cff6e",height:.25,orbit:.08,speed:.22,phase:2}),makeLight({name:"Rosa",x:-.28,y:.12,radius:.22,aspect:.7,intensity:.8,color:"#ff3fa8",height:.3,orbit:.1,speed:.4,phase:4})]),bisel:()=>scene("Emblema biselado",1.35,{base:"#0b0a10",drift:.06,points:[pt(.35,.3,.5,"#241a30"),pt(-.5,-.3,.5,"#111424"),off,off]},[makeLayer("box","lit",{name:"Placa",palette:["#14121c","#3b3550","#9e95c7"],shape:{width:1.05,height:.66,corner:.09},shade:{surface:.6,ambient:.22,bevel:.035,depth:1.4,volume:0,texture:.25,texScale:40,specular:.5,gloss:30,edge:.7,edgeWidth:.008,bands:0,emission:.5,inner:.06,outer:.05,bounce:.4,shadow:.5,shadowDist:.04,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}}),makeLayer("polygon","lit",{name:"Hex\xE1gono",palette:["#3a1a08","#d9822b","#ffe2a8"],shape:{sides:6,radius:.22,roundness:.025},shade:{surface:1,ambient:.25,bevel:.06,depth:2.2,volume:.15,texture:.35,texScale:22,specular:1.3,gloss:40,edge:1.3,edgeWidth:.007,bands:0,emission:.9,inner:.05,outer:.06,bounce:.6,shadow:.6,shadowDist:.05,flow:0,opacity:1},transform:{x:0,y:0,rotation:.26,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}})],{tonemap:.85,vignette:.3,grain:.2,contrast:1.06},1,[makeLight({name:"C\xE1lida",x:-.35,y:.32,radius:.5,intensity:1.3,color:"#ffd29a",height:.28,orbit:.22,speed:.35}),makeLight({name:"Fr\xEDa",x:.42,y:-.25,radius:.4,intensity:.9,color:"#7fb4ff",height:.22,orbit:.18,speed:-.28,phase:3})]),silvana:()=>scene("Silvana",1.9,{base:"#010512",drift:.12,points:[pt(.6,.3,.6,"#0838c8"),pt(-.7,-.3,.5,"#041046"),pt(.3,-.45,.4,"#0a52ff"),pt(.95,.1,.35,"#1a6dff")]},[makeLayer("ribbon","glow",{name:"Velo de luz",palette:["#0624d8","#1d6bff","#5cc8ff"],shape:{count:2,width:.16,frequency:1.1,amplitude:.22,spread:.18,twist:.7,speed:.18,seed:4},shade:{intensity:.75,core:.3,fill:.3,halo:.55,edge:1,flow:.05},transform:{x:.1,y:.02,rotation:.38,scale:1,blur:.004},opacity:.9}),makeLayer("ribbon","glow",{name:"Hilos brillantes",palette:["#1f5bff","#4ab4ff","#c9efff"],shape:{count:4,width:.006,frequency:1.25,amplitude:.2,spread:.035,twist:.4,speed:.22,seed:9},shade:{intensity:1.1,core:1.1,fill:.2,halo:.4,edge:.4,flow:.08},transform:{x:.12,y:-.02,rotation:.42,scale:1,blur:0}})],{vignette:.25}),hyprant:()=>scene("Hyprant OS",1.9,{base:"#eef2fc",drift:.1,points:[pt(.6,.3,.6,"#d8e2ff"),pt(-.5,-.4,.5,"#f7f3ff"),pt(.8,-.35,.35,"#cbd8ff"),off]},[makeLayer("ribbon","silk",{name:"Seda transl\xFAcida",palette:["#4d6bff","#9566ff","#55c6ff"],shape:{count:3,width:.13,frequency:1.3,amplitude:.2,spread:.11,twist:.85,speed:.15,seed:12},shade:{light:1.2,sheen:1.3,gloss:22,shadow:.5,rim:.9,opacity:.75,flow:.06},transform:{x:.35,y:.05,rotation:.3,scale:1,blur:.003}}),makeLayer("ribbon","solid",{name:"L\xEDneas finas",palette:["#4f6dff","#8c6bff","#38b6ff"],shape:{count:5,width:.0035,frequency:1.35,amplitude:.2,spread:.028,twist:.2,speed:.17,seed:12},shade:{shading:0,sheen:0,opacity:.55,flow:.05},transform:{x:.35,y:.02,rotation:.3,scale:1,blur:0}})],{tonemap:.3,vignette:0,grain:.15,contrast:1}),paix:()=>scene("Paix Studio",1.9,{base:"#2a0748",drift:.15,points:[pt(.35,.25,.55,"#c41f8f"),pt(.85,.35,.4,"#ff7a3d"),pt(-.7,-.2,.6,"#4b14a8"),pt(.1,-.5,.4,"#e0368f")]},[makeLayer("ribbon","silk",{name:"Pliegue grande",palette:["#5a0a5e","#e01f7c","#ff6f6a"],shape:{count:1,width:.3,frequency:.9,amplitude:.28,spread:0,twist:.9,speed:.12,seed:21},shade:{light:.7,sheen:.9,gloss:16,shadow:.9,rim:.35,opacity:.95,flow:.04},transform:{x:.35,y:.05,rotation:.35,scale:1,blur:.004}}),makeLayer("ribbon","silk",{name:"Pliegue claro",palette:["#b0157a","#ff4f9a","#ff9a5c"],shape:{count:1,width:.16,frequency:1.1,amplitude:.22,spread:0,twist:.85,speed:.15,seed:34},shade:{light:1,sheen:1.1,gloss:22,shadow:.85,rim:.4,opacity:.85,flow:.06},transform:{x:.45,y:-.12,rotation:.55,scale:1,blur:.002}})],{tonemap:.6,saturation:1.12}),pairtial:()=>scene("Pairtial",1.35,{base:"#030206",drift:.08,points:[pt(.2,0,.45,"#3a1203"),pt(-.4,.3,.5,"#0d0814"),pt(.5,-.3,.3,"#2a0c02"),off]},[makeLayer("arc","glow",{name:"Arcos de luz",palette:["#ff3d00","#ff7a1a","#ffc27a"],shape:{count:3,radius:.62,thickness:.01,spacing:.08,length:.62,speed:.06,seed:11},shade:{intensity:1.4,core:1.2,fill:.25,halo:.8,edge:.3,flow:.04},transform:{x:-.25,y:-.38,rotation:.2,scale:1,blur:.002}}),makeLayer("arc","glow",{name:"Arco cruzado",palette:["#ff4a00","#ff9a3c","#ffe3b8"],shape:{count:2,radius:.5,thickness:.008,spacing:.06,length:.5,speed:-.05,seed:27},shade:{intensity:1.2,core:1.1,fill:.2,halo:.7,edge:.2,flow:.03},transform:{x:.45,y:.35,rotation:3.6,scale:1,blur:.002}}),makeLayer("blob","solid",{name:"N\xFAcleo",palette:["#ff6a10","#ffa850","#ffe2b0"],shape:{radius:.06,wobble:.1,lobes:3,speed:.4},shade:{shading:0,sheen:0,opacity:.8},transform:{x:.2,y:.05,rotation:0,scale:1,blur:.12},blend:"add"}),makeLayer("particles","glow",{name:"Polvo",palette:["#ff8a3c","#ffc890","#ffffff"],shape:{density:60,size:.8,amount:.12,twinkle:.7,speed:.03,seed:4},shade:{intensity:1.2,core:1,fill:.6,halo:.25,edge:0,flow:0},warp:{amount:0,scale:1,speed:0},opacity:.7})],{vignette:.35,contrast:1.08}),glass:()=>scene("Glass",1.9,{base:"#060607",drift:.06,points:[pt(.55,.3,.55,"#3b3d44"),pt(-.5,.35,.45,"#1b1c21"),pt(.1,-.5,.4,"#101013"),off]},[makeLayer("orb","glass",{name:"Esferas de cristal",palette:["#25262c","#b4b8c2","#ffffff"],shape:{count:3,radius:.3,spacing:.34,falloff:.85,float:.015,speed:.35},shade:{transparency:.55,refraction:.16,fresnel:2,highlight:.8,iridescence:.05,tint:.05,flow:0},transform:{x:.38,y:-.05,rotation:-.15,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}})],{saturation:.2,vignette:.3,tonemap:.7}),lazo:()=>scene("Lazo iridiscente",1.6,{base:"#f7f7fa",drift:.1,points:[pt(.3,.25,.45,"#ffe9f6"),pt(-.4,-.3,.45,"#eef0ff"),off,off]},[makeLayer("ribbon","silk",{name:"Lazo",palette:["#ff7a1a","#ff4fd8","#4a6bff"],shape:{count:2,width:.17,frequency:2,amplitude:.2,spread:.12,twist:.95,speed:.15,seed:7},shade:{light:1.3,sheen:1.8,gloss:30,shadow:.45,rim:1.2,opacity:.8,flow:.12},warp:{amount:.08,scale:1.2,speed:.12}})],{tonemap:.4,vignette:0,grain:.12,saturation:1.1}),blank:()=>scene("Sin t\xEDtulo",1.6,{base:"#07080f",drift:.1,points:[pt(.4,.3,.5,"#1b2a6b"),pt(-.5,-.3,.45,"#2a0f4a"),off,off]},[makeLayer("ribbon","glow",{name:"Cinta de luz"})])};function validateScene(v){let s=v;return!s||typeof s!="object"||!Array.isArray(s.layers)||!s.background||!s.finish||!Array.isArray(s.background.points)||s.background.points.length!==4?null:migrate(s)}window.Shadex={ShadexPage,PRESETS,validateScene};})();
