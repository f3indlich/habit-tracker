import { $, esc } from './core.js?v=1.1o';

// 24 × 24 grid. The silhouette and details are shared by all vector styles.
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const ring = circle(12, 12, 9);
const head = (x = 12, y = 4) => circle(x, y, 1.8);
const slash = 'M3 3l18 18';
const shapes = {
  check: ['Выполнено', '✅', ring, 'M7.5 12l3 3 6-6'],
  target: ['Цель', '🎯', ring + circle(12, 12, 5), circle(12, 12, 1)],
  clock: ['Часы', '⏰', ring, 'M12 6.5V12l4 2.5'],
  sunrise: ['Рассвет', '🌅', 'M5 16a7 7 0 0 1 14 0Z', 'M2 16h20M5 20h14M12 3v2M3 7l2 2M21 7l-2 2'],
  sun: ['Солнце', '☀️', circle(12, 12, 5), 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M19 5l-1.4 1.4M5 19l1.4-1.4M19 19l-1.4-1.4'],
  sleep: ['Сон', '😴', 'M13 4a9 9 0 1 0 7 12A10 10 0 0 1 13 4Z', 'M16 4h5l-5 6h5'],
  run: ['Бег', '🏃', head(15), 'M4 11l4-4 5 1-3 6 5 2 2 5M13 8l3 4 5-2M10 14l-3 4H2'],
  walk: ['Ходьба', '🚶', head(13), 'M5 13l2-4 5-1-2 6 5 3 1 4M12 8l3 4 4 1M10 14l-4 7'],
  squat: ['Приседания', '🦵', head(13), 'M12 8h9M12 8l-5 6h9l-2 7h4M5 10l-2 3'],
  stretch: ['Растяжка', '🙇', head(15, 5), 'M5 8Q10 0 19 3M11 7q-3 3 0 7L6 21M11 14l5 7M11 8l8 6'],
  armwave: ['Махи руками', '🙌', head(), 'M12 8v6M5 5l2 5 5-2 5 2 2-5M8 21l4-7 4 7M2 6l1 4M22 6l-1 4'],
  legwave: ['Махи ногами', '🕺', head(9), 'M3 12l6-4 5 3M9 8l1 6-3 7M10 14l6 1 5-5M17 20q4-1 5-5'],
  pushup: ['Отжимания', '🤼', head(20, 11), 'M2 17l8-4 6-1-3 3 4 2M3 21h18M10 4v5M7 6l3-3 3 3'],
  plank: ['Планка', '🧍', head(20, 8), 'M2 17l8-5 6-2v7h5M3 21h18'],
  lunge: ['Выпады', '🥾', head(), 'M12 8v6h6v7M12 14l-6 6H2M7 12l5-4 5 4'],
  jump: ['Прыжки', '⬆️', head(12, 6), 'M5 3l7 7 7-7M12 10v5M6 19l6-4 6 4M3 10v5m18-5v5'],
  calfraise: ['Подъёмы на носки', '🦶', head(), 'M12 8v6l-2 5 5 2M7 12l5-4 5 4M4 20v-5m-2 2 2-2 2 2M8 22h10'],
  dumbbell: ['Гантели', '💪', 'M4 6h4v12H4ZM16 6h4v12h-4Z', 'M2 10v4m20-4v4M8 12h8'],
  curl: ['Сгибание рук', '🏋️‍♂️', head(8), 'M8 8v7l-3 6M8 15l4 6M8 9l6 5 4-6M15 6l6 3M14 8l2-4M19 11l2-4'],
  kettlebell: ['Гиря', '🏋️‍♀️', 'M7 9h10a7 7 0 0 1 0 12H7A7 7 0 0 1 7 9Z', 'M7 9V6q0-3 3-3h4q3 0 3 3v3M8 13l-1 2'],
  strong: ['Сила', '🏋️', 'M3 17l3-12 5-2 2 4-4 2-1 5q7-8 13 0v4q-8 6-18-1Z', 'M8 14l-1 2M13 12q2-3 5-2'],
  pullup: ['Подтягивания', '🤸', head(12, 7), 'M2 3h20M5 3v6l7 2 7-2V3M12 11v6l-4 4M12 17l4 4'],
  boxing: ['Бокс', '🥊', 'M7 16l-3-5Q2 7 6 5l5-2q6-2 7 5 4 0 2 5l-2 3v5H7Z', 'M7 16h11M18 8l-4 1 1 3M10 19h3'],
  martial: ['Единоборства', '🥋', head(8), 'M3 8l5 2 5-3M8 10l3 5-4 6M11 15l4-6 6-4M17 3l2-1M21 9l1 1'],
  climb: ['Скалолазание', '🧗', head(13, 7), 'M4 9h4l4 2 6-8M12 11l-2 5 6-2 1 4M10 16l-4 5M3 4h3m12 17h3'],
  row: ['Гребля', '🚣', 'M2 15h20l-4 5H6Z'+head(9), 'M8 15l2-4-2-3 7 2M13 7l7 14'],
  bike: ['Велосипед', '🚴', circle(6, 16, 4)+circle(18, 16, 4), 'M6 16l4-8 3 8H6M13 16l3-8H10M18 16L15 4h4M7 6h4'],
  swim: ['Плавание', '🏊', head(18, 10), 'M3 15l10-5-5-5 5-2M2 16q2 2 5 0t5 0 5 0 5 0M3 20q2 2 5 0t5 0 5 0 4 0'],
  soccer: ['Футбол', '⚽', ring, 'M12 8l4 3-1.5 5h-5L8 11ZM12 8V3M8 11L4 9m12 2 4-2M9.5 16l-2 3m7-3 2 3'],
  basketball: ['Баскетбол', '🏀', ring, 'M3 12h18M12 3v18M6 6q6 6 0 12M18 6q-6 6 0 12'],
  tennis: ['Теннис', '🎾', 'M10 14C3 8 15-2 20 4S16 21 10 14Z'+circle(6, 6, 2), 'M3 21l7-7M12 7l5 5M12 12l5-5'],
  hike: ['Поход', '🎒', head(12), 'M10 8l-2 7 5 1 2 5M8 15l-4 6M10 8l5 4 4-3M20 6l-2 15M6 7l-2 6'],
  yoga: ['Йога', '🕉️', head(12, 8), 'M12 2L5 9l7 3 7-3-7-7M12 12v9M12 14l5 3-5 2'],
  meditate: ['Медитация', '🧘', head(), 'M12 8v7M4 13l4-1 4-4 4 4 4 1M12 17C3 11 0 20 8 20h8c8 0 5-9-4-3l-4 3'],
  water: ['Вода', '💧', 'M12 2Q5 10 5 14a7 7 0 0 0 14 0Q19 10 12 2Z', 'M8.5 14a3.5 3.5 0 0 0 3 3.5'],
  glass: ['Стакан воды', '🥛', 'M5 3h14l-2 18H7Z', 'M6 10q3-2 6 0t6 0M10 14v3'],
  tea: ['Чай', '🍵', 'M3 8h14v5a7 7 0 0 1-14 0Z', 'M17 9h2a3 3 0 0 1 0 6h-2M7 3v2m5-3v3M10 8v4l-2 1v3h4v-3l-2-1'],
  coffee: ['Кофе', '☕', 'M3 9h14v4q0 6-7 6t-7-6Z', 'M17 10h2a3 3 0 0 1 0 6h-2M3 22h15M6 3v2m4-3v4m4-3v2'],
  salad: ['Салат', '🥗', 'M2 12h20q-2 9-10 9T2 12Z', 'M4 12Q1 6 7 7q0-7 6-2l2 4M11 12q3-7 9-6l-1 6M7 10l2 2'],
  apple: ['Яблоко', '🍎', 'M12 8C3 3 1 14 7 20q2 2 5 0 3 2 5 0c6-6 4-17-5-12Z', 'M12 8q-1-4-4-5M13 5q1-3 5-3-1 3-5 3M8 11l-1 2'],
  cook: ['Готовка', '🍳', 'M4 10h16v7q0 3-3 3H7q-3 0-3-3Z', 'M3 7h18M10 4h4M2 13h2m16 0h2M8 14v2'],
  pill: ['Таблетка', '💊', 'M4.5 11.5l7-7a5.66 5.66 0 0 1 8 8l-7 7a5.66 5.66 0 0 1-8-8Z', 'M8 8l8 8M14 7l1-1'],
  eyedrop: ['Капли для глаз', '👁️', 'M10 7l7 7-7 7H3v-7Z', 'M9 6l9 9M13 9l5-6 3 3-6 5M7 14l3 3'],
  tooth: ['Чистка зубов', '🦷', 'M12 5C5 1 1 6 5 13l2 7q2 3 3-2 2-9 4 0 1 5 3 2l2-7c4-7 0-12-7-8Z', 'M8 8q1-1 3 0'],
  razor: ['Бритьё', '🪒', 'M4 3h16v6H4ZM10 9h4v10a2 2 0 0 1-4 0Z', 'M7 6h10M10 13h4'],
  soap: ['Мыло', '🧼', 'M5 10h8q3 0 3 3v8H3v-8q0-3 2-3Z'+circle(19, 7, 2), 'M7 10V6h5v4M9 6V3h5M8 15h3m-1.5-1.5v3'],
  shower: ['Душ', '🚿', 'M4 10a7 7 0 0 1 14 0Z', 'M2 10h18M11 3V2M6 14l-1 2m7-2-1 2m7-2-1 2M8 19l-1 2m7-2-1 2'],
  bath: ['Ванна', '🛁', 'M3 12h18l-1 4q-1 3-4 3H8q-3 0-4-3Z', 'M2 12h20M5 12V6a3 3 0 0 1 6 0M9 7h4M7 19l-1 2m11-2 1 2'],
  cold: ['Холод', '🧊', '', 'M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3 7l18 10M3 17L21 7M4 11l3-2-1-4M18 19l-1-4 3-2M4 13l3 2-1 4M18 5l-1 4 3 2'],
  breath: ['Дыхание', '🫁', '', 'M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2-4M5 16h9a3 3 0 1 1-3 3'],
  scale: ['Весы', '⚖️', 'M7 3h10q5 0 4 5l-2 10q-.5 3-4 3H9q-3.5 0-4-3L3 8Q2 3 7 3Z', 'M7 9q5-5 10 0M12 12l3-4'],
  heart: ['Здоровье', '❤️', 'M12 21S2 14 2 9a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 5-10 12-10 12Z', 'M6 12h3l2-3 2 6 2-3h3'],
  book: ['Чтение', '📖', 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1Z', 'M12 6v14M6 9h3m6 0h3'],
  books: ['Книги', '📚', 'M3 4h5v16H3ZM8 6h5v14H8ZM14 5l4-1 4 15-4 1Z', 'M4 8h3m2 8h3m5-2 3-1'],
  pen: ['Письмо', '✍️', 'M3 21l1-6L16 3q1-1 2 0l3 3q1 1 0 2L9 20Z', 'M13 6l5 5M4 15l5 5'],
  notes: ['Заметки', '📝', 'M6 3h13q2 0 2 2v14q0 2-2 2H6Z', 'M3 7h5M3 12h5M3 17h5M12 8h5m-5 4h4'],
  brain: ['Мозг', '🧠', 'M12 5Q7 0 5 7q-5 2-2 7-1 5 4 5 2 4 5 1 3 3 5-1 5 0 4-5 3-5-2-7-2-7-7-2Z', 'M12 5v15M5 7q0 3 3 3M3 14q4-1 5 2m11-9q0 3-3 3m5 4q-4-1-5 2'],
  bulb: ['Идея', '💡', 'M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4Z', 'M10 21h4M12 17v-6l-2-2m2 2 2-2'],
  laptop: ['Ноутбук', '💻', 'M5 5h14v11H5ZM2 16h20l-2 3H4Z', 'M10 11l2 2 4-5'],
  chat: ['Общение', '🗣️', 'M7 4h10q4 0 4 4v6q0 4-4 4h-7l-6 3 1-4q-2-1-2-4V8q0-4 4-4Z', 'M8 9h8m-8 4h5'],
  home: ['Дом', '🧹', 'M4 10l8-7 8 7v10H4Z', 'M2 12l10-9 10 9M10 20v-7h4v7'],
  bed: ['Кровать', '🛏️', 'M3 12h18v6H3ZM6 8h5v4H6Z', 'M3 5v16m18-3v3M13 12V9h5q3 0 3 3'],
  laundry: ['Стирка', '🧺', 'M4 3h16v18H4Z', 'M4 8h16M8 5.5h1'+circle(12,14.5,4.5)+'M8 15q2-2 4 0t4 0'],
  wateringcan: ['Полив', '🪴', 'M8 9h10v11H8ZM8 14L2 8l1 5 5 5Z', 'M11 9V7a5 5 0 0 1 10 0v6q0 3-3 3M12 13h2'],
  flower: ['Цветок', '🌷', 'M9 7a3 3 0 0 1 6 0q7 0 4 6 0 5-5 3-2 5-5 0-6 1-4-4-4-5 4-5Z', circle(12,11,2.4)+'M12 18v4l4-2'],
  leaf: ['Лист', '🌿', 'M5 19C-1 6 13 7 21 3c1 13-5 19-16 16Z', 'M3 21l13-12M9 15v-4m0 4h5'],
  seed: ['Росток', '🌱', 'M12 13Q3 14 3 5q9 0 9 8ZM12 10q0-7 9-7 0 7-9 7Z', 'M12 10v10M6 21q6-3 12 0'],
  paw: ['Питомцы', '🐶', 'M5 17q0-3 4-5 3-4 6 0 4 2 4 5 0 5-7 3-7 2-7-3Z'+circle(4,10,1.6)+circle(9,5,1.8)+circle(15,5,1.8)+circle(20,10,1.6)],
  cat: ['Кот', '🐱', 'M4 11V4l5 3q3-1 6 0l5-3v7q4 10-8 10T4 11Z', 'M8 12v1m8-1v1M11 15h2l-1 1ZM2 15h3m14 0h3'],
  car: ['Автомобиль', '🚗', 'M3 12l3-7h12l3 7v6H3Z', 'M3 11h18M6 15h2m8 0h2M6 18v2m12-2v2'],
  cart: ['Покупки', '🛒', 'M5 7h16l-2 8H7Z', 'M2 3h2l3 12'+circle(9,19.5,1.3)+circle(18,19.5,1.3)],
  coin: ['Сбережения', '💰', ring, 'M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9M12 6v2m0 8v2'],
  gift: ['Подарок', '🎁', 'M3 8h18v4H3ZM5 12h14v9H5Z', 'M12 8C3 8 6-3 12 8c6-11 9 0 0 0v13'],
  family: ['Семья', '👪', head(6,6)+head(18,6)+head(12,11), 'M2 19v-5q0-4 4-4M22 19v-5q0-4-4-4M8 21v-2a4 4 0 0 1 8 0v2'],
  music: ['Музыка', '🎸', circle(6,17,3)+circle(17,15,3), 'M9 17V6l11-3v12M9 10l11-3'],
  piano: ['Пианино', '🎹', 'M3 5h18v14H3Z', 'M9 5v14m6-14v14M7 5v7h2m4-7v7h2'],
  mic: ['Микрофон', '🎤', 'M9 6a3 3 0 1 1 6 0v5a3 3 0 1 1-6 0Z', 'M5 10a7 7 0 0 0 14 0M12 17v4M9 21h6'],
  podcast: ['Подкаст', '🎧', head(12,10)+'M10 15h4l-1 6h-2Z', 'M7 18a9 9 0 1 1 10 0M7 13a5.5 5.5 0 1 1 10 0'],
  photo: ['Фотография', '📸', 'M3 7h5l2-3h4l2 3h5v13H3Z', circle(12,13,4)+'M18 10h.2'],
  paint: ['Рисование', '🎨', 'M12 3a9 9 0 1 0 0 18q3 0 2-3-1-4 3-4 5 0 4-5-2-6-9-6Z', circle(7,12,1)+circle(11,7.5,1)+circle(16,9,1)],
  video: ['Видео', '📹', 'M3 5h18v14H3Z', 'M10 9l5 3-5 3Z'],
  smile: ['Улыбка', '🙏', ring, 'M9 9v1m6-1v1M8 14q4 5 8 0'],
  moon: ['Луна', '🌙', 'M19 17Q8 18 10 3a9 9 0 1 0 9 14Z', 'M17 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z'],
  mute: ['Без звука', '🔇', 'M3 9h4l6-5v16l-6-5H3Z', 'M17 10l4 4m0-4-4 4'],
  nosmoke: ['Без курения', '🚭', 'M2 12h20v4H2Z', slash+'M6 12v4M17 9q0-2-2-3l-1-2M21 9q0-3-2-5'],
  noalcohol: ['Без алкоголя', '🚫', 'M7 4h10l1 6a6 6 0 0 1-12 0Z', slash+'M12 16v5m-4 0h8M7 10h10'],
  phoneoff: ['Без телефона', '📵', 'M7 3h10q2 0 2 2v14q0 2-2 2H7q-2 0-2-2V5q0-2 2-2Z', slash+'M11 18h2'],
  nohand: ['Не трогать', '✋', 'M7 14V6q1-3 3 0V4q1-3 3 0v2q2-3 3 0v2q3-2 3 1v6a7 7 0 0 1-13 3l-3-5q-1-4 4 1Z', slash],
  noheart: ['Перечёркнутое сердце', '💔', 'M12 21S2 14 2 9a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 5-10 12-10 12Z', slash],
};


// Paired tones keep illustrations legible on both light and dark tiles.
const tones = {
  sky: ['#83dafa', '#076a9d'], iris: ['#c1b7ff', '#6047be'],
  rose: ['#ffacba', '#b12e54'], mint: ['#77e1bd', '#06775b'],
  amber: ['#ffd079', '#a95409'], blue: ['#94c4ff', '#285dba'],
};
const palette = {
  sky: 'water glass swim shower bath cold breath soap tooth podcast',
  iris: 'sleep moon yoga meditate stretch brain music mic video piano paint notes',
  rose: 'heart noheart phoneoff nohand nosmoke noalcohol apple boxing flower family gift',
  mint: 'salad leaf seed wateringcan hike climb walk bike tea home scale check soccer',
  amber: 'sun sunrise coffee cat strong coin run basketball jump calfraise bulb paw smile',
};
const toneOf = new Map(Object.entries(palette).flatMap(([tone, keys]) => keys.split(' ').map(k => [k, tones[tone]])));
// A 64-unit grid gives the small exercise figures room for bent knees and elbows.
// Pose order: head, shoulders, hips, rear arm, rear leg, front leg, front arm.
// Each limb is described by its middle and end joints.
const poses = {
  run:      [[43,11],[35,22],[26,35],[[44,30],[54,23]],[[17,47],[6,42]],[[40,41],[45,56]],[[22,19],[14,27]]],
  squat:    [[40,11],[34,22],[20,36],[[45,20],[55,20]],[[36,35],[32,54]],[[41,39],[39,56]],[[44,24],[56,24]]],
  legwave:  [[20,11],[21,23],[25,37],[[13,30],[6,25]],[[19,46],[14,56]],[[41,33],[54,21]],[[31,27],[38,20]]],
  pushup:   [[55,30],[43,32],[25,36],[[40,42],[45,52]],[[16,42],[7,49]],[[16,42],[7,49]],[[32,41],[34,53]]],
  meditate: [[32,13],[32,26],[32,43],[[21,37],[10,35]],[[49,44],[24,54]],[[14,44],[40,54]],[[43,37],[54,35]]],
  walk:     [[36,10],[33,22],[29,37],[[41,30],[50,27]],[[21,47],[11,54]],[[39,45],[44,56]],[[23,25],[17,33]]],
  armwave:  [[32,13],[32,26],[32,39],[[17,28],[12,12]],[[24,48],[21,56]],[[40,48],[43,56]],[[47,28],[52,12]]],
  stretch:  [[40,15],[31,24],[28,37],[[41,32],[51,37]],[[21,45],[14,56]],[[38,46],[45,56]],[[27,9],[44,5]]],
  jump:     [[32,17],[32,29],[32,39],[[19,20],[13,7]],[[22,46],[12,50]],[[42,46],[52,50]],[[45,20],[51,7]]],
  plank:    [[54,24],[43,31],[25,38],[[47,39],[46,48]],[[15,43],[6,48]],[[15,43],[6,48]],[[41,49],[55,49]]],
  lunge:    [[32,10],[31,22],[29,37],[[40,29],[46,23]],[[16,52],[6,49]],[[46,39],[46,56]],[[18,30],[24,38]]],
  calfraise:[[33,10],[31,22],[30,36],[[39,30],[32,35]],[[28,45],[26,51]],[[35,44],[34,52]],[[21,29],[27,35]]],
  curl:     [[24,11],[23,23],[23,37],[[15,29],[19,37]],[[18,46],[13,56]],[[29,46],[32,56]],[[32,35],[44,22]]],
  pullup:   [[32,13],[32,25],[32,39],[[15,22],[12,7]],[[25,49],[29,56]],[[39,49],[36,56]],[[49,22],[52,7]]],
  boxing:   [[30,11],[25,24],[21,38],[[41,24],[54,20]],[[15,47],[8,56]],[[37,42],[42,56]],[[33,32],[41,18]]],
  martial:  [[17,12],[19,24],[26,38],[[11,34],[6,23]],[[21,47],[16,56]],[[41,24],[54,12]],[[31,29],[36,18]]],
  climb:    [[35,12],[29,24],[24,38],[[18,22],[12,12]],[[16,46],[12,56]],[[42,34],[43,45]],[[44,18],[48,6]]],
  row:      [[23,15],[21,27],[28,41],[[32,32],[41,30]],[[39,35],[48,44]],[[39,35],[48,44]],[[31,35],[39,32]]],
  swim:     [[46,24],[36,32],[21,37],[[46,35],[56,32]],[[12,38],[6,38]],[[12,39],[6,40]],[[23,17],[36,9]]],
  hike:     [[33,10],[29,23],[25,37],[[19,28],[13,35]],[[19,47],[9,55]],[[40,41],[42,54]],[[37,33],[48,25]]],
  yoga:     [[32,18],[32,29],[32,41],[[17,16],[30,5]],[[31,48],[31,56]],[[48,43],[36,49]],[[47,16],[34,5]]],
};

const white = '#ffffff', navy = '#253f99', blue = '#3d64df', pale = '#8daffb';
const ink = '#232a49', skin = '#f7b17e', dim = '#d17b56', hair = '#35263f';
const teal = '#159e89', pink = '#ef5366', yellow = '#ffc14e', orange = '#ed7935', purple = '#845ada';
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const group = (transform, content) => `<g transform="${transform}">${content}</g>`;
const segment = (a, b) => 'M' + a + 'L' + b;
const between = (a, b, fraction) => a.map((v, i) => +(v + (b[i] - v) * fraction).toFixed(2));
const facing = new Set(['meditate', 'armwave', 'jump', 'pullup', 'yoga', 'stretch']);
const shirts = {
  run: pink, squat: teal, legwave: purple, pushup: orange, meditate: teal,
  yoga: pink, stretch: purple, lunge: teal, armwave: orange, jump: pink,
  climb: orange, row: teal, boxing: blue, hike: teal, curl: purple, walk: blue,
};

function portrait(key, [x, y]) {
  const front = facing.has(key);
  const bun = ['yoga', 'meditate', 'stretch', 'legwave', 'walk'].includes(key);
  const eyes = key === 'meditate' ? line('M-4 0q1 2 2 0M2 0q1 2 2 0', hair, 1.1)
    : dot(3, 0, 1, hair) + (front ? dot(-3, 0, 1, hair) : '');
  return group(`translate(${x} ${y})`,
    (bun ? dot(-5, -5, 4.1, hair) + line('M-7-3l3-3', yellow, 1.6) : '') +
    dot(0, 0, 7, skin) +
    path(front ? 'M-7 2Q-10-7-2-8Q7-10 7 1L4-3Q0 0-4-2Z' : 'M-6 4Q-11-4-5-7Q-2-9 2-8L8-7Q9-3 3-3L0-3L-2 2Z', hair) +
    eyes + (front ? line('M-2 3Q0 5 2 3', dim, 1.2) : dot(-3, 1, 1.7, skin) + path('M6-1l2 3H5Z', skin)) +
    (key === 'run' || key === 'swim' ? line('M-7-2Q0-5 6-4', key === 'run' ? yellow : blue, 2.5) : ''));
}

function athlete(key, art) {
  const [face, shoulder, hips, rearArm, rearLeg, frontLeg, frontArm] = poses[key];
  const shirt = art ? shirts[key] || blue : blue;
  const accent = art ? orange : pale;
  const front = facing.has(key);
  const tilt = Math.atan2(hips[1] - shoulder[1], hips[0] - shoulder[0]) * 180 / Math.PI - 90;
  const length = Math.round(Math.hypot(hips[0] - shoulder[0], hips[1] - shoulder[1]));
  const torso = group(`translate(${shoulder}) rotate(${tilt.toFixed(1)})`,
    path(`M-7 1Q-8-5 0-5T7 1L5 ${length}Q0 ${length + 4}-5 ${length}Z`, shirt) +
    (art ? '<g opacity=".28">' + path(`M-7 0L-3 4L1 ${length}H-5Z`, ink) + '</g>' +
      line('M-2-3Q0 0 2-3', white, 1.6) + line('M2 4h2', white, 1.6) : ''));
  function arm([elbow, hand], far) {
    const color = art ? far ? dim : skin : far ? pale : navy;
    const sleeve = far && !front ? art ? ink : pale : shirt;
    return line(segment(shoulder, elbow) + 'L' + hand, color, 5.1) +
      line(segment(shoulder, between(shoulder, elbow, .46)), sleeve, 7.6) +
      dot(...hand, key === 'boxing' ? 5.5 : 2.9, key === 'boxing' ? art ? pink : navy : color) +
      (art ? line(segment(between(elbow, hand, .72), between(elbow, hand, .78)), white, 5.3) : '') +
      (key === 'pushup' ? line(segment(hand, [hand[0]+4, hand[1]]), color, 4) : '');
  }
  function leg([knee, foot], far) {
    const color = art ? far ? dim : skin : far ? pale : navy;
    const shorts = art ? far ? '#3b4266' : ink : far ? pale : navy;
    const angle = (key === 'legwave' || key === 'martial') && !far ? -62 : key === 'run' && far ? 102 :
      ['plank','pushup','calfraise'].includes(key) ? 60 : front && far ? 165 : 0;
    const shoe = group(`translate(${foot}) rotate(${angle})`,
      path('M-3-3H2L5-1Q9 0 8 3H-3Z', shorts) +
      (art ? line('M-2 3H8', shirt, 1.8) + line('M2-1h1', white, 1.2) : ''));
    return line(segment(hips, knee) + 'L' + foot, color, 7) +
      line(segment(hips, between(hips, knee, .62)), shorts, 10) +
      (['meditate','yoga','swim'].includes(key) ? '' : shoe);
  }
  const base = art && !['jump','pullup','climb','swim','row'].includes(key)
    ? `<ellipse cx="32" cy="${key === 'plank' ? 54 : 58}" rx="25" ry="3" fill="#828dab" opacity=".22"/>` : '';
  let props = '', over = '';
  switch (key) {
    case 'run': props = line('M4 30h8M7 36h4', accent, 2.8); break;
    case 'legwave': props = line('M45 47Q54 43 57 34', accent, 3); break;
    case 'armwave': props = line('M4 12l2 9M60 12l-2 9', accent, 3); break;
    case 'jump': props = line('M7 24v12M57 24v12', accent, 3); break;
    case 'calfraise': props = line('M10 53V39m-5 5 5-5 5 5', accent, 3.5); break;
    case 'pushup': props = line('M22 24V12m-5 5 5-5 5 5', art ? teal : pale, 3); break;
    case 'pullup': props = line('M4 6H60', art ? ink : blue, 4); break;
    case 'curl': over = line('M37 17l14 9M34 21l6-9M48 31l6-9', art ? ink : blue, 5); break;
    case 'hike': props = line('M51 16L46 55', art ? ink : navy, 3); over = line('M18 19l-5 12', accent, 10); break;
    case 'climb': props = line('M7 11h9M45 6h10M39 49h13', accent, 5); break;
    case 'row': over = path('M2 46H62L52 56H12Z', accent) + line('M34 23l20 36', art ? ink : navy, 4); break;
    case 'swim': over = line('M4 42q7-5 14 0t14 0 14 0 14 0M7 52q6-4 12 0t12 0 12 0 12 0', art ? '#17a6ca' : blue, 5); break;
  }
  return base + props + arm(rearArm, true) + leg(rearLeg, true) +
    (art ? line(segment(shoulder, face), dim, 6) : '') + torso +
    leg(frontLeg, false) + arm(frontArm, false) + (art ? portrait(key, face) : dot(...face, 6.4, navy)) + over;
}

// Large shapes and contrasting insets remain visible at 24–32 px.
function illustration(key, art) {
  if (poses[key]) return athlete(key, art);
  switch (key) {
    case 'water':
      return path('M32 4C26 15 12 27 12 39a20 20 0 0 0 40 0C52 27 38 15 32 4Z', art ? teal : blue) +
        path('M15 40Q18 56 34 55Q47 54 49 40Q42 46 32 40T15 40Z', art ? '#70ded2' : pale) +
        line('M22 34l4-7', white, 4) + (art ? dot(22, 44, 2.5, white) + dot(29, 49, 1.5, white) : '');
    case 'book':
      return path('M5 15h54v38q-15-4-27 2Q19 49 5 53Z', art ? pink : navy) +
        path('M9 9q14-1 21 6v34q-10-6-21-4Z', art ? '#ffdc96' : blue) +
        path('M55 9q-14-1-21 6v34q10-6 21-4Z', art ? '#ffebbd' : pale) +
        path('M40 12l8-2v18l-4-3-4 4Z', art ? pink : navy) +
        line('M15 21l9 2m-9 6 9 2', art ? orange : white, 2.5) +
        (art ? line('M39 35l10-2M15 37l6 1', orange, 2.2) : '');
    case 'target':
      return dot(30, 34, 25, art ? '#be3657' : navy) + dot(30, 34, 19, white) +
        dot(30, 34, 14, art ? pink : blue) + dot(30, 34, 8, white) + dot(30, 34, 4, art ? pink : navy) +
        line('M30 34L52 12', art ? ink : navy, 4) + path('M42 22V13L53 3V11H61L50 22Z', art ? yellow : pale) +
        (art ? path('M42 22L53 11H61L50 22Z', orange) : '');
    case 'sleep':
      return path('M39 6A26 26 0 1 0 57 40Q24 42 39 6Z', art ? purple : navy) +
        path('M49 7Q50 16 59 17Q50 18 49 27Q48 18 39 17Q48 16 49 7Z', art ? yellow : pale) +
        path('M9 34Q19 54 44 52Q13 65 9 34Z', art ? '#b693ff' : blue) +
        (art ? line('M17 28q4 6 8 0', ink, 2.5) + dot(17, 35, 2.8, '#ffabb7') : '');
  }
}

const details = {
  check: line('M7.5 12l3 3 6-6', white, 2.1),
  sun: dot(10.5, 10.5, 1.6, '#fff4be'),
  sunrise: path('M6 15a6 6 0 0 1 12 0Z', yellow),
  dumbbell: line('M6 8v5M18 8v5', white, 1.5),
  kettlebell: path('M8 11h8l-1 2H9Z', white),
  strong: line('M13 15q3-2 5 0', white, 1.5),
  soccer: path('M12 8l4 3-1.5 5h-5L8 11Z', white),
  basketball: line('M6 6q6 6 0 12', white, 1.3),
  tennis: dot(6, 6, 2.4, '#96c832'),
  glass: path('M7 11q3-1 5 0t5 0l-1 9H8Z', '#36acd8') + dot(14, 15, 1.2, white),
  tea: path('M8 13h4v3H8Z', yellow),
  coffee: path('M4 11h12q0 7-6 7t-6-7Z', '#a85931') + line('M6 13q2 4 5 3', '#ffdaa7', 1.4),
  salad: dot(11, 9, 2.4, pink) + dot(16, 10, 1.5, yellow) + line('M5 15h14', white, 1.4),
  apple: path('M12 6Q13 1 20 2Q18 6 12 6Z', teal) + line('M7 13l1-2', white, 1.5),
  cook: line('M8 14v2', white, 1.6) + line('M10 4h4', orange, 2.4),
  pill: path('M9 8l3-3a5 5 0 0 1 7 7l-3 3Z', pink) + line('M14 7l1-1', white, 1.5),
  eyedrop: path('M4 19v-4l4-4 5 5-4 4Z', '#38bde2'),
  tooth: path('M14 6l1-3 1 3 3 1-3 1-1 3-1-3-3-1Z', white),
  razor: line('M7 6h10', white, 1.4),
  soap: line('M8 15h3m-1.5-1.5v3', white, 1.7),
  shower: line('M6 14l-1 2m7-2-1 2m7-2-1 2M8 19l-1 2m7-2-1 2', '#26b3dd', 2),
  bath: dot(16, 8, 2, '#5fc8f0') + dot(20, 5, 1.2, '#5fc8f0'),
  cold: dot(12, 12, 2.5, white),
  breath: line('M5 16h9a3 3 0 1 1-3 3', teal, 1.8),
  scale: dot(12, 12, 1.7, pink),
  heart: line('M6 12h3l2-3 2 6 2-3h3', white, 1.8),
  books: path('M9 7h3v12H9Z', yellow) + line('M4 8h3m2 8h3', white, 1.3),
  pen: path('M5 16l3 3-4 1Z', yellow) + line('M8 14l5-5', white, 1.3),
  notes: line('M12 16h3', pink, 1.8),
  brain: line('M12 5v15', white, 1.4),
  bulb: path('M9 16q0-3-2-5a5.5 5.5 0 1 1 10 0q-2 2-2 5Z', yellow) + line('M10 11l2 2 2-2', white, 1.5),
  laptop: path('M6 6h12v9H6Z', ink) + line('M10 11l2 2 4-5', '#69ebcd', 1.6),
  chat: line('M8 9h8m-8 4h5', white, 1.6),
  home: path('M10 20v-7h4v7Z', white) + line('M2 12l10-9 10 9', orange, 2.1),
  bed: path('M6 8h5v4H6Z', white),
  laundry: dot(12, 14, 3.6, navy) + path('M8.6 14q2-2 4 0t3 0a3.5 3.5 0 0 1-7 0Z', '#6adcea'),
  wateringcan: dot(13, 15, 2.4, white),
  flower: dot(12, 11, 2.8, yellow) + line('M12 18v4l4-2', teal, 1.8),
  leaf: line('M6 18l10-9', white, 1.6),
  seed: path('M13 9q0-5 7-5-1 5-7 5Z', '#7ec641'),
  paw: path('M9 17q-2-4 3-2 5-2 3 2l-3 2Z', white),
  cat: path('M10 15h4l-2 2Z', pink),
  car: path('M5 10l2-4h10l2 4Z', white) + line('M6 15h2m8 0h2', yellow, 2),
  cart: path('M7 7V4h5v3M13 7V2h5v5', orange),
  coin: line('M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9M12 6v2m0 8v2', white, 1.6),
  gift: line('M12 9v12M4 10h16', yellow, 2.4),
  family: dot(12, 11, 2.4, yellow),
  music: dot(6, 17, 2.5, pink) + dot(17, 15, 2.5, blue),
  piano: path('M7 5h2v7H7ZM13 5h2v7h-2Z', ink),
  mic: line('M10 7h4M10 10h4', white, 1.3),
  podcast: dot(12, 10, 2.5, pink),
  photo: dot(12, 13, 3.5, ink) + dot(11, 12, 1.1, white),
  paint: dot(7, 12, 1.5, pink) + dot(11, 7.5, 1.5, yellow) + dot(16, 9, 1.5, teal),
  video: path('M9 8l7 4-7 4Z', white),
  smile: dot(6.5, 13, 1.3, pink) + dot(17.5, 13, 1.3, pink),
  moon: path('M17 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z', yellow),
  mute: line('M17 10l4 4m0-4-4 4', pink, 2),
};

// The same keys and viewBox are used for every style, including saved selections.
export const ICONS = {};
export const ICON_ART = {};
export const ICON_DUO = {};
for (const [key, [label, e, body, detail = '']] of Object.entries(shapes)) {
  const [fill, outline] = toneOf.get(key) || tones.blue;
  const plain = d => d ? `<path d="${d}"/>` : '';
  ICONS[key] = { label, e, s: plain(body) + plain(detail) };
  const large = illustration(key, true);
  if (large) {
    ICON_ART[key] = group('translate(1 1) scale(.34375)', large);
    ICON_DUO[key] = group('translate(1 1) scale(.34375)', illustration(key, false));
    continue;
  }
  const tile = (paint, edge, strokes) => `<g fill="none" stroke="${edge}" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6">` +
    (body ? `<path d="${body}" fill="${paint}" fill-rule="evenodd"/>` : '') +
    (detail ? line(detail, strokes, 1.9) : '') + '</g>';
  ICON_ART[key] = tile(fill, outline, outline) + (details[key] || (detail === slash ? line(slash, pink, 2.6) : ''));
  ICON_DUO[key] = tile(pale, blue, navy);
}

export const ICON_GROUPS = [
  ['check', 'target', 'clock', 'sunrise', 'sun', 'sleep'],
  ['run', 'walk', 'squat', 'stretch', 'armwave', 'legwave', 'pushup', 'plank', 'lunge', 'jump', 'calfraise', 'dumbbell', 'curl', 'kettlebell', 'strong', 'pullup', 'boxing', 'martial', 'climb', 'row', 'bike', 'swim', 'soccer', 'basketball', 'tennis', 'hike', 'yoga', 'meditate'],
  ['water', 'glass', 'tea', 'coffee', 'salad', 'apple', 'cook', 'pill', 'eyedrop', 'tooth', 'razor', 'soap', 'shower', 'bath', 'cold', 'breath', 'scale', 'heart'],
  ['book', 'books', 'pen', 'notes', 'brain', 'bulb', 'laptop', 'chat'],
  ['home', 'bed', 'laundry', 'wateringcan', 'flower', 'leaf', 'seed', 'paw', 'cat', 'car', 'cart', 'coin', 'gift', 'family'],
  ['music', 'piano', 'mic', 'podcast', 'photo', 'paint', 'video', 'smile', 'moon', 'mute'],
  ['nosmoke', 'noalcohol', 'phoneoff', 'nohand', 'noheart'],
];
export const ICON_KEYS = [...new Set([...ICON_GROUPS.flat(), ...Object.keys(ICONS)])].filter(k => ICONS[k]);
export const ICON_HINTS = [
  [/кур(ит|ен|ю|ив)|сигар|никотин|вейп/, 'nosmoke'],
  [/алкогол|спиртн|(^|[^а-я])пив[оа]|(^|[^а-я])вин[оа]/, 'noalcohol'],
  [/соцсет|телефон|смартфон|экран|инстаграм|тикток|ютуб|гаджет/, 'phoneoff'],
  [/ногт/, 'nohand'],
  [/кофе/, 'coffee'],
  [/(^|[^а-я])вод[аыуе]?([^а-я]|$)|стакан|(^|[^а-я])пить/, 'water'],
  [/подтяг|турник/, 'pullup'],
  [/присед/, 'squat'],
  [/растяж|растягив|наклон|стретч|гибкост|к носкам|до носков/, 'stretch'],
  [/мах(и|ами)?\s*рук|рук(ами|ой)\s*мах|прыжк(и|ов)?\s*звезд|джампинг/, 'armwave'],
  [/мах(и|ами)?\s*ног|ног(ами|ой)\s*мах|мах\s*ног/, 'legwave'],
  [/носоч|икр[ыа]/, 'calfraise'],
  [/(^|[^а-я])гир[яиюейь]/, 'kettlebell'],
  [/гантел|бицепс/, 'curl'],
  [/отжим/, 'pushup'],
  [/планк/, 'plank'],
  [/выпад/, 'lunge'],
  [/прыжк(?!.*звезд)|скакалк|джамп/, 'jump'],
  [/бокс|ударн/, 'boxing'],
  [/единобор|карате|дзюдо|таэквон|ушу|самооборон/, 'martial'],
  [/скалодром|скалолаз|восхожд/, 'climb'],
  [/гребл|байдар|каноэ/, 'row'],
  [/(^|[^а-я])футбол/, 'soccer'],
  [/баскетбол/, 'basketball'],
  [/теннис/, 'tennis'],
  [/поход|треккинг|хайк|турист/, 'hike'],
  [/йог/, 'yoga'],
  [/пресс|силов|штанг/, 'strong'],
  [/зарядк|спорт|трениров|фитнес|упражн|(^|[^а-я])зал([^а-я]|$)/, 'dumbbell'],
  [/(^|[^а-я])бег|пробеж|кросс|марафон/, 'run'],
  [/медит|осознан/, 'meditate'],
  [/дыхан|пранаям/, 'breath'],
  [/(^|[^а-я])(сон|сна|спать)|(^|[^а-я])лечь|отбой|высып/, 'sleep'],
  [/подъ[её]м|встать|встава|рассвет/, 'sunrise'],
  [/шаг|прогулк|гулять|пешк|ходьб/, 'walk'],
  [/велосип|(^|[^а-я])вело/, 'bike'],
  [/плав|бассейн/, 'swim'],
  [/зуб|флосс/, 'tooth'],
  [/витамин|таблет|лекарств|омега|добавк/, 'pill'],
  [/чит|чтен|книг|страниц/, 'book'],
  [/уч[ие]|урок|курс|англ|язык|билет|экзамен|конспект/, 'books'],
  [/дневник|запис|писать|журнал/, 'pen'],
  [/овощ|фрукт|салат|зелен/, 'salad'],
  [/питан|сахар|сладк|(^|[^а-я])еда|диет|яблок/, 'apple'],
  [/музык|гитар/, 'music'],
  [/деньг|копи|бюджет|расход|сбереж|накоп|финанс/, 'coin'],
  [/уборк|убрат|убира|посуд|стирк/, 'home'],
  [/растен|цвет(ы|ок)|полив/, 'wateringcan'],
  [/собак|выгул|(^|[^а-я])п[её]с([^а-я]|$)/, 'paw'],
  [/кошк|(^|[^а-я])кот([^а-я]|$)/, 'cat'],
  [/брить|бритье/, 'razor'],
  [/глаз|капли/, 'eyedrop'],
  [/видео|фильм|сериал/, 'video'],
  [/код|программ|(^|[^а-я])работ/, 'laptop'],
  [/позвон|звонок|родител|общен|друз/, 'chat'],
  [/благодар|улыб|настроен/, 'smile'],
  [/мозг|памят|голов/, 'brain'],
  [/иде[яи]|творч/, 'bulb'],
  [/ча[йюя]|зелен.*чай/, 'tea'],
  [/готов|кулинар|рецепт|завтрак|ужин|обед/, 'cook'],
  [/душ(?![а-я])|мыться/, 'shower'],
  [/ванн/, 'bath'],
  [/стирк|бель[её]/, 'laundry'],
  [/вес|взвеш|похуде/, 'scale'],
  [/закалива|холодн.*душ|моржева/, 'cold'],
  [/мыл[оа]|руки мыть|гигиен/, 'soap'],
  [/застил|кровать|постел/, 'bed'],
  [/заметк|список дел/, 'notes'],
  [/фото|снимок|камер/, 'photo'],
  [/рисова|живопис|акварель|скетч/, 'paint'],
  [/пианин|фортепиан|клавиш/, 'piano'],
  [/(^|[^а-я])петь|вокал|пение/, 'mic'],
  [/подкаст|аудиокниг|наушник/, 'podcast'],
  [/магазин|покупк/, 'cart'],
  [/подар|добр(ое|ота)/, 'gift'],
  [/вечерн|луна|отход ко сну/, 'moon'],
  [/рассад|семен|росток/, 'seed'],
  [/без игр|гейм|компьютерн.*игр/, 'mute'],
  [/семь[яюи]|дети|реб[её]н/, 'family'],

];
export const guessIcon = name => {
  const s = String(name).toLowerCase().replace(/ё/g, 'е');
  return ICON_HINTS.find(([re, k]) => ICONS[k] && re.test(s))?.[1] || null;
};
export const EMOJI_TO_ICON = Object.fromEntries(Object.entries(ICONS).map(([k, v]) => [v.e, k]));
export const ICON_STYLES = Object.fromEntries(Object.entries({
  mono: 'Чёрно-белые', art: 'Иллюстрации', duo: 'Силуэты', emoji: 'Эмодзи', line: 'Контурные',
}).sort((a, b) => a[1].localeCompare(b[1], 'ru')));
export function setIcon(box, icon) {
  const html = iconHTML(icon);
  if (box._ic !== html) { box.innerHTML = html; box._ic = html; }
}
export function iconHTML(icon, style = document.body.dataset.icons) {
  const def = ICONS[icon];
  if (!def) return esc(icon);
  if (style === 'emoji') return def.e;
  if (style === 'duo') return `<svg class="ha duo" viewBox="0 0 24 24" aria-hidden="true">${ICON_DUO[icon]}</svg>`;
  if (style === 'art') return `<svg class="ha" viewBox="0 0 24 24" aria-hidden="true">${ICON_ART[icon]}</svg>`;
  return `<svg class="hi" viewBox="0 0 24 24" aria-hidden="true">${def.s}</svg>`;
}
export const IC = {
  trash: '<svg class="ic del-ic" viewBox="0 0 24 24"><path d="M3.5 6.5h17M9 6V3h6v3M6 7l1 12q0 2 2 2h6q2 0 2-2l1-12M10 10.5v6m4-6v6"/></svg>',
  history: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 20h18M6 16v-6m6 6V4m6 12v-4"/></svg>',
  skip: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 6l6 6-6 6M13 6l6 6-6 6"/></svg>',
  minus: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  full: '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  reset: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 1 5M4 5v6h6"/></svg>',
  note: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5ZM14 3v5h5M9 12h6m-6 4h4"/></svg>',
  edit: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 21l1-5L16 4q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20ZM13 7l4 4"/></svg>',
  archive: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 4h18v5H3ZM5 9v9q0 2 2 2h10q2 0 2-2V9M10 13h4"/></svg>',
  more: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.55" stroke="none" fill="currentColor"/><circle cx="12" cy="12" r="1.55" stroke="none" fill="currentColor"/><circle cx="12" cy="19" r="1.55" stroke="none" fill="currentColor"/></svg>',
  cal: '<svg class="ic" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="16" rx="3.5"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>',
  order: '<svg class="ic" viewBox="0 0 24 24"><path d="M7 20V4L3 8m4-4 4 4M17 4v16l-4-4m4 4 4-4"/></svg>',
  grip: '<svg class="ic" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.45" stroke="none" fill="currentColor"/><circle cx="9" cy="12" r="1.45" stroke="none" fill="currentColor"/><circle cx="9" cy="18" r="1.45" stroke="none" fill="currentColor"/><circle cx="15" cy="6" r="1.45" stroke="none" fill="currentColor"/><circle cx="15" cy="12" r="1.45" stroke="none" fill="currentColor"/><circle cx="15" cy="18" r="1.45" stroke="none" fill="currentColor"/></svg>',
  sun: '<svg class="ic" viewBox="0 0 24 24"><path d="M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M19 5l-1.4 1.4M5 19l1.4-1.4M19 19l-1.4-1.4"/></svg>',
  moon: '<svg class="ic" viewBox="0 0 24 24"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>',
  auto: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/></svg>',
  lock: '<svg class="ic" viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 14v3"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24"><path d="M4.5 12h15M12 4.5v15"/></svg>',
  face: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 8V5q0-2 2-2h3M16 3h3q2 0 2 2v3M3 16v3q0 2 2 2h3M16 21h3q2 0 2-2v-3M9 9v2m6-2v2M12 10v3h-1M9 16q3 3 6 0"/></svg>',
};

