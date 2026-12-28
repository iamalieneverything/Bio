(function(){
  var hero=document.querySelector('.hero'),cv=hero.querySelector('canvas'),g=cv.getContext('2d'),mt=hero.querySelector('.mount'),cap=hero.querySelector('.cap');
  var btns=[].slice.call(hero.querySelectorAll('.modes button')),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TXT={calm:'صهارة قليلة اللزوجة والغازات، تنساب حممها على السفوح.',wild:'صهارة عالية اللزوجة وكثيرة الغازات، تنفجر وتقذف الرماد.'};
  var mode='calm',P=[],W,H,sx,sy,k,lim=0,q=1,seen=true,last=0,raf=0;
  function size(){var r=hero.getBoundingClientRect(),m=mt.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);W=r.width;H=r.height;cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);k=m.width/1200;sx=m.left-r.left+m.width/2;sy=m.top-r.top+88*k;var phone=W<=860;lim=(phone?cap:hero.querySelector(".top")).getBoundingClientRect().bottom-r.top+(phone?4:0);q=phone?Math.min(1,Math.max(.45,(sy-lim)/330)):1;}
  function R(a,b){return a+Math.random()*(b-a)}
  function spawn(dt){
    var n;
    if(mode==='wild'){
      for(n=0;n<dt*46;n++)P.push({t:'ash',x:sx+R(-16,16)*k,y:sy,vx:R(-26,20)*k,vy:-R(190,330)*k*q,r:R(12,24)*k,gr:R(16,30)*k,a:0,l:R(2.6,4),c:['#59636D','#6E7882','#454F59'][Math.random()*3|0]});
      if(Math.random()<dt*16)P.push({t:'rock',x:sx,y:sy,vx:R(-210,210)*k,vy:-R(300,560)*k*Math.sqrt(q),r:R(3,7)*k,a:0,l:4,c:Math.random()<.5?'#E0401A':'#2B343D'});
    }else{
      if(Math.random()<dt*46)P.push({t:'rock',x:sx+R(-10,10)*k,y:sy,vx:R(-55,55)*k,vy:-R(110,270)*k,r:R(3,7)*k,a:0,l:2,c:Math.random()<.6?'#E0401A':'#F2692A'});
      if(Math.random()<dt*5)P.push({t:'ash',x:sx,y:sy,vx:R(-20,4)*k,vy:-R(50,80)*k,r:R(8,14)*k,gr:14*k,a:0,l:4,c:'#FFF6CF'});
    }
  }
  function step(dt){
    spawn(dt);
    P=P.filter(function(p){p.a+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      if(p.t==='ash'){p.r+=p.gr*dt;p.vy*=1-.42*dt;p.vx-=9*k*dt}else p.vy+=420*k*dt;
      return p.a<p.l&&(p.t==='ash'||p.vy<0||p.y<sy+30*k+Math.abs(p.x-sx)*1.6)});
  }
  function draw(){
    g.clearRect(0,0,W,H);
    P.forEach(function(p){g.globalAlpha=p.t==='ash'?Math.min(1,p.a*6)*Math.min(1,(p.l-p.a)*.8)*.85:1;g.globalAlpha*=Math.max(0,Math.min(1,(p.y-p.r-lim)/50));g.fillStyle=p.c;g.beginPath();g.arc(p.x,p.y,Math.max(.5,p.r),0,7);g.fill()});
    g.globalAlpha=1;
  }
  function loop(t){raf=0;if(!seen||document.hidden)return;var dt=Math.min(.05,(t-last)/1000||.016);last=t;step(dt);draw();raf=requestAnimationFrame(loop)}
  function go(){if(calm){P=[];for(var i=0;i<130;i++)step(.03);draw()}else if(!raf)raf=requestAnimationFrame(loop)}
  function set(m){mode=m;hero.dataset.mode=m;cap.textContent=TXT[m];btns.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.m===m))});go()}
  btns.forEach(function(b){b.addEventListener('click',function(){set(b.dataset.m)})});
  document.getElementById('try').addEventListener('click',function(){set('wild')});
  addEventListener('resize',function(){size();go()});document.addEventListener('visibilitychange',go);
  new IntersectionObserver(function(e){seen=e[0].isIntersecting;go()}).observe(hero);
  size();go();
})();
