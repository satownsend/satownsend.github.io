// Illustrative planning inputs in feet. These are editable starting assumptions,
// not species growth rates, mature sizes, or probabilities.
export const DEFAULT_MAP_FEET = 306;
export const PROFILES = {
  tree:      {label:'Deciduous tree', height:14, width:9, heightRate:1.5, widthRate:1.2},
  evergreen: {label:'Evergreen tree', height:12, width:7, heightRate:1.0, widthRate:0.6},
  shrub:     {label:'Shrub', height:4, width:4, heightRate:0.35, widthRate:0.4},
  perennial: {label:'Perennial', height:2, width:2, heightRate:0.1, widthRate:0.15},
};

export function profileFor(plant){
  const category = String(plant.category || '').toLowerCase();
  if(category === 'tree') return 'tree';
  if(category.includes('conifer') || category.includes('evergreen')) return 'evergreen';
  if(category === 'perennial' || category === 'annual') return 'perennial';
  return 'shrub';
}

export function mappedPlants(plants, saved){
  const pins = new Map();
  const inventory = new Set(plants.filter(p => !p.dead && !p.wishlist).map(p => p.id));
  for(const plant of Array.isArray(saved) ? saved : []){
    const pos = plant?.mapPos;
    if(!inventory.has(plant?.id) || !pos) continue;
    if([pos.x,pos.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)){
      pins.set(plant.id, {x:pos.x,y:pos.y});
    }
  }
  return pins;
}

export function dimensions(profile, draft, years){
  const height = draft.height ?? profile.height;
  const width = draft.width ?? profile.width;
  const heightRate = draft.heightRate ?? profile.heightRate;
  const widthRate = draft.widthRate ?? profile.widthRate;
  const growth = Math.max(0,years);
  const range = (base, rate) => ({
    now:base, low:base + rate * growth * 0.5,
    mid:base + rate * growth, high:base + rate * growth * 1.5,
  });
  return {height:range(height,heightRate),width:range(width,widthRate),heightRate,widthRate};
}

export function calendarColor(calendar, month){
  const active = calendar.filter(entry => entry.s <= entry.e
    ? month >= entry.s && month <= entry.e
    : month >= entry.s || month <= entry.e);
  return active.find(entry => entry.k === 'bloom') ||
    active.find(entry => ['foliage','evergreen','bare'].includes(entry.k)) || null;
}
