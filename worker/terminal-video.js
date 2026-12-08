function crtVideo(src,name){
  const label=e(name);
  return '<section class="tx-media crt-video" data-crt-video aria-label="'+label+' player">'+
    '<div class="crt-audio-heading"><h3>'+label+'</h3><span class="crt-audio-status" data-video-status>Preparing preview</span></div>'+
    '<div class="crt-video-screen"><video playsinline preload="metadata" aria-label="'+label+'" data-video-name="'+label+'" src="'+e(src)+'"></video><img data-video-poster alt="Preview frame from '+label+'" hidden></div>'+
    '<div class="crt-video-controls"><button type="button" data-video="toggle">Play</button>'+
    '<label><span class="sr-only">Position in '+label+'</span><input data-video-seek type="range" min="0" max="1000" value="0" step="1"></label>'+
    '<output class="crt-audio-time" data-video-time>00:00 / --:--</output><button type="button" data-video="mute" aria-pressed="false">Mute</button>'+
    '<button type="button" data-video="fullscreen">Full screen</button></div><p data-video-error role="status" hidden>The recording is unavailable. The written transmission remains available.</p></section>';
}
function crtVideoUpdate(video){
  const p=video.closest('[data-crt-video]');if(!p)return;
  const playing=!video.paused&&!video.ended;
  p.querySelector('[data-video="toggle"]').textContent=playing?'Pause':'Play';
  const seek=p.querySelector('[data-video-seek]');
  seek.value=Number.isFinite(video.duration)?Math.round(1000*video.currentTime/video.duration):0;
  seek.setAttribute('aria-valuetext',crtAudioTime(video.currentTime)+' of '+crtAudioTime(video.duration));
  p.querySelector('[data-video-time]').textContent=crtAudioTime(video.currentTime)+' / '+crtAudioTime(video.duration);
  const mute=p.querySelector('[data-video="mute"]');mute.textContent=video.muted?'Unmute':'Mute';mute.setAttribute('aria-pressed',String(video.muted));
  p.querySelector('[data-video-status]').textContent=video.error?'Unavailable':video.ended?'End of transmission':playing?'Receiving':video.currentTime?'Paused':video.dataset.preview?'Ready':'Preparing preview';
  p.querySelector('[data-video-error]').hidden=!(video.error||p.dataset.playFailed);
}
for(const type of ['loadedmetadata','seeked','timeupdate','play','pause','ended','volumechange','error'])document.addEventListener(type,event=>{
  const video=event.target;if(!video.matches?.('[data-crt-video] video'))return;
  const player=video.closest('[data-crt-video]');
  if(type==='loadedmetadata'&&!video.dataset.preview&&!video.dataset.started)video.currentTime=Math.min(1,video.duration/10);
  if(type==='seeked'&&!video.dataset.preview&&!video.dataset.started){
    video.dataset.preview='true';
    try{
      const canvas=document.createElement('canvas');canvas.width=Math.min(960,video.videoWidth);canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      const poster=player.querySelector('[data-video-poster]');poster.src=canvas.toDataURL('image/jpeg',.8);poster.hidden=false;
    }catch{} // External videos may prevent canvas access; their decoded frame is still visible.
    video.currentTime=0;
  }
  if(type==='play'){video.dataset.started='true';player.querySelector('[data-video-poster]').hidden=true}
  crtVideoUpdate(video);
},true);
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-video]');if(!button)return;event.preventDefault();
  const p=button.closest('[data-crt-video]'),video=p.querySelector('video');
  if(button.dataset.video==='mute')video.muted=!video.muted;
  else if(button.dataset.video==='fullscreen'){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await p.requestFullscreen()}catch{}
  }else if(!video.paused)video.pause();
  else{
    for(const other of document.querySelectorAll('[data-crt-audio] audio,[data-crt-video] video'))if(other!==video)other.pause();
    delete p.dataset.playFailed;try{await video.play()}catch{p.dataset.playFailed='true'}
  }
  crtVideoUpdate(video);
});
document.addEventListener('input',event=>{
  if(!event.target.matches('[data-video-seek]'))return;
  const video=event.target.closest('[data-crt-video]').querySelector('video');
  video.dataset.started='true';video.closest('[data-crt-video]').querySelector('[data-video-poster]').hidden=true;
  if(Number.isFinite(video.duration))video.currentTime=video.duration*Number(event.target.value)/1000;
});
