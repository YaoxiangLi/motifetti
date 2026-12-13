import {clock,PPQ,ticksLength} from './model.js';

const reference='https://www.cangqiang.com.cn/bofang/138094.html';
const bar=4*PPQ;

// The reference prints the shared opening once, followed by numbered endings.
function sinianLines(source) {
  const text=source.split(/歌词段落[：:]/).at(-1).split(/曲谱[：:]/)[0]
    .replace(/[\s/]/g,'').replace(/[（(]([12])([^）)]+)[）)]/g,'|$2');
  const [common,first,second]=text.split('|');
  if(!second) return null;
  const phrases=s=>s.split(/(?<=[，。？！])/u).filter(Boolean);
  const opening=phrases(common);
  const one=phrases(first),two=phrases(second);
  if(opening.length!==10 || one.length!==2 || two.length!==3) return null;
  const entries=[];
  for(const [start,ending] of [[4,one],[51,two]]) {
    const offsets=[0,2,4,6,8,12,16,18,20,22];
    opening.forEach((line,i)=>entries.push({tick:(start+offsets[i])*bar,text:line}));
    for(const offset of [24,32]) {
      entries.push({tick:(start+offset)*bar,text:ending[0]},{tick:(start+offset+4)*bar,text:ending[1]});
    }
  }
  entries.push({tick:44*bar,text:'间奏'},{tick:91*bar,text:two[2]});
  return entries.sort((a,b)=>a.tick-b.tick);
}

// Read only the quoted lyric array. Never execute scripts from a saved page.
export function fromSavedPage(html) {
  const payload=html.match(/"lyric"\s*:\s*`([^\x60]*)`/);
  if(payload) {
    const rows=JSON.parse(payload[1].replaceAll('\\"','"'));
    if(Array.isArray(rows)&&rows.every(row=>typeof row==='string'))return rows.join('');
  }
  throw Error('网页中未找到歌词，请导入 LRC 或粘贴文字。');
}

export function parseLyrics(source,song) {
  const time=clock(song.tempos),end=ticksLength(song);
  if(!source.trim() || source.length>100000) throw Error('请输入歌词，最多十万字。');
  if(/^https?:\/\/\S+$/.test(source.trim())) throw Error('请打开链接，复制“歌词段落”中的文字。');
  const offset=Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1]??0);
  const entries=[],plain=[];
  for(const line of source.trim().split(/\r?\n/)) {
    const tags=[...line.matchAll(/\[(\d+):(\d{1,2}(?:\.\d+)?)\]/g)];
    if(!tags.length) {
      if(line.trim()&&!/^\[\w+:.*\]$/i.test(line.trim())) plain.push(line.trim());
      continue;
    }
    const text=line.slice(tags.at(-1).index+tags.at(-1)[0].length).trim();
    for(const [,minutes,seconds] of tags) {
      const at=Number(minutes)*60+Number(seconds)+offset/1000;
      if(!Number.isFinite(at)||at>=time.secondsAt(end)) throw Error('歌词时间超出伴奏长度，请检查时间标签。');
      entries.push({tick:Math.max(0,Math.round(time.tickAt(at))),text});
    }
  }
  if(entries.length) {
    if(plain.length) throw Error('部分歌词缺少时间标签，请补全或使用纯文本。');
    return entries.sort((a,b)=>a.tick-b.tick);
  }
  if(song.title==='思念') {
    const aligned=sinianLines(source);
    if(aligned && aligned.at(-1).tick<end) return aligned;
    if(source.includes('歌词段落')||source.includes('（1')) throw Error('请复制完整的歌词段落，包含两个编号及最后一句。');
  }
  if(!plain.length) throw Error('没有可显示的歌词。');
  const first=song.tracks[0].clips.find(c=>c.section && !/^(前奏|Intro)/.test(c.name))?.start??0;
  return plain.map((text,i)=>({tick:Math.round(first+(end-first)*i/plain.length),text}));
}

