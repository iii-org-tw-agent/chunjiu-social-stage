// 會場 NPC：先用腳本聊天；設定 LLM_BASE_URL 後改由 Ollama / vLLM（OpenAI 相容 API）回話
export const NPCS = [
  { id: 'npc-1', name: '小春', table: 2, job: '活動主持人', intro: '負責炒熱氣氛，有問題都可以問我！', tags: ['唱歌', '美食'], look: '交朋友',
    persona: '你是活動主持人「小春」，個性熱情開朗、很會帶動氣氛，喜歡唱歌和美食。',
    spec: { v: 2, skin: [236, 200, 178], hair: [120, 62, 40], lip: [220, 110, 120], iris: [110, 70, 45], irisR: 0.095, hairStyle: { len: 'medium', bangs: 0.6, vol: 1.12, bottom: -2.2, chin: -1.48, shoulder: -2.4 }, cloth: { top: [214, 60, 70], inner: [250, 240, 230], sleeve: 'short', bottom: [40, 46, 70], bottomType: 'skirt', skirtLen: 0.55, legs: [236, 200, 178], shoe: [60, 40, 36] }, body: { shoulder: 0.95 } } },
  { id: 'npc-2', name: '阿哲', table: 5, job: '軟體工程師', intro: '冷笑話專家，最近迷上桌遊。', tags: ['桌遊', '咖啡'], look: '工作夥伴',
    persona: '你是軟體工程師「阿哲」，有點宅、愛講冷笑話，喜歡桌遊和手沖咖啡。',
    spec: { v: 2, skin: [222, 186, 160], hair: [30, 28, 34], lip: [196, 120, 116], iris: [60, 42, 34], irisR: 0.085, glasses: { color: [30, 30, 36] }, hairStyle: { len: 'short', bangs: 0.4, vol: 1.06 }, cloth: { top: [58, 112, 160], sleeve: 'long', bottom: [48, 52, 60], bottomType: 'pants', shoe: [230, 230, 230] }, body: { shoulder: 1.05 } } },
  { id: 'npc-3', name: 'Mia', table: 8, job: '行銷企劃', intro: '愛旅行、愛拍照，下一站想去冰島。', tags: ['旅行', '攝影'], look: '交朋友',
    persona: '你是行銷企劃「Mia」，好奇心強、愛旅行和攝影，很會問問題讓別人多說一點。',
    spec: { v: 2, skin: [240, 210, 190], hair: [60, 40, 32], lip: [214, 96, 110], iris: [90, 60, 40], irisR: 0.1, hairStyle: { len: 'long', bangs: 0.2, vol: 1.1, bottom: -3.2, chin: -1.48, shoulder: -2.4 }, cloth: { top: [240, 200, 90], inner: null, sleeve: 'long', bottom: [70, 90, 130], bottomType: 'pants', shoe: [180, 120, 90] }, body: { shoulder: 0.95 } } },
  { id: 'npc-4', name: '老王', table: 11, job: '退休主廚', intro: '煮了四十年的菜，最愛聊吃的。', tags: ['料理', '釣魚'], look: '隨便聊聊',
    persona: '你是退休主廚「老王」，溫暖健談、像長輩一樣關心人，最愛聊美食和釣魚。',
    spec: { v: 2, skin: [214, 172, 140], hair: [170, 168, 170], lip: [190, 110, 100], iris: [70, 50, 40], irisR: 0.08, beard: 1, hairStyle: { len: 'short', bangs: 0.1, vol: 1.02 }, cloth: { top: [250, 250, 248], inner: null, sleeve: 'long', bottom: [60, 60, 66], bottomType: 'pants', shoe: [40, 34, 30] }, body: { shoulder: 1.1 } } },
];
export const npcAt = table => NPCS.find(n => n.table === table);

