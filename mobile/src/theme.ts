export const gold = '#FFC107';
export const charcoal = '#1A1A1A';
export const palette = (dark:boolean) => ({
 dark, background:dark?charcoal:'#F7F7F7', surface:dark?'#262626':'#FFFFFF',
 text:dark?'#FFFFFF':charcoal, muted:dark?'#C4C4C4':'#595650',
 line:dark?'#3A3A3A':'#E3E0D9', accent:gold, activeText:dark?gold:'#725500',
});
export type Theme=ReturnType<typeof palette>;
export const font = { regular:'Montserrat_400Regular', medium:'Montserrat_500Medium', semi:'Montserrat_600SemiBold', bold:'Montserrat_700Bold', black:'Montserrat_900Black' };
