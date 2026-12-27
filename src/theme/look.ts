import { Platform, useColorScheme, type ViewStyle } from 'react-native';

import { useOrganice } from '@/state/organice';

// One set of materials: carved stone on a soft wall, black and white only. Dark uses the same
// shapes and the same picture under a dark veil. Light always comes from the top left.

export const FONT = {
  title: 'BebasNeue',
  body: 'Montserrat-Medium',
  semi: 'Montserrat-SemiBold',
  bold: 'Montserrat-Bold',
  icon: 'OrganiceIcons',
} as const;

type Surface = { backgroundColor?: string; experimental_backgroundImage?: string; boxShadow?: string; borderWidth?: number; borderColor?: string };

export type Look = {
  dark: boolean;
  ink: string;
  muted: string;
  wall: string;
  line: string;
  cord: string;
  /** Text and icons on the main button and on anything chosen. */
  onMain: string;
  dim: string;
  /** Laid over the wall picture. Null in the light look. */
  veil: string | null;
  /** The wall as it is seen, for soft edges that hide what scrolls away. Six digits. */
  mist: string;
  backdrop: Surface;
  stone: Surface;
  pressed: Surface;
  well: Surface;
  field: Surface;
  main: Surface;
  mainPressed: Surface;
  chosen: Surface;
  bar: Surface;
  sheet: Surface;
  wheel: Surface;
  wheelMark: Surface;
  wheelFade: [string, string];
  knob: Surface;
};

const S = '80,70,58';
const N = '40,32,24';

const LIGHT: Look = {
  dark: false,
  ink: '#1d1c1a',
  muted: '#5d5952',
  wall: '#e2dfdb',
  line: `rgba(${S},.2)`,
  cord: `rgba(${S},.32)`,
  onMain: '#f6f3ef',
  dim: 'rgba(52,46,38,.46)',
  veil: null,
  mist: '#e3e0dc',
  backdrop: { backgroundColor: '#e2dfdb', experimental_backgroundImage: 'linear-gradient(100deg, #e7e4e0 0%, #e0ddd9 55%, #d6d2cd 100%)' },
  stone: {
    backgroundColor: '#ebe7e2',
    experimental_backgroundImage: 'linear-gradient(165deg, #faf8f5 0%, #dcd6cf 100%)',
    boxShadow: `0px 12px 20px -8px rgba(${S},.42), 0px 3px 5px rgba(${S},.2), inset 0px 1.5px 1px #ffffff, inset 0px -3px 6px rgba(${S},.16)`,
  },
  pressed: {
    backgroundColor: '#cfc9c2',
    boxShadow: `inset 0px 3px 7px rgba(${S},.34), inset 0px 1px 2px rgba(${S},.3), 0px 1px 0px rgba(255,255,255,.9)`,
  },
  well: {
    backgroundColor: '#dad5cf',
    boxShadow: `inset 0px 3px 7px rgba(${S},.34), inset 0px 1px 2px rgba(${S},.3), 0px 1px 0px rgba(255,255,255,.9)`,
  },
  field: {
    backgroundColor: '#dfdad4',
    boxShadow: `inset 0px 3px 7px rgba(${S},.34), inset 0px 1px 2px rgba(${S},.3), 0px 1px 0px rgba(255,255,255,.9)`,
  },
  main: {
    backgroundColor: '#262523',
    experimental_backgroundImage: 'radial-gradient(120% 90% at 20% 0%, rgba(91,88,83,1) 0%, rgba(91,88,83,0) 55%), linear-gradient(180deg, #3d3b38 0%, #191816 70%, #24221f 100%)',
    boxShadow: `0px 0px 0px 5px rgba(255,255,255,.34), 0px 18px 24px -10px rgba(${N},.6), 0px 5px 8px rgba(${N},.28), inset 0px 1.5px 1px rgba(255,255,255,.42), inset 0px -4px 7px rgba(0,0,0,.6)`,
  },
  mainPressed: {
    backgroundColor: '#1d1c1a',
    experimental_backgroundImage: 'linear-gradient(180deg, #191816 0%, #24221f 100%)',
    boxShadow: `0px 0px 0px 5px rgba(255,255,255,.34), 0px 4px 7px -2px rgba(${N},.5), inset 0px 4px 9px rgba(0,0,0,.75)`,
  },
  chosen: {
    backgroundColor: '#2d2b28',
    experimental_backgroundImage: 'linear-gradient(180deg, #45423e 0%, #1b1a18 100%)',
    boxShadow: `0px 6px 10px -3px rgba(${N},.5), inset 0px 1.5px 1px rgba(255,255,255,.4), inset 0px -2px 4px rgba(0,0,0,.5)`,
  },
  bar: {
    backgroundColor: '#eeeae7',
    experimental_backgroundImage: 'linear-gradient(180deg, #faf8f5 0%, #e4dfd9 100%)',
    boxShadow: `0px 16px 26px -10px rgba(${S},.5), 0px 3px 6px rgba(${S},.18), inset 0px 1.5px 1px #ffffff, inset 0px -3px 6px rgba(${S},.13)`,
  },
  sheet: {
    backgroundColor: '#ede9e5',
    experimental_backgroundImage: 'linear-gradient(180deg, #f4f1ee 0%, #e6e2dd 100%)',
    boxShadow: `0px -14px 40px rgba(${N},.35), inset 0px 1.5px 0px #ffffff`,
  },
  wheel: {
    backgroundColor: '#f1ede9',
    experimental_backgroundImage: 'linear-gradient(180deg, #c2bbb3 0%, #f1ede9 38%, #f6f3f0 50%, #f1ede9 62%, #c2bbb3 100%)',
    boxShadow: `inset 0px 5px 12px rgba(${S},.42), inset 0px -5px 12px rgba(${S},.36), 0px 1px 0px #ffffff`,
  },
  wheelMark: {
    backgroundColor: '#f6f3f0',
    experimental_backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #ece7e2 100%)',
    boxShadow: `0px 5px 10px -3px rgba(${S},.38), inset 0px 1px 0px #ffffff`,
  },
  wheelFade: ['rgba(204,198,191,.96)', 'rgba(236,232,228,0)'],
  knob: {
    backgroundColor: '#ebe7e2',
    experimental_backgroundImage: 'linear-gradient(165deg, #faf8f5 0%, #dcd6cf 100%)',
    boxShadow: `0px 3px 6px rgba(${N},.4), inset 0px 1px 1px rgba(255,255,255,.8)`,
  },
};

