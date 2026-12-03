import type { CharacterId } from '../types/game';

type BanterPair = readonly [string, string];

const MATCHUP_BANTER: Record<string, readonly BanterPair[]> = {
  'abdelrahman:ali': [
    ['افصل المايك يا علي، اللاب بيهنج من الدوشة!', 'دوشة إيه؟ ده صوت المخرج العبقري!'],
    ['هكتبلك سكريبت يقفل الكلاكيت دلوقتي!', 'ده أنا هدهنك ألوان تخليك لوجو متحرك!']
  ],
  'abdelrahman:salah': [
    ['عضلاتك دي متعرفش تحل bug واحد في الكود!', 'جبت الدامبل من الجيم عشان أفرمتلك اللاب!'],
    ['استنى بس أما أفتح الـ terminal وأهاكك!', 'الكاريزما لوحدها تكسبك من غير ما ألمسك!']
  ],
  'abdelrahman:tamer': [
    ['حاسب بقى ده أنا عامل sudo override على الماتش!', 'كلمة زيادة وهطلع الكارنيه وأقفل السيرفر!'],
    ['الآلة الحاسبة بتاعتك دي قدام الـ JS بتعيط!', 'ساكت بس مركز... وهحسبلك الخسارة بالجنيه!']
  ],
  'ali:salah': [
    ['ارفع الإضاءة يا صلاح، المشهد ده محتاج أكشن!', 'استنى أما أخلص التمرينة وأشيلك بالبار!'],
    ['صوتي لوحده 200 ديسيبل يطير الكاريزما!', 'الدامبل التوينز جاهز يكسّر الكلاكيت!']
  ],
  'ali:tamer': [
    ['أكشن! اللقطة دي هتتصور بالألوان كلها!', 'مفيش تصوير هنا... مراجعة حسابات فورية!'],
    ['أنا المخرج وأنا اللي هقول امتى نوقف!', 'الـ VIP Card بيقول الماتش خلص لصالح تامر!']
  ],
  'salah:tamer': [
    ['تقدر تشيل البار ده ولا ننده حد من الحسابات؟', 'بالـ Red Audit هسحب طاقتك قبل ما ترفع الدامبل!'],
    ['يوم التمرين النهاردة، جهّز نفسك!', 'ساكت بس بتكلم 5 لغات... وكلهم بيقولوا هتخسر!']
  ],
  'abdelrahman:abdelrahman': [
    ['مين فينا الـ Production ومين الـ Staging؟', 'أنا النسخة الـ stable... وانت هتعمل crash!']
  ],
  'ali:ali': [
    ['اتنين مخرجين في نفس اللوكيشن؟', 'بس أنا صوتي أعلى وألواني أجرأ!']
  ],
  'salah:salah': [
    ['مين فينا اللي بيشيل وزن أتقل؟', 'تعالى نشوف مين الكاريزما الأصلية في الجيم!']
  ],
  'tamer:tamer': [
    ['كارنيه قصاد كارنيه... مين سلطته أعلى؟', 'الميزانية مش هتسمح غير بتامر واحد يكسب!']
  ]
};

const CHARACTER_TAUNTS: Record<CharacterId, readonly string[]> = {
  abdelrahman: [
    'استنى بس أما أفتح اللاب وأهاكك!',
    'يا حبيبتي إزيك وإزاي حبيبك بقى... استعد!'
  ],
  ali: [
    'أكشن! اللقطة دي بتاعتي مية في المية!',
    'فرشة الألوان جاهزة... هتطلع لوحة فنية!'
  ],
  salah: [
    'جبت الدامبل من الجيم مخصوص عشانك!',
    'النهاردة يوم التمرين... والقهوة على حسابك!'
  ],
  tamer: [
    'ساكت بس كل خطوة محسوبة بالمللي!',
    'الكارنيه جاهز... واللي يقرب يتحاسب!'
  ]
};

export function getMatchupBanter(p1Id: CharacterId, p2Id: CharacterId, rng: () => number = Math.random): BanterPair {
  if (p1Id === p2Id) {
    const mirrorList = MATCHUP_BANTER[`${p1Id}:${p2Id}`];
    if (mirrorList && mirrorList.length > 0) {
      return mirrorList[Math.floor(rng() * mirrorList.length)];
    }
  }

  const sorted = [p1Id, p2Id].sort();
  const key = `${sorted[0]}:${sorted[1]}`;
  const list = MATCHUP_BANTER[key];
  if (list && list.length > 0) {
    const picked = list[Math.floor(rng() * list.length)];
    return p1Id === sorted[0] ? picked : [picked[1], picked[0]];
  }

  const p1Taunts = CHARACTER_TAUNTS[p1Id];
  const p2Taunts = CHARACTER_TAUNTS[p2Id];
  return [
    p1Taunts[Math.floor(rng() * p1Taunts.length)],
    p2Taunts[Math.floor(rng() * p2Taunts.length)]
  ];
}
