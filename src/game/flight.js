/* Continuous flight shared by Training, Story and the classic modes. All speeds are in units/second. */
(() => {
  const LEFT = 1, RIGHT = 2, RISE = 4, DIVE = 8;
  const keys = Object.freeze({
    KeyA: LEFT, ArrowLeft: LEFT, KeyD: RIGHT, ArrowRight: RIGHT,
    KeyW: RISE, Space: RISE, ArrowUp: RISE, KeyS: DIVE, ArrowDown: DIVE
  });
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const ease = (v, target, tau, dt) => target + (v - target) * Math.exp(-dt / tau);
  const classicScale = .8, classicGap = .75, storyGap = .55, lateralRange = 48;
  function advance(bird, mask, dt, scale = 1, reduced = false) {
    const horizontal = Number(!!(mask & RIGHT)) - Number(!!(mask & LEFT));
    const vertical = Number(!!(mask & DIVE)) - Number(!!(mask & RISE));
    bird.vx = ease(bird.vx, horizontal * 175 * scale, horizontal ? .16 : .12, dt);
    if (horizontal * bird.vx > 8) bird.dir = horizontal;
    const verticalResponse = vertical * bird.vy < 0 ? .24 : .20;
    bird.vy = vertical ? ease(bird.vy, vertical * 300 * scale, verticalResponse, dt)
      : Math.min(340 * scale, bird.vy + 350 * scale * dt);
    const climbing = vertical < 0 && bird.vy < 0;
    bird.wingPower = ease(bird.wingPower, Number(climbing), climbing ? .10 : .22, dt);
    bird.wingPhase = (bird.wingPhase + Math.PI * 2 * ((reduced ? 2 : 3) + bird.wingPower * (reduced ? 3 : 6)) * dt) % (Math.PI * 2);
    bird.x += bird.vx * dt;
    bird.y += bird.vy * dt;
  }
  function arcade(bird, mask, anchor, ground, height, steer = true) {
    advance(bird, steer ? mask : mask & (RISE | DIVE), 1 / 60, classicScale);
    bird.x = steer ? clamp(bird.x, anchor - lateralRange, anchor + lateralRange) : anchor;
    if (bird.y < 0) { bird.y = 0; bird.vy = 0; }
    if (bird.y + height < ground) return false;
    bird.y = ground - height;
    return true;
  }
  const words = {
    EN: ['Hold A / D to steer · W / Space to climb · S to dive', 'Hold an arrow to fly', 'Left', 'Right', 'Climb', 'Dive'],
    RU: ['Удерживай A / D для направления · W / Пробел для подъёма · S для спуска', 'Удерживай стрелку для полёта', 'Влево', 'Вправо', 'Подъём', 'Спуск'],
    ZH: ['按住 A / D 转向 · W / 空格上升 · S 下降', '按住箭头飞行', '左', '右', '上升', '下降'],
    ES: ['Mantén A / D para girar · W / Espacio para subir · S para bajar', 'Mantén una flecha para volar', 'Izquierda', 'Derecha', 'Subir', 'Bajar'],
    PT: ['Segure A / D para guiar · W / Espaço para subir · S para descer', 'Segure uma seta para voar', 'Esquerda', 'Direita', 'Subir', 'Descer']
  };
  const labels = lang => words[lang] || words.EN;
  function controls(root, onPress = () => {}) {
    const active = new Map(), keyboard = new Map(), buttons = [...root.querySelectorAll('button')];
    function release(id) {
      const button = active.get(id);
      active.delete(id);
      if (button && ![...active.values()].includes(button)) button.classList.remove('held');
    }
    for (const button of buttons) {
      button.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        active.set(e.pointerId, button);
        button.classList.add('held');
        onPress(Number(button.dataset.flight));
      });
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
        button.addEventListener(event, e => release(e.pointerId));
    }
    return {
      keyDown(code, bit) { keyboard.set(code, bit); },
      keyUp(code) { keyboard.delete(code); },
      get mask() {
        let value = 0;
        for (const bit of keyboard.values()) value |= bit;
        for (const button of active.values()) value |= Number(button.dataset.flight);
        return value;
      },
      clear() { keyboard.clear(); for (const id of active.keys()) release(id); },
      label(lang) { buttons.forEach(button => button.setAttribute('aria-label', labels(lang)[{1:2, 2:3, 4:4, 8:5}[button.dataset.flight]])); }
    };
  }
  globalThis.HighFlyFlight = Object.freeze({keys, RISE, clamp, advance, arcade, classicGap, storyGap, lateralRange, labels, controls});
})();
