import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=liquido'); await pg.waitForTimeout(1500);
console.log('start:', await pg.inputValue('.sx-name'));
// morph layer: fusion/transform section + eased animation controls
await pg.click('.sx-layer >> text=Triángulo → círculo'); await pg.waitForTimeout(300);
await pg.locator('summary:has-text("Fusión, booleanas")').scrollIntoViewIfNeeded();
const ease = await pg.locator('.sx-field:has(.sx-field__label:text-matches("^Mezcla")) .sx-anim select[title="Curva de movimiento"]').inputValue();
console.log('morph amount ease:', ease);
await pg.screenshot({ path: 'out/u1.png' });
// change easing to bounce
await pg.selectOption('.sx-field:has(.sx-field__label:text-matches("^Mezcla")) .sx-anim select', 'bounce'); await pg.waitForTimeout(300);
// drops: fusion copies select
await pg.click('.sx-layer >> text=Gotas'); await pg.waitForTimeout(300);
await pg.locator('summary:has-text("Fusión, booleanas")').scrollIntoViewIfNeeded();
console.log('drops copies:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Copias")) select').inputValue());
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Copias")) select', 'sep'); await pg.waitForTimeout(500);
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Copias")) select', 'fuse'); await pg.waitForTimeout(500);
// fuse drops with the morph layer
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Combinar con la capa")) select', { label: 'Triángulo → círculo' }); await pg.waitForTimeout(600);
await pg.screenshot({ path: 'out/u2.png' });
// add sweep light
await pg.click('.sx-chip >> text=Barrido'); await pg.waitForTimeout(500);
await pg.screenshot({ path: 'out/u3.png' });
// export shadertoy compiles in a fresh embed
await pg.click('.sx-btn--primary'); const emb = await pg.inputValue('.sx-code');
const fs = await import('fs'); fs.writeFileSync('out/embed3.html', `<!doctype html><body style="margin:0;padding:20px;background:#ddd;width:640px">${emb}</body>`);
const p3 = await b.newPage({ viewport: { width: 680, height: 480 } }); p3.on('console', m => { if(m.type()==='error') errs.push('EMBED '+m.text().slice(0,800)); });
await p3.goto('file:///home/claude/shadex/out/embed3.html'); await p3.waitForTimeout(1500); await p3.screenshot({ path: 'out/u4.png' });
// old v0.3 scene (no ease/morph/fusion) imports fine
const old = { shadex:'0.1', name:'Vieja', speed:1, aspect:1.6, radius:22, background:{ base:'#000000', drift:0.1, points:[{x:0,y:0,radius:0.5,color:'#223366'},{x:0,y:0,radius:0,color:'#000000'},{x:0,y:0,radius:0,color:'#000000'},{x:0,y:0,radius:0,color:'#000000'}]}, lights:[], groups:[], anims:{ 'Lx.opacity': {min:0,max:1,speed:0.3,phase:0} },
  layers:[{ id:'Lx', name:'Cinta', visible:true, shape:{type:'ribbon',params:{}}, shade:{type:'glow',params:{},palette:['#2f6bff','#7fd4ff','#ffffff']}, warp:{amount:0,scale:1,speed:0}, deform:{twist:0,twistRadius:.5,bend:0,wave:0,waveFreq:6,waveSpeed:1,pinch:0}, mask:{source:null,invert:false,feather:0}, group:null, transform:{x:0,y:0,rotation:0,scale:1,blur:0}, blend:'add', opacity:1 }],
  finish:{ exposure:1, tonemap:.8, contrast:1, saturation:1, vignette:.2, grain:.2 } };
await pg.keyboard.press('Escape'); await pg.locator('.sx-modal').evaluate(n => n.remove()).catch(()=>{});
await pg.click('.sx-btn[title="Importar JSON"]'); await pg.fill('.sx-modal .sx-code', JSON.stringify(old)); await pg.click('.sx-modal .sx-btn--primary'); await pg.waitForTimeout(800);
console.log('imported:', await pg.inputValue('.sx-name'), '| error overlay hidden:', await pg.locator('.sx-error').isHidden());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
