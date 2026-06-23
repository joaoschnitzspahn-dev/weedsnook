/** Renderiza avatar em elemento DOM */
export function renderAvatar(el, avatar) {
  if (!el || !avatar) return;
  const a = avatar;
  el.innerHTML = '';
  el.style.background = a.skin || '#c68642';

  // Cabelo
  if (a.hair && a.hair !== 'none') {
    const hair = document.createElement('div');
    hair.className = `av-hair av-hair-${a.hair}`;
    hair.style.background = a.hairColor || '#2d1f0e';
    el.appendChild(hair);
  }

  // Rosto
  const face = document.createElement('div');
  face.className = 'av-face';
  el.appendChild(face);

  // Olhos
  const eyes = document.createElement('div');
  eyes.className = 'av-eyes';
  eyes.innerHTML = '<span></span><span></span>';
  face.appendChild(eyes);

  // Camisa
  const shirt = document.createElement('div');
  shirt.className = 'av-shirt';
  shirt.style.background = a.shirt || '#39ff14';
  el.appendChild(shirt);

  // Chapéu
  if (a.hat && a.hat !== 'none') {
    const hat = document.createElement('div');
    hat.className = `av-hat av-hat-${a.hat}`;
    el.appendChild(hat);
  }
}

export const DEFAULT_AVATAR = {
  skin: '#c68642', hair: 'dread', hairColor: '#2d1f0e', hat: 'none', shirt: '#39ff14',
};
