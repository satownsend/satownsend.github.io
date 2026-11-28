(function(){
  const yardPrefix = 'yard.';
  const empty = {record:null,photo:null};

  function read(url, recordParam){
    return {record:url.searchParams.get(recordParam) || null,photo:url.searchParams.get('photo') || null};
  }

  function address(url, route, recordParam){
    const next = new URL(url);
    for(const [name,value] of [[recordParam,route.record],['photo',route.photo]]){
      if(value) next.searchParams.set(name,value);
      else next.searchParams.delete(name);
    }
    return next;
  }

  async function yardPhotoRef(key){
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
    return yardPrefix + Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('');
  }

  function init(options){
    const recordParam = options.recordParam || 'record';
    let active = {...empty};
    let ready = false, applying = false, closing = false, generation = 0;
    let notice, focusBeforeOpen;
    const copyTimers = new WeakMap();

    const Location = () => new URL(location.href);
    const target = route => address(Location(),route,recordParam);
    const relative = url => url.pathname + url.search + url.hash;

    function message(text, signIn = false){
      notice?.remove();
      notice = null;
      if(!text) return;
      notice = document.createElement('aside');
      notice.className = 'record-link-notice';
      const status = document.createElement('span');
      status.setAttribute('role','status');
      status.textContent = text;
      notice.append(status);
      if(signIn && options.signIn){
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ghost tiny';
        button.textContent = 'Sign in';
        button.onclick = options.signIn;
        notice.append(button);
      }
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'ghost tiny';
      close.textContent = 'Dismiss';
      close.onclick = () => message('');
      notice.append(close);
      document.body.append(notice);
    }

    async function copy(route, button){
      const url = target(route).href;
      try {
        await navigator.clipboard.writeText(url);
        if(!button) return;
        clearTimeout(copyTimers.get(button));
        button.textContent = 'Link copied';
        const status = button.nextElementSibling;
        if(status?.classList.contains('record-link-status')) status.textContent = 'Link copied';
        copyTimers.set(button,setTimeout(() => {
          button.textContent = 'Copy link';
          if(status?.classList.contains('record-link-status')) status.textContent = '';
        },1600));
      } catch {
        window.prompt('Copy this link:',url);
      }
    }

    function copyControl(anchor, getLink, label){
      if(!anchor) return null;
      const controls = document.createElement('span');
      controls.className = 'record-link-control';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ghost tiny';
      button.textContent = 'Copy link';
      button.setAttribute('aria-label',label);
      button.onclick = () => {
        const route = getLink();
        if(route) copy(route,button);
      };
      const status = document.createElement('span');
      status.className = 'record-link-status';
      status.setAttribute('role','status');
      controls.append(button,status);
      anchor.after(controls);
      return button;
    }

    copyControl(options.recordAnchor,() => active.record && {...empty,record:active.record},'Copy link to record');
    const photoButton = copyControl(options.photoAnchor,() => active.photo && {...empty,photo:active.photo},'Copy link to photo');

    function write(route, replace = false){
      const before = relative(Location());
      const after = relative(target(route));
      active = route;
      if(before === after) return;
      const state = {...history.state};
      if(!replace) state.recordLinksParent = before;
      history[replace ? 'replaceState' : 'pushState'](state,'',after);
    }

    function showRecord(id){
      if(applying || !id || id === active.record) return;
      ++generation;
      if(!active.record && !active.photo) focusBeforeOpen = document.activeElement;
      message('');
      write({record:id,photo:null},!!active.record);
    }

    function showPhoto(key, yard = false){
      if(applying || !key) return;
      const version = ++generation;
      if(!active.record && !active.photo) focusBeforeOpen = document.activeElement;
      message('');
      const save = photo => {
        if(version !== generation || !options.photoOpen()) return;
        if(photoButton) photoButton.disabled = false;
        write({record:active.record,photo},!!active.photo);
      };
      if(!yard){
        save(key);
        return;
      }
      if(photoButton) photoButton.disabled = true;
      yardPhotoRef(key).then(save).catch(() => {
        if(version === generation) message('This browser could not generate a private photo link.');
      });
    }

    async function restore(){
      if(!ready) return;
      const version = ++generation;
      const route = read(Location(),recordParam);
      const old = active;
      if(route.record === old.record && route.photo === old.photo){
        if(!route.record && !route.photo) message('');
        return;
      }
      message('');
      applying = true;
      try {
        if(old.photo !== route.photo || old.record !== route.record){
          if(options.photoOpen()) options.closePhoto();
          active.photo = null;
        }
        if(old.record !== route.record){
          if(options.recordOpen?.()) options.closeRecord();
          active.record = null;
          if(route.record && options.openRecord?.(route.record)) active.record = route.record;
          else if(route.record) message('This record could not be found. It may have been removed or is unavailable.');
        }
      } finally {
        applying = false;
      }
      if(!route.photo){
        if(!route.record && focusBeforeOpen?.isConnected) focusBeforeOpen.focus({preventScroll:true});
        return;
      }
      if(route.photo.startsWith(yardPrefix) && options.hasYardAccess && !options.hasYardAccess()){
        message('Sign in to open this yard photo.',true);
        return;
      }
      let found;
      try { found = await options.findPhoto(route.photo); } catch {}
      if(version !== generation) return;
      if(!found){
        message('This photo could not be found. It may have been removed or is unavailable.');
        return;
      }
      applying = true;
      try {
        active.photo = route.photo;
        options.openPhoto(found);
        if(photoButton) photoButton.disabled = false;
      } finally {
        applying = false;
      }
    }

    const observer = new MutationObserver(() => {
      if(!ready || applying || closing) return;
      const route = {
        record:options.recordOpen?.() ? active.record : null,
        photo:options.photoOpen() ? active.photo : null,
      };
      if(route.record === active.record && route.photo === active.photo) return;
      ++generation;
      active = route;
      message('');
      const to = relative(target(route));
      if(history.state?.recordLinksParent === to){
        closing = true;
        history.back();
      } else {
        write(route,true);
      }
      if(!route.record && !route.photo && focusBeforeOpen?.isConnected) focusBeforeOpen.focus({preventScroll:true});
    });
    for(const modal of [options.recordModal,options.photoModal]){
      if(modal) observer.observe(modal,{attributes:true,attributeFilter:['style','class']});
    }
    options.photoModal.addEventListener('error', event => {
      if(active.photo && options.photoOpen() && /^(IMG|VIDEO)$/.test(event.target.tagName)){
        message('The linked photo could not be loaded. It may have been removed from storage.');
      }
    },true);
    window.addEventListener('popstate',() => {
      closing = false;
      restore();
    });

    return {
      showRecord, showPhoto,
      copyRecord: (id,button) => id && copy({...empty,record:id},button),
      start(){ ready = true; return restore(); },
    };
  }

  if(typeof module === 'object' && module.exports) module.exports = {read,address,yardPhotoRef};
  else window.RecordLinks = {init,yardPhotoRef,yardPrefix};
})();
