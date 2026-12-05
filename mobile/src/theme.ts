import {brandFontFamily} from './brandFont.generated';
export const gold='#FFC107';
export const charcoal='#1A1A1A';
export const darkTheme={dark:true,background:charcoal,surface:'#262626',text:'#FFFFFF',muted:'#C4C4C4',line:'#3A3A3A',accent:gold,activeText:gold};
export type Theme=typeof darkTheme;
export const font={regular:brandFontFamily??'Montserrat_400Regular',medium:brandFontFamily??'Montserrat_500Medium',semi:brandFontFamily??'Montserrat_600SemiBold',bold:brandFontFamily??'Montserrat_700Bold',black:brandFontFamily??'Montserrat_900Black'};

export const design={space:16,radius:18,buttonRadius:12,gap:12,touch:48};