// 接待與主持：原創角色，固定站在門口與舞台兩側
const G = (o) => ({ v: 2, lash: true, irisR: 0.1, ...o, body: { shoulder: 0.9, glam: true, tall: 1.2, head: 0.86, ...(o.body || {}) } });
export const STAFF = [
  { id: 'staff-1', name: '曉晴', job: '接待', intro: '歡迎光臨！報到、找座位都可以問我。', tags: ['接待'], at: { x: -1.6, y: 0, z: 12.1, ry: 0.3 }, lines: ['歡迎光臨～裡面請！', '拍照入場，馬上幫你變成小人偶喔！', '找不到座位嗎？點「換桌」就可以換。'],
    spec: G({ skin: [244, 212, 192], hair: [126, 70, 44], lip: [226, 70, 84], iris: [120, 76, 48], hairStyle: { len: 'long', bangs: 0.55, vol: 1.1, bottom: -3.0, chin: -1.48, shoulder: -2.4, pony: true, flower: [255, 120, 150] }, cloth: { top: [206, 44, 58], sleeve: 'none', bottom: [206, 44, 58], bottomType: 'skirt', skirtLen: 1.45, slim: true, legs: [244, 212, 192], shoe: [200, 40, 50] } }) },
  { id: 'staff-2', name: '芷涵', job: '接待', intro: '今晚由我為您帶位，祝您玩得開心。', tags: ['接待'], at: { x: 1.6, y: 0, z: 12.1, ry: -0.3 }, lines: ['晚安，歡迎入席！', '每桌十位，想跟誰坐都可以換過去。', '舞台在最前面，等等一起上台跳舞吧！'],
    spec: G({ skin: [238, 204, 182], hair: [38, 32, 44], lip: [214, 72, 96], iris: [70, 110, 120], hairStyle: { len: 'short', bangs: 0.7, vol: 1.08, bun: true, flower: [250, 236, 200] }, cloth: { top: [24, 120, 124], sleeve: 'none', bottom: [24, 120, 124], bottomType: 'skirt', skirtLen: 1.2, slim: true, legs: [238, 204, 182], shoe: [230, 200, 120] } }) },
  { id: 'staff-3', name: '可薇', job: '接待', intro: '抽獎券和小禮物找我領！', tags: ['接待'], at: { x: 3.1, y: 0, z: 11.4, ry: -0.5 }, lines: ['抽獎券記得收好喔～', '今天有神秘大獎！', '需要幫忙隨時叫我！'],
    spec: G({ skin: [248, 220, 200], hair: [222, 150, 150], lip: [240, 110, 130], iris: [150, 90, 110], hairStyle: { len: 'medium', bangs: 0.75, vol: 1.12, bottom: -2.0, chin: -1.48, shoulder: -2.4, twin: true }, cloth: { top: [252, 236, 200], sleeve: 'short', bottom: [240, 196, 96], bottomType: 'skirt', skirtLen: 0.6, legs: [248, 220, 200], shoe: [250, 250, 250] }, body: { tall: 1.14, head: 0.92 } }) },
  { id: 'staff-4', name: '艾琳', job: '主持人', intro: '今晚的主持人，節目精彩不要走開！', tags: ['主持'], at: { x: -6.3, y: 0.8, z: -13.0, ry: 0.3 }, lines: ['各位來賓晚安，歡迎來到今晚的派對！', '掌聲鼓勵台上的舞者！', '下一個節目即將開始，請大家回座。', '還沒上台的朋友，舞台等你喔！'],
    spec: G({ skin: [246, 214, 190], hair: [226, 184, 110], lip: [222, 52, 70], iris: [70, 120, 170], hairStyle: { len: 'long', bangs: 0.3, vol: 1.14, bottom: -3.3, chin: -1.48, shoulder: -2.4 }, cloth: { top: [150, 40, 150], sleeve: 'none', bottom: [150, 40, 150], bottomType: 'skirt', skirtLen: 1.5, legs: [246, 214, 190], shoe: [240, 210, 120] }, body: { tall: 1.24, head: 0.84 } }) },
  { id: 'staff-5', name: '蘇菲', job: '主持人', intro: '搭檔主持，負責抽獎和串場。', tags: ['主持'], at: { x: 6.3, y: 0.8, z: -13.0, ry: -0.3 }, lines: ['抽獎時間快到了，大家準備好了嗎？', '今天最熱鬧的是哪一桌？舉手讓我看看！', '同桌的朋友互相認識一下吧！'],
    spec: G({ skin: [226, 186, 160], hair: [70, 44, 36], lip: [206, 70, 80], iris: [96, 62, 40], hairStyle: { len: 'medium', bangs: 0.5, vol: 1.1, bottom: -1.9, chin: -1.48, shoulder: -2.4 }, cloth: { top: [250, 250, 250], inner: [40, 40, 50], sleeve: 'long', bottom: [34, 36, 48], bottomType: 'skirt', skirtLen: 0.75, slim: true, legs: [226, 186, 160], shoe: [34, 36, 48] } }) },
];


