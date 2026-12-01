/* Keep scrollable dialogs above the virtual keyboard and inside notch safe areas. */
(() => {
  let queued = false;
  function update() {
    queued = false;
    const vp = window.visualViewport, style = document.documentElement.style;
    style.setProperty('--view-height', (vp?.height || innerHeight) + 'px');
    style.setProperty('--view-width', (vp?.width || innerWidth) + 'px');
    style.setProperty('--view-top', (vp?.offsetTop || 0) + 'px');
    style.setProperty('--view-left', (vp?.offsetLeft || 0) + 'px');
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  window.addEventListener('resize', queue);
  window.visualViewport?.addEventListener('resize', queue);
  window.visualViewport?.addEventListener('scroll', queue);
  update();
})();

/* Phones enter through a short visual intro and wait here in portrait. */
(() => {
  const mobile = matchMedia('(pointer: coarse)'), portrait = matchMedia('(orientation: portrait)');
  const phrases = {
    EN: ['Preparing for takeoff', 'Turn your phone sideways', 'Landscape works in either direction.'],
    RU: ['Готовимся к взлёту', 'Поверни телефон горизонтально', 'Подойдёт поворот в любую сторону.'],
    ZH: ['正在准备起飞', '请横向旋转手机', '向左或向右旋转均可。'],
    ES: ['Preparando el despegue', 'Gira el teléfono en horizontal', 'Puedes girarlo hacia cualquier lado.'],
    PT: ['Preparando a decolagem', 'Vire o telefone na horizontal', 'Pode virar para qualquer lado.']
  };
  const gate = document.createElement('dialog');
  gate.id = 'flightBoot';
  gate.setAttribute('aria-labelledby','flightBootTitle');
  gate.innerHTML = '<div><span class="flight-boot-phone" aria-hidden="true"></span><strong>HIGH FLY</strong><h1 id="flightBootTitle"></h1><p></p><div class="flight-boot-meter" aria-hidden="true"></div></div>';
  document.body.append(gate);
  const title = gate.querySelector('h1'), description = gate.querySelector('p');
  let booting = mobile.matches, blocked = false;
  const language = () => {
    try { return JSON.parse(localStorage.getItem('flyingBirdCfg'))?.lang; }
    catch { return 'EN'; }
  };
  function updateGate() {
    const rotate = mobile.matches && portrait.matches, next = mobile.matches && (rotate || booting);
    const words = phrases[language()] || phrases.EN;
    gate.dataset.rotate = String(rotate);
    title.textContent = rotate ? words[1] : words[0];
    description.textContent = rotate ? words[2] : '';
    if (next !== blocked) {
      blocked = next;
      if (next) gate.showModal(); else gate.close();
      window.dispatchEvent(new Event('highfly:orientation'));
    }
  }
  window.highFlyOrientationBlocked = () => blocked;
  gate.addEventListener('cancel',e=>e.preventDefault());
  mobile.addEventListener('change',updateGate);
  portrait.addEventListener('change',updateGate);
  window.addEventListener('flyingbird:progress-changed',()=>{if(blocked)updateGate();});
  updateGate();
  if (booting) setTimeout(() => { booting = false; updateGate(); }, 850);
})();
