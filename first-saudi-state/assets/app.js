(function(){
  var ev=window.EV,i=0,$=function(s){return document.querySelector(s)};
  var vents=[].slice.call(document.querySelectorAll('.vent')),box=$('.wallbox');
  var calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(k,move){
    i=(k+ev.length)%ev.length;
    $('.ed').textContent=ev[i][0];$('.event h2').textContent=ev[i][1];$('.et').textContent=ev[i][2];
    $('#cnt').textContent=(i+1)+' من '+ev.length;
    vents.forEach(function(b,n){n===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current')});
    if(move&&box.scrollWidth>box.clientWidth){
      var b=vents[i].getBoundingClientRect(),r=box.getBoundingClientRect();
      box.scrollBy({left:b.left+b.width/2-(r.left+r.width/2),behavior:calm?'auto':'smooth'});
    }
  }
  vents.forEach(function(b,n){b.addEventListener('click',function(){show(n,true)})});
  $('#next').addEventListener('click',function(){show(i+1,true)});
  $('#prev').addEventListener('click',function(){show(i-1,true)});
  var tabs=[].slice.call(document.querySelectorAll('.tabs button'));
  tabs.forEach(function(t){t.addEventListener('click',function(){
    $('.mapgrid').dataset.view=t.dataset.v;
    tabs.forEach(function(x){x.setAttribute('aria-pressed',String(x===t))});
  })});
})();
