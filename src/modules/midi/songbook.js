import {PPQ} from './model.js';

const star=['Twinkle, twinkle, little star,','How I wonder what you are!'];
const jacques=['Frère Jacques,','Frère Jacques,','Dormez-vous ?','Dormez-vous ?',
  'Sonnez les matines,','Sonnez les matines,','Ding, dang, dong !','Ding, dang, dong !'];
const buns=['Hot cross buns!','Hot cross buns!','One a penny, two a penny,','Hot cross buns!'];
const farm='Old MacDonald had a farm,';
const chorus='E-I-E-I-O!';
const verses={
  twinkle:[
    [...star,'Up above the world so high,','Like a diamond in the sky.',...star],
    ['When the blazing sun is gone,','When he nothing shines upon,','Then you show your little light,','Twinkle, twinkle, all the night.',...star],
    ['Then the traveller in the dark','Thanks you for your tiny spark,','He could not see which way to go,','If you did not twinkle so.',...star]
  ],
  brother:[jacques,jacques,jacques,jacques],
  mary:[
    ['Mary had a little lamb,','Little lamb, little lamb,','Mary had a little lamb,','Its fleece was white as snow.'],
    ['And everywhere that Mary went,','Mary went, Mary went,','And everywhere that Mary went,','The lamb was sure to go.'],
    ['It followed her to school one day,','School one day, school one day,','It followed her to school one day,','Which was against the rule.'],
    ['It made the children laugh and play,','Laugh and play, laugh and play,','It made the children laugh and play,','To see a lamb at school.']
  ],
  london:[
    ['London Bridge is falling down,','Falling down, falling down,'],
    ['Build it up with wood and clay,','Wood and clay, wood and clay,'],
    ['Wood and clay will wash away,','Wash away, wash away,'],
    ['Build it up with bricks and stone,','Bricks and stone, bricks and stone,']
  ].map(([line,echo])=>[line,echo,line,'My fair lady.']),
  joy:[
    ['Freude, schöner Götterfunken,','Tochter aus Elysium,','Wir betreten feuertrunken,','Himmlische, dein Heiligtum!',
      'Deine Zauber binden wieder,','Was die Mode streng geteilt,','Alle Menschen werden Brüder,','Wo dein sanfter Flügel weilt.'],
    ['Wem der große Wurf gelungen,','Eines Freundes Freund zu sein,','Wer ein holdes Weib errungen,','Mische seinen Jubel ein!',
      'Ja, wer auch nur eine Seele','Sein nennt auf dem Erdenrund!','Und wer’s nie gekonnt, der stehle','Weinend sich aus diesem Bund!']
  ],
  buns:[buns,['If you have','No daughters,','Give them to your sons,','Hot cross buns!'],buns,buns],
  row:[
    ['Lightly row, lightly row,','O’er the glassy waves we go!','Smoothly glide, smoothly glide,','On the silent tide.',
      'Let the winds and waters be','Mingled with our melody.','Sing and float, sing and float,','In our little boat.'],
    ['Lightly row, lightly row,','In our fairy bark we go!','Swiftly glide, swiftly glide,','On the flowing tide.',
      'While the waves are whispering low,','Singing sweetly, on we go.','Sing and float, sing and float,','In our little boat.']
  ],
  farm:[['a cow','moo'],['a duck','quack'],['a pig','oink']].map(([animal,call])=>[
    farm,chorus,'And on that farm he had '+animal+',',chorus,
    'With a '+call+' '+call+' here,','And a '+call+' '+call+' there,',
    'Here a '+call+', there a '+call+',','Everywhere a '+call+' '+call+'!',farm,chorus
  ]),
  // Original camp verses for the eight-bar round.
  mountains:[
    ['I love the mountains,','I love the morning air,','I love the river,','And skipping stones out there.',
      'I hear the echo','Come tumbling down the hill.','La la la la, la la la la,','Sing it with me still!'],
    ['I love the pine trees,','I love the winding trail,','I love the raindrops','That drum upon my pail.',
      'I hear the thunder','Come rolling down the hill.','La la la la, la la la la,','Sing it with me still!'],
    ['I love the starlight,','I love the moonlit snow,','I love the lanterns','That light the path below.',
      'I hear our voices','Go dancing up the hill.','La la la la, la la la la,','Sing it with me still!']
  ]
};

// Section starts follow the arranged clips. The farm's two short calls share two bars.
export function songbookLyrics(id,clips) {
  const sections=clips.filter(clip=>clip.section);
  const lines=[{tick:0,text:'♪ 前奏'}];
  verses[id].forEach((verse,index)=>{
    const start=sections[index+1].start;
    const bars=(sections[index+2].start-start)/(4*PPQ);
    verse.forEach((text,i)=>{
      const offset=id==='farm' ? [0,2,4,6,8,10,12,13,14,16][i] : i*bars/verse.length;
      lines.push({tick:start+offset*4*PPQ,text});
    });
  });
  lines.push({tick:sections.at(-1).start,text:'♪ 尾奏'});
  return lines;
}

// New Chinese words written for the two vocal passes of this Studio arrangement.
export function sinianLyrics() {
  const lines=[{tick:0,text:'♪ 前奏'}];
  function add(start,offsets,words) {
    words.forEach((text,i)=>lines.push({tick:(start+offsets[i])*4*PPQ,text}));
  }
  const verse=[0,2,4,6,8,12,16,18,20,22];
  add(4,verse,['风吹过小巷','吹开木窗','谁家屋檐下','风铃轻轻响',
    '我把一封没寄出的信','又读了一遍，天就快亮',
    '那年春天','你种的海棠','如今花开','开满了院墙']);
  add(51,verse,['月爬上屋顶','照亮石阶','谁在老桥上','吹起那支歌',
    '我把一盏暖黄的灯','留在窗前，陪着夜色',
    '你说秋天','等桂花开了','沿着河岸','一路唱着歌']);
  for(const start of [28,75]) {
    add(start,[0,4,8,12],['思念啊，越过山岗','落在你回家的路上',
      '思念啊，越过山岗','愿你抬头看见这扇窗']);
    if(start===28) lines.push({tick:44*4*PPQ,text:'♪ 间奏'});
  }
  add(91,[0,4],['愿你抬头看见这扇窗','♪ 尾奏']);
  return lines.sort((a,b)=>a.tick-b.tick);
}
