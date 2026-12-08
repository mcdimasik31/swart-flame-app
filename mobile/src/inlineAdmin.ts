export type AdminTab='posts'|'banners'|'reward'|'notify'|'catalog'|'users'|'audit'|'chapters'|'reviews'|'stock'|'promos'|'orders'|'quest'|'tournaments'|'support'|'analytics'|'comments'|'virtualRewards'|'seasons'|'lore'|'polls'|'music'|'evolution'|'hidden'|'author'|'runtime'|'history'|'reports';
export type CatalogSection='books'|'tracks'|'merch'|'treasure'|'tournament'|'game'|'events';
export type AdminAction={label:string;tab:AdminTab;section?:CatalogSection;kind?:'news'|'event';story?:boolean};
const actions:Record<string,AdminAction[]>={
 home:[{label:'Публикация',tab:'posts',kind:'news'},{label:'Баннер',tab:'banners'},{label:'Опрос',tab:'polls'},{label:'Скрытые записи',tab:'hidden'},{label:'Корзина и история',tab:'history'}],
 books:[{label:'Книга',tab:'catalog',section:'books'},{label:'Глава',tab:'chapters'},{label:'Отзывы',tab:'reviews'}],
 merch:[{label:'Товар / мерч',tab:'catalog',section:'merch'},{label:'Цена и остатки',tab:'stock'},{label:'Промокоды',tab:'promos'},{label:'Заказы',tab:'orders'}],
 sparks:[{label:'Награда за Искры',tab:'virtualRewards'}], evolution:[{label:'Промокод / загадка / жалобы',tab:'evolution'}],
 treasure:[{label:'Материал клада',tab:'catalog',section:'treasure'},{label:'Квест / этап',tab:'quest'}],
 tournament:[{label:'Материал турнира',tab:'catalog',section:'tournament'},{label:'Турнир',tab:'tournaments'}],
 game:[{label:'Материал игры',tab:'catalog',section:'game'}],
 music:[{label:'Композиция',tab:'catalog',section:'tracks'},{label:'Альбом / трек',tab:'music'}],
 social:[{label:'Участники',tab:'users'},{label:'Комментарии',tab:'comments'},{label:'Центр жалоб',tab:'reports'}],
 lore:[{label:'Материал энциклопедии',tab:'lore'}],
 creator:[{label:'Биография и фото',tab:'author'},{label:'Публикация автора',tab:'posts'}], contacts:[{label:'Контакты',tab:'author'},{label:'Поддержка',tab:'support'}],
 events:[{label:'Событие',tab:'posts',kind:'event'},{label:'Материал события',tab:'catalog',section:'events'}],
 notifications:[{label:'Рассылка',tab:'notify'}], bonuses:[{label:'Награда месяца',tab:'reward'},{label:'Сезон',tab:'seasons'}],
 account:[{label:'Участники',tab:'users'}],settings:[{label:'Диагностика и технические работы',tab:'runtime'},{label:'Аналитика',tab:'analytics'},{label:'Журнал',tab:'audit'}],
 search:[{label:'Каталог',tab:'catalog'},{label:'Публикация',tab:'posts'}],saved:[{label:'Публикация',tab:'posts'}],
 player:[{label:'Композиция',tab:'catalog',section:'tracks'},{label:'Альбом',tab:'music'}]
};
export const adminActions=(section:string)=>actions[section]??[];
