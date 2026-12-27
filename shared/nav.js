/* Shared navigation for pages with a #siteNav mount. */
(function(){
  const HOME = {href:'/', label:'Home', key:'home'};
  const COLLECTIONS = [
    {href:'/backyard/', label:'Backyard', key:'backyard'},
    {href:'/cats/', label:'Cats', key:'cats'},
    {href:'/photography/', label:'Photography', key:'photography'},
    {href:'/instruments/', label:'Instruments', key:'instruments'},
    {href:'/beer/', label:'Beer', key:'beer'},
  ];
  const BACKYARD = [
    COLLECTIONS[0],
    {href:'/plants/#dashboard', label:'Plants', key:'plants'},
    {href:'/plants/#weather', label:'Weather', key:'weather'},
    {href:'/plants/#calendar', label:'Care calendar', key:'calendar'},
    {href:'/plants/#year', label:'Seasons', key:'year'},
    {href:'/yard-3d/', label:'Yard in 3D', key:'yard-3d'},
    {href:'/backyard-year/', label:'Backyard year', key:'backyard-year'},
    {href:'/wildlife/', label:'Wildlife', key:'wildlife'},
  ];
  const TOOLS = [
    {href:'/photo-frame/', label:'Photo Frame', key:'photo-frame'},
    {href:'/app/', label:'Install App', key:'app'},
  ];
  const SLIDESHOWS = [
    {href:'/all-slideshow/', label:'All photos'},
    {href:'/plants-slideshow/', label:'Plants'},
    {href:'/beer-slideshow/', label:'Beer'},
    {href:'/instruments-slideshow/', label:'Instruments'},
    {href:'/wildlife-slideshow/', label:'Wildlife'},
    {href:'/cats-slideshow/', label:'Cats'},
    {href:'/photography-slideshow/', label:'Photography'},
  ];

  function pageKey(){
    return location.pathname.split('/')[1].toLowerCase() || HOME.key;
  }

  function backyardKey(){
    const page = pageKey();
    const view = location.hash.slice(1);
    return page === 'plants' && ['weather','calendar','year'].includes(view) ? view : page;
  }

  function link(item, current){
    return `<a href="${item.href}"${current ? ` aria-current="${current}"` : ''}>${item.label}</a>`;
  }

  const CSS = `
  .sitenav{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:14px}
  .sitenav-primary{display:flex;flex-wrap:wrap;align-items:center;gap:2px}
  .sitenav a,.sitenav summary{color:var(--ink);text-decoration:none}
  .sitenav-primary a,.sitenav-brand,.sitenav summary{
    display:flex;align-items:center;gap:8px;min-height:44px;padding:0 9px;border-radius:8px;
  }
  .sitenav a:hover,.sitenav summary:hover{background:var(--panel2,var(--chip))}
  .sitenav a[aria-current],.sitenav details[data-current]>summary{
    color:var(--accent);background:var(--panel2,var(--chip));font-weight:600;
  }
  .sitenav-brand{font-weight:700;letter-spacing:-.02em}
  .sitenav summary{cursor:pointer;list-style:none}
  .sitenav summary::-webkit-details-marker{display:none}
  .sitenav summary::after{content:'';width:.4em;height:.4em;margin-left:3px;border:solid currentColor;
    border-width:0 1px 1px 0;transform:rotate(45deg) translateY(-2px)}
  .sitenav details[open]>summary::after{transform:rotate(225deg)}
  .sitenav-menu{
    position:absolute;top:calc(100% + 4px);right:0;z-index:80;background:var(--panel);
    border:1px solid var(--line2,var(--line));border-radius:10px;padding:5px;
    min-width:180px;max-height:65vh;overflow:auto;box-shadow:var(--shadow);
  }
  .sitenav-menu a,.sitenav-menu #settingsBtn,.sitenav-menu summary{
    display:flex;align-items:center;min-height:44px;padding:0 12px;border-radius:7px;
  }
  .sitenav-menu #settingsBtn{
    width:100%;border:0;background:transparent;color:var(--ink);font:inherit;text-align:left;
  }
  .sitenav-menu #settingsBtn:hover{background:var(--panel2,var(--chip))}
  .sitenav-slides{padding-left:10px}
  .sitenav-mobile{display:none}
  .backyard-nav{display:flex;flex-wrap:wrap;gap:4px 12px;margin:10px 0;font-size:13px}
  .backyard-nav a{color:var(--muted);padding:7px 0;text-decoration:none}
  .backyard-nav a:hover,.backyard-nav a[aria-current]{color:var(--accent);text-decoration:underline;text-underline-offset:4px}
  @media (max-width:760px){
    .sitenav-primary,.sitenav-brand{display:none}
    .sitenav-mobile{display:block}
    .sitenav-menu{right:auto;left:0;max-width:calc(100vw - 32px)}
  }
  `;

  function render(){
    const mount = document.getElementById('siteNav');
    if(!mount) return;
    const css = document.createElement('style');
    css.textContent = CSS;
    document.head.append(css);

    const page = pageKey();
    const inBackyard = BACKYARD.some(item => item.key === page);
    const current = [...BACKYARD, ...COLLECTIONS, ...TOOLS, HOME].find(item => item.key === page);
    const collectionLink = item => link(item, item.key === page ? 'page' :
      item.key === 'backyard' && inBackyard ? 'location' : '');
    const primaryLinks = COLLECTIONS.map(collectionLink).join('');
    const wrap = document.createElement('nav');
    wrap.className = 'sitenav';
    wrap.setAttribute('aria-label','Site');
    wrap.innerHTML = `
      <a class="sitenav-brand" href="/"${page === HOME.key ? ' aria-current="page"' : ''}>satownsend.com</a>
      <div class="sitenav-primary">${primaryLinks}</div>
      <details class="sitenav-mobile">
        <summary>Browse <span class="sitenav-current">${current?.label || HOME.label}</span></summary>
        <div class="sitenav-menu">${link(HOME,page === HOME.key && 'page')}${primaryLinks}</div>
      </details>
      <details class="sitenav-tools"${TOOLS.includes(current) ? ' data-current' : ''}>
        <summary>Tools</summary>
        <div class="sitenav-menu">
          ${TOOLS.map(collectionLink).join('')}
          <details>
            <summary>Slideshows</summary>
            <div class="sitenav-slides">${SLIDESHOWS.map(item => link(item)).join('')}</div>
          </details>
        </div>
      </details>`;
    mount.replaceWith(wrap);

    const settings = document.getElementById('settingsBtn');
    const tools = wrap.querySelector('.sitenav-tools');
    if(settings){
      // Move the existing control so its handlers and settings dialog stay intact.
      tools.querySelector('.sitenav-menu').append(settings);
      settings.addEventListener('click', () => { tools.open = false; });
    }

    const disclosures = [...wrap.children].filter(child => child.tagName === 'DETAILS');
    for(const item of disclosures){
      item.querySelector('summary').addEventListener('click',() => {
        for(const other of disclosures) if(other !== item) other.open = false;
      });
    }
    document.addEventListener('click',event => {
      if(!wrap.contains(event.target)) for(const item of disclosures) item.open = false;
    });
    document.addEventListener('keydown',event => {
      if(event.key !== 'Escape') return;
      const open = disclosures.find(item => item.open);
      if(!open) return;
      open.open = false;
      if(open.contains(event.target)) open.querySelector('summary').focus();
    });
    const desktop = window.matchMedia('(min-width: 761px)');
    desktop.addEventListener('change',event => {
      if(event.matches) wrap.querySelector('.sitenav-mobile').open = false;
    });

    if(!inBackyard) return;
    const local = document.createElement('nav');
    local.setAttribute('aria-label','Backyard');
    local.className = 'backyard-nav';
    local.innerHTML = BACKYARD.map(item => link(item)).join('');
    wrap.after(local);
    const links = [...local.querySelectorAll('a')];
    const currentLabel = wrap.querySelector('.sitenav-current');
    function updateBackyard(){
      const key = backyardKey();
      for(const [index,item] of BACKYARD.entries()){
        if(item.key === key){
          links[index].setAttribute('aria-current','page');
          currentLabel.textContent = item.label;
        } else {
          links[index].removeAttribute('aria-current');
        }
      }
    }
    updateBackyard();
    window.addEventListener('hashchange',updateBackyard);
    window.addEventListener('popstate',updateBackyard);
    document.addEventListener('click',() => queueMicrotask(updateBackyard));
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',render);
  else render();
})();