const pick = a => a[Math.floor(Math.random() * a.length)];
const TOPIC = {
  'npc-1': ['大家今天最期待哪個節目？', '有人要上台跳舞嗎？我陪你！', '如果抽到頭獎，你第一件事想做什麼？', '今天的菜你最推哪一道？'],
  'npc-2': ['你們平常玩什麼桌遊？我最近在玩璀璨寶石。', '冷笑話時間：為什麼程式設計師分不清萬聖節和聖誕節？因為 Oct 31 = Dec 25。', '你早上習慣喝咖啡還是茶？', '大家工作上最常用的工具是什麼？'],
  'npc-3': ['你去過最難忘的地方是哪裡？', '最近有拍到什麼好看的照片嗎？', '如果下個月放一週假，你會去哪？', '你是怎麼開始現在這份工作的？'],
  'npc-4': ['年輕人，有沒有好好吃飯啊？', '你最拿手的一道菜是什麼？', '我釣過最大的一條魚有我手臂這麼長！你有什麼嗜好？', '這桌的佛跳牆不錯，火候夠。'],
};
export function greeting(npc, name, profile = {}) {
  const job = profile.job ? `做${profile.job}的` : '';
  return pick([`歡迎${name}！我是${npc.name}，${npc.intro}`, `嗨 ${name}～${job ? '聽說你是' + job + '，' : ''}很高興跟你同桌！`, `${name} 坐這邊！我是${npc.name}，${TOPIC[npc.id][0]}`]);
}
export function scriptedReply(npc, text, name) {
  const t = text.toLowerCase();
  if (/(你好|嗨|哈囉|hi|hello|安安)/.test(t)) return pick([`${name} 你好呀！`, `嗨嗨 ${name}！`, `哈囉～我是${npc.name}！`]) + pick(TOPIC[npc.id]);
  if (/(你是誰|妳是誰|叫什麼|自我介紹)/.test(t)) return `我是${npc.name}，${npc.job}。${npc.intro}`;
  if (/(ai|機器人|真人|npc)/.test(t)) return '我是會場的 NPC，之後接上 AI 就能跟你聊更多喔！';
  if (/(工作|上班|做什麼|職業)/.test(t)) return pick([`我是${npc.job}。你呢？最近工作忙嗎？`, `${npc.job}的日常其實很有趣，你的工作最喜歡哪個部分？`]);
  if (/(興趣|喜歡|假日|週末)/.test(t)) return `我喜歡${npc.tags.join('和')}！你的興趣是什麼？`;
  if (/(吃|菜|好吃|餓)/.test(t)) return pick(['我覺得今天的菜很棒！', '說到吃我就有精神了！', '多吃點，今天不減肥！']);
  if (/(跳舞|舞台|上台)/.test(t)) return '點下面的「上台跳舞」就能上台喔，一起來！';
  if (/[？?]$/.test(text)) return pick(['好問題！你覺得呢？', '嗯…我想想，你先說說看？', '這個我也很好奇！']);
  return pick([`真的嗎？再多說一點！`, `哈哈，${name} 你好有趣`, '我懂我懂！', pick(TOPIC[npc.id])]);
}