const CARVED_DARK = 'inset 0px 3px 7px rgba(0,0,0,.6), inset 0px 1px 2px rgba(0,0,0,.5), 0px 1px 0px rgba(255,255,255,.09)';

const DARK: Look = {
  dark: true,
  ink: '#f2eee9',
  muted: '#bab3aa',
  wall: '#33312e',
  line: 'rgba(255,255,255,.12)',
  cord: 'rgba(255,255,255,.2)',
  onMain: '#1d1c1a',
  dim: 'rgba(0,0,0,.55)',
  veil: 'rgba(15,13,11,.71)',
  mist: '#494644',
  backdrop: LIGHT.backdrop,
  stone: {
    backgroundColor: '#46423d',
    experimental_backgroundImage: 'linear-gradient(165deg, #56524d 0%, #37342f 100%)',
    boxShadow: '0px 12px 20px -8px rgba(0,0,0,.65), 0px 3px 5px rgba(0,0,0,.35), inset 0px 1.5px 1px rgba(255,255,255,.2), inset 0px -3px 6px rgba(0,0,0,.28)',
  },
  pressed: { backgroundColor: '#262422', boxShadow: CARVED_DARK },
  well: { backgroundColor: '#22201e', boxShadow: CARVED_DARK },
  field: { backgroundColor: '#22201e', boxShadow: CARVED_DARK },
  main: {
    backgroundColor: '#e2dcd5',
    experimental_backgroundImage: 'linear-gradient(180deg, #fbf9f6 0%, #cbc4bb 100%)',
    boxShadow: '0px 0px 0px 5px rgba(255,255,255,.07), 0px 18px 24px -10px rgba(0,0,0,.7), 0px 5px 8px rgba(0,0,0,.3), inset 0px 1.5px 1px #ffffff, inset 0px -4px 7px rgba(80,70,58,.3)',
  },
  mainPressed: {
    backgroundColor: '#cbc4bb',
    boxShadow: '0px 0px 0px 5px rgba(255,255,255,.07), 0px 4px 7px -2px rgba(0,0,0,.6), inset 0px 4px 9px rgba(80,70,58,.55)',
  },
  chosen: {
    backgroundColor: '#e7e2dc',
    experimental_backgroundImage: 'linear-gradient(180deg, #fbf8f4 0%, #d3ccc4 100%)',
    boxShadow: '0px 6px 10px -3px rgba(0,0,0,.5), inset 0px 1.5px 1px rgba(255,255,255,.6)',
  },
  bar: {
    backgroundColor: '#3d3a37',
    experimental_backgroundImage: 'linear-gradient(180deg, #4a4642 0%, #302d2a 100%)',
    boxShadow: '0px 16px 26px -10px rgba(0,0,0,.7), inset 0px 1.5px 1px rgba(255,255,255,.18), inset 0px -3px 6px rgba(0,0,0,.25)',
  },
  sheet: {
    backgroundColor: '#363330',
    experimental_backgroundImage: 'linear-gradient(180deg, #403d39 0%, #2c2a27 100%)',
    boxShadow: '0px -14px 40px rgba(0,0,0,.5), inset 0px 1.5px 0px rgba(255,255,255,.14)',
  },
  wheel: {
    backgroundColor: '#3b3834',
    experimental_backgroundImage: 'linear-gradient(180deg, #1c1a18 0%, #3b3834 40%, #403d39 50%, #3b3834 60%, #1c1a18 100%)',
    boxShadow: 'inset 0px 5px 12px rgba(0,0,0,.42), inset 0px -5px 12px rgba(0,0,0,.36)',
  },
  wheelMark: {
    backgroundColor: '#56514c',
    experimental_backgroundImage: 'linear-gradient(180deg, #625d57 0%, #4a4641 100%)',
    boxShadow: '0px 5px 10px -3px rgba(0,0,0,.4), inset 0px 1px 0px rgba(255,255,255,.2)',
  },
  wheelFade: ['rgba(28,26,24,.96)', 'rgba(52,49,45,0)'],
  knob: {
    backgroundColor: '#6d6862',
    experimental_backgroundImage: 'linear-gradient(165deg, #7d7771 0%, #56514b 100%)',
    boxShadow: '0px 3px 6px rgba(0,0,0,.5), inset 0px 1px 1px rgba(255,255,255,.3)',
  },
};

// Android 9 and older cannot draw these shadows, and pale stone on a pale wall is hard to see
// without them. There, a thin line shows where a button or a circle is.
const FLAT = Platform.OS === 'android' && Number(Platform.Version) < 29;

function outlined(look: Look): Look {
  const edge = { boxShadow: undefined, borderWidth: 1, borderColor: look.dark ? 'rgba(255,255,255,.3)' : `rgba(${S},.45)` };
  return {
    ...look,
    stone: { ...look.stone, ...edge },
    pressed: { ...look.pressed, ...edge },
    well: { ...look.well, ...edge },
    bar: { ...look.bar, ...edge },
    wheel: { ...look.wheel, ...edge },
    wheelMark: { ...look.wheelMark, ...edge },
    knob: { ...look.knob, ...edge },
  };
}

const LOOKS = FLAT ? { light: outlined(LIGHT), dark: outlined(DARK) } : { light: LIGHT, dark: DARK };

export function useLook(): Look {
  const scheme = useColorScheme();
  const { settings } = useOrganice();
  const dark = settings.appearance === 'dark' || (settings.appearance !== 'light' && scheme === 'dark');
  return dark ? LOOKS.dark : LOOKS.light;
}
