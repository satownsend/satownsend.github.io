import {DEFAULT_MAP_FEET, PROFILES, profileFor, mappedPlants, dimensions, calendarColor} from './growth-model.js';

const HYPOTHETICAL = 'scenario:new';
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const fresh = () => ({
  years:5, month:new Date().getMonth()+1, mapFeet:DEFAULT_MAP_FEET,
  selected:HYPOTHETICAL, preset:'tree', drafts:new Map(), view:'compare',
});
// A draft lives only in this page, including across scene and theme changes.
let draft = fresh();

export default {
  async build(ctx){
    const {THREE,scene,data,colors,camera,controls,ui} = ctx;
    ctx.status('Reading the yard map and plant inventory…');
    const [plants, overviews] = await Promise.all([data.plants(), data.overview().catch(() => [])]);
    if(!ctx.alive()) return;
    const texture = await new THREE.TextureLoader().loadAsync(data.imageURL('photos/yard-map.jpg'));
    if(!ctx.alive()){texture.dispose();return;}
    texture.colorSpace = THREE.SRGBColorSpace;
    const inventory = new Map(plants.filter(p => !p.dead && !p.container).map(p => [p.id,p]));
    if(draft.selected !== HYPOTHETICAL && !inventory.has(draft.selected)) draft.selected = HYPOTHETICAL;
    const byId = new Map(overviews.map(o => [o.plantId,o]));
    let stored = [];
    try {stored = JSON.parse(localStorage.getItem('yardDashboard.v4') || '{}')?.plants;} catch {}
    const pins = mappedPlants([...inventory.values()],stored);
    ctx.stage.bloomPass.strength = 0;

    const map = new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:texture}));
    map.rotation.x = -Math.PI/2;
    scene.add(map);
    scene.add(new THREE.HemisphereLight('#ffffff','#655b45',1.5));
    const fill = new THREE.DirectionalLight('#fff7e7',1.3);
    fill.position.set(-35,70,45);
    scene.add(fill);
    const crownGeometry = new THREE.SphereGeometry(1,18,12);
    const trunkGeometry = new THREE.CylinderGeometry(1,1,1,8);
    const ringGeometry = new THREE.RingGeometry(0.95,1,48).rotateX(-Math.PI/2);
    const markerGeometry = new THREE.CircleGeometry(1,16).rotateX(-Math.PI/2);
    const trunkMaterial = new THREE.MeshStandardMaterial({color:'#70513d'});
    const nowColor = colors.light ? '#126579' : '#8be1fa';
    const trialColor = colors.light ? '#804010' : '#ffb669';
    const ringMaterial = new THREE.MeshBasicMaterial({color:nowColor,side:THREE.DoubleSide});
    const rangeMaterial = new THREE.MeshBasicMaterial({color:colors.ink,side:THREE.DoubleSide,transparent:true,opacity:0.55,depthWrite:false});
    const trialMaterial = new THREE.MeshBasicMaterial({color:trialColor,side:THREE.DoubleSide});
    const markerMaterial = new THREE.MeshBasicMaterial({color:colors.accent,side:THREE.DoubleSide});
    const objects = new Map();
    let placing = false;

    const selectedDraft = () => draft.drafts.get(draft.selected) || {};
    const currentPosition = id => pins.get(id) || draft.drafts.get(id)?.position;
    const label = id => id === HYPOTHETICAL ? 'Hypothetical planting' : inventory.get(id)?.name || '';
    const profile = id => PROFILES[id === HYPOTHETICAL ? draft.preset : profileFor(inventory.get(id))];
    const canPlace = () => draft.view !== 'current' && !pins.has(draft.selected);
    const displayFeet = feet => Number(feet.toFixed(1)) + ' ft';

    function updateSelected(values){
      draft.drafts.set(draft.selected,{...selectedDraft(),...values});
      update();
    }
    function place(x,y){
      if(!canPlace()) return;
      placing = false;
      placement.set(false);
      updateSelected({position:{x,y}});
      syncFields();
    }
    ctx.pick(map,{
      accept:() => placing && canPlace(),
      click:hit => place(
        Math.min(1,Math.max(0,hit.point.x/draft.mapFeet + .5)),
        Math.min(1,Math.max(0,hit.point.z/draft.mapFeet + .5)),
      ),
    });

    function makePlant(id){
      const group = new THREE.Group();
      const crownMaterial = new THREE.MeshStandardMaterial({color:'#70af76',transparent:true,opacity:0.85});
      const crown = new THREE.Mesh(crownGeometry,crownMaterial);
      const trunk = new THREE.Mesh(trunkGeometry,trunkMaterial);
      const current = new THREE.Mesh(ringGeometry,ringMaterial);
      const low = new THREE.Mesh(ringGeometry,rangeMaterial);
      const high = new THREE.Mesh(ringGeometry,rangeMaterial);
      const trial = new THREE.Mesh(ringGeometry,trialMaterial);
      const marker = new THREE.Mesh(markerGeometry,markerMaterial);
      group.add(trunk,crown,current,low,high,trial,marker);
      scene.add(group);
      const pickPlant = {
        accept:() => !placing,
        tip:() => `<span class="t-head">${data.esc(label(id))}</span>${id === HYPOTHETICAL ? 'Scenario only' : 'Select to inspect size assumptions'}`,
        click:() => selectPlant(id),
      };
      ctx.pick(crown,pickPlant);
      ctx.pick(trunk,pickPlant);
      ctx.pick(marker,pickPlant);
      const object = {group,crown,trunk,current,low,high,trial,marker};
      objects.set(id,object);
      return object;
    }

    function colorFor(id){
      const known = calendarColor(byId.get(id)?.calendar || [],draft.month);
      if(known) return {color:known.c,bare:known.k === 'bare',source:'Plant AI color calendar'};
      const evergreen = profile(id) === PROFILES.evergreen;
      const winter = [12,1,2].includes(draft.month) && !evergreen;
      const autumn = [9,10,11].includes(draft.month) && !evergreen;
      const shade = winter ? '#9c806c' : autumn ? '#cb854a' : [3,4,5].includes(draft.month) ? '#9ac763' : '#59976c';
      return {color:shade,bare:winter,source:'illustrative seasonal palette'};
    }

    function drawPlant(id, position){
      const mesh = objects.get(id) || makePlant(id);
      const input = draft.drafts.get(id) || {};
      const size = dimensions(profile(id),input,draft.years);
      const future = draft.view !== 'current';
      const comparison = draft.view === 'compare';
      const hypothetical = id === HYPOTHETICAL;
      const h = future ? size.height.mid : size.height.now;
      const w = future ? size.width.mid : size.width.now;
      const season = colorFor(id);
      mesh.group.visible = future || !hypothetical;
      mesh.group.position.set((position.x-.5)*draft.mapFeet,0,(position.y-.5)*draft.mapFeet);
      mesh.crown.material.color.set(season.color);
      mesh.crown.material.opacity = season.bare ? 0.22 : 0.85;
      const crownHeight = h * (profile(id) === PROFILES.shrub ? .85 : .66);
      mesh.crown.position.y = h - crownHeight/2;
      mesh.crown.scale.set(w/2,crownHeight/2,w/2);
      mesh.trunk.position.y = h*.3;
      mesh.trunk.scale.set(Math.max(.2,w*.035),h*.6,Math.max(.2,w*.035));
      mesh.marker.position.y = .45;
      mesh.marker.scale.setScalar(1.25);
      mesh.marker.visible = id === draft.selected;
      function ring(object,diameter,height,visible){
        object.scale.setScalar(diameter/2);
        object.position.y = height;
        object.visible = visible;
      }
      ring(mesh.current,size.width.now,.15,comparison && !hypothetical);
      ring(mesh.low,size.width.low,.22,future && draft.years > 0 && id === draft.selected);
      ring(mesh.high,size.width.high,.27,future && draft.years > 0 && id === draft.selected);
      ring(mesh.trial,w,.32,hypothetical);
    }

    function update(){
      map.scale.set(draft.mapFeet,draft.mapFeet,1);
      for(const [id,object] of objects) if(!currentPosition(id)) object.group.visible = false;
      for(const id of [...inventory.keys(),HYPOTHETICAL]){
        const position = currentPosition(id);
        if(position) drawPlant(id,position);
      }
      const baseCount = [...inventory.keys()].filter(id => currentPosition(id)).length;
      const name = data.esc(label(draft.selected));
      const input = selectedDraft();
      const size = dimensions(profile(draft.selected),input,draft.years);
      const future = draft.view !== 'current';
      const isNew = draft.selected === HYPOTHETICAL;
      const intro = future ? `Growth scenario · +${draft.years} years` : 'Current yard · schematic';
      const location = !currentPosition(draft.selected) ? 'Unplaced' : pins.has(draft.selected) ? 'Saved yard-map pin' : 'Sandbox placement';
      const detail = isNew && !future ? 'Hidden in the current yard view.'
        : `<span class="k">${location} · ${data.esc(colorFor(draft.selected).source)}</span><br>`
        + `${isNew ? 'At planting' : 'Baseline'}: ${displayFeet(size.height.now)} tall (${input.height == null ? 'assumed' : 'measured'}) · ${displayFeet(size.width.now)} wide (${input.width == null ? 'assumed' : 'measured'})`
        + (future && draft.years ? `<br>Scenario range: ${displayFeet(size.height.low)}–${displayFeet(size.height.high)} tall · ${displayFeet(size.width.low)}–${displayFeet(size.width.high)} wide` : '');
      ui.readout(`<strong>${intro}</strong><span class="k">${MONTHS[draft.month-1]} · approx. ${draft.mapFeet} ft across the map · ${baseCount} of ${inventory.size} living in-ground plants mapped</span><br>${name} · ${detail}`);
      ctx.hint(placing ? 'Tap the yard map to place the selected plant' : 'Drag to orbit · pinch or scroll to zoom · tap a canopy to inspect');
    }

    function selectPlant(id){
      draft.selected = id;
      placing = false;
      placement.set(false);
      syncFields();
      update();
    }

    const view = ui.select({label:'View', options:[
      {value:'compare',label:'Compare with current footprints'},
      {value:'current',label:'Current yard'},
      {value:'scenario',label:'Scenario only'},
    ],value:draft.view,onChange:value=>{draft.view=value;selectPlant(draft.selected);}});
    const years = ui.range({label:'Years ahead',min:0,max:10,value:draft.years,format:y=>'+'+y+' years',onInput:y=>{draft.years=y;update();},wide:true});
    years.el.setAttribute('aria-label','Years ahead');
    const month = ui.select({label:'Seasonal color',options:MONTHS.map((label,i)=>({label,value:i+1})),
      value:draft.month,onChange:value=>{draft.month=Number(value);update();}});
    const plant = ui.select({label:'Plant', options:[
      {value:HYPOTHETICAL,label:'Hypothetical planting'},
      ...[...inventory.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>({value:p.id,label:p.name+(pins.has(p.id)?'':' · no saved pin')})),
    ], value:draft.selected,onChange:selectPlant});
    const preset = ui.select({label:'Hypothetical plant type', options:Object.entries(PROFILES).map(([value,p])=>({value,label:p.label})),
      value:draft.preset,onChange:value=>{
        draft.preset=value;
        draft.drafts.set(HYPOTHETICAL,{position:selectedDraft().position});
        syncFields();
        update();
      }});
    const placement = ui.toggle({label:'Place or move on map',value:false,onChange:value=>{placing=value && canPlace();update();}});
    const x = ui.range({label:'West to east',min:0,max:100,value:50,format:v=>v+'%',onInput:v=>place(v/100,y.get()/100)});
    const y = ui.range({label:'North to south',min:0,max:100,value:50,format:v=>v+'%',onInput:v=>place(x.get()/100,v/100)});

    const mapFeet = ui.number({label:'Map width (ft)',min:25,max:1200,value:draft.mapFeet,onChange:value=>{
      draft.mapFeet=value ?? DEFAULT_MAP_FEET;
      syncFields();update();
    }});
    const height = ui.number({label:'Measured height (ft)',min:0.1,max:250,step:0.1,onChange:value=>updateSelected({height:value})});
    const width = ui.number({label:'Measured canopy width (ft)',min:0.1,max:250,step:0.1,onChange:value=>updateSelected({width:value})});
    const heightRate = ui.number({label:'Annual height gain (ft)',min:0,max:10,step:0.05,onChange:value=>updateSelected({heightRate:value})});
    const widthRate = ui.number({label:'Annual canopy width gain (ft)',min:0,max:10,step:0.05,onChange:value=>updateSelected({widthRate:value})});

    const focus = ui.button({label:'Focus selected plant',onClick:()=>{
      const position = currentPosition(draft.selected);
      if(!position) return;
      const target = new THREE.Vector3((position.x-.5)*draft.mapFeet,0,(position.y-.5)*draft.mapFeet);
      const size = dimensions(profile(draft.selected),selectedDraft(),draft.view === 'current' ? 0 : draft.years);
      const extent = Math.max(size.width.high,size.height.high,12);
      target.y = size.height.mid*.4;
      ctx.flyTo(target.clone().add(new THREE.Vector3(extent*.65,extent*1.1,extent*1.9)),target);
    }});

    ui.button({label:'Reset scenario',onClick:()=>{
      draft=fresh();view.value=draft.view;years.set(draft.years);month.value=draft.month;preset.value=draft.preset;
      selectPlant(draft.selected);ctx.stage.goHome();
    }});

    function syncFields(){
      const input = selectedDraft();
      const assumptions = profile(draft.selected);
      const position = currentPosition(draft.selected);
      plant.value = draft.selected;
      preset.closest('label').hidden = draft.selected !== HYPOTHETICAL;
      placement.el.hidden = !canPlace();
      focus.hidden = !position || (draft.view === 'current' && draft.selected === HYPOTHETICAL);
      years.el.disabled = draft.view === 'current';
      x.el.closest('label').hidden = y.el.closest('label').hidden = !canPlace();
      x.set(Math.round((position?.x ?? .5)*100));y.set(Math.round((position?.y ?? .5)*100));
      mapFeet.value = draft.mapFeet;
      for(const [control,key] of [[height,'height'],[width,'width'],[heightRate,'heightRate'],[widthRate,'widthRate']]){
        control.value = input[key] ?? '';
        control.placeholder = String(assumptions[key]);
      }
    }

    ui.legend([
      {color:nowColor,label:'Current canopy footprint',shape:'ring'},
      {color:trialColor,label:'Hypothetical plant footprint',shape:'ring'},
      {color:colors.ink,label:'Selected plant’s low and high scenario widths',shape:'ring'},
    ]);
    ctx.about('<p>Use your saved plant pins or place an unpinned plant in this sandbox. Select <strong>Hypothetical planting</strong> to add one trial plant. Tap the map after choosing Place or move, or move the two position sliders. All changes stay in this page until you reset or reload.</p><p>The aerial map starts at approximately 306 ft across, as in Yard viewpoints. Adjust Map width if you have a better scale. Standard starter sizes and constant annual gains are planning assumptions. Enter a measured height or canopy width where you have one, and adjust the annual gains per plant. Ranges use 50% to 150% of that growth and do not account for uncertainty in starting sizes, soil, weather or pruning.</p><p>Compare outlines today’s canopy beneath the scenario. The current yard view hides the trial plant. Seasonal colors use the plant’s AI color calendar where available and an illustrative palette elsewhere. Canopies show approximate dimensions. The scene does not model shade.</p>');
    const verticalAngle = camera.fov * Math.PI / 360;
    const horizontalAngle = Math.atan(Math.tan(verticalAngle) * camera.aspect);
    const fit = draft.mapFeet * .71 / Math.sin(Math.min(verticalAngle,horizontalAngle));
    camera.position.copy(new THREE.Vector3(.02,.86,.5).normalize().multiplyScalar(Math.min(2600,fit)));
    controls.target.set(0,0,0);
    controls.minDistance = 12;
    controls.maxDistance = 2600;
    syncFields();
    update();
    return {
      snapshotLabel:() => draft.view === 'current'
        ? 'Current yard · schematic · ' + MONTHS[draft.month-1]
        : 'Growth scenario · +' + draft.years + ' years · ' + MONTHS[draft.month-1],
      // Keep shared geometry attached for Stage.clear to dispose even if nothing was placed.
      dispose(){
        if(!objects.size){
          for(const resource of [crownGeometry,trunkGeometry,ringGeometry,markerGeometry,trunkMaterial,ringMaterial,rangeMaterial,trialMaterial,markerMaterial]) resource.dispose();
        }
      },
    };
  },
};
