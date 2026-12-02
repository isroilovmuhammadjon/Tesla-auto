// UZDRIVE interface languages: O'zbekcha (default), Русский, English.
// Static texts in index.html are translated by their current wording (the source string is remembered in
// data-i18n-src, so switching back and forth always starts from the original); code calls t('...') with the
// Uzbek text. Place names, street names and legal names are never translated.
const D = [
  // [source text as written in the page or code, uz, ru, en]
  ['PLAY', "O'YNASH", 'ИГРАТЬ', 'PLAY'],
  ['TOSHKENT TAKSI', 'TOSHKENT TAKSI', 'ТАКСИ ТАШКЕНТ', 'TASHKENT TAXI'],
  ['TOSHKENT SHAHAR', 'TOSHKENT SHAHAR', 'ГОРОД ТАШКЕНТ', 'TASHKENT CITY'],
  ['GARAGE', 'GARAJ', 'ГАРАЖ', 'GARAGE'],
  ['MULTIPLAYER', "KO'P O'YINCHI", 'МУЛЬТИПЛЕЕР', 'MULTIPLAYER'],
  ['SETTINGS', 'SOZLAMALAR', 'НАСТРОЙКИ', 'SETTINGS'],
  ['⛶ FULL SCREEN', "⛶ TO'LIQ EKRAN", '⛶ ВО ВЕСЬ ЭКРАН', '⛶ FULL SCREEN'],
  ['TO‘LIQ EKRAN', "TO'LIQ EKRAN", 'ВО ВЕСЬ ЭКРАН', 'FULL SCREEN'],
  ['KLASSIK SHAHAR', 'KLASSIK SHAHAR', 'КЛАССИЧЕСКИЙ ГОРОД', 'CLASSIC CITY'],
  ['BEST SCORE', 'ENG YAXSHI NATIJA', 'ЛУЧШИЙ СЧЁТ', 'BEST SCORE'],
  ['CAR', 'MASHINA', 'МАШИНА', 'CAR'],
  ['MAP: TOSHKENT', 'XARITA: TOSHKENT', 'КАРТА: ТАШКЕНТ', 'MAP: TASHKENT'],
  ['TRAFFIC: NORMAL', 'TIRBANDLIK: ODDIY', 'ТРАФИК: ОБЫЧНЫЙ', 'TRAFFIC: NORMAL'],
  ["TOSHKENT · HAQIQIY KO'CHALAR", "TOSHKENT · HAQIQIY KO'CHALAR", 'ТАШКЕНТ · НАСТОЯЩИЕ УЛИЦЫ', 'TASHKENT · REAL STREETS'],
  ['YUKLANMOQDA…', 'YUKLANMOQDA…', 'ЗАГРУЗКА…', 'LOADING…'],
  ['PAUSED', 'PAUZA', 'ПАУЗА', 'PAUSED'],
  ['RESUME', 'DAVOM ETISH', 'ПРОДОЛЖИТЬ', 'RESUME'],
  ['RESTART', 'QAYTA BOSHLASH', 'ЗАНОВО', 'RESTART'],
  ['MAIN MENU', 'BOSH MENYU', 'ГЛАВНОЕ МЕНЮ', 'MAIN MENU'],
  ["HUD YONIQ / O'CHIQ (H)", "HUD YONIQ / O'CHIQ (H)", 'HUD ВКЛ / ВЫКЛ (H)', 'HUD ON / OFF (H)'],
  ['CHORSUGA QAYTISH', 'CHORSUGA QAYTISH', 'ВЕРНУТЬСЯ НА ЧОРСУ', 'BACK TO CHORSU'],
  ['STEER: BUTTONS', 'RUL: TUGMALAR', 'РУЛЬ: КНОПКИ', 'STEER: BUTTONS'],
  ['GRAPHICS', 'GRAFIKA', 'ГРАФИКА', 'GRAPHICS'],
  ['RESOLUTION', 'ANIQLIK', 'РАЗРЕШЕНИЕ', 'RESOLUTION'],
  ['FPS LIMIT', 'FPS CHEGARASI', 'ЛИМИТ FPS', 'FPS LIMIT'],
  ['SHOW FPS', "FPS'NI KO'RSATISH", 'ПОКАЗЫВАТЬ FPS', 'SHOW FPS'],
  ['TRAFFIC', 'TIRBANDLIK', 'ТРАФИК', 'TRAFFIC'],
  ['ROL SEZGIRLIGI', 'ROL SEZGIRLIGI', 'ЧУВСТВИТЕЛЬНОСТЬ РУЛЯ', 'STEERING SENSITIVITY'],
  ['ROL REJIMI', 'ROL REJIMI', 'РЕЖИМ РУЛЯ', 'STEERING MODE'],
  ['ARKADA', 'ARKADA', 'АРКАДА', 'ARCADE'],
  ['REAL', 'REAL', 'РЕАЛИЗМ', 'REALISTIC'],
  ["YON KO'ZGULAR", "YON KO'ZGULAR", 'БОКОВЫЕ ЗЕРКАЛА', 'SIDE MIRRORS'],
  ['SHIKASTLANISH', 'SHIKASTLANISH', 'ПОВРЕЖДЕНИЯ', 'DAMAGE'],
  ['VAQT', 'VAQT', 'ВРЕМЯ', 'TIME'],
  ['TOSHKENT VAQTI', 'TOSHKENT VAQTI', 'ВРЕМЯ ТАШКЕНТА', 'TASHKENT TIME'],
  ['KUN', 'KUN', 'ДЕНЬ', 'DAY'],
  ['KECHQURUN', 'KECHQURUN', 'ВЕЧЕР', 'EVENING'],
  ['TUN', 'TUN', 'НОЧЬ', 'NIGHT'],
  ['SIKL', 'SIKL', 'ЦИКЛ', 'CYCLE'],
  ['OB-HAVO', 'OB-HAVO', 'ПОГОДА', 'WEATHER'],
  ['AVTO', 'AVTO', 'АВТО', 'AUTO'],
  ['AUTO', 'AVTO', 'АВТО', 'AUTO'],
  ['QUYOSHLI', 'QUYOSHLI', 'ЯСНО', 'CLEAR'],
  ["YOMG'IR", "YOMG'IR", 'ДОЖДЬ', 'RAIN'],
  ['QOR', 'QOR', 'СНЕГ', 'SNOW'],
  ['RUL', 'RUL', 'РУЛЬ', 'STEERING'],
  ["G'ILDIRAK", "G'ILDIRAK", 'РУЛЕВОЕ КОЛЕСО', 'WHEEL'],
  ['TUGMALAR', 'TUGMALAR', 'КНОПКИ', 'BUTTONS'],
  ['PEDALLAR', 'PEDALLAR', 'ПЕДАЛИ', 'PEDALS'],
  ["O'NGDA", "O'NGDA", 'СПРАВА', 'RIGHT'],
  ['CHAPDA', 'CHAPDA', 'СЛЕВА', 'LEFT'],
  ['TUGMALAR HAJMI', 'TUGMALAR HAJMI', 'РАЗМЕР КНОПОК', 'BUTTON SIZE'],
  ['TUGMALAR SHAFFOFLIGI', 'TUGMALAR SHAFFOFLIGI', 'ПРОЗРАЧНОСТЬ КНОПОК', 'BUTTON OPACITY'],
  ['KICHIK', 'KICHIK', 'МАЛЕНЬКИЕ', 'SMALL'],
  ["O'RTA", "O'RTA", 'СРЕДНИЕ', 'MEDIUM'],
  ['KATTA', 'KATTA', 'БОЛЬШИЕ', 'LARGE'],
  ['LOW', 'PAST', 'НИЗКАЯ', 'LOW'],
  ['MED', "O'RTA", 'СРЕДНЯЯ', 'MEDIUM'],
  ['HIGH', 'YUQORI', 'ВЫСОКАЯ', 'HIGH'],
  ['ULTRA', 'ULTRA', 'УЛЬТРА', 'ULTRA'],
  ['NORMAL', 'ODDIY', 'ОБЫЧНЫЙ', 'NORMAL'],
  ['ON', 'YONIQ', 'ВКЛ', 'ON'],
  ['OFF', "O'CHIQ", 'ВЫКЛ', 'OFF'],
  ['BY PRESET', "SOZLAMA BO'YICHA", 'ПО ПРЕСЕТУ', 'BY PRESET'],
  ['← BACK', '← ORQAGA', '← НАЗАД', '← BACK'],
  ['← ORQAGA', '← ORQAGA', '← НАЗАД', '← BACK'],
  ['BACK', 'ORQAGA', 'НАЗАД', 'BACK'],
  ['SELECT CAR', 'MASHINANI TANLASH', 'ВЫБРАТЬ МАШИНУ', 'SELECT CAR'],
  ['EQUIPPED', 'TANLANGAN', 'ВЫБРАНО', 'EQUIPPED'],
  ['TOP SPEED', 'MAKS. TEZLIK', 'МАКС. СКОРОСТЬ', 'TOP SPEED'],
  ['ACCELERATION', 'TEZLANISH', 'РАЗГОН', 'ACCELERATION'],
  ['HANDLING', 'BOSHQARUV', 'УПРАВЛЯЕМОСТЬ', 'HANDLING'],
  ['SMENANI BOSHLASH', 'SMENANI BOSHLASH', 'НАЧАТЬ СМЕНУ', 'START SHIFT'],
  ['QABUL QILISH', 'QABUL QILISH', 'ПРИНЯТЬ', 'ACCEPT'],
  ['BOSHQASI', 'BOSHQASI', 'ДРУГОЙ', 'ANOTHER'],
  ['⌕ QIDIRUV', '⌕ QIDIRUV', '⌕ ПОИСК', '⌕ SEARCH'],
  ['TORMOZ', 'TORMOZ', 'ТОРМОЗ', 'BRAKE'],
  ['GAZ', 'GAZ', 'ГАЗ', 'GAS'],
  ['KAMAR', 'KAMAR', 'РЕМЕНЬ', 'BELT'],
  ['GAME OVER', "O'YIN TUGADI", 'ИГРА ОКОНЧЕНА', 'GAME OVER'],
  ['CRASHED', 'AVARIYA', 'АВАРИЯ', 'CRASHED'],
  ['SCORE', 'OCHKO', 'ОЧКИ', 'SCORE'],
  ['DISTANCE', 'MASOFA', 'ДИСТАНЦИЯ', 'DISTANCE'],
  ['BEST', 'REKORD', 'РЕКОРД', 'BEST'],
  ['GEAR', 'UZATMA', 'ПЕРЕДАЧА', 'GEAR'],
  ['YOUR NAME', 'ISMINGIZ', 'ВАШЕ ИМЯ', 'YOUR NAME'],
  ['CREATE ONLINE ROOM', 'ONLAYN XONA OCHISH', 'СОЗДАТЬ ОНЛАЙН-КОМНАТУ', 'CREATE ONLINE ROOM'],
  ['JOIN', "QO'SHILISH", 'ВОЙТИ', 'JOIN'],
  ['LEAVE ROOM', 'XONADAN CHIQISH', 'ВЫЙТИ ИЗ КОМНАТЫ', 'LEAVE ROOM'],
  ['START', 'BOSHLASH', 'СТАРТ', 'START'],
  ['ROOMS ON YOUR WI-FI', "WI-FI'DAGI XONALAR", 'КОМНАТЫ В ВАШЕЙ WI-FI', 'ROOMS ON YOUR WI-FI'],
  ['HOST A ROOM ON THIS PHONE', 'SHU TELEFONDA XONA OCHISH', 'СОЗДАТЬ КОМНАТУ НА ЭТОМ ТЕЛЕФОНЕ', 'HOST A ROOM ON THIS PHONE'],
  ['ONLINE — PLAY OVER THE INTERNET, ANY NETWORK', "ONLAYN — INTERNET ORQALI O'YNASH", 'ОНЛАЙН — ИГРА ЧЕРЕЗ ИНТЕРНЕТ', 'ONLINE — PLAY OVER THE INTERNET'],
  ['SHARE LINK', 'HAVOLANI ULASHISH', 'ПОДЕЛИТЬСЯ ССЫЛКОЙ', 'SHARE LINK'],
  ['ENTER ADDRESS MANUALLY', "MANZILNI QO'LDA KIRITISH", 'ВВЕСТИ АДРЕС ВРУЧНУЮ', 'ENTER ADDRESS MANUALLY'],
  ['FREE DRIVE', 'ERKIN HAYDASH', 'СВОБОДНАЯ ЕЗДА', 'FREE DRIVE'],
  ['RACE', 'POYGA', 'ГОНКА', 'RACE'],
  ['MODE', 'REJIM', 'РЕЖИМ', 'MODE'],
  ['DONE', 'TAYYOR', 'ГОТОВО', 'DONE'],
  // phone and HUD (code)
  ['Bank', 'Bank', 'Банк', 'Bank'], ['Jarimalar', 'Jarimalar', 'Штрафы', 'Fines'], ['Ishlar', 'Ishlar', 'Работа', 'Jobs'],
  ['Avtosalon', 'Avtosalon', 'Автосалон', 'Dealer'], ['Garaj', 'Garaj', 'Гараж', 'Garage'], ['Uy-joy', 'Uy-joy', 'Жильё', 'Homes'],
  ["Yoqilg'i", "Yoqilg'i", 'Топливо', 'Fuel'], ['Navigatsiya', 'Navigatsiya', 'Навигация', 'Navigation'], ['Statistika', 'Statistika', 'Статистика', 'Stats'],
  ['Ob-havo', 'Ob-havo', 'Погода', 'Weather'], ['Sozlamalar', 'Sozlamalar', 'Настройки', 'Settings'], ['Chorsuga', 'Chorsuga', 'На Чорсу', 'To Chorsu'],
  ['Tranzaksiyalar', 'Tranzaksiyalar', 'Операции', 'Transactions'], ['Hisobingiz', 'Hisobingiz', 'Ваш счёт', 'Your money'],
  ['Naqd', 'Naqd', 'Наличные', 'Cash'], ['Karta', 'Karta', 'Карта', 'Card'], ["To'lanmagan jarimalar", "To'lanmagan jarimalar", 'Неоплаченные штрафы', 'Unpaid fines'],
  ['Jarima', 'Jarima', 'Штраф', 'Fine'],
  ['KAMAR TAQILGAN', 'KAMAR TAQILGAN', 'РЕМЕНЬ ПРИСТЁГНУТ', 'BELT ON'], ['KAMAR TAQILMAGAN (K)', 'KAMAR TAQILMAGAN (K)', 'РЕМЕНЬ НЕ ПРИСТЁГНУТ (K)', 'BELT OFF (K)'],
  ['Q.TORMOZ', 'Q.TORMOZ', 'РУЧНИК', 'H.BRAKE'], ['SIGNAL', 'SIGNAL', 'СИГНАЛ', 'HORN'], ['FARA', 'FARA', 'ФАРЫ', 'LIGHTS'],
  ['TIL', 'TIL', 'ЯЗЫК', 'LANGUAGE'],
  ['Haydash, ishlash, pul topish', 'Haydash, ishlash, pul topish', 'Езди, работай, зарабатывай', 'Drive, work, earn'],
  ["Buyurtmalar va to'lov", "Buyurtmalar va to'lov", 'Заказы и оплата', 'Orders and fares'],
  ['TRAFFIC: LOW', 'TIRBANDLIK: KAM', 'ТРАФИК: МАЛО', 'TRAFFIC: LOW'], ['TRAFFIC: HIGH', "TIRBANDLIK: KO'P", 'ТРАФИК: МНОГО', 'TRAFFIC: HIGH'],
  ['MAP: NEON', 'XARITA: NEON', 'КАРТА: НЕОН', 'MAP: NEON'],
  ['STEER: TILT', "RUL: OG'DIRISH", 'РУЛЬ: НАКЛОН', 'STEER: TILT'],
];
const BY = new Map(D.map((r) => [r[0], r]));
const UZ = new Map(D.map((r) => [r[1], r]));
let lang = 'uz';
const IDX = { uz: 1, ru: 2, en: 3 };

export function getLang() { return lang; }
export function t(text) { const r = BY.get(text) || UZ.get(text); return r ? r[IDX[lang]] || text : text; }

export function setLang(l, root = document) {
  lang = IDX[l] ? l : 'uz';
  document.documentElement.lang = lang;
  const walk = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        const src = n.__i18nSrc ?? n.nodeValue.trim();
        if (!src) continue;
        const r = BY.get(src) || UZ.get(src);
        if (!r) continue;
        if (n.__i18nSrc === undefined) n.__i18nSrc = src;
        n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), r[IDX[lang]]);
      } else if (n.nodeType === 1 && !/SCRIPT|STYLE|CANVAS|SVG/.test(n.tagName) && n.id !== 'phone') walk(n);
    }
  };
  walk(root.body || root);
}
