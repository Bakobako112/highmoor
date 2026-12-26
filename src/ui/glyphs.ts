// small signs, drawn on a 24 grid
const g = (inner: string) => `<svg class="g" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
export const G = {
  sound: g(`<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.4 4.4 0 0 1 0 6M18 6.4a8 8 0 0 1 0 11.2"/>`),
  mute: g(`<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>`),
  pause: g(`<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.4"/>`),
  close: g(`<path d="m6 6 12 12M18 6 6 18" stroke-width="2.8"/>`),
  coin: g(`<circle cx="12" cy="12" r="8.4" fill="currentColor" stroke="none"/><path d="M12 7.6 16 12l-4 4.4L8 12z" fill="#0008" stroke="none"/>`),
  lock: g(`<rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`),
  attack: g(`<path d="M19.5 4.5 9 15M19.5 4.5h-4.6M19.5 4.5v4.6M6.2 12.2l5.6 5.6M8.6 15.4 4.5 19.5"/>`),
  power: g(`<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5L10 14l-6.5-2L10 10z" fill="currentColor"/>`),
  armor: g(`<path d="M12 3.5 19 6v5.500c0 4.6-3 7.4-7 9-4-1.6-7-4.4-7-9V6z" fill="currentColor"/>`),
  resist: g(`<path d="M12 3.5 19 6v5.500c0 4.6-3 7.4-7 9-4-1.6-7-4.4-7-9V6z"/><path d="M12 8.500v7M8.5 12h7"/>`),
  clock: g(`<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>`),
  mana: g(`<path d="M12 3.500c3.5 4.6 5.5 7.4 5.5 10.300a5.5 5.5 0 0 1-11 0C6.5 10.9 8.5 8.1 12 3.500z" fill="currentColor"/>`),
  put: g(`<path d="M4 12h14M13 6.500l6 5.5-6 5.5" stroke-width="2.8"/>`),
  arrow: g(`<path d="m9 5 7 7-7 7" stroke-width="3"/>`),
};
