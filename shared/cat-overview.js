(function(){
  const panels = [...document.querySelectorAll('[data-cat-section]')];
  const nav = document.querySelector('.cat-sections');
  const links = [...nav.querySelectorAll('a')];

  function showSection(){
    const fragment = document.getElementById(location.hash.slice(1));
    const fallback = new URLSearchParams(location.search).has('photo') ? 'photos' : 'overview';
    const section = fragment?.closest('[data-cat-section]')?.id || fallback;
    for(const panel of panels) panel.hidden = panel.id !== section;
    if(section === 'photos') startGallery();
    else stopGallery();
    for(const link of links){
      if(link.hash === '#' + section) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }

  window.addEventListener('hashchange',() => {
    showSection();
    const target = document.getElementById(location.hash.slice(1));
    if(!target?.closest('[data-cat-section]')) return;
    // The browser may try to scroll before revealing a previously hidden panel.
    (target.matches('[data-cat-section]') ? nav : target).scrollIntoView();
  });
  window.addEventListener('popstate',showSection);
  showSection();

  function renderRecentPhotos(){
    const status = $('#cat-recent-status');
    const photos = state.photos.filter(photo => photo.key && photo.date && !photo.hideFromGallery && !isVideo(photo.key))
      .sort((a,b) => b.date.localeCompare(a.date)).slice(0,6);
    $('#cat-recent-photos').replaceChildren(...photos.map(photo => {
      const link = document.createElement('a');
      link.href = '?photo=' + encodeURIComponent(photo.key) + '#photos';
      const label = photo.title || photo.caption || PhotoSections.catNames(photo.category).join(' and ') || 'Cat photo';
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      const url = r2PublicUrl(photo.key.split('/').map(encodeURIComponent).join('/'));
      image.src = url + '.thumb.jpg';
      image.addEventListener('error',() => { image.src = url; },{once:true});
      link.append(image,label);
      return link;
    }));
    status.hidden = photos.length > 0;
    status.textContent = 'No recent photos to show.';
  }

  document.addEventListener('photo-gallery-loaded',renderRecentPhotos);
  renderRecentPhotos();

  function renderCare(){
    $('#cat-upcoming-care').hidden = $('#cat-overview-fountain').hidden && $('#cat-overview-medical').hidden;
  }

  document.addEventListener('cat-upcoming-care-changed',renderCare);
  renderCare();
})();