export function attachLyrics(root,{signal,getSong,getTick,playing,toggle,seek,save,persist}) {
  const preview=root.querySelector('.sing-preview');
  preview.onclick=()=>root.querySelector('.sing-open').click();
  let previousLines,previousIndex;
  function previewAt(tick) {
    const {lyrics,title,lyricCredit}=getSong();
    preview.hidden=!lyrics?.length;
    if(preview.hidden)return;
    const index=lyrics.findLastIndex(line=>line.tick<=tick);
    if(previousLines===lyrics && previousIndex===index)return;
    previousLines=lyrics;
    previousIndex=index;
    preview.querySelector('small').textContent=[title,lyricCredit,'大字跟唱 ↗'].filter(Boolean).join(' · ');
    preview.querySelector('strong').textContent=lyrics[index]?.text||'♪';
    preview.querySelector('span').textContent=lyrics[index+1]?.text??'';
  }
  const modal=document.createElement('dialog');
  modal.className='sing-dialog';
  modal.lang='zh-CN';
  modal.setAttribute('aria-label','歌词跟唱');
  modal.innerHTML=`<header><strong></strong><button data-key="smaller" aria-label="缩小歌词">A−</button><button data-key="larger" aria-label="放大歌词">A+</button>
    <button data-key="edit">编辑歌词</button><button data-key="close" aria-label="关闭歌词">×</button></header>
    <div class="sing-scroll"></div>
    <div class="sing-editor" hidden>
      <p class="sing-source">打开<a href="${reference}" target="_blank" rel="noopener noreferrer">《思念》参考谱</a>，复制“歌词段落”全文并保留两个编号，或导入保存的 HTML 网页。</p>
      <p>也可导入 LRC，或每行粘贴一句。纯文本按行均分时间，播放时可逐句校准。</p>
      <textarea aria-label="歌词文本" placeholder="[00:08.89] 第一行歌词"></textarea>
      <input aria-label="导入歌词" type="file" accept=".lrc,.txt,.html,.htm,text/plain,text/html">
      <button data-key="apply">应用歌词</button><button data-key="cancel">取消</button>
    </div>
    <div class="sing-message"><output role="status"></output><button data-key="export" hidden>导出 LRC</button><button data-key="persist" hidden>保存工程</button></div>
    <footer><button data-key="play">播放</button><button data-key="reset">重来</button>
    <input type="range" aria-label="跟唱进度" min="0" step="1"><span></span>
    <button data-key="stamp">标记下一句</button></footer>`;
  document.body.append(modal);
  const find=selector=>modal.querySelector(selector);
  const key=name=>find('[data-key='+name+']');
  const view=find('.sing-scroll'),editor=find('.sing-editor'),input=find('textarea'),slider=find('[type=range]');
  const message=find('output');
  let lines=[],current=-2,next=0,size=1,time;
  function render() {
    current=-2;
    view.replaceChildren(...lines.map(({text,tick},index)=>{
      const line=document.createElement('button');
      line.textContent=text||'♪';
      line.onclick=()=>{next=index;seek(tick);update();};
      return line;
    }));
    editor.hidden=true;
    view.hidden=false;
    update();
  }
  function update() {
    previewAt(getTick());
    if(!modal.open)return;
    const tick=getTick();
    key('play').textContent=playing()?'暂停':'播放';
    const seconds=Math.floor(time.secondsAt(tick));
    slider.value=tick;
    find('footer span').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    key('stamp').disabled=!lines.length||!editor.hidden||next>=lines.length;
    key('stamp').textContent=next<lines.length?'标记第 '+(next+1)+' 句':'已标完';
    const index=lines.findLastIndex(line=>line.tick<=tick);
    if(index===current||!editor.hidden)return;
    view.children[current]?.removeAttribute('aria-current');
    current=index;
    view.children[index]?.setAttribute('aria-current','true');
    (view.children[index]??view.firstChild)?.scrollIntoView({block:'center'});
  }
  function lrc(){
    return lines.map(({tick,text})=>{
      const cs=Math.round(time.secondsAt(tick)*100);
      return '['+String(Math.floor(cs/6000)).padStart(2,'0')+':'+(cs%6000/100).toFixed(2).padStart(5,'0')+'] '+text;
    }).join('\n');
  }
  function edit(){
    input.value=lrc();
    view.hidden=true;
    editor.hidden=false;
    update();
  }
  root.querySelector('.sing-open').onclick=()=>{
    const song=getSong();
    time=clock(song.tempos);
    slider.max=ticksLength(song);
    find('strong').textContent=[song.title,song.lyricCredit].filter(Boolean).join(' · ');
    find('.sing-source').hidden=song.title!=='思念';
    lines=structuredClone(song.lyrics??[]);
    key('persist').hidden=key('export').hidden=!lines.length;
    next=0;
    message.textContent='';
    modal.showModal();
    render();
    if(!lines.length)edit();
  };
  slider.oninput=()=>{seek(+slider.value);update();};
  key('play').onclick=()=>{toggle();update();};
  key('reset').onclick=()=>{next=0;seek(0);update();};
  key('close').onclick=()=>modal.close();
  key('edit').onclick=()=>{if(editor.hidden)edit();};
  key('cancel').onclick=()=>{message.textContent='';render();};
  for(const [name,delta] of [['smaller',-.15],['larger',.15]]) key(name).onclick=()=>{
    size=Math.max(.55,Math.min(2,size+delta));
    view.style.setProperty('--scale',size);
    current=-2;
    update();
  };
  find('[type=file]').onchange=async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    try {
      const text=await file.text();
      input.value=/\.html?$/i.test(file.name)?fromSavedPage(text):text;
      message.textContent='已读取，请点击应用歌词。';
    } catch {message.textContent='读取失败，请选择 LRC、TXT 或参考谱的 HTML 网页。';}
  };
  key('export').onclick=()=>{
    const link=document.createElement('a');
    link.download=getSong().title+'.lrc';
    link.href=URL.createObjectURL(new Blob([lrc()],{type:'text/plain;charset=utf-8'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  key('persist').onclick=async()=>{
    try {
      key('persist').disabled=true;
      await persist();
      message.textContent='已保存。下次从 Studio 的 Saved projects 打开。';
    } catch(error){message.textContent=error.message;}
    finally {key('persist').disabled=false;}
  };
  key('apply').onclick=()=>{
    try {
      lines=parseLyrics(input.value,getSong());
      next=0;
      save(structuredClone(lines));
      key('persist').hidden=key('export').hidden=false;
      message.textContent='歌词已应用，可在本机保存。';
      render();
    } catch(error){message.textContent=error.message;}
  };
  key('stamp').onclick=()=>{
    const tick=getTick();
    if(tick+lines.length-next>=+slider.max){message.textContent='已到曲末，请回到前面标记。';return;}
    if(next && tick<=lines[next-1].tick){message.textContent='请移到上一句之后再标记。';return;}
    lines[next++].tick=tick;
    for(let i=next;i<lines.length;i++)lines[i].tick=Math.max(lines[i].tick,lines[i-1].tick+1);
    try {save(structuredClone(lines));} catch(error){message.textContent=error.message;return;}
    message.textContent='已标记第 '+next+' 句';
    render();
  };
  signal.addEventListener('abort',()=>modal.remove(),{once:true});
  return update;
}
