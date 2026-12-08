let crtAudioSerial=0;
function crtAudio(src,name,compact=false){
  const id='crt-audio-'+(++crtAudioSerial),label=e(name);
  const bars=Array.from({length:72},(_,i)=>{
    const envelope=Math.sin(Math.PI*(i+1)/73);
    const height=8+envelope*(12+Math.abs(Math.sin(i*1.71)+Math.cos(i*.43))*25);
    return '<line x1="'+(i*8+16)+'" x2="'+(i*8+16)+'" y1="'+(42-height/2).toFixed(1)+'" y2="'+(42+height/2).toFixed(1)+'"/>';
  }).join('');
  return '<section class="tx-media crt-audio" aria-label="'+label+' player" data-crt-audio data-playing="false">'+
    (compact?'':'<div class="crt-audio-heading"><h3>'+label+'</h3><span class="crt-audio-status" data-audio-status>Ready</span></div>')+
    '<div class="crt-audio-signal"><input class="crt-wave-seek" data-audio-seek aria-label="Position in '+label+'" type="range" min="0" max="1000" step="1" value="0"><svg aria-hidden="true" viewBox="0 0 600 84" preserveAspectRatio="none">'+
    '<defs><clipPath id="'+id+'"><rect data-audio-clip width="0" height="84"/></clipPath></defs>'+
    '<path class="crt-audio-axis" d="M0 42H600M0 12V72M600 12V72"/>'+
    '<g class="crt-audio-bars">'+bars+'</g><g class="crt-audio-played" clip-path="url(#'+id+')">'+bars+'</g>'+
    '<line class="crt-audio-playhead" data-audio-playhead x1="0" x2="0" y1="8" y2="76"/>'+
    '</svg><span class="crt-audio-scan"></span></div>'+
    '<div class="crt-audio-controls"><button type="button" data-audio="toggle" aria-label="Play '+label+'">Play</button>'+
    '<output class="crt-audio-time" data-audio-time>00:00 / --:--</output></div>'+
    '<p class="crt-audio-error" data-audio-error role="status" hidden></p>'+
    '<audio preload="metadata" aria-label="'+label+'" src="'+e(src)+'" data-audio-name="'+label+'"></audio></section>';
}
const crtAudioTime=seconds=>Number.isFinite(seconds)?String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(Math.floor(seconds%60)).padStart(2,'0'):'--:--';
function crtAudioUpdate(audio){
  const player=audio.closest('[data-crt-audio]');if(!player)return;
  const duration=audio.duration,position=Number.isFinite(duration)&&duration>0?audio.currentTime/duration:0;
  const playing=!audio.paused&&!audio.ended;
  player.dataset.playing=String(playing);
  const toggle=player.querySelector('[data-audio="toggle"]');
  toggle.textContent=playing?'Pause':'Play';toggle.setAttribute('aria-label',(playing?'Pause ':'Play ')+audio.dataset.audioName);
  const seek=player.querySelector('[data-audio-seek]');
  seek.value=String(Math.round(position*1000));seek.setAttribute('aria-valuetext',crtAudioTime(audio.currentTime)+' of '+crtAudioTime(duration));
  player.querySelector('[data-audio-time]').textContent=crtAudioTime(audio.currentTime)+' / '+crtAudioTime(duration);
  player.querySelector('[data-audio-clip]').setAttribute('width',String(position*600));
  for(const attr of ['x1','x2'])player.querySelector('[data-audio-playhead]').setAttribute(attr,String(position*600));
  const status=player.querySelector('[data-audio-status]');if(status)status.textContent=audio.error?'Unavailable':audio.ended?'End of transmission':playing?'Receiving':audio.currentTime?'Paused':'Ready';

}
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-audio]');if(!button)return;
  const audio=button.closest('[data-crt-audio]').querySelector('audio');event.preventDefault();
  if(!audio.paused)audio.pause();
  else{
    for(const other of document.querySelectorAll('[data-crt-audio] audio,[data-crt-video] video'))if(other!==audio)other.pause();
    try{await audio.play()}catch{
      const error=button.closest('[data-crt-audio]').querySelector('[data-audio-error]');error.hidden=false;
      error.textContent='The recording is unavailable.';
    }
  }
  crtAudioUpdate(audio);
});
document.addEventListener('input',event=>{
  if(!event.target.matches('[data-audio-seek]'))return;
  const audio=event.target.closest('[data-crt-audio]').querySelector('audio');
  if(Number.isFinite(audio.duration)){audio.currentTime=audio.duration*Number(event.target.value)/1000;crtAudioUpdate(audio)}
});
for(const type of ['loadedmetadata','durationchange','timeupdate','play','pause','ended','volumechange','error'])
  document.addEventListener(type,event=>{if(event.target.matches?.('[data-crt-audio] audio')){crtAudioUpdate(event.target);if(event.target.error){const fallback=event.target.closest('[data-audio-transmission]')?.querySelector('[data-recording-fallback]');if(fallback)fallback.hidden=false}}},true);
