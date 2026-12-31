/* FINAL4 speed: pause interval work while app hidden */
(function(){var _si=window.setInterval;window.setInterval=function(fn,ms){if(typeof fn!=='function')return _si.apply(window,arguments);var a=[].slice.call(arguments,2);return _si(function(){if(document.hidden)return;fn.apply(null,a);},ms);};})();

/* Derek News — visitor location + favorite teams (stored ONLY on this device).
   Location: the visitor's current location is the starting point.
   A place they chose (typed city/ZIP, GPS via "Use my location", or
   Back to Cicero, NY) is saved in localStorage on their own device and
   always wins. With no chosen place, an approximate IP-based location
   is fetched automatically on load (no GPS prompt on load) and used as
   the starting location, refreshed on later loads; Cicero, NY is only
   the fallback while that lookup runs or if it fails. Coordinates go
   only to the weather services (Open-Meteo, National Weather Service,
   Windy radar) and a reverse-geocode lookup to name the place —
   nowhere else. Teams: picks kept in localStorage on their own device. */
window.__dnLoc=(function(){
  var DEF={lat:43.1713,lon:-76.1250,label:'Cicero, NY',live:false};
  function raw(){try{var s=JSON.parse(localStorage.getItem('dn-location-v1')||'null');if(s&&isFinite(s.lat)&&isFinite(s.lon))return s;}catch(e){}return null;}
  function get(){var s=raw();if(s)return{lat:+s.lat,lon:+s.lon,label:s.label||'Your location',live:true,approx:!!s.approx,auto:!!s.auto};return DEF;}
  /* Auto current location (Dec 20, 2026): no chosen place saved (or
     only a previous auto place) -> fetch approximate IP location in
     the background. Weather paints instantly with the fallback/saved
     place; when the lookup lands somewhere materially different the
     place is saved as auto and the page reloads once so every
     location-aware widget starts from current location. A chosen
     place (no auto flag) is never overridden. */
  (function autoLocate(){
    /* Current location first on launch (Derek, Dec 26, 2026): GPS if
       allowed, else approximate IP — so nobody has to open Weather and
       tap Use my location. A place typed/chosen THIS session wins
       until the app is reopened. */
    var locating=false;
    function run(){
    try{if(sessionStorage.getItem('dn-manual-loc')==='1')return;}catch(e){}
    if(locating)return;locating=true;
    function grab(url){return new Promise(function(res,rej){var done=false;var t=setTimeout(function(){if(!done){done=true;rej(new Error('timeout'));}},4000);fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){if(!done){done=true;clearTimeout(t);res(d);}}).catch(function(e){if(!done){done=true;clearTimeout(t);rej(e);}});});}
    function apply(d){
      var lat=+d.latitude,lon=+d.longitude;
      if(d.success===false||d.error||!isFinite(lat)||!isFinite(lon)||!d.city)throw new Error('no location');
      var label=d.city+(d.region_code?', '+d.region_code:'');
      try{if(sessionStorage.getItem('dn-manual-loc')==='1')return;}catch(e){}
      var cur=raw();
      var base=cur||DEF;
      var dist=Math.max(Math.abs(lat-base.lat),Math.abs(lon-base.lon));
      try{localStorage.setItem('dn-location-v1',JSON.stringify({lat:+lat.toFixed(4),lon:+lon.toFixed(4),label:label,approx:true,auto:true}));}catch(e){}
      var materiallyDifferent=cur?(dist>0.05||label!==cur.label):(dist>0.05||label!==DEF.label);
      locating=false;
      if(!materiallyDifferent)return;
      var lastReload=0;try{lastReload=+localStorage.getItem('dn-auto-loc-reloaded-at')||0;}catch(e){}
      if(Date.now()-lastReload>300000){try{localStorage.setItem('dn-auto-loc-reloaded-at',String(Date.now()));}catch(e){}location.reload();}
    }
    function ipLocate(){
      grab('https://ipwho.is/').then(apply).catch(function(){
        grab('https://ipapi.co/json/').then(apply).catch(function(){locating=false;});
      });
    }
    if(navigator.geolocation&&window.isSecureContext!==false){
      navigator.geolocation.getCurrentPosition(function(pos){
        var lat=+pos.coords.latitude.toFixed(4),lon=+pos.coords.longitude.toFixed(4);
        fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+lat+'&longitude='+lon+'&localityLanguage=en')
          .then(function(r){return r.json();})
          .then(function(d){
            var city=(d.city||d.locality||'').replace(/^Town of /,'');
            var code=(d.principalSubdivisionCode||'').split('-').pop();
            apply({latitude:lat,longitude:lon,city:city||'Your location',region_code:code});
          }).catch(function(){apply({latitude:lat,longitude:lon,city:'Your location'});});
      },function(){locating=false;ipLocate();},{timeout:10000,maximumAge:0,enableHighAccuracy:true});
    }else ipLocate();
    }
    run();
    window.addEventListener('pageshow',run);
    document.addEventListener('visibilitychange',function(){if(!document.hidden)run();});
  })();
  /* Local-news place (Dec 14, 2026): null = no saved place (default
     Cicero -> CNY news as before); {cny:true} = saved place inside
     the Central New York box (keep LocalSYR/CNY Central path);
     otherwise {city,state,label} parsed from the saved label
     ("Rochester, NY" / "Rochester, New York") for a live local
     headlines query. Unparseable label ("Your location") -> null. */
  function place(){
    var l=get();if(!l.live)return null;
    if(Math.abs(l.lat-43.05)<0.75&&Math.abs(l.lon+76.15)<0.95)return{cny:true,label:l.label};
    var m=String(l.label||'').match(/^([^,]+),\s*(.+)$/);
    if(!m||/your location/i.test(l.label))return null;
    return{cny:false,city:m[1].trim(),state:m[2].trim(),label:l.label};
  }
  return{def:DEF,get:get,place:place,
    save:function(o){try{localStorage.setItem('dn-location-v1',JSON.stringify(o));}catch(e){}},
    clear:function(){try{localStorage.removeItem('dn-location-v1');}catch(e){}}};
})();
window.__dnLocPoint=(function(){var l=window.__dnLoc.get();return l.lat+','+l.lon;})();
window.__dnTeams=(function(){
  var TEAMS={"mlb": [["29", "ARI", "Arizona Diamondbacks"], ["11", "ATH", "Athletics"], ["15", "ATL", "Atlanta Braves"], ["1", "BAL", "Baltimore Orioles"], ["2", "BOS", "Boston Red Sox"], ["16", "CHC", "Chicago Cubs"], ["4", "CHW", "Chicago White Sox"], ["17", "CIN", "Cincinnati Reds"], ["5", "CLE", "Cleveland Guardians"], ["27", "COL", "Colorado Rockies"], ["6", "DET", "Detroit Tigers"], ["18", "HOU", "Houston Astros"], ["7", "KC", "Kansas City Royals"], ["3", "LAA", "Los Angeles Angels"], ["19", "LAD", "Los Angeles Dodgers"], ["28", "MIA", "Miami Marlins"], ["8", "MIL", "Milwaukee Brewers"], ["9", "MIN", "Minnesota Twins"], ["21", "NYM", "New York Mets"], ["10", "NYY", "New York Yankees"], ["22", "PHI", "Philadelphia Phillies"], ["23", "PIT", "Pittsburgh Pirates"], ["25", "SD", "San Diego Padres"], ["26", "SF", "San Francisco Giants"], ["12", "SEA", "Seattle Mariners"], ["24", "STL", "St. Louis Cardinals"], ["30", "TB", "Tampa Bay Rays"], ["13", "TEX", "Texas Rangers"], ["14", "TOR", "Toronto Blue Jays"], ["20", "WSH", "Washington Nationals"]], "nba": [["1", "ATL", "Atlanta Hawks"], ["2", "BOS", "Boston Celtics"], ["17", "BKN", "Brooklyn Nets"], ["30", "CHA", "Charlotte Hornets"], ["4", "CHI", "Chicago Bulls"], ["5", "CLE", "Cleveland Cavaliers"], ["6", "DAL", "Dallas Mavericks"], ["7", "DEN", "Denver Nuggets"], ["8", "DET", "Detroit Pistons"], ["9", "GS", "Golden State Warriors"], ["10", "HOU", "Houston Rockets"], ["11", "IND", "Indiana Pacers"], ["12", "LAC", "LA Clippers"], ["13", "LAL", "Los Angeles Lakers"], ["29", "MEM", "Memphis Grizzlies"], ["14", "MIA", "Miami Heat"], ["15", "MIL", "Milwaukee Bucks"], ["16", "MIN", "Minnesota Timberwolves"], ["3", "NO", "New Orleans Pelicans"], ["18", "NY", "New York Knicks"], ["25", "OKC", "Oklahoma City Thunder"], ["19", "ORL", "Orlando Magic"], ["20", "PHI", "Philadelphia 76ers"], ["21", "PHX", "Phoenix Suns"], ["22", "POR", "Portland Trail Blazers"], ["23", "SAC", "Sacramento Kings"], ["24", "SA", "San Antonio Spurs"], ["28", "TOR", "Toronto Raptors"], ["26", "UTAH", "Utah Jazz"], ["27", "WSH", "Washington Wizards"]], "nfl": [["22", "ARI", "Arizona Cardinals"], ["1", "ATL", "Atlanta Falcons"], ["33", "BAL", "Baltimore Ravens"], ["2", "BUF", "Buffalo Bills"], ["29", "CAR", "Carolina Panthers"], ["3", "CHI", "Chicago Bears"], ["4", "CIN", "Cincinnati Bengals"], ["5", "CLE", "Cleveland Browns"], ["6", "DAL", "Dallas Cowboys"], ["7", "DEN", "Denver Broncos"], ["8", "DET", "Detroit Lions"], ["9", "GB", "Green Bay Packers"], ["34", "HOU", "Houston Texans"], ["11", "IND", "Indianapolis Colts"], ["30", "JAX", "Jacksonville Jaguars"], ["12", "KC", "Kansas City Chiefs"], ["13", "LV", "Las Vegas Raiders"], ["24", "LAC", "Los Angeles Chargers"], ["14", "LAR", "Los Angeles Rams"], ["15", "MIA", "Miami Dolphins"], ["16", "MIN", "Minnesota Vikings"], ["17", "NE", "New England Patriots"], ["18", "NO", "New Orleans Saints"], ["19", "NYG", "New York Giants"], ["20", "NYJ", "New York Jets"], ["21", "PHI", "Philadelphia Eagles"], ["23", "PIT", "Pittsburgh Steelers"], ["25", "SF", "San Francisco 49ers"], ["26", "SEA", "Seattle Seahawks"], ["27", "TB", "Tampa Bay Buccaneers"], ["10", "TEN", "Tennessee Titans"], ["28", "WSH", "Washington Commanders"]], "nhl": [["25", "ANA", "Anaheim Ducks"], ["1", "BOS", "Boston Bruins"], ["2", "BUF", "Buffalo Sabres"], ["3", "CGY", "Calgary Flames"], ["7", "CAR", "Carolina Hurricanes"], ["4", "CHI", "Chicago Blackhawks"], ["17", "COL", "Colorado Avalanche"], ["29", "CBJ", "Columbus Blue Jackets"], ["9", "DAL", "Dallas Stars"], ["5", "DET", "Detroit Red Wings"], ["6", "EDM", "Edmonton Oilers"], ["26", "FLA", "Florida Panthers"], ["8", "LA", "Los Angeles Kings"], ["30", "MIN", "Minnesota Wild"], ["10", "MTL", "Montreal Canadiens"], ["27", "NSH", "Nashville Predators"], ["11", "NJ", "New Jersey Devils"], ["12", "NYI", "New York Islanders"], ["13", "NYR", "New York Rangers"], ["14", "OTT", "Ottawa Senators"], ["15", "PHI", "Philadelphia Flyers"], ["16", "PIT", "Pittsburgh Penguins"], ["18", "SJ", "San Jose Sharks"], ["124292", "SEA", "Seattle Kraken"], ["19", "STL", "St. Louis Blues"], ["20", "TB", "Tampa Bay Lightning"], ["21", "TOR", "Toronto Maple Leafs"], ["129764", "UTAH", "Utah Mammoth"], ["22", "VAN", "Vancouver Canucks"], ["37", "VGK", "Vegas Golden Knights"], ["23", "WSH", "Washington Capitals"], ["28", "WPG", "Winnipeg Jets"]]};
  var DEFAULTS={mlb:['10'],nba:['13','21'],nfl:['30','17','18','21'],nhl:[]};
  function saved(){try{var s=JSON.parse(localStorage.getItem('dn-my-teams-v1')||'null');if(s&&typeof s==='object')return s;}catch(e){}return null;}
  function ids(lg){var s=saved();var a=(s&&Array.isArray(s[lg]))?s[lg]:DEFAULTS[lg];return a.slice();}
  function favs(lg){var m={};ids(lg).forEach(function(id){m[id]=1;});return m;}
  function names(lg){var by={};(TEAMS[lg]||[]).forEach(function(x){by[x[0]]=x[2];});return ids(lg).map(function(id){return by[id]||id;});}
  return{TEAMS:TEAMS,DEFAULTS:DEFAULTS,saved:saved,hasSaved:function(){return !!saved();},ids:ids,favs:favs,names:names,
    save:function(o){try{localStorage.setItem('dn-my-teams-v1',JSON.stringify(o));}catch(e){}},
    clear:function(){try{localStorage.removeItem('dn-my-teams-v1');}catch(e){}}};
})();

;

(function(){
  var EVENTS=['Tornado Warning','Tornado Watch','Severe Thunderstorm Warning','Severe Thunderstorm Watch','Blizzard Warning','Winter Storm Warning','Ice Storm Warning','Lake Effect Snow Warning','Hurricane Warning','Hurricane Watch','Tropical Storm Warning','Tropical Storm Watch','Storm Surge Warning','Flash Flood Warning','High Wind Warning'];
  var CATS=[
    {name:'Tornado',events:['Tornado Warning','Tornado Watch']},
    {name:'Blizzard',events:['Blizzard Warning']},
    {name:'Hurricane / tropical',events:['Hurricane Warning','Hurricane Watch','Tropical Storm Warning','Tropical Storm Watch','Storm Surge Warning']},
    {name:'Severe thunderstorm',events:['Severe Thunderstorm Warning','Severe Thunderstorm Watch']},
    {name:'Winter storm',events:['Winter Storm Warning','Ice Storm Warning','Lake Effect Snow Warning']},
    {name:'Flash flood',events:['Flash Flood Warning']},
    {name:'High wind',events:['High Wind Warning']}
  ];
  function loc(){try{var l=window.__dnLoc&&window.__dnLoc.get();if(l&&isFinite(l.lat)&&isFinite(l.lon))return l;}catch(e){}return{lat:43.1713,lon:-76.1250,label:'Cicero, NY'};}
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchT(url,ms){return new Promise(function(res,rej){var done=false;var t=setTimeout(function(){if(!done){done=true;rej(new Error('timeout'));}},ms||9000);fetch(url,{headers:{'Accept':'application/geo+json'}}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){if(!done){done=true;clearTimeout(t);res(d);}}).catch(function(e){if(!done){done=true;clearTimeout(t);rej(e);}});});}
  // distance in miles from point to a [lon,lat] ring; 0 if inside
  function ringDist(lat,lon,ring){
    var kx=69.17*Math.cos(lat*Math.PI/180),ky=69.0;
    var px=0,py=0,inside=false,best=1e9,bx=0,by=0;
    for(var i=0,j=ring.length-1;i<ring.length;j=i++){
      var ax=(ring[j][0]-lon)*kx,ay=(ring[j][1]-lat)*ky,bxx=(ring[i][0]-lon)*kx,byy=(ring[i][1]-lat)*ky;
      if(((ay>py)!==(byy>py))&&(px<(bxx-ax)*(py-ay)/(byy-ay)+ax))inside=!inside;
      var dx=bxx-ax,dy=byy-ay,L2=dx*dx+dy*dy;
      var tt=L2?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/L2)):0;
      var cx=ax+tt*dx,cy=ay+tt*dy,d=Math.sqrt(cx*cx+cy*cy);
      if(d<best){best=d;bx=cx;by=cy;}
    }
    if(inside)return{mi:0,bearing:0,inside:true};
    var brg=(Math.atan2(bx,by)*180/Math.PI+360)%360;
    return{mi:best,bearing:brg,inside:false};
  }
  function geomDist(lat,lon,g){
    if(!g)return null;
    var polys=g.type==='Polygon'?[g.coordinates]:(g.type==='MultiPolygon'?g.coordinates:[]);
    var best=null;
    polys.forEach(function(poly){(poly||[]).forEach(function(ring){if(!ring||ring.length<2)return;var r=ringDist(lat,lon,ring);if(!best||r.mi<best.mi)best=r;});});
    return best;
  }
  function compass(b){var d=['N','NE','E','SE','S','SW','W','NW'];return d[Math.round(b/45)%8];}
  function fmtMi(mi){if(mi<1)return 'under 1 mi';if(mi<10)return mi.toFixed(1)+' mi';return Math.round(mi).toLocaleString('en-US')+' mi';}
  function fmtUntil(iso){try{var d=new Date(iso);if(isNaN(d))return '';return 'until '+d.toLocaleString('en-US',{weekday:'short',hour:'numeric',minute:'2-digit'});}catch(e){return '';}}
  /* Title emoji follows the closest storm (Derek, Dec 23, 2026):
     snowflake for a winter storm, lightning only if that's closest. */
  function stormEmoji(event){
    var e=String(event||'').toLowerCase();
    if(/tornado/.test(e))return '🌪️';
    if(/ice|freezing/.test(e))return '🧊';
    if(/blizzard|winter storm|lake effect snow|snow/.test(e))return '❄️';
    if(/hurricane|tropical/.test(e))return '🌀';
    if(/storm surge|tsunami|coastal flood/.test(e))return '🌊';
    if(/flash flood|flood/.test(e))return '🌧️';
    if(/thunderstorm|lightning/.test(e))return '⚡';
    if(/wind/.test(e))return '💨';
    if(/heat/.test(e))return '🌡️';
    if(/cold|freeze|frost/.test(e))return '🥶';
    if(/fog/.test(e))return '🌫️';
    if(/fire|smoke/.test(e))return '🔥';
    if(/rain/.test(e))return '🌧️';
    return '⛈️';
  }
  function shortArea(a){a=String(a||'');var parts=a.split(';');var out=parts[0].trim();if(parts.length>1)out+=' +'+(parts.length-1)+' more';return out.length>64?out.slice(0,61)+'…':out;}
  window.__dnStorm={ringDist:ringDist,geomDist:geomDist,compass:compass,CATS:CATS,stormEmoji:stormEmoji};
  var zoneCache={};
  function zoneGeom(url){
    if(zoneCache[url])return zoneCache[url];
    zoneCache[url]=fetchT(url,9000).then(function(d){return d&&d.geometry;}).catch(function(){return null;});
    return zoneCache[url];
  }
  function render(best,lightningNote,cone){
    var badge=document.getElementById('wxStormBadge'),light=document.getElementById('wxStormLight'),
        near=document.getElementById('wxStormNearest'),rows=document.getElementById('wxStormRows');
    if(!badge)return;
    var svr=best['Severe thunderstorm'],tor=best['Tornado'];
    var danger=(tor&&tor.mi<=25)||(svr&&svr.mi<=10);
    // Relevant only: within 100 mi now, or NHC forecast cone within
    // 100 mi (expected to approach, e.g. a hurricane days out).
    var coneNear=cone&&cone.mi<=100;
    var card=document.getElementById('wxStormTracker');
    var showCard=!!(coneNear||CATS.some(function(c){return best[c.name]&&best[c.name].mi<=100;}));
    if(card)card.style.display=showCard?'':'none';
    if(!showCard)return;
    var relevant=CATS.map(function(c){return{name:c.name,b:best[c.name]};}).filter(function(x){return x.b&&x.b.mi<=100;});
    var nearAny=relevant.map(function(x){return x.b;}).sort(function(a,b){return a.mi-b.mi;})[0];
    var emojiEl=document.getElementById('wxStormEmoji');if(emojiEl)emojiEl.textContent=stormEmoji(nearAny?nearAny.event:(coneNear?'Hurricane':''));
    if(nearAny){badge.textContent=nearAny.mi===0?'Storm over you':'Nearest storm '+fmtMi(nearAny.mi);badge.className='wx-storm-badge '+(danger?'here':'near');}
    else if(coneNear){badge.textContent='Cone within '+fmtMi(cone.mi);badge.className='wx-storm-badge near';}
    else{badge.textContent='All clear nearby';badge.className='wx-storm-badge';}
    var L=loc();
    /* Lightning line only when a thunderstorm alert is within 100 mi
       (Derek, Dec 23, 2026) — otherwise it does not show at all. */
    var lightNear=(svr&&svr.mi<=100)?svr:((tor&&tor.mi<=100)?tor:null);
    if(lightNear){
      light.style.display='';
      if(lightNear.mi===0)light.innerHTML='<strong>Lightning likely over you</strong> — '+esc(lightNear.event)+' covering your area. Stay inside until it passes.';
      else light.innerHTML='<strong>Lightning '+(lightNear.mi<=25?'close':'within '+fmtMi(lightNear.mi))+'</strong> — nearest '+esc(lightNear.event.toLowerCase())+' is <strong>'+fmtMi(lightNear.mi)+' '+compass(lightNear.bearing)+'</strong> of '+esc(L.label||'you')+'.'+(lightningNote?' '+esc(lightningNote):'');
    }else{light.innerHTML='';light.style.display='none';}
    if(nearAny)near.innerHTML='Nearest storm: <strong>'+esc(nearAny.event)+'</strong> — '+(nearAny.mi===0?'over you now':fmtMi(nearAny.mi)+' '+compass(nearAny.bearing))+(nearAny.area?' · '+esc(shortArea(nearAny.area)):'')+(nearAny.expires?' · '+esc(fmtUntil(nearAny.expires)):'');
    else if(coneNear)near.innerHTML='No storm within 100 mi right now, but a tropical system is <strong>expected to approach</strong> — its forecast cone comes within '+fmtMi(cone.mi)+' of you.';
    else near.textContent='No storms within 100 mi of you, and none expected to approach.';
    var html=relevant.map(function(x){
      var b=x.b;
      return '<li><span class="cat">'+esc(x.name)+'</span><span class="val"><strong>'+(b.mi===0?'Over you':fmtMi(b.mi)+' '+compass(b.bearing))+'</strong> · '+esc(b.event)+(b.area?'<br>'+esc(shortArea(b.area)):'')+(b.expires?' · '+esc(fmtUntil(b.expires)):'')+'</span></li>';
    }).join('');
    if(coneNear&&!relevant.some(function(x){return x.name==='Hurricane / tropical';})){
      html+='<li><span class="cat">Hurricane / tropical</span><span class="val"><strong>Expected to approach</strong> · forecast cone within '+fmtMi(cone.mi)+(cone.name?' · '+esc(cone.name):'')+'</span></li>';
    }
    rows.innerHTML=html;
    rows.style.display=html?'':'none';
  }
  function coneDist(){
    var L=loc();
    var url='https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather_summary/MapServer/7/query?where=1%3D1&outFields=*&f=geojson';
    return fetchT(url,9000).then(function(d){
      var best=null;
      ((d&&d.features)||[]).forEach(function(f){
        var dist=geomDist(L.lat,L.lon,f.geometry);
        if(dist&&(!best||dist.mi<best.mi))best={mi:dist.mi,name:(f.properties&&(f.properties.STORMNAME||f.properties.stormname||f.properties.NAME))||''};
      });
      return best;
    }).catch(function(){return null;});
  }
  function thunderNote(){
    var L=loc();
    var url='https://api.open-meteo.com/v1/forecast?latitude='+L.lat+'&longitude='+L.lon+'&hourly=weather_code&forecast_days=2&timezone=auto';
    return fetchT(url,9000).then(function(d){
      var times=(d.hourly&&d.hourly.time)||[],codes=(d.hourly&&d.hourly.weather_code)||[];
      var now=Date.now();
      for(var i=0;i<times.length;i++){
        var t=new Date(times[i]).getTime();
        if(t>=now-3600000&&t<=now+24*3600000&&(codes[i]===95||codes[i]===96||codes[i]===99)){
          return 'Thunder in your forecast around '+new Date(times[i]).toLocaleString('en-US',{weekday:'short',hour:'numeric'})+'.';
        }
      }
      return 'No thunder in your next 24 hours of forecast.';
    }).catch(function(){return '';});
  }
  function load(){
    var L=loc();
    var url='https://api.weather.gov/alerts/active?status=actual&event='+EVENTS.map(encodeURIComponent).join(',');
    Promise.all([fetchT(url,12000),thunderNote(),coneDist()]).then(function(res){
      var feats=((res[0]&&res[0].features)||[]).slice(0,80);
      return Promise.all(feats.map(function(f){
        var p=f.properties||{};
        var gp=f.geometry?Promise.resolve(f.geometry):((p.affectedZones&&p.affectedZones[0])?zoneGeom(p.affectedZones[0]):Promise.resolve(null));
        return gp.then(function(g){
          var d=geomDist(L.lat,L.lon,g);
          if(!d)return null;
          return{event:p.event,mi:d.mi,bearing:d.bearing,area:p.areaDesc,expires:p.expires||p.ends};
        });
      })).then(function(list){
        var best={};
        list.filter(Boolean).forEach(function(a){
          CATS.forEach(function(c){
            if(c.events.indexOf(a.event)>-1&&(!best[c.name]||a.mi<best[c.name].mi))best[c.name]=a;
          });
        });
        render(best,res[1],res[2]);
      });
    }).catch(function(){
      var light=document.getElementById('wxStormLight'),badge=document.getElementById('wxStormBadge');
      if(badge){badge.textContent='Unavailable';badge.className='wx-storm-badge near';}
      if(light)light.textContent='Storm tracker could not load right now — check weather.gov for active alerts.';
    });
  }
  load();
  setInterval(load,10*60*1000);
})();

;

  (function(){
    /* Cicero-exclusive: this widget's data is Onondaga County / New
       York State only (outages.json is NY-only, refreshed by a GitHub
       Action — there is no outage feed for other searched locations).
       When the visitor's location is not Cicero — they used "Use my
       location" elsewhere or typed another city/ZIP — hide the heading
       and widget entirely (no wrong-location data, no empty placeholder)
       and skip the fetch. Cicero mode = the default location (no saved
       place), or a saved place at Cicero's coordinates (e.g. they typed
       Cicero or their GPS fix is actually in Cicero) — the same 0.08°
       near-Cicero check the location controls at the end of the page
       use. Every location change reloads the page, so this is decided
       fresh on every load. */
    var loc=(window.__dnLoc?window.__dnLoc.get():null);
    var nearCicero=!!loc&&Math.abs((+loc.lat||0)-43.1713)<0.08&&Math.abs((+loc.lon||0)+76.1250)<0.08;
    var isCicero=!loc||!loc.live||nearCicero;
    if(!isCicero){
      var oh=document.getElementById('outageHeading');if(oh){oh.hidden=true;oh.style.display='none';}
      var ow=document.getElementById('outageWidget');if(ow){ow.hidden=true;ow.style.display='none';}
      return;
    }
    var statusEl=document.getElementById('outageStatus'),bodyEl=document.getElementById('outageBody');
    if(!statusEl||!bodyEl)return;
    function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    function fmt(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—';}
    function pctFmt(u){if(!u||typeof u.pct!=='number')return '—';if(u.pct===0&&u.out>0)return '<0.01%';return u.pct.toFixed(2)+'%';}
    function block(label,d,limit){
      if(!d||typeof d.out!=='number'||typeof d.tracked!=='number')return '';
      var h='<div class="outage-block"><p class="outage-name">'+esc(label)+'</p>';
      h+='<p class="outage-big">'+fmt(d.out)+' <small>customers out</small></p>';
      h+='<p class="outage-sub">of '+fmt(d.tracked)+' tracked · '+pctFmt(d)+' out</p>';
      var us=(d.utilities||[]).slice().sort(function(a,b){return (b.out||0)-(a.out||0);});
      if(limit)us=us.slice(0,limit);
      us.forEach(function(u){h+='<div class="outage-u"><span>'+esc(u.name)+'</span><b>'+fmt(u.out)+' out · '+pctFmt(u)+'</b></div>';});
      return h+'</div>';
    }
    function fail(){statusEl.textContent="Couldn't load live outage data right now — no numbers are shown instead of guessing.";bodyEl.innerHTML='';}
    fetch('outages.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
      if(!d||!d.state||!d.county||!d.updated_at)throw new Error('bad outages.json');
      var age=Date.now()-new Date(d.updated_at).getTime();
      if(!(age>-300000&&age<=86400000))throw new Error('stale outages.json');
      /* Auto-hide (Nov 21, 2026): show only when more than 1% of the
         state OR more than 1% of the county is out. Below that the
         widget and heading stay hidden — no near-zero placeholder.
         The Cicero-only gate above and the load-failed state (fail())
         are unchanged. */
      var statePct=(typeof d.state.tracked==='number'&&d.state.tracked>0)?(d.state.out/d.state.tracked*100):0;
      var countyPct=(typeof d.county.tracked==='number'&&d.county.tracked>0)?(d.county.out/d.county.tracked*100):0;
      if(!(statePct>1||countyPct>1)){
        var oh2=document.getElementById('outageHeading');if(oh2){oh2.hidden=true;oh2.style.display='none';}
        var ow2=document.getElementById('outageWidget');if(ow2){ow2.hidden=true;ow2.style.display='none';}
        return;
      }
      var html=block('Onondaga County — Cicero',d.county,0)+block('New York State',d.state,5);
      if(!html)throw new Error('empty outages.json');
      bodyEl.innerHTML=html;
      var when=d.county.source_updated||d.updated_at;
      statusEl.textContent=(age<=1800000?'Live · Source updated ':'Last updated ')+new Date(when).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'+(age<=1800000?'':' — refresh delayed, showing the last good numbers');
    }).catch(fail);
  })();
  
;

  (function(){
    var a=document.getElementById('wxRadioAudio'),b=document.getElementById('wxRadioBtn'),st=document.getElementById('wxRadioStatus'),lb=document.getElementById('wxRadioLabel');
    if(!a||!b)return;
    /* NOAA Weather Radio (Derek, Dec 8, 2026): the play button lives up
       top by the location picker and auto-tunes the station nearest
       the current weather location (wxradio.org streams). Changing
       the location re-tunes the radio to that city's station. */
    var STATIONS=[
      {slug:'NY-Syracuse-WXL31',call:'WXL31',city:'Syracuse',lat:43.05,lon:-76.15},
      {slug:'NY-Rochester-KHA53',call:'KHA53',city:'Rochester',lat:43.16,lon:-77.61},
      {slug:'NY-Buffalo-KEB98',call:'KEB98',city:'Buffalo',lat:42.89,lon:-78.88},
      {slug:'NY-Albany-WXL34',call:'WXL34',city:'Albany',lat:42.65,lon:-73.76},
      {slug:'NY-Middleville-WXM45',call:'WXM45',city:'Middleville',lat:43.17,lon:-74.97},
      {slug:'NY-Highland-WXL37',call:'WXL37',city:'Highland',lat:41.72,lon:-73.97},
      {slug:'NY-NewYorkCity-KWO35',call:'KWO35',city:'New York City',lat:40.71,lon:-74.01},
      {slug:'VT-Burlington-KIG60',call:'KIG60',city:'Burlington',lat:44.48,lon:-73.21},
      {slug:'MA-Boston-KHB35',call:'KHB35',city:'Boston',lat:42.36,lon:-71.06},
      {slug:'PA-Philadelphia-KIH28',call:'KIH28',city:'Philadelphia',lat:39.95,lon:-75.16},
      {slug:'PA-Pittsburgh-KHB52',call:'KHB52',city:'Pittsburgh',lat:40.44,lon:-79.99},
      {slug:'OH-Cleveland-KHB59',call:'KHB59',city:'Cleveland',lat:41.50,lon:-81.69},
      {slug:'OH-Columbus-KIG86',call:'KIG86',city:'Columbus',lat:39.96,lon:-83.00},
      {slug:'DC-Washington-KHB36',call:'KHB36',city:'Washington',lat:38.90,lon:-77.03},
      {slug:'MD-Baltimore-KEC83',call:'KEC83',city:'Baltimore',lat:39.29,lon:-76.61},
      {slug:'NC-Charlotte-KIG77',call:'KIG77',city:'Charlotte',lat:35.22,lon:-80.84},
      {slug:'GA-Atlanta-KEC80',call:'KEC80',city:'Atlanta',lat:33.75,lon:-84.39},
      {slug:'FL-Orlando-KIH63',call:'KIH63',city:'Orlando',lat:28.54,lon:-81.38},
      {slug:'FL-TampaBay-KHB32',call:'KHB32',city:'Tampa Bay',lat:27.95,lon:-82.46},
      {slug:'FL-DaytonaBeach-KIH26',call:'KIH26',city:'Daytona Beach',lat:29.21,lon:-81.02},
      {slug:'FL-Miami-KHB34',call:'KHB34',city:'Miami',lat:25.76,lon:-80.19,url:'https://www.weather.gov/source/bhx/MP3/KHB34.mp3'},
      {slug:'IL-Chicago-KWO39',call:'KWO39',city:'Chicago',lat:41.88,lon:-87.63},
      {slug:'MI-Detroit-KEC63',call:'KEC63',city:'Detroit',lat:42.33,lon:-83.05},
      {slug:'WI-Milwaukee-KEC60',call:'KEC60',city:'Milwaukee',lat:43.04,lon:-87.91},
      {slug:'MN-Minneapolis-KEC65',call:'KEC65',city:'Minneapolis',lat:44.98,lon:-93.27},
      {slug:'IN-Indianapolis-KEC74',call:'KEC74',city:'Indianapolis',lat:39.77,lon:-86.16},
      {slug:'TX-Dallas-KEC56',call:'KEC56',city:'Dallas',lat:32.78,lon:-96.80},
      {slug:'TX-Houston-KGG68',call:'KGG68',city:'Houston',lat:29.76,lon:-95.37},
      {slug:'CO-Denver-KEC76',call:'KEC76',city:'Denver',lat:39.74,lon:-104.99},
      {slug:'AZ-Phoenix-KEC94',call:'KEC94',city:'Phoenix',lat:33.45,lon:-112.07},
      {slug:'NV-Las-Vegas-KIH62',call:'KIH62',city:'Las Vegas',lat:36.17,lon:-115.14},
      {slug:'UT-Salt-Lake-City-KEC78',call:'KEC78',city:'Salt Lake City',lat:40.76,lon:-111.89},
      {slug:'CA-Los-Angeles-KWO37',call:'KWO37',city:'Los Angeles',lat:34.05,lon:-118.24},
      {slug:'CA-San-Francisco-KIH60',call:'KIH60',city:'San Francisco',lat:37.77,lon:-122.42},
      {slug:'WA-Seattle-KHB60',call:'KHB60',city:'Seattle',lat:47.61,lon:-122.33},
      {slug:'OR-Portland-KIG98',call:'KIG98',city:'Portland',lat:45.52,lon:-122.68}
    ];
    function rankedStations(){
      var loc=null;
      try{loc=(window.__dnLoc&&window.__dnLoc.get)?window.__dnLoc.get():null;}catch(e){}
      var lat=(loc&&isFinite(loc.lat))?loc.lat:43.1713, lon=(loc&&isFinite(loc.lon))?loc.lon:-76.1250;
      return STATIONS.map(function(stn){
        var dLat=(stn.lat-lat)*69, dLon=(stn.lon-lon)*53;
        return{stn:stn,d:dLat*dLat+dLon*dLon};
      }).sort(function(x,y){return x.d-y.d;}).map(function(x){return x.stn;});
    }
    function nearestStation(){return rankedStations()[0];}
    var want=false,timer=null,fellBack=false,cur=null;
    var RP_PLAY='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7.5 7v10l9-5z"/></svg>';
    var RP_PAUSE='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7.5 6.5h3.2v11H7.5zM13.3 6.5h3.2v11h-3.2z"/></svg>';
    var ob=document.getElementById('wxOtRadio');
    function setBtn(){b.innerHTML=want?RP_PAUSE:RP_PLAY;b.setAttribute('aria-pressed',want?'true':'false');b.setAttribute('aria-label',(want?'Pause':'Play')+' NOAA Weather Radio — '+(cur?cur.call+' '+cur.city:''));}
    function applyStation(stn){
      cur=stn;
      a.src=stn.url||('https://wxradio.org/'+stn.slug);
      if(lb)lb.textContent='NOAA Radio · '+stn.call+' '+stn.city;
      setBtn();
    }
    function startPlay(){
      
      if(timer)clearTimeout(timer);
      timer=setTimeout(function(){if(want&&a.readyState<2)fail();},15000);
      var pr=a.play();
      if(pr&&pr.catch)pr.catch(function(){fail();});
    }
    function fail(){
      if(!want)return;
      /* Fail over to the NEXT nearest station, never straight to
         Syracuse (Derek, Dec 9, 2026: Orlando kept landing on
         Syracuse because the dead Miami mount fell back there).
         Up to 4 stations are tried, nearest first. */
      var ranked=rankedStations();
      var idx=cur?ranked.indexOf(cur):-1;
      if(idx>-1&&idx<3&&idx+1<ranked.length){
        fellBack=true;
        var nxt=ranked[idx+1];
        applyStation(nxt);
        if(st)st.textContent='That station is quiet — trying '+nxt.city+'…';
        startPlay();
        return;
      }
      want=false;if(timer){clearTimeout(timer);timer=null;}
      try{a.pause();}catch(e){}
      setBtn();
      if(st)st.textContent="Couldn't start the radio — tap to try again.";
    }
    a.addEventListener('playing',function(){
      if(timer){clearTimeout(timer);timer=null;}
      
    });
    a.addEventListener('error',fail);
    b.addEventListener('click',function(){
      if(want){
        want=false;if(timer){clearTimeout(timer);timer=null;}
        try{a.pause();}catch(e){}
        setBtn();
        return;
      }
      fellBack=false;
      applyStation(nearestStation());
      want=true;setBtn();
      startPlay();
    });
    if(ob)ob.addEventListener('click',function(){b.click();});
    function syncOt(){if(!ob)return;ob.textContent=want?'⏸ Pause':'📻 Radio';ob.classList.toggle('on',want);ob.setAttribute('aria-pressed',want?'true':'false');ob.setAttribute('aria-label',(want?'Pause':'Play')+' NOAA Weather Radio');}
    var _setBtn=setBtn;setBtn=function(){_setBtn();syncOt();};
    applyStation(nearestStation());
    setInterval(function(){
      var n=nearestStation();
      if(!cur||n.slug!==cur.slug){
        fellBack=false;
        applyStation(n);
        if(want)startPlay();
      }
    },8000);
  })();
  
;

/* War & Cyber Tracker — market percent line, kept alongside the
   tension index. The big number is the IRAN WAR RISK percent:
   the market composite (P(US invades Iran) + (100 - P(US-Iran
   ceasefire by Dec 31))) / 2, averaged with an attack score from
   going-on.json — each attack in the last 7 days adds 10 points
   (capped at 40, lowered from 70 on Nov 24, 2026: with the market
   pricing a ceasefire at 87%, the 70 cap let attacks pin the risk
   near 40% even as traders priced de-escalation). Without an attack
   count (feed missing/stale) the number is the market composite
   alone, never a guessed attack count. Computed live from the two
   Polymarket Gamma prices plus going-on.json. If either market
   fails to load it shows "—", never a guessed number. The
   individual market rows stay hidden. Refreshes every 5 minutes
   while Home (or the News tab) is open. Also drives the small
   war-risk widget at the bottom of Home. */
(function(){
  var marketEl=document.getElementById('etRiskMarket');
  if(!marketEl)return;
  var WATCH=[
    {slug:'will-the-us-invade-iran-before-2027',pick:null},
    {slug:'us-x-iran-effective-ceasefire-begins-by-2-week-pause-20261108',pick:'December 31'}
  ];
  function gevent(slug){
    return fetch('https://gamma-api.polymarket.com/events?slug='+slug).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){return (d&&d[0])||null;});
  }
  function pickPrice(ev,pick){
    var ms=(ev&&ev.markets)||[],m=null,i;
    for(i=0;i<ms.length;i++){
      if(ms[i].closed)continue;
      if(!pick){m=ms[i];break;}
      if(ms[i].groupItemTitle===pick){m=ms[i];break;}
    }
    if(!m)return null;
    var prices=null;
    try{prices=JSON.parse(m.outcomePrices||'null');}catch(e){}
    if(!prices||prices[0]==null)return null;
    var pct=parseFloat(prices[0])*100;
    return isNaN(pct)?null:pct;
  }
  var BAND_ORDER=['safe','moderate','caution','high','likely','prepare'];
  function riskBand(p){
    if(p<10)return{word:'Safe',cls:'safe'};
    if(p<20)return{word:'Moderate',cls:'moderate'};
    if(p<40)return{word:'Caution',cls:'caution'};
    if(p<60)return{word:'High',cls:'high'};
    if(p<80)return{word:'Likely',cls:'likely'};
    return{word:'Prepare NOW',cls:'prepare'};
  }
  function fmt1(x){return String(Math.round(x*10)/10);}
  function fail(){
    /* Unknown risk counts as below the gate — keep both war displays hidden. */
    var hw0=document.getElementById('homeWarRiskWidget');if(hw0)hw0.hidden=true;
    var et0=document.getElementById('emergencyTracker');if(et0)et0.hidden=true;
    marketEl.textContent='Polymarket: —';
    var num=document.getElementById('etRiskNum');if(num){num.textContent='—';num.className='et-risk-num';}
    var lv=document.getElementById('etRiskLevel');if(lv){lv.textContent='—';lv.className='et-risk-level';}
    var hnum=document.getElementById('homeWarRiskNum');if(hnum){hnum.textContent='—';hnum.className='hw-risk-num';}
    var hlv=document.getElementById('homeWarRiskLevel');if(hlv){hlv.textContent='—';hlv.className='hw-risk-level';}
    var hm=document.getElementById('homeWarRiskMarket');if(hm)hm.textContent='Polymarket: —';
  }
  /* Shared going-on.json fetch (Dec 1, 2026): the war-risk widget
     and the News tension feed both read this 442KB file. One shared
     promise (reused for 60s, cleared on failure) so launch
     downloads it once instead of twice; the 5-minute refreshes
     still re-fetch fresh data. */
  window.__dnGoingOn=window.__dnGoingOn||function(){
    var now=Date.now();
    if(window.__dnGoingOnP&&now-(window.__dnGoingOnAt||0)<60000)return window.__dnGoingOnP;
    var p=fetch('going-on.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('bad going-on');return r.json();});
    window.__dnGoingOnP=p;window.__dnGoingOnAt=now;
    p.catch(function(){if(window.__dnGoingOnP===p)window.__dnGoingOnP=null;});
    return p;
  };
  function fetchMarket(){
    var attacksP=window.__dnGoingOn().then(function(d){
      var upd=Date.parse(d.updated_at||'');
      if(isNaN(upd)||Date.now()-upd>24*60*60*1000)return null;
      var n=(d.tension&&typeof d.tension.attacks_7d==='number')?d.tension.attacks_7d:null;
      return (typeof n==='number'&&n>=0)?n:null;
    }).catch(function(){return null;});
    Promise.all(WATCH.map(function(w){return gevent(w.slug).catch(function(){return null;});}).concat([attacksP])).then(function(all){
      var evs=all.slice(0,2),attacks=all[2];
      var invade=evs[0]?pickPrice(evs[0],WATCH[0].pick):null;
      var cease=evs[1]?pickPrice(evs[1],WATCH[1].pick):null;
      if(invade===null||cease===null){fail();return;}
      var market=(invade+(100-cease))/2;
      var attackScore=(attacks===null)?null:Math.min(attacks*10,40);
      var risk=(attackScore===null)?market:(market+attackScore)/2;
      var b=riskBand(risk);
      /* War displays gate (Nov 27, 2026): hidden while the risk is
         below the High band (40%). When the risk reaches 40% or above
         the widgets show again automatically — no code change needed. */
      var showWar=risk>=40;
      var hw=document.getElementById('homeWarRiskWidget');if(hw)hw.hidden=!showWar;
      var et=document.getElementById('emergencyTracker');if(et)et.hidden=!showWar;
      var num=document.getElementById('etRiskNum');
      if(num){num.textContent=fmt1(risk)+'%';num.className='et-risk-num bd-'+b.cls;}
      var lv=document.getElementById('etRiskLevel');
      if(lv){lv.textContent=b.word.toUpperCase();lv.className='et-risk-level bd-'+b.cls;}
      var sc=document.getElementById('etRiskScale');
      if(sc){var ci=BAND_ORDER.indexOf(b.cls);sc.querySelectorAll('span').forEach(function(sp){var k=sp.getAttribute('data-band');var ki=BAND_ORDER.indexOf(k);sp.classList.toggle('on',ki>=0&&ki<=ci);sp.classList.toggle('cur',k===b.cls);});}
      marketEl.textContent='US invades Iran '+fmt1(invade)+'% \u00b7 Ceasefire by Dec 31: '+fmt1(cease)+'%'+(attacks===null?'':' \u00b7 '+attacks+' attack'+(attacks===1?'':'s')+' in 7 days');
      var up=document.getElementById('etRiskUpdated');
      if(up)up.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET \u00b7 Polymarket';
      var hnum=document.getElementById('homeWarRiskNum');
      if(hnum){hnum.textContent=fmt1(risk)+'%';hnum.className='hw-risk-num bd-'+b.cls;}
      var hlv=document.getElementById('homeWarRiskLevel');
      if(hlv){hlv.textContent=b.word.toUpperCase();hlv.className='hw-risk-level bd-'+b.cls;}
      var hm=document.getElementById('homeWarRiskMarket');
      if(hm)hm.textContent='US invades Iran before 2027: '+fmt1(invade)+'% \u00b7 Ceasefire by Dec 31: '+fmt1(cease)+'%';
      var hup=document.getElementById('homeWarRiskUpdated');
      if(hup)hup.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET \u00b7 Polymarket';
    }).catch(fail);
  }
  function newsOpen(){
    var v=document.getElementById('view-news');
    return !!(v&&v.classList.contains('pg-on'));
  }
  function homeOpen(){
    var v=document.getElementById('view-home');
    return !!(v&&v.classList.contains('pg-on'));
  }
  /* Launch speed (Dec 1, 2026): the first war-risk load waits
     for idle so it doesn't compete with first paint; the widget
     renders normally when the data arrives. */
  if(window.requestIdleCallback)requestIdleCallback(fetchMarket,{timeout:1200});else setTimeout(fetchMarket,1200);
  setInterval(function(){if(homeOpen()||newsOpen())fetchMarket();},5*60*1000);
})();

;

/* Tension index feed (News tab) — the War & Cyber Tracker card,
   directly under Breaking News. The "What's going on" list was
   removed Nov 17, 2026: the feed below is still fetched, but only
   to count the tension index — nothing is rendered as a list.
   Data path: going-on.json FIRST (same-origin file refreshed
   server-side by a GitHub Action, cache:'no-store'). The file is
   accepted as last-good up to 24 hours old (the Action only lands
   about hourly, so it is stale past 30 minutes roughly half the
   time). Only a file older than 24 hours, missing or invalid falls
   back to the live Google News via rss2json fetch of the same 9
   queries — fetched SEQUENTIALLY about 1.5s apart (not all at
   once, which is what got rss2json rate-limited), keeping the
   7-day freshness, exact-title and first-8-words dedupe. If that
   fallback fails on first load, it retries once after ~30 seconds.
   The 5-minute refresh (News tab open, page visible) re-reads
   going-on.json first the same way.
   Tension index (the Iran War Risk number at the top of this card):
   counted from the same items — server-side in going-on.json
   ("tension": {attacks_7d, level}) over the full feed, or here from
   the live rss2json fallback's full list with the identical rule
   (countAttacks below). 0 = Low, 1 = Elevated, 2 = High, 3+ =
   Severe. A plot, a threat or a warning with no attack never
   counts; several reports of one strike count once. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* No list to guard on anymore — the loader runs for the tension
     number alone, so guard on the tension element instead. */
  if(!document.getElementById('etRiskNum'))return;
  /* Tension index — same rule as .src/fetch_going_on.py (keep them
     identical). An item counts when its headline names Iran +
     an attack word + a US-side target, deduped by (ET day,
     theater) with same-theater consecutive days merged, so one
     strike reported across two days still counts once. */
  var tensionEl=document.getElementById('etRiskNum');
  var tensionTrend=document.getElementById('etRiskTrend');
  var tensionUpdated=document.getElementById('etRiskUpdated');
  var tensionLevelEl=document.getElementById('etRiskLevel');
  function attackKey(it){
    var t=String(it.title||'').replace(/\s+-[^-]{2,40}$/,'').toLowerCase();
    if(t.indexOf('dirty bomb')>-1&&t.indexOf('detonat')<0&&t.indexOf('explod')<0)return null;
    if(/\b(plot|plots|plotting|planning|plan|plans to|plan to|considering|threat|threats|threatens|threatening|warns|warning|prepares|preparing|if it attacks|will pay the price)\b/.test(t))return null;
    if(!/\b(iran|irgc|tehran)\b/.test(t))return null;
    if(!/\b(attack|attacks|attacked|attacking|strike|strikes|struck|striking|target|targets|targeted|targeting|drone|drones|missile|missiles|fired|firing|bomb|bombed|bombing|bombs)\b/.test(t))return null;
    if(!/\b(us|u\.s\.|american|america|bahrain|base|radar|hormuz|vessel|ship|troops|fifth fleet|al-rifaa|sheikh isa|qeshm|manama)\b/.test(t))return null;
    var target='iran';
    if(/bahrain|sheikh isa|al-rifaa|manama|isa air base/.test(t))target='bahrain';
    else if(/hormuz|qeshm/.test(t))target='hormuz';
    else{var m=t.match(/\b(iraq|syria|yemen|israel)\b/);if(m)target=m[1];}
    var day='';
    try{day=new Date(it.when).toLocaleDateString('en-CA',{timeZone:'America/New_York'});}catch(e){day='';}
    if(!day)return null;
    return day+'|'+target;
  }
  function countAttacks(items){
    var keys={},list=[];
    (items||[]).forEach(function(it){var k=attackKey(it);if(k&&!keys[k]){keys[k]=1;list.push(k);}});
    list.sort();
    var kept={},n=0;
    list.forEach(function(k){
      var parts=k.split('|'),day=parts[0],target=parts[1];
      var prev=kept[target];
      if(prev){
        var pd=new Date(prev+'T12:00:00'),cd=new Date(day+'T12:00:00');
        if((cd-pd)/864e5<=1)return;
      }
      kept[target]=day;n++;
    });
    return n;
  }
  function tensionLevelOf(n){return n===0?'Low':n===1?'Elevated':n===2?'High':'Severe';}
  function renderTension(count,delayed){
    /* No-op now: Polymarket (fetchMarket) drives the IRAN WAR RISK
       readout. The tension count is still computed server-side in
       going-on.json but is no longer shown. */
    return;
    if(!tensionEl)return;
    var level=tensionLevelOf(count);
    tensionEl.textContent=level.toUpperCase();
    tensionEl.className='et-risk-num lv-'+level.toLowerCase()+(level.length>6?' long':'');
    var scaleEl=document.getElementById('etRiskScale');
    if(scaleEl){
      var lvls=['low','elevated','high','severe'];
      var idx=lvls.indexOf(level.toLowerCase());
      var segs=scaleEl.querySelectorAll('span');
      for(var i=0;i<segs.length;i++){
        segs[i].classList.toggle('on',i<=idx);
        segs[i].classList.toggle('cur',i===idx);
      }
    }
    if(tensionLevelEl)tensionLevelEl.textContent=count===0?'No attacks in the last 7 days':count===1?'1 attack in the last 7 days':count+' attacks in the last 7 days';
    if(tensionUpdated)tensionUpdated.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'+(delayed?' — refresh delayed':'');
    if(tensionTrend){
      var prev=null;
      try{var raw=localStorage.getItem('derekNewsTension');if(raw){var pj=JSON.parse(raw);if(pj&&typeof pj.count==='number')prev=pj.count;}}catch(e){}
      try{localStorage.setItem('derekNewsTension',JSON.stringify({count:count,ts:Date.now()}));}catch(e){}
      if(prev===null)tensionTrend.innerHTML='';
      else if(prev===count)tensionTrend.innerHTML='<span class="et-trend-flat">— 0</span> <span class="et-trend-lab">since your last visit</span>';
      else if(count>prev)tensionTrend.innerHTML='<span class="et-trend-up">↑ '+(count-prev)+'</span> <span class="et-trend-lab">since your last visit</span>';
      else tensionTrend.innerHTML='<span class="et-trend-down">↓ '+(prev-count)+'</span> <span class="et-trend-lab">since your last visit</span>';
    }
  }
  var hasLoaded=false;
  var wgLoading=false;
  function rss2j(feed){
    return fetch('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(feed)).then(function(r){return r.json();}).then(function(d){
      if(!d||d.status!=='ok'||!d.items)throw new Error('rss');
      return d.items;
    });
  }
  function fmtDate(d){
    try{return new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'});}catch(e){return '';}
  }
  function fresh7(items){
    var out=[];
    (items||[]).forEach(function(it){
      var d=Date.parse(String(it.pubDate||'').replace(' ','T')+'Z');
      if(isNaN(d))d=Date.parse(it.pubDate||'');
      if(isNaN(d)||d>Date.now()||Date.now()-d>7*864e5)return;
      if(!it.title||!it.link)return;
      out.push({title:it.title,link:it.link,when:d});
    });
    return out;
  }
  function gnews(q){
    return 'https://news.google.com/rss/search?q='+encodeURIComponent(q+' when:7d')+'&hl=en-US&gl=US&ceid=US:en';
  }
  var queries=[
    'ransomware attack',
    '"data breach"',
    'cyber hack OR hacked OR cyberattack',
    '"major outage" OR "service outage" hack',
    'bank outage OR "online banking" down OR "banking delays"',
    'airline grounded OR "ground stop" OR flights grounded',
    '"emergency alert test" OR "EAS test"',
    'Iran attack US base Bahrain',
    'Iran dirty bomb Washington'
  ];
  var wgRetryTimer=null;
  /* List removed Nov 17, 2026 — the feed is still fetched so the
     tension index can count from it; nothing is rendered here. */
  function agoStr(ms){
    var s=Math.max(0,Math.round((Date.now()-ms)/1000));
    if(s<60)return'just now';
    var m=Math.floor(s/60);if(m<60)return m+'m ago';
    var h=Math.floor(m/60);if(h<24)return h+'h ago';
    return Math.floor(h/24)+'d ago';
  }
  function renderItems(top){
    hasLoaded=true;
    var box=document.getElementById('etRiskHeadlinesList');if(!box)return;
    var WAR=/\b(attack|attacks|attacked|strike|strikes|struck|missile|missiles|drone|drones|base|bases|bahrain|kuwait|qeshm|hormuz|israel|trump|ceasefire|nuclear|war|gulf|tehran|irgc|invasion|invade|invasion)\b/;
    var NOISE=/\b(plot|plots|plotting|threat|threatens|threatening|warns|warning|prepares|preparing|considering|will pay the price)\b/;
    var list=(top||[]).filter(function(it){
      var t=String(it.title||'').toLowerCase();
      if(t.indexOf('iran')<0&&t.indexOf('irgc')<0&&t.indexOf('tehran')<0)return false;
      if(!WAR.test(t))return false;
      if(NOISE.test(t))return false;
      return true;
    }).sort(function(a,b){return (b.when||0)-(a.when||0);}).slice(0,1);
    if(!list.length){box.innerHTML='<p class="lstatus">No war headlines right now.</p>';return;}
    box.innerHTML=list.map(function(it){
      var title=String(it.title||'').replace(/\s+-[^-]{2,40}$/,'').trim();
      return '<a class="et-hl" href="'+esc(it.link||'#')+'" target="_blank" rel="noopener"><span class="et-hl-t">'+esc(title)+'</span><span class="et-hl-m">'+esc(agoStr(it.when||Date.now()))+'</span></a>';
    }).join('');
  }
  function handleLoadFail(){
    /* Nothing to show the failure in — the tension number simply
       stays "—" until a feed loads again. */
    return;
  }
  /* Shared going-on.json fetch (Dec 1, 2026): the war-risk widget
     and the News tension feed both read this 442KB file. One shared
     promise (reused for 60s, cleared on failure) so launch
     downloads it once instead of twice; the 5-minute refreshes
     still re-fetch fresh data. */
  window.__dnGoingOn=window.__dnGoingOn||function(){
    var now=Date.now();
    if(window.__dnGoingOnP&&now-(window.__dnGoingOnAt||0)<60000)return window.__dnGoingOnP;
    var p=fetch('going-on.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('bad going-on');return r.json();});
    window.__dnGoingOnP=p;window.__dnGoingOnAt=now;
    p.catch(function(){if(window.__dnGoingOnP===p)window.__dnGoingOnP=null;});
    return p;
  };
  function fetchGoingOnFile(){
    return window.__dnGoingOn().then(function(d){
      if(!d||!Array.isArray(d.items))throw new Error('bad going-on.json');
      var upd=Date.parse(d.updated_at||'');
      if(isNaN(upd))throw new Error('stale going-on.json');
      var stale=Date.now()-upd>30*60*1000;
      if(stale&&Date.now()-upd>24*60*60*1000)throw new Error('stale going-on.json');
      var out=[];
      d.items.forEach(function(it){
        if(!it||!it.title||!it.link)return;
        var when=Date.parse(it.date||'');
        out.push({title:it.title,link:it.link,when:isNaN(when)?upd:when});
      });
      var tension=(d.tension&&typeof d.tension.attacks_7d==='number')?d.tension.attacks_7d:null;
      return {items:out,tension:tension,updatedAt:upd,stale:stale};
    });
  }
  function wgDelay(ms){return new Promise(function(res){setTimeout(res,ms);});}
  function fetchRssSequential(){
    var results=[];
    var chain=Promise.resolve();
    queries.forEach(function(q,i){
      chain=chain.then(function(){return i>0?wgDelay(1500):null;}).then(function(){
        return rss2j(gnews(q)).then(function(items){results.push(items);}).catch(function(){results.push(null);});
      });
    });
    return chain.then(function(){return results;});
  }
  function loadWhatsGoingOn(isRefresh,isRetry){
    if(wgLoading)return;
    wgLoading=true;
    fetchGoingOnFile().then(function(res){
      wgLoading=false;
      renderItems(res.items);
      if(res.tension!==null&&res.tension!==undefined)renderTension(res.tension,res.stale);
    }).catch(function(){
      fetchRssSequential().then(function(res){
        wgLoading=false;
        var ok=res.some(function(r){return r!==null;});
        if(!ok)throw new Error('all feeds failed');
        var seen={},seen8={},all=[];
        res.forEach(function(items){
          if(!items)return;
          fresh7(items).forEach(function(it){
            var key=String(it.title).toLowerCase().replace(/\s+-[^-]{2,40}$/,'').trim();
            if(seen[key])return;
            var norm=String(it.title).toLowerCase().replace(/\s+-[^-]{2,40}$/,'').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
            var first8=norm?norm.split(' ').slice(0,8).join(' '):'';
            if(first8&&seen8[first8])return;
            seen[key]=1;
            if(first8)seen8[first8]=1;
            all.push(it);
          });
        });
        all.sort(function(a,b){return b.when-a.when;});
        renderItems(all.slice(0,1));
        renderTension(countAttacks(all),false);
      }).catch(function(){
        wgLoading=false;
        if(!hasLoaded&&!isRetry){
          if(wgRetryTimer)clearTimeout(wgRetryTimer);
          wgRetryTimer=setTimeout(function(){wgRetryTimer=null;loadWhatsGoingOn(isRefresh,true);},30000);
          return;
        }
        handleLoadFail();
      });
    });
  }
  function newsTabOpen(){
    if(document.hidden)return false;
    var v=document.getElementById('view-news');
    if(v&&v.classList.contains('pg-on'))return true;
    var tab=document.querySelector('.bottomnav .tab[data-go="news"]');
    if(tab&&tab.getAttribute('aria-selected')==='true')return true;
    if(!document.querySelector('.pager-track>.view.pg-on')&&!tab)return true;
    return false;
  }
  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */
  var __wgStarted=false,__wgWatch=null;
  function __startwg(){if(__wgStarted)return;__wgStarted=true;if(__wgWatch){clearInterval(__wgWatch);__wgWatch=null;}loadWhatsGoingOn(false);}
  function __chkwg(){var v=document.getElementById('view-news');if(v&&v.classList.contains('pg-on'))__startwg();}
  __wgWatch=setInterval(__chkwg,2500);__chkwg();
  if(window.requestIdleCallback)requestIdleCallback(__startwg,{timeout:1500});else setTimeout(__startwg,1500);
  setInterval(function(){if(newsTabOpen())loadWhatsGoingOn(true);},5*60*1000);
})();

;

/* Yankees Latest — live from ESPN MLB news, filtered to Yankees
   stories. Refreshes every 4 minutes. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  function ago(iso){var t=new Date(iso).getTime();if(isNaN(t))return'';var s=Math.floor((Date.now()-t)/1000);if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago';}
  var KEYS=['yankees','yankee','judge','cole','schlittler','soto','stanton','volpe','rodon','gil','wells','chisholm','bellinger','fried','williams','boone'];
  function isYankees(a){var t=((a.headline||'')+' '+(a.description||'')).toLowerCase();return KEYS.some(function(k){return t.indexOf(k)>-1;});}
  function load(){
    var st=document.getElementById('yankeesLatestStatus'),list=document.getElementById('yankeesLatestList'),up=document.getElementById('yankeesLatestUpdated');
    if(!list)return;
    fetchJSON('https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/news?limit=20').then(function(d){
      var arts=(d.articles||[]).filter(isYankees).slice(0,4);
      if(!arts.length){list.innerHTML='';if(up)up.textContent='';return;}
      
      list.innerHTML=arts.map(function(a){
        var href=((a.links||{}).web||{}).href||'#';
        var when=a.published?ago(a.published):'';
        return '<a class="nfeed-item" href="'+esc(href)+'" target="_blank" rel="noopener"><span class="nfeed-main"><span class="nfeed-t">'+esc(a.headline||'')+'</span><span class="nfeed-m">ESPN'+(when?' \u00b7 '+esc(when):'')+'</span></span></a>';
      }).join('');
      if(up)up.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';
    }).catch(function(){});
  }
  load();setInterval(load,4*60*1000);
})();

;

/* Per-sport Upcoming / Highlights / News (Derek, Dec 15): appended to
   each sport panel after scores/standings, lazy-loaded on first open.
   Sources: ESPN sport news + scoreboard (NFL/NBA/NHL/MLB/UFC);
   highlights = ESPN Media/Recap articles. Boxing has no ESPN feed
   (400/404 verified Dec 15) — Google News RSS via existing proxies. */
(function(){
  var SPORTS={
    football:{label:'NFL',path:'football/nfl'},
    basketball:{label:'NBA',path:'basketball/nba'},
    hockey:{label:'NHL',path:'hockey/nhl'},
    baseball:{label:'MLB',path:'baseball/mlb'},
    ufc:{label:'UFC',path:'mma/ufc'},
    boxing:{label:'Boxing',path:null}
  };
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  function ago(iso){var t=new Date(iso).getTime();if(isNaN(t))return'';var s=Math.floor((Date.now()-t)/1000);if(s<3600)return Math.max(1,Math.floor(s/60))+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago';}
  function when(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'})+' · '+d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  function rows(items,show){
    return items.map(function(it,i){
      var inner='<span class="sp-t">'+esc(it.title)+'</span><span class="sp-m">'+esc(it.meta||'')+'</span>';
      var style=i>=show?' style="display:none" data-sp-extra="1"':'';
      return it.link?'<a class="sp-row" href="'+esc(it.link)+'" target="_blank" rel="noopener"'+style+'>'+inner+'</a>':'<div class="sp-row"'+style+'>'+inner+'</div>';
    }).join('')+(items.length>show?'<button type="button" class="wxmore-btn sp-more" aria-expanded="false"><span class="wxmore-line" aria-hidden="true"></span><span class="wxmore-mid"><span class="wxmore-word">More</span><svg class="wxmore-chev" width="14" height="8" viewBox="0 0 14 8" aria-hidden="true"><polyline points="1,1 7,7 13,1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="wxmore-line" aria-hidden="true"></span></button>':'');
  }
  function wireMore(card){
    var b=card.querySelector('.sp-more');if(!b)return;
    b.addEventListener('click',function(){
      var open=b.getAttribute('aria-expanded')==='true';
      card.querySelectorAll('[data-sp-extra]').forEach(function(r){r.style.display=open?'none':'';});
      b.setAttribute('aria-expanded',String(!open));
      var w=b.querySelector('.wxmore-word');if(w)w.textContent=open?'More':'Less';
      var ch=b.querySelector('.wxmore-chev');if(ch)ch.style.transform=open?'':'rotate(180deg)';
    });
  }
  function card(panel,title){
    var s=document.createElement('section');s.className='acard sp-extra';
    s.innerHTML='<h2>'+esc(title)+'</h2><p class="astatus">Loading…</p><div class="sp-list"></div>';
    panel.appendChild(s);return s;
  }
  function fill(c,items,show,empty){
    var st=c.querySelector('.astatus'),list=c.querySelector('.sp-list');
    if(!items.length){st.textContent=empty;return;}
    st.textContent='';list.innerHTML=rows(items,show);wireMore(c);
  }
  function espnNews(path){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+path+'/news?limit=30').then(function(d){return d.articles||[];});}
  function artItem(a){return{title:a.headline||'',link:(((a.links||{}).web||{}).href)||'',meta:'ESPN'+(a.published?' · '+ago(a.published):'')}; }
  function gnews(q){
    var feed='https://news.google.com/rss/search?q='+encodeURIComponent(q)+'&hl=en-US&gl=US&ceid=US:en';
    function grab(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();});}
    return grab('https://api.allorigins.win/raw?url='+encodeURIComponent(feed)).catch(function(){
      return grab('https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(feed));
    }).then(function(xml){
      var doc=new DOMParser().parseFromString(xml,'text/xml'),out=[];
      doc.querySelectorAll('item').forEach(function(it){
        function tx(t){var e=it.querySelector(t);return e?e.textContent.trim():'';}
        var title=tx('title'),src=tx('source'),pub=tx('pubDate');
        if(src&&title.slice(-(src.length+3))===' - '+src)title=title.slice(0,-(src.length+3));
        if(title)out.push({title:title,link:tx('link'),meta:(src||'Google News')+(pub?' · '+ago(pub):''),ts:new Date(pub).getTime()||0});
      });
      return out;
    });
  }
  function load(name){
    var panel=document.getElementById('sport-'+name),cfg=SPORTS[name];
    if(!panel||!cfg||panel.dataset.spLoaded)return;
    panel.dataset.spLoaded='1';
    var upCard=card(panel,'📅 Upcoming Events');
    var hiCard=card(panel,'🎬 Highlights');
    var newsCard=card(panel,'📰 '+cfg.label+' News');
    if(cfg.path){
      var now=new Date(),end=new Date(now.getTime()+14*86400000);
      function key(d){return d.toISOString().slice(0,10).replace(/-/g,'');}
      var sb='https://site.api.espn.com/apis/site/v2/sports/'+cfg.path+'/scoreboard';
      fetchJSON(sb+'?dates='+key(now)+'-'+key(end)).then(function(d){
        var ev=(d.events||[]).filter(function(e){return new Date(e.date)>=new Date(now.getTime()-6*3600000);});
        if(ev.length)return ev;
        return fetchJSON(sb).then(function(d2){return (d2.events||[]).filter(function(e){return new Date(e.date)>=new Date(now.getTime()-6*3600000);});});
      }).then(function(ev){
        ev.sort(function(a,b){return new Date(a.date)-new Date(b.date);});
        fill(upCard,ev.slice(0,8).map(function(e){return{title:e.name||e.shortName||'Event',meta:when(e.date)};}),4,'No upcoming events listed right now.');
      }).catch(function(){fill(upCard,[],4,'Couldn’t load upcoming events right now.');});
      espnNews(cfg.path).then(function(arts){
        var fresh=arts.filter(function(a){return a.published&&(Date.now()-new Date(a.published).getTime())<=72*3600000;});
        fill(newsCard,(fresh.length?fresh:arts).slice(0,8).map(artItem),4,'No '+cfg.label+' news right now.');
        var hi=arts.filter(function(a){return a.type==='Media'||a.type==='Recap';});
        if(!hi.length)hi=arts.filter(function(a){return a.type==='Story';});
        fill(hiCard,hi.slice(0,1).map(artItem),3,'No recent highlights right now.');
      }).catch(function(){
        fill(newsCard,[],4,'Couldn’t load '+cfg.label+' news right now.');
        fill(hiCard,[],3,'Couldn’t load highlights right now.');
      });
    }else{
      gnews('boxing news when:3d').then(function(items){
        fill(newsCard,items.slice(0,8),4,'No boxing news right now.');
      }).catch(function(){fill(newsCard,[],4,'Couldn’t load boxing news right now.');});
      gnews('boxing highlights knockout when:7d').then(function(items){
        fill(hiCard,items.slice(0,1),3,'No recent boxing highlights right now.');
      }).catch(function(){fill(hiCard,[],3,'Couldn’t load highlights right now.');});
      gnews('upcoming boxing fights schedule when:7d').then(function(items){
        fill(upCard,items.slice(0,1),4,'No upcoming fight schedule found right now.');
      }).catch(function(){fill(upCard,[],4,'Couldn’t load the fight schedule right now.');});
    }
  }
  document.querySelectorAll('#view-sports [data-sport]').forEach(function(b){
    b.addEventListener('click',function(){load(b.getAttribute('data-sport'));});
  });
})();

;

    /* Daily Bible Verse — served from verse.json, built server-side every
       30 minutes by the "Verse of the day" workflow (.src/fetch_verse.py):
       it discovers today's YouVersion image + text from bible.com, which a
       browser cannot fetch directly (bible.com sends no CORS headers) and
       the allorigins.win proxy fails ~90% of the time — that was the bug
       (reported Nov 28, 2026). The page reads same-origin verse.json
       first; if it is missing or stale, it falls back to the labs.bible.org
       Verse of the Day API (CORS-friendly, returns JSON). If that fails
       too, an honest message shows instead — never a stale or made-up
       verse. The loader re-runs when the Eastern date rolls over (checked
       every 30 seconds and on refocus), so a new day at 12:00 AM Eastern
       shows the new verse. */
    (function(){
      var img=document.getElementById('votdImg'),fig=document.getElementById('votdFig'),
          refEl=document.getElementById('votdRef'),txt=document.getElementById('votdText'),
          st=document.getElementById('votdStatus'),btn=document.getElementById('votdAppBtn');
      if(!img)return;
      var fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
      function etToday(){return fmt.format(new Date());}
      var curDay='';
      function failMsg(){if(st)st.textContent="Today's verse image couldn't load — tap the Bible to open it in the YouVersion App.";}
      function showVerse(v){
        // v = {img?, ref, text}. The YouVersion image only exists on the
        // verse.json path; the labs.bible.org path is text-only, but it is
        // still a real verse with its reference.
        if(v.img){
          img.onload=function(){if(fig)fig.hidden=false;};
          img.onerror=function(){if(fig)fig.hidden=true;};
          img.alt='YouVersion Verse of the Day'+(v.ref?' — '+v.ref:'');
          img.src=v.img;
        }else{
          if(fig)fig.hidden=true;
          
        }
        if(refEl)refEl.textContent='';
        if(txt)txt.textContent=v.img?'':((v.ref?v.ref+' \u2014 ':'')+(v.text||''));
      }
      function fetchJson(u){return fetch(u,{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});}
      function loadFromLabs(){
        return fetchJson('https://labs.bible.org/api/?passage=votd&type=json').then(function(arr){
          if(!arr||!arr.length||!arr[0].text)throw new Error('empty votd');
          var first=arr[0],ref=first.bookname+' '+first.chapter+':'+first.verse,last=first.verse,text=first.text;
          for(var i=1;i<arr.length;i++){
            if(arr[i].bookname===first.bookname&&arr[i].chapter===first.chapter){text+=arr[i].text;last=arr[i].verse;}
            else break;
          }
          if(last!==first.verse)ref=first.bookname+' '+first.chapter+':'+first.verse+'-'+last;
          return{ref:ref,text:text.replace(/\s+/g,' ').trim()};
        });
      }
      function load(){
        var day=etToday();curDay=day;
        
        fetchJson('verse.json?dn='+day).then(function(v){
          if(!v||v.date!==day||!v.text)throw new Error('stale verse.json');
          showVerse({img:v.img||'',ref:v.ref||'',text:v.text});
        }).catch(function(){
          loadFromLabs().then(function(v){showVerse(v);}).catch(failMsg);
        });
      }
      setInterval(function(){if(etToday()!==curDay)load();},30000);
      document.addEventListener('visibilitychange',function(){if(!document.hidden&&etToday()!==curDay)load();});
      document.querySelectorAll('.votd-open').forEach(function(btn){btn.addEventListener('click',function(e){
        e.preventDefault();
        var web='https://www.bible.com/verse-of-the-day';
        var done=false;
        var t=setTimeout(function(){if(!done&&!document.hidden)location.href=web;},1400);
        document.addEventListener('visibilitychange',function h(){
          if(document.hidden){done=true;clearTimeout(t);document.removeEventListener('visibilitychange',h);}
        });
        location.href='youversion://';
      });});
      load();
    })();
    
;

  /* Upcoming Religious Events — verified fixed dates for the
     2026-27 liturgical year (USCCB Liturgical Calendar for the
     Dioceses of the United States of America, 2027):
       Christ the King Sun Nov 22, 2026; Advent begins Sun Nov 29,
       2026; Immaculate Conception Tue Dec 8, 2026; Christmas Fri
       Dec 25, 2026; Mary, Mother of God Fri Jan 1, 2027; Epiphany
       observed Sun Jan 3, 2027 in the U.S.; Ash Wednesday Wed
       Feb 10, 2027 (Lent begins); Palm Sunday Sun Mar 21, 2027;
       Holy Thursday Mar 25; Good Friday Mar 26; Easter Sun Mar 28,
       2027; Ascension Thu May 6, 2027; Pentecost Sun May 16, 2027;
       Corpus Christi observed Sun May 30, 2027 in the U.S.;
       Assumption Sun Aug 15, 2027; All Saints Mon Nov 1, 2027;
       Advent begins Sun Nov 28, 2027; Christmas Sat Dec 25, 2027.
     Days-until is worked out live from the Eastern date, past
     events drop off, and the list stays soonest-first — no
     hard-coded day counts that go stale. */
  (function(){
    var box=document.getElementById('faithEventsList');if(!box)return;
    var EV=[{d:'2026-11-26',name:'Thanksgiving'},{d:'2026-11-29',name:'Advent begins'},{d:'2026-12-25',name:'Christmas'},{d:'2027-02-10',name:'Ash Wednesday',note:'Lent begins'},{d:'2027-03-19',name:'St. Joseph Day'},{d:'2027-03-28',name:'Easter Sunday'},{d:'2027-05-01',name:'Crowning of Mary',note:'May Crowning'},{d:'2027-11-25',name:'Thanksgiving'},{d:'2027-11-28',name:'Advent begins'},{d:'2027-12-25',name:'Christmas'}];
    var WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    var MO=['January','February','March','April','May','June','July','August','September','October','November','December'];
    function parts(iso){var q=iso.split('-');return{y:+q[0],m:+q[1],d:+q[2]};}
    function dayNum(iso){var q=parts(iso);return Date.UTC(q.y,q.m-1,q.d)/86400000;}
    function fmt(iso){var q=parts(iso);var dt=new Date(Date.UTC(q.y,q.m-1,q.d));return WD[dt.getUTCDay()]+', '+MO[q.m-1]+' '+q.d+', '+q.y;}
    var fmtET=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
    function render(){
      var today=fmtET.format(new Date());
      var tNum=dayNum(today);
      var up=EV.map(function(e){return{e:e,days:dayNum(e.d)-tNum};}).filter(function(x){return x.days>=0||(x.e.name==='Advent begins'&&x.days>=-26);}).sort(function(a,b){return Math.abs(a.days)-Math.abs(b.days);}).slice(0,1);
      if(!up.length){box.innerHTML='<p class="faith-note">No upcoming events.</p>';return;}
      box.innerHTML=up.map(function(x){
        var e=x.e;
        var when=x.days<0?'Now':(x.days===0?'Today':(x.days===1?'Tomorrow':('in '+x.days+' days')));
        return '<div class="fe-event"><div class="fe-event-main"><div class="fe-event-name">'+e.name+'</div><div class="fe-event-date">'+fmt(e.d)+(e.note?' \u00b7 '+e.note:'')+'</div></div><span class="fe-when">'+when+'</span></div>';
      }).join('');
    }
    render();
    setInterval(render,60000);
    document.addEventListener('visibilitychange',function(){if(!document.hidden)render();});
  })();
  
;

/* WAR II clan card — ClashSpot-style tabs + live clan.json.
   Hardcoded snapshot above is the fallback; clan.json (Clashboard
   via GitHub Action) overwrites the live parts when fresh (<2h). */
(function(){
  function esc(s){var d=document.createElement('div');d.textContent=String(s==null?'':s);return d.innerHTML;}
  function fmt(n){return Number(n).toLocaleString('en-US');}
  function etTime(iso){try{return new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});}catch(e){return'';}}
  function parseWarTime(s){if(!s)return NaN;var d=new Date(s);if(!isNaN(d))return d.getTime();var m=String(s).match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/);if(m)return Date.parse(m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]+':'+m[5]+':'+m[6]+'Z');return NaN;}
  function left(ms){if(isNaN(ms))return'';if(ms<=0)return'ended';var m=Math.floor(ms/60000);if(m<60)return m+'m left';var h=Math.floor(m/60);if(h<48)return h+'h '+(m%60)+'m left';return Math.floor(h/24)+'d left';}
  function fmtLeft(ms){if(isNaN(ms))return'—';if(ms<=0)return'ended';var m=Math.floor(ms/60000);if(m<60)return m+'m';var h=Math.floor(m/60);if(h<48)return h+'h '+(m%60)+'m';return Math.floor(h/24)+'d';}
  /* tabs */
  var tabs=document.querySelectorAll('.cs-tab');
  tabs.forEach(function(t){t.addEventListener('click',function(){
    tabs.forEach(function(x){x.classList.remove('active');x.setAttribute('aria-selected','false');});
    t.classList.add('active');t.setAttribute('aria-selected','true');
    document.querySelectorAll('.cs-panel').forEach(function(p){p.hidden=true;});
    var p=document.getElementById('csPanel-'+t.getAttribute('data-cspanel'));
    if(p)p.hidden=false;
  });});
  /* more details */
  var mb=document.getElementById('cocMoreBtn'),ds=document.getElementById('cocDesc');
  if(mb&&ds)mb.addEventListener('click',function(){var open=ds.hidden;ds.hidden=!open;mb.textContent=open?'- less details':'+ more details';mb.setAttribute('aria-expanded',open?'true':'false');});
  /* members — static fallback roster (ClashSpot, Nov 18) */
  var FALLBACK=[
    ['boxing noah','Leader','TH18'],['Nastypu','Co-leader','TH19'],['WRAndrew','Co-leader','TH16'],
    ['not real 315','Co-leader','TH14'],['lakersfan06','Co-leader','TH13'],['Albert','Co-leader','TH14'],
    ['unstoppablepeka','Co-leader','TH9'],['tony','Co-leader','TH15'],['hulk_smash','Co-leader','TH17'],
    ['Icy','Co-leader','TH14'],['dxrival','Co-leader','TH17'],['Niihuu','Elder','TH17'],
    ['aviksaha','Elder','TH13'],['gowe','Elder','TH13'],['NightHawk','Elder','TH11'],
    ['Derek 2.0','Elder','TH10'],['Drewvibes2','Elder','TH5'],['Andrew the best','Elder','TH9']];
  function roleName(r){return r==='leader'?'Leader':r==='coLeader'?'Co-leader':r==='admin'?'Elder':(r||'Member');}
  function renderMembers(list){
    var el=document.getElementById('cocMembersList');if(!el)return;
    el.innerHTML=list.map(function(m){
      var name=m[0],role=m[1],th=m[2];
      return '<div class="cs-member"><span class="cs-m-name">'+esc(name)+(name==='dxrival'?' <span class="cs-you">you</span>':'')+'</span><span class="cs-m-role">'+esc(role)+' \u00b7 '+esc(th)+'</span></div>';
    }).join('');
    var mc=document.getElementById('cocMemberCount');if(mc)mc.textContent=list.length+' / 50';
  }
  renderMembers(FALLBACK);
  /* Live war win odds (Nov 22, 2026) — model estimate, computed from
     clan.json on every load. FORMULA: each attack's stars are modeled
     as Binomial(3, lam/3) — 3 stars up for grabs per attack, each earned
     with probability lam/3. lam (expected stars/attack) is a shrinkage
     blend of the side's actual rate in this war and a prior:
     lam = (stars + 3*prior) / (attacks + 3); a side with no attacks yet
     uses the prior alone. The prior is WAR II's historical stars/attack
     from the war log (non-CWL wars in the current war's format;
     fallback 1.4), used for BOTH sides — an unknown opponent is assumed
     to be as good as WAR II on average. Each side's final-stars
     distribution is the exact convolution of its remaining attacks,
     capped at teamSize*3. P(win) = P(usStars > themStars) +
     P(tie) * pTie, where pTie is 0.65 if WAR II leads on destruction,
     0.35 if behind, 0.5 if tied — the destruction lead is a real but
     noisy tiebreak signal, so the tilt is modest. Deterministic (no
     randomness): the same clan.json gives the same %. Display is
     clamped to 1–99% unless the math truly decides it (e.g. 15 stars
     vs a max possible below that). Shown only once battle starts —
     before any attack both sides are identical by construction (50%),
     so there is no forecast to show. */
  function warHistRate(d, war){
    var items=(d&&d.warLog&&d.warLog.items)||[];
    var ts=war.teamSize||5,apm=war.attacksPerMember||2;
    var s=0,a=0,s2=0,a2=0;
    items.forEach(function(it){
      if(!it||it.isCwl||!it.us||typeof it.us.stars!=='number')return;
      var n=(it.teamSize||0)*(it.attacksPerMember||0);
      if(n>0){s2+=it.us.stars;a2+=n;}
      if(it.teamSize===ts&&it.attacksPerMember===apm){s+=it.us.stars;a+=n;}
    });
    if(a>0)return s/a;
    if(a2>0)return s2/a2;
    return 1.4;
  }
  function warFinalDist(cur, rem, lam, cap){
    var p=Math.max(0,Math.min(1,lam/3)),q=1-p;
    var atk=[q*q*q,3*p*q*q,3*p*p*q,p*p*p];
    var dist=new Array(cap+1).fill(0);
    dist[Math.min(cap,cur)]=1;
    for(var i=0;i<rem;i++){
      var nd=new Array(cap+1).fill(0);
      for(var s=0;s<=cap;s++){
        if(!dist[s])continue;
        for(var k=0;k<=3;k++){nd[Math.min(cap,s+k)]+=dist[s]*atk[k];}
      }
      dist=nd;
    }
    return dist;
  }
  function warWinPct(war, histRate){
    var cap=(war.teamSize||5)*3,perSide=(war.teamSize||5)*(war.attacksPerMember||2);
    function lam(side){
      var att=side.attacks||0,st=side.stars||0;
      return att>0?(st+3*histRate)/(att+3):histRate;
    }
    var us=war.clan,th=war.opponent;
    var du=warFinalDist(us.stars||0,Math.max(0,perSide-(us.attacks||0)),lam(us),cap);
    var dt=warFinalDist(th.stars||0,Math.max(0,perSide-(th.attacks||0)),lam(th),cap);
    var ud=us.destructionPercentage!=null?us.destructionPercentage:0;
    var td=th.destructionPercentage!=null?th.destructionPercentage:0;
    var pTie=ud>td?0.65:(ud<td?0.35:0.5);
    var p=0;
    for(var a=0;a<=cap;a++)for(var b=0;b<=cap;b++){p+=du[a]*dt[b]*(a>b?1:(a<b?0:pTie));}
    return p;
  }
  /* live clan.json */
  function load(){
    fetch('clan.json').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
      if(!d||!d.clan||d.clan.tag!=='#2JQVGQRC9')return;
      var age=Date.now()-new Date(d.updated_at||0).getTime();
      if(isNaN(age)||age>2*3600*1000)return; /* stale: keep the snapshot */
      var c=d.clan;
      var pts=document.getElementById('cocClanPts');if(pts)pts.textContent=fmt(c.clanPoints);
      var bld=document.getElementById('cocClanBld');if(bld)bld.textContent=fmt(c.clanBuilderPoints);
      var cap=document.getElementById('cocClanCap');if(cap)cap.textContent=fmt(c.clanCapitalPoints);
      var w=document.getElementById('cocClanWins');if(w)w.textContent=c.warWins;
      var s=document.getElementById('cocClanStreak');if(s)s.textContent=c.warWinStreak;
      var r=d.warLog&&d.warLog.record,st=document.getElementById('cocWarStreakLine');
      if(st&&r){var sk=r.streak||{};st.textContent='Record '+r.wins+'W-'+r.losses+'L · '+(sk.kind==='win'?'Win streak: '+sk.count:(sk.kind==='lose'?'Losing streak: '+sk.count:'No current streak'));}
      var cw=document.getElementById('cocCurrentWar'),ws=document.getElementById('cocWarStatsCurrent');
      var war=d.currentWar,txt='No war in progress right now.';
      /* War League wars do not populate currentWar — Clashboard puts
         them under cwl.wars with decl/opp sides. Normalize the live
         CWL war (inWar first, then preparation) into the same shape
         as a regular war so Home + CoC widgets update during CWL. */
      if(!(war&&war.clan&&war.opponent&&(war.state==='preparation'||war.state==='inWar'))&&d.cwl&&d.cwl.wars){
        var cwlWars=d.cwl.wars.filter(function(x){return x&&x.decl&&x.opp&&(x.state==='inWar'||x.state==='preparation');});
        var cwlWar=cwlWars.filter(function(x){return x.state==='inWar';})[0]||cwlWars[0];
        if(!cwlWar){var endedCwl=d.cwl.wars.filter(function(x){return x&&x.decl&&x.opp&&x.state==='warEnded'&&x.endTime;}).sort(function(a,b){return parseWarTime(b.endTime)-parseWarTime(a.endTime);});if(endedCwl[0]&&Date.now()-parseWarTime(endedCwl[0].endTime)<=48*3600*1000)cwlWar=endedCwl[0];}
        if(cwlWar){
          war={state:cwlWar.state,teamSize:cwlWar.teamSize||15,attacksPerMember:cwlWar.attacksPerMember||1,
            preparationStartTime:cwlWar.preparationStartTime,startTime:cwlWar.startTime,endTime:cwlWar.endTime,
            clan:cwlWar.decl,opponent:cwlWar.opp,isCwl:true,warTag:cwlWar.warTag,round:cwlWar.round};
        }
      }
      if(war&&war.clan&&war.opponent){
        var end=war.battleEndTime||war.endTime||'';
        var tl=end?left(parseWarTime(end)-Date.now()):'';
        txt=(war.isCwl?'WAR LEAGUE IN PROGRESS vs ':'WAR IN PROGRESS vs ')+war.opponent.name+' — '+war.clan.stars+'\u2605 vs '+war.opponent.stars+'\u2605'+(war.clan.destructionPercentage!=null?' ('+war.clan.destructionPercentage+'% vs '+war.opponent.destructionPercentage+'%)':'')+(tl?' \u00b7 '+tl:'');
      }else if(war&&war.state){txt='War '+war.state+'.';}
      if(cw)cw.textContent=txt;
      if(ws)ws.textContent=txt;
      /* live war widgets — Home widget + featured CoC card. Shown
         while a war is in preparation or in progress, and after it
         ends (Derek, Nov 28, 2026): between wars the widget keeps
         showing the latest war's final result instead of hiding. */
      var hw=document.getElementById('homeWarWidget'),fw=document.getElementById('cocFeaturedWar');
      var active=war&&war.clan&&war.opponent&&(war.state==='preparation'||war.state==='inWar'||war.state==='warEnded');
      /* Between wars currentWar goes null once the war ages out of
         Clashboard — fall back to the latest war-log entry so the
         final result stays visible (Derek, Nov 30, 2026: don't
         dismiss the old war score). The log entry is reshaped into
         the same war object the render below expects, state
         warEnded, so Home + CoC tab show it exactly like a warEnded
         display. CWL entries (result null, no opponent name) are
         skipped. */
      if(!active){
        var logItems=((d.warLog&&d.warLog.items)||[]).filter(function(it){return it&&!it.isCwl&&it.result&&it.opp&&it.opp.name&&it.endTime&&it.us;});
        var lastLog=logItems[0];
        if(lastLog){
          var perSideLog=(lastLog.teamSize||5)*(lastLog.attacksPerMember||2);
          war={state:'warEnded',teamSize:lastLog.teamSize||5,attacksPerMember:lastLog.attacksPerMember||2,endTime:lastLog.endTime,
            clan:{name:(d.clan&&d.clan.name)||'WAR II',stars:lastLog.us.stars||0,destructionPercentage:lastLog.us.pct,attacks:perSideLog},
            opponent:{name:lastLog.opp.name,stars:lastLog.opp.stars||0,destructionPercentage:lastLog.opp.pct,attacks:perSideLog,badgeUrls:lastLog.opp.badge?{medium:lastLog.opp.badge}:null}};
          active=true;
        }
      }
      /* CoC archived (Derek, Dec 25, 2026): section only reappears for
         an upcoming (preparation) or live war, or the previous result
         within 48 hours of war end — CWL included, so during the 7-day
         league it shows current war or yesterday's W/L, then goes back
         down 48 hours after the last war ends. */
      active=false; /* CoC archived Dec 28, 2026 at Derek's ask — stays down even during wars until he says restore. */
      if(active&&war.state==='warEnded'){var __we=parseWarTime(war.endTime||war.battleEndTime);if(!isFinite(__we)||Date.now()-__we>48*3600*1000)active=false;}
      document.body.classList.toggle('dn-coc-on',!!active);
      var cocWrap=document.getElementById('cocSwipeWrap');
      if(cocWrap)cocWrap.style.display=active?'':'none';
      window.__dnCocActive=active;document.querySelectorAll('.dn-coc-block,[data-jump="coc"]').forEach(function(el){el.style.display=active?'':'none';});
      if(hw)hw.hidden=!active;
      if(fw)fw.hidden=!active;
      if(active){
        var inWar=war.state==='inWar',ended=war.state==='warEnded';
        var endMs=parseWarTime(war.endTime||war.battleEndTime),startMs=parseWarTime(war.startTime||war.battleStartTime);
        var set=function(id,t){var el=document.getElementById(id);if(el)el.textContent=t;};
        /* Live war scoreboard — game-style (badges, star bars, attacks
           used, time left, win odds, war events). The same markup lives
           on Home (#homeWarWidget, homeFeat*) and on the CoC tab
           (#cocFeaturedWar, cocFeat*); update both so they always
           match. The CoC tab is deactivated (Nov 24, 2026) — Home is
           where the live war lives now. */
        var maxStars=(war.teamSize||5)*3,perSide=(war.teamSize||5)*(war.attacksPerMember||2);
        var usStars=war.clan.stars||0,thStars=war.opponent.stars||0;
        var usPct=war.clan.destructionPercentage!=null?war.clan.destructionPercentage:0;
        var thPct=war.opponent.destructionPercentage!=null?war.opponent.destructionPercentage:0;
        var endRes=ended?(usStars>thStars?'WON':(usStars<thStars?'LOST':'TIED'))+' '+usStars+'-'+thStars:'';
        var endDay='War ended';
        if(ended){try{endDay='Ended '+new Date(parseWarTime(war.endTime||war.battleEndTime)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'});}catch(e){}}
        var obUrl=war.opponent.badgeUrls?(war.opponent.badgeUrls.medium||war.opponent.badgeUrls.small||war.opponent.badgeUrls.large):null;
        var wp=null,wpct=null;
        if(inWar){
          /* win odds — model estimate, recomputed from clan.json on
             every load; hidden in preparation (no in-war signal yet). */
          wp=warWinPct(war,warHistRate(d,war));
          wpct=wp>=1?100:Math.min(99,Math.max(1,Math.round(wp*100)));
        }
        ['cocFeat','homeFeat'].forEach(function(p){
          set(p+'OppTop',war.opponent.name);
          set(p+'Us',String(usStars));
          set(p+'Them',String(thStars));
          set(p+'UsAtt',(war.clan.attacks||0)+'/'+perSide);
          set(p+'ThemAtt',(war.opponent.attacks||0)+'/'+perSide);
          var uf=document.getElementById(p+'UsFill');if(uf)uf.style.width=(maxStars?Math.min(100,usStars/maxStars*100):0)+'%';
          var tf=document.getElementById(p+'ThemFill');if(tf)tf.style.width=(maxStars?Math.min(100,thStars/maxStars*100):0)+'%';
          set(p+'TimeLabel',ended?'Final':(inWar?'Battle ends in':'Battle starts in'));
          set(p+'Time',ended?endRes:(inWar?fmtLeft(endMs-Date.now()):fmtLeft(startMs-Date.now())));
          set(p+'Day',ended?endDay:(inWar?'Battle Day':'Preparation Day'));
          set(p+'Remain',String(Math.max(0,perSide-(war.clan.attacks||0))));
          var rm=document.getElementById(p+'Remain');if(rm&&rm.parentNode)rm.parentNode.style.display=ended?'none':'';
          var lv=document.getElementById(p+'Live');if(lv)lv.textContent=ended?'FINAL':(inWar?'LIVE':'SOON');
          var ob=document.getElementById(p+'ThemBadge');
          if(ob)ob.innerHTML=obUrl?('<img class="cw-badge" src="'+esc(obUrl)+'" alt="'+esc(war.opponent.name)+' badge">'):'🛡️';
          var od=document.getElementById(p+'Odds');
          if(od)od.hidden=!inWar;
          if(inWar||ended){
            if(inWar){set(p+'OddsName',war.clan.name);set(p+'OddsPct',wpct+'%');}
          }
        });
      }
      var rd=document.getElementById('cocRaid');
      if(rd&&d.capital&&d.capital.state==='ended'&&d.capital.capitalTotalLoot!=null){
        var st=d.capital.startTime||'',en=d.capital.endTime||'';
        var rng='';
        try{rng=new Date(parseWarTime(st)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'})+'\u2013'+new Date(parseWarTime(en)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'});}catch(e){}
        rd.textContent='Raid Weekend'+(rng?' '+rng:'')+': '+fmt(d.capital.capitalTotalLoot)+' Capital Gold looted, '+d.capital.totalAttacks+' attacks, '+d.capital.enemyDistrictsDestroyed+' district'+(d.capital.enemyDistrictsDestroyed===1?'':'s')+' destroyed.';
      }
      /* live roster from the raid data (members + skipped) */
      if(d.capital&&(d.capital.members||d.capital.skipped)){
        var roster=(d.capital.members||[]).concat(d.capital.skipped||[]).map(function(m){
          var name=m.name||'',role=roleName(m.role),th=m.townHallLevel?('TH'+m.townHallLevel):'';
          if(name==='Nastypu'){role='Co-leader';th='TH19';}
          return [name,role,th];
        }).filter(function(m){return m[0];});
        var order={'Leader':0,'Co-leader':1,'Elder':2,'Member':3};
        roster.sort(function(a,b){return (order[a[1]]||3)-(order[b[1]]||3)||a[0].localeCompare(b[0]);});
        if(roster.length)renderMembers(roster);
      }
      var up=document.getElementById('cocClanUpdated');
      /* Predicted next war (Derek, Nov 30, 2026): from the war log's
         regular-war cadence and the monthly Clan War League (sign-ups
         open the 1st, first battle ~the 2nd). Always an estimate —
         never a guaranteed date. Hidden while a war is live. */
      (function(){
        var nw=document.getElementById('homeNextWar');if(!nw)return;
        var w2=war; /* normalized above: includes live CWL wars */
        if(w2&&w2.clan&&w2.opponent&&(w2.state==='preparation'||w2.state==='inWar')){nw.hidden=true;return;}
        nw.hidden=false;
        var now=Date.now();
        function fmtDay(ms){try{return new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'});}catch(e){return'';}}
        /* next CWL first battle: sign-ups open the 1st, first battle ~the 2nd.
           Use this month's if it hasn't passed, else next month's. */
        var nm=new Date(now);
        var cwlBattle=Date.UTC(nm.getUTCFullYear(),nm.getUTCMonth(),2,13,0,0);
        if(cwlBattle<now-86400*1000)cwlBattle=Date.UTC(nm.getUTCFullYear(),nm.getUTCMonth()+1,2,13,0,0);
        if(cwlBattle-now<=7*86400*1000&&cwlBattle>=now-86400*1000){
          nw.textContent='Next war: ~'+fmtDay(cwlBattle)+' (War League) \u00b7 predicted';return;
        }
        var items=((d.warLog&&d.warLog.items)||[]).filter(function(it){return it&&!it.isCwl&&it.endTime;});
        var ends=items.map(function(it){return parseWarTime(it.endTime);}).filter(function(t){return !isNaN(t);}).sort(function(a,b){return b-a;});
        if(!ends.length)return; /* keep the static fallback text */
        var gaps=[];
        for(var i=0;i<ends.length-1;i++){var g=ends[i]-ends[i+1];if(g>0&&g<=5*86400*1000)gaps.push(g);}
        var cad=gaps.length?gaps.reduce(function(a,b){return a+b;},0)/gaps.length:2.5*86400*1000;
        var next=ends[0]+cad;
        while(next<=now)next+=cad;
        nw.textContent='Next war: ~'+fmtDay(next)+' \u00b7 predicted';
      })();
      if(up)up.textContent='Clan data live from Clashboard \u00b7 Updated '+etTime(d.updated_at)+' ET';
    }).catch(function(){/* keep the snapshot */});
  }
  load();setInterval(load,10*60*1000);
})();

;

(function(){
  var views={home:1,weather:1,news:1,sports:1,faith:1,christmas:1};
  /* NEWS RE-ENABLED (Derek, Nov 24, 2026) — tab + bottom-bar button
     restored after users noticed it gone; its feed still also lives
     on Home as a widget. COC DEACTIVATED (Derek, Nov 24, 2026):
     6 tabs in order — Home, Weather, News, Sports, Faith, Christmas.
     The CoC tab markup stays in the file (hidden) and its live war
     scoreboard now lives on Home. Snapshots are in
     archives/2026-11-24-news-tab.html, archives/2026-11-24-coc-tab.html
     and archives/2026-11-24-no-news-tab.html. The slides, the
     bottom-bar buttons (filtered + sorted by this same list) and the
     selection pill are all derived from tabOrder, so pager and pill
     stay in sync. */
  var tabOrder=['home','christmas','weather','sports','news','faith'];
  var currentTab='home';
  var currentIdx=0;
  var allPage=true;
  try{
    if(localStorage.getItem('dn-tabs-retired')!=='1'){
      localStorage.setItem('dn-tabs-retired','1');
      if(localStorage.getItem('dn-allpage')==='0')localStorage.removeItem('dn-allpage');
    }
    allPage=localStorage.getItem('dn-allpage')!=='0';
  }catch(e){}
  try{if(/[?&]all=0\b/.test(location.search))allPage=false;else if(/[?&]all=1\b/.test(location.search))allPage=true;}catch(e){}
  if(allPage)document.body.classList.add('dn-allpage');
  var reduceMotion=false;
  try{reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){}
  // ---- iOS-style pager -------------------------------------------------
  // All six pages sit side-by-side on one horizontal track inside a
  // clipped viewport. A horizontal drag moves the track with the finger
  // 1:1 (no waiting for the finger to lift), with rubber-banding past the
  // first/last page, and on release the track springs to the target page
  // with the iOS-style curve cubic-bezier(.32,.72,0,1) over ~380ms.
  // The bottom bar's white selection pill slides continuously with the
  // drag fraction and lands with the same spring.
  var slides=tabOrder.map(function(n){return document.getElementById('view-'+n);});
  var pagerViewport=document.createElement('div');
  pagerViewport.className='pager-viewport';pagerViewport.id='pagerViewport';
  var pagerTrack=document.createElement('div');
  pagerTrack.className='pager-track';pagerTrack.id='pagerTrack';
  pagerViewport.appendChild(pagerTrack);
  slides[0].parentNode.insertBefore(pagerViewport,slides[0]);
  slides.forEach(function(s){pagerTrack.appendChild(s);});
  var tabsEl=document.querySelector('.bottomnav .tabs');
  var tabEls=Array.prototype.slice.call(document.querySelectorAll('.bottomnav .tab')).filter(function(t){return tabOrder.indexOf(t.getAttribute('data-go'))>=0;});
  tabEls.sort(function(a,b){return tabOrder.indexOf(a.getAttribute('data-go'))-tabOrder.indexOf(b.getAttribute('data-go'));});
  var pill=document.getElementById('tabPill');
  var settling=false,settleTimer=null,dragging=false,curX=0;
  function pageW(){return pagerViewport.clientWidth||window.innerWidth||1;}
  function slideH(i){return slides[i]?slides[i].offsetHeight:0;}
  function pillGeom(i){var t=tabEls[i];if(!t)return{left:0,width:0};return{left:t.offsetLeft,width:t.offsetWidth};}
  function setPill(frac){
    if(!pill)return;
    frac=Math.max(0,Math.min(tabOrder.length-1,frac));
    var lo=Math.floor(frac),hi=Math.min(tabOrder.length-1,lo+1),f=frac-lo;
    var a=pillGeom(lo),b=pillGeom(hi);
    pill.style.width=(a.width+(b.width-a.width)*f)+'px';
    pill.style.transform='translate3d('+(a.left+(b.left-a.left)*f)+'px,0,0)';
  }
  function applyX(x){
    curX=x;
    pagerTrack.style.transform='translate3d('+x+'px,0,0)';
    var frac=-x/pageW();
    setPill(frac);
    var lo=Math.max(0,Math.floor(frac)),hi=Math.min(tabOrder.length-1,lo+1);
    slides.forEach(function(s,i){
      if(i===lo||i===hi){s.classList.add('pg-on');s.removeAttribute('aria-hidden');try{s.inert=false;}catch(e){}}
    });
  }
  function syncChrome(idx){
    currentIdx=idx;currentTab=tabOrder[idx];
    if(allPage){
      document.body.classList.add('on-home');
      document.body.classList.toggle('on-weather',currentTab==='weather');
      document.body.classList.remove('on-christmas','on-news','on-sports','on-faith','on-coc');
      tabEls.forEach(function(t,i){t.setAttribute('aria-selected',i===idx?'true':'false');});
      setPill(idx);
      if(typeof setJumpActive==='function')setJumpActive(tabOrder[idx]);
      try{history.replaceState(null,'',location.pathname+location.search+'#'+currentTab);}catch(e){}
      return;
    }
    document.body.classList.toggle('on-home',currentTab==='home');
    document.body.classList.toggle('on-christmas',currentTab==='christmas');
    document.body.classList.toggle('on-weather',currentTab==='weather');
    document.body.classList.toggle('on-news',currentTab==='news');
    document.body.classList.toggle('on-sports',currentTab==='sports');
    document.body.classList.toggle('on-faith',currentTab==='faith');
    document.body.classList.toggle('on-coc',currentTab==='coc');
    tabEls.forEach(function(t,i){t.setAttribute('aria-selected',i===idx?'true':'false');});
    try{history.replaceState(null,'',location.pathname+location.search+'#'+currentTab);}catch(e){}
  }
  function finalize(idx){
    document.body.classList.add('dn-ready');
    if(allPage){
      settling=false;
      pagerTrack.classList.remove('pg-settling');
      pagerViewport.classList.remove('pg-settling');
      if(pill)pill.classList.remove('pg-settling');
      pagerTrack.style.transform='';
      pagerViewport.style.height='';
      slides.forEach(function(s){s.classList.add('pg-on');s.removeAttribute('aria-hidden');try{s.inert=false;}catch(e){}});
      syncChrome(idx);
      return;
    }
    settling=false;
    pagerTrack.classList.remove('pg-settling');
    pagerViewport.classList.remove('pg-settling');
    if(pill)pill.classList.remove('pg-settling');
    syncChrome(idx);
    applyX(-idx*pageW());
    pagerViewport.style.height=slideH(idx)+'px';
    slides.forEach(function(s,i){
      var on=i===idx;
      s.classList.toggle('pg-on',on);
      if(on){s.removeAttribute('aria-hidden');try{s.inert=false;}catch(e){}}
      else{s.setAttribute('aria-hidden','true');try{s.inert=true;}catch(e){}}
    });
  }
  function settleTo(idx,instant){
    idx=Math.max(0,Math.min(tabOrder.length-1,idx));
    if(allPage){scrollToSection(idx,instant);return;}
    if(settleTimer){clearTimeout(settleTimer);settleTimer=null;}
    if(instant||reduceMotion){finalize(idx);window.scrollTo(0,0);return;}
    settling=true;
    slides.forEach(function(s,i){
      if(Math.abs(i-idx)<=1||i===currentIdx){s.classList.add('pg-on');s.removeAttribute('aria-hidden');try{s.inert=false;}catch(e){}}
    });
    pagerTrack.classList.add('pg-settling');
    pagerViewport.classList.add('pg-settling');
    if(pill)pill.classList.add('pg-settling');
    pagerViewport.style.height=slideH(idx)+'px';
    applyX(-idx*pageW());
    settleTimer=setTimeout(function(){settleTimer=null;finalize(idx);},430);
    window.scrollTo(0,0);
  }
  function show(name,instant){
    if(!views[name])name='home';
    var idx=tabOrder.indexOf(name);if(idx<0)idx=0;
    if(idx===currentIdx&&!settling){if(allPage){scrollToSection(idx,instant);}else if(!instant)window.scrollTo(0,0);return;}
    settleTo(idx,instant);
  }
  // ---- All on One Page (Beta, Derek Dec 10, 2026) -------------------
  // The beta button at the bottom of Home stacks every tab into one
  // long scroll. The bottom bar becomes jump links and a scrollspy
  // keeps the pill on the section under the middle of the screen.
  function scrollToSection(idx,instant){
    syncChrome(idx);
    var el=slides[idx];if(!el)return;
    try{el.scrollIntoView({behavior:(instant||reduceMotion)?'auto':'smooth',block:'start'});}catch(e){window.scrollTo(0,el.offsetTop||0);}
  }
  // Clash of Clans sits directly above Sports in stacked mode
  // (Derek, Dec 10, 2026); in tab mode the widgets live on Home,
  // above the News widget.
  var cocBlock=null;
  function cocToStack(){
    if(cocBlock)return;
    var wrap=document.getElementById('cocSwipeWrap'),news=document.getElementById('view-sports');
    if(!wrap||!news)return;
    cocBlock=document.createElement('div');cocBlock.className='dn-coc-block';
    cocBlock.innerHTML='<h2 class="dn-coc-title">Clash of Clans</h2>';if(window.__dnCocActive!==true)cocBlock.style.display='none';
    news.parentNode.insertBefore(cocBlock,news);
    cocBlock.appendChild(wrap);
  }
  function cocToHome(){
    if(!cocBlock)return;
    var wrap=document.getElementById('cocSwipeWrap'),nw=document.getElementById('homeNewsWidget');
    if(nw&&wrap){nw.parentNode.insertBefore(wrap,nw);}
    cocBlock.remove();cocBlock=null;
  }
  function setAllPage(on){
    allPage=!!on;
    document.body.classList.toggle('dn-allpage',allPage);
    if(allPage)cocToStack();else cocToHome();
    try{localStorage.setItem('dn-allpage',allPage?'1':'0');}catch(e){}
    if(settleTimer){clearTimeout(settleTimer);settleTimer=null;}
    settling=false;dragging=false;pDrag=null;
    finalize(currentIdx);
    window.scrollTo(0,0);
  }
  // Hidden entry (Derek, Dec 10, 2026): tap "Derek News" in the
  // footer 7 times to toggle All on One Page. No visible hint; the
  // choice is remembered on each visitor's phone.
  var apTaps=0,apTapTimer=null;
  var apName=document.getElementById('dnFooterName');
  if(apName)apName.addEventListener('click',function(){
    apTaps++;
    if(apTapTimer)clearTimeout(apTapTimer);
    if(apTaps>=7){apTaps=0;setAllPage(!allPage);return;}
    apTapTimer=setTimeout(function(){apTaps=0;},2500);
  });
  var apExit=document.getElementById('dnAllPageExit');
  if(apExit)apExit.addEventListener('click',function(){setAllPage(false);});
  // Section jump chips (Dec 10, 2026): tap a chip to jump straight
  // to that section in one-page mode; the active chip follows the
  // scroll (see the scrollspy below). CoC is the stacked block
  // above Sports, not a slide, so it is handled by name.
  var lastJumpKey='home';
  function jumpButtons(){return Array.prototype.slice.call(document.querySelectorAll('#dnJump button[data-jump]'));}
  var jumpOrder=['home','christmas','weather','coc','sports','news','faith'];
  function setJumpActive(key){
    lastJumpKey=key;
    var ki=jumpOrder.indexOf(key);
    jumpButtons().forEach(function(b){
      var k=b.getAttribute('data-jump'),on=k===key;
      b.classList.toggle('is-active',on);
      b.classList.toggle('dn-near',ki>=0&&(k===jumpOrder[ki-1]||k===jumpOrder[ki+1]));
      if(on)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
    });
    var rail=document.getElementById('dnJump'),act=rail?rail.querySelector('button.is-active'):null;
    if(rail&&act&&rail.classList.contains('open')){try{rail.scrollTo({top:Math.max(0,act.offsetTop-(rail.clientHeight-act.offsetHeight)/2),behavior:reduceMotion?'auto':'smooth'});}catch(e){rail.scrollTop=Math.max(0,act.offsetTop-20);}}
  }
  function jumpToSection(key){
    if(!allPage)return;
    setJumpActive(key);
    if(key==='home'){try{window.scrollTo({top:0,behavior:reduceMotion?'auto':'smooth'});}catch(e){window.scrollTo(0,0);}syncChrome(0);setJumpActive('home');return;}
    var el=(key==='coc')?(cocBlock||document.getElementById('homeWarWidget')):document.getElementById('view-'+key);
    if(!el)return;
    try{el.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'});}catch(e){window.scrollTo(0,el.offsetTop||0);}
    if(key!=='coc'){var ji=tabOrder.indexOf(key);if(ji>=0)syncChrome(ji);setJumpActive(key);}
  }
  var jumpRail=document.getElementById('dnJump');
  jumpButtons().forEach(function(b){b.addEventListener('click',function(){
    if(jumpRail&&!jumpRail.classList.contains('open')){jumpRail.classList.add('open');setJumpActive(lastJumpKey);return;}
    var k=b.getAttribute('data-jump');
    if(jumpRail)jumpRail.classList.remove('open');
    if(k==='cuts'){if(window.__dnCutsOpen)window.__dnCutsOpen();return;}
    jumpToSection(k);
  });});
  document.addEventListener('click',function(e){
    if(jumpRail&&jumpRail.classList.contains('open')&&!jumpRail.contains(e.target))jumpRail.classList.remove('open');
  });
  // Haircut requests: private form only. Day/time/name/number go to
  // Muse's mailbox (dereknews@muse.ai); requests are never listed
  // publicly on Derek News.
  (function(){
    var form=document.getElementById('cutsForm');if(!form)return;
    var msg=document.getElementById('cutsMsg'),send=document.getElementById('cutsSend');
    var dayEl=document.getElementById('cutsDay'),timeEl=document.getElementById('cutsTime');
    try{var t=new Date();dayEl.min=t.toISOString().slice(0,10);}catch(e){}
    form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var name=document.getElementById('cutsName').value.trim();
      var day=dayEl.value;
      var time=timeEl.value;
      var phone=document.getElementById('cutsPhone').value.trim();
      if(!name||!day||!time||phone.replace(/\D/g,'').length<7){msg.textContent='Add a day, time, name, and number so Derek can reach you.';return;}
      send.disabled=true;msg.textContent='Sending…';
      var dayTxt=day,timeTxt=time;
      try{dayTxt=new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});}catch(e){}
      try{timeTxt=new Date(day+'T'+time+':00').toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});}catch(e){}
      fetch('https://formsubmit.co/ajax/59cdc0ae1ac5b84b029bd741fb4b550e',{
        method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify({name:name,day:dayTxt,day_iso:day,time:timeTxt,time_24h:time,phone:phone,_subject:'Haircut request — '+name+' — '+dayTxt+' at '+timeTxt,_template:'table'})
      }).then(function(r){return r.json();}).then(function(j){
        if(j&&(j.success==='true'||j.success===true)){
          msg.textContent='Got it, '+name.split(' ')[0]+' — Derek will text you to lock in '+dayTxt+' at '+timeTxt+'. ✂️';
          form.reset();
        }else{msg.textContent='Hmm, that did not go through — try once more.';}
      }).catch(function(){msg.textContent='Hmm, that did not go through — check your connection and try again.';})
      .then(function(){send.disabled=false;});
    });
  })();
  // Bubble auto-hide (Dec 10, 2026): fades out 2s after scrolling
  // stops so screenshots stay clean; any scroll brings it back.
  // Never hides while the rail is open.
  var bubbleIdleTimer=0;
  function bubbleWake(){
    if(!jumpRail)return;
    jumpRail.classList.remove('dn-idle');
    if(bubbleIdleTimer)clearTimeout(bubbleIdleTimer);
    bubbleIdleTimer=setTimeout(function(){
      if(jumpRail&&!jumpRail.classList.contains('open'))jumpRail.classList.add('dn-idle');
    },2000);
  }
  window.addEventListener('scroll',function(){if(allPage)bubbleWake();},{passive:true});
  if(jumpRail){jumpRail.addEventListener('pointerdown',bubbleWake);bubbleWake();}
  var spyRaf=0;
  window.addEventListener('scroll',function(){
    if(!allPage||spyRaf)return;
    spyRaf=requestAnimationFrame(function(){
      spyRaf=0;
      if(!allPage)return;
      var mid=window.innerHeight*0.35,idx=0;
      for(var i=0;i<slides.length;i++){if(slides[i].getBoundingClientRect().top<=mid)idx=i;}
      if(idx!==currentIdx)syncChrome(idx);else setPill(idx);
      var jk=tabOrder[idx];
      if(cocBlock){var nb=document.getElementById('view-sports');if(cocBlock.getBoundingClientRect().top<=mid&&nb&&nb.getBoundingClientRect().top>mid)jk='coc';}
      if(jk!==lastJumpKey)setJumpActive(jk);
    });
  },{passive:true});
  document.querySelectorAll('[data-go]').forEach(function(el){el.addEventListener('click',function(e){e.preventDefault();show(el.getAttribute('data-go'));});});
  // ---- Drag engine (Pointer Events) ------------------------------------
  // touch-action: pan-y (in CSS) gives the direction lock: the browser
  // scrolls vertically and fires pointercancel when a gesture is mostly
  // vertical, and leaves horizontal gestures to us. A drag that ends as a
  // tap never suppresses the click; a real drag suppresses exactly the
  // one click it generates.
  var suppressClickUntil=0;
  document.addEventListener('click',function(e){
    if(Date.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();}
  },true);
  function inHorizontalScroller(el){
    while(el&&el!==pagerViewport&&el!==document.body&&el!==document.documentElement){
      if(el.tagName==='IFRAME')return true;
      if(el.classList&&(el.classList.contains('wxd-hourly')||el.classList.contains('hourly')||el.classList.contains('wx-hero-hourly')))return true;
      if(el.scrollWidth&&el.clientWidth&&el.scrollWidth>el.clientWidth+8){
        var ox='';try{ox=getComputedStyle(el).overflowX;}catch(_){}
        if(ox==='auto'||ox==='scroll')return true;
      }
      el=el.parentElement;
    }
    return false;
  }
  var pDrag=null;
  function dragTo(dx){
    var w=pageW(),minX=-(tabOrder.length-1)*w;
    var x=pDrag.baseX+dx;
    if(x>0)x=x/3;
    else if(x<minX)x=minX+(x-minX)/3;
    applyX(x);
    var frac=-x/w;
    var lo=Math.max(0,Math.floor(frac)),hi=Math.min(tabOrder.length-1,lo+1);
    pagerViewport.style.height=Math.max(slideH(lo),slideH(hi))+'px';
    return x;
  }
  pagerViewport.addEventListener('pointerdown',function(e){
    if(allPage)return;
    if(!e.isPrimary)return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest('.bottomnav'))return;
    if(inHorizontalScroller(e.target)){pDrag=null;return;}
    if(settling){
      // Grabbing mid-spring: freeze the track where it is on screen.
      if(settleTimer){clearTimeout(settleTimer);settleTimer=null;}
      settling=false;
      var frozen=curX;
      try{
        var m=getComputedStyle(pagerTrack).transform;
        if(m&&m!=='none'){var parts=m.match(/-?\d+\.?\d*/g);if(parts&&parts.length>=6)frozen=parseFloat(parts[4]);}
      }catch(_){}
      pagerTrack.classList.remove('pg-settling');
      pagerViewport.classList.remove('pg-settling');
      if(pill)pill.classList.remove('pg-settling');
      applyX(frozen);
    }
    pDrag={id:e.pointerId,startX:e.clientX,startY:e.clientY,baseX:curX,
      startFrac:-curX/pageW(),locked:false,moved:false,
      samples:[{x:e.clientX,t:Date.now()}]};
  });
  pagerViewport.addEventListener('pointermove',function(e){
    if(!pDrag||e.pointerId!==pDrag.id)return;
    var dx=e.clientX-pDrag.startX,dy=e.clientY-pDrag.startY;
    if(!pDrag.locked){
      if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
      if(Math.abs(dy)>Math.abs(dx)){pDrag=null;return;}
      pDrag.locked=true;dragging=true;
      try{pagerViewport.setPointerCapture(e.pointerId);}catch(_){}
    }
    pDrag.moved=pDrag.moved||Math.abs(dx)>6;
    pDrag.samples.push({x:e.clientX,t:Date.now()});
    if(pDrag.samples.length>24)pDrag.samples.shift();
    dragTo(dx);
    if(e.cancelable)e.preventDefault();
  });
  function endDrag(e,cancelled){
    if(!pDrag||(e&&e.pointerId!==pDrag.id))return;
    var d=pDrag;pDrag=null;
    if(!d.locked){dragging=false;return;}
    dragging=false;
    if(d.moved)suppressClickUntil=Date.now()+350;
    if(cancelled){settleTo(Math.round(d.startFrac));return;}
    if(e&&typeof e.clientX==='number'){
      d.samples.push({x:e.clientX,t:Date.now()});
      pDrag=d;dragTo(e.clientX-d.startX);pDrag=null;
    }
    var w=pageW(),frac=-curX/w;
    // Flick velocity from this drag's recent samples (px per ms).
    var s=d.samples,vx=0;
    if(s.length>=2){
      var last=s[s.length-1],first=s[0];
      for(var i=s.length-1;i>=0;i--){if(last.t-s[i].t<=120)first=s[i];else break;}
      var dt=last.t-first.t;if(dt>0)vx=(last.x-first.x)/dt;
    }
    var thr=Math.max(60,w*0.18)/w,target;
    if(vx<=-0.35)target=Math.floor(frac)+1;
    else if(vx>=0.35)target=Math.ceil(frac)-1;
    else if(frac-d.startFrac>thr)target=Math.floor(d.startFrac)+1;
    else if(d.startFrac-frac>thr)target=Math.ceil(d.startFrac)-1;
    else target=Math.round(d.startFrac);
    settleTo(target);
  }
  pagerViewport.addEventListener('pointerup',function(e){endDrag(e,false);});
  pagerViewport.addEventListener('pointercancel',function(e){endDrag(e,true);});
  // Arrow keys move through the tabs when the bottom bar has focus.
  if(tabsEl)tabsEl.addEventListener('keydown',function(e){
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
    var n=currentIdx+(e.key==='ArrowRight'?1:-1);
    if(n<0||n>=tabOrder.length)return;
    e.preventDefault();show(tabOrder[n]);
    if(tabEls[n])tabEls[n].focus();
  });
  var resizeRaf=0;
  window.addEventListener('resize',function(){
    if(resizeRaf)return;
    resizeRaf=requestAnimationFrame(function(){
      resizeRaf=0;
      if(dragging)return;
      if(settleTimer){clearTimeout(settleTimer);settleTimer=null;}
      finalize(currentIdx);
    });
  });
  if(window.ResizeObserver){
    try{
      var pgRO=new ResizeObserver(function(entries){
        if(allPage||dragging||settling)return;
        for(var i=0;i<entries.length;i++){
          if(entries[i].target===slides[currentIdx]){
            pagerViewport.style.height=slideH(currentIdx)+'px';
          }
        }
      });
      slides.forEach(function(s){pgRO.observe(s);});
    }catch(e){}
  }
  // Initial page: from the URL hash when it names a tab, else Home.
  var initIdx=0;
  if(location.hash){var __hi=tabOrder.indexOf(location.hash.slice(1));if(__hi>=0)initIdx=__hi;}
  finalize(initIdx);
  if(allPage){cocToStack();if(initIdx>0)requestAnimationFrame(function(){scrollToSection(initIdx,true);});}
  requestAnimationFrame(function(){finalize(currentIdx);});
  window.addEventListener('load',function(){finalize(currentIdx);});
  var now=new Date();
  document.getElementById('todayLine').textContent=now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  var fuEl=document.getElementById('footerUpdated');if(fuEl){var lmD=new Date(document.lastModified);if(!isNaN(lmD))fuEl.textContent=lmD.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});}
  // Countdown helper — exact time left until a midnight target, as
  // "N days, H hours, M minutes" (zero parts dropped). Used when a
  // holiday is close: Thanksgiving in its last 2 days, Christmas in
  // its last 7 days. Derek, Nov 24, 2026.
  function dnCountdownText(target){
    var ms=target.getTime()-Date.now();
    if(ms<=0)return null;
    var mins=Math.floor(ms/60000);
    var d=Math.floor(mins/1440),h=Math.floor((mins%1440)/60),m=mins%60;
    var parts=[];
    if(d>0)parts.push(d+(d===1?' day':' days'));
    if(h>0)parts.push(h+(h===1?' hour':' hours'));
    if(m>0)parts.push(m+(m===1?' minute':' minutes'));
    return parts.length?parts.join(', '):'less than a minute';
  }
  // Christmas countdown — Dec 25, rolls to next year after Christmas Day.
  // A week or less out it shows the exact time left (days, hours,
  // minutes) on the tab and the Home widget, ticking live.
  function updateXmasCountdown(){
    var now=new Date();
    var year=now.getFullYear(); var xmas=new Date(year,11,25);
    if(now>xmas && now.toDateString()!==xmas.toDateString()){year+=1;xmas=new Date(year,11,25);}
    var days=Math.ceil((new Date(xmas.getFullYear(),11,25)-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
    var xIsDay=(now.toDateString()===xmas.toDateString());
    var xDetailed=!xIsDay&&days<=7?dnCountdownText(xmas):null;
    var xDaysEl=document.getElementById('xDays');
    if(xDaysEl)xDaysEl.textContent=xIsDay?'0':(xDetailed||days);
    var xSuffix=document.getElementById('xSuffix');if(xSuffix)xSuffix.textContent=xDetailed?'':' days';
    var xBig=document.getElementById('xBig');if(xBig)xBig.classList.toggle('detailed',!!xDetailed);
    (document.getElementById('xLine')||{}).textContent=xIsDay?'Merry Christmas! 🎄 Today is the day.':'';
    var hxMs=Math.max(0,xmas.getTime()-now.getTime());
    var hxTotalSecs=Math.floor(hxMs/1000);
    var hxD=document.getElementById('homeXDays');if(hxD)hxD.textContent=xIsDay?'0':Math.floor(hxTotalSecs/86400);
    var hxH=document.getElementById('homeXHours');if(hxH)hxH.textContent=xIsDay?'0':Math.floor((hxTotalSecs%86400)/3600);
    var hxM=document.getElementById('homeXMins');if(hxM)hxM.textContent=xIsDay?'0':String(Math.floor((hxTotalSecs%3600)/60)).padStart(2,'0');
    var hxS=document.getElementById('homeXSecs');if(hxS)hxS.textContent=xIsDay?'0':String(hxTotalSecs%60).padStart(2,'0');
    var hxSuffix=document.getElementById('homeXSuffix');if(hxSuffix)hxSuffix.textContent=xIsDay?'MERRY CHRISTMAS!':'UNTIL CHRISTMAS';
    var hxBig=document.getElementById('homeXBig');
    if(hxBig)hxBig.classList.toggle('detailed',!!xDetailed);
    var hxL=document.getElementById('homeXLine');if(hxL)hxL.textContent=(document.getElementById('xLine')||{}).textContent||(xIsDay?'Merry Christmas! 🎄 Today is the day.':'');
    // Relevance filter: the Home Christmas widget only shows in the run-up to
    // Christmas (within 60 days, or on the day itself). Months away it stays
    // off Home entirely; the full Christmas tab is always there.
    var hxW=document.getElementById('homeChristmasWidget');
    if(hxW){var xRelevant=(xIsDay||days<=60)&&Date.now()<Date.UTC(2026,11,25,11,0,0); /* archived Dec 25, 2026 */hxW.style.display=xRelevant?'':'none';
      var hxTiles=hxW.querySelector('.xb-tiles');if(hxTiles)hxTiles.style.display=xIsDay?'none':'';}
    if(window.dnYcRender)window.dnYcRender();
  }
  updateXmasCountdown();
  // Christmas tree lights — lit daily 5:00–9:00 PM. While lit the slide
  // says "The tree is up and lit!"; the rest of the day it counts down
  // to the next 5:00 PM lighting.
  function nextLightsOn(now){
    var t=new Date(now.getFullYear(),now.getMonth(),now.getDate(),17,0,0);
    if(now.getTime()>=t.getTime())t=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,17,0,0);
    return t;
  }
  function updateTreeCountdown(){
    var daysEl=document.getElementById('xTreeDays');if(!daysEl)return;
    var suffixEl=document.getElementById('xTreeSuffix');
    var bigEl=document.getElementById('xTreeBig');
    var subEl=document.getElementById('xTreeSub');
    var now=new Date();
    var litStart=new Date(now.getFullYear(),now.getMonth(),now.getDate(),17,0,0);
    var litEnd=new Date(now.getFullYear(),now.getMonth(),now.getDate(),21,0,0);
    if(now>=litStart&&now<litEnd){
      daysEl.textContent='The tree is up and lit! \uD83C\uDF84';
      if(suffixEl)suffixEl.textContent='';
      if(subEl)subEl.textContent='Lights on until 9:00 PM';
    }else{
      var target=nextLightsOn(now);
      daysEl.textContent=dnCountdownText(target)||'';
      if(suffixEl)suffixEl.textContent='';
      if(subEl)subEl.textContent=target.getDate()===now.getDate()?'Lights on at 5:00 PM':'Lights on tomorrow at 5:00 PM';
    }
    if(bigEl)bigEl.classList.add('detailed');
  }
  updateTreeCountdown();
  // School days left \u2014 NSCSD calendar (nscsd.org, 2026-27).
  // Counts school days from today through Wed Dec 23, 2026, the last
  // day before Holiday Recess (Dec 24-Jan 1). Weekends and NSCSD
  // no-school dates don't count.
  var NSCSD_OFF=['2026-10-12','2026-11-03','2026-11-11','2026-11-25','2026-11-26','2026-11-27','2026-12-24','2026-12-25','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-18','2027-02-15','2027-02-16','2027-02-17','2027-02-18','2027-02-19','2027-03-09','2027-03-26','2027-04-12','2027-04-13','2027-04-14','2027-04-15','2027-04-16','2027-05-31','2027-06-18'];
  function updateSchoolDays(){
    var daysEl=document.getElementById('xSchoolDays');if(!daysEl)return;
    var suffixEl=document.getElementById('xSchoolSuffix');
    var bigEl=document.getElementById('xSchoolBig');
    var subEl=document.getElementById('xSchoolSub');
    var now=new Date();var today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    var last=new Date(2026,11,23);var resume=new Date(2027,0,4);
    if(today>last&&today<resume){
      daysEl.textContent='Winter break';
      if(suffixEl)suffixEl.textContent='';
      if(subEl)subEl.textContent='back Jan 4!';
      if(bigEl)bigEl.classList.add('detailed');
      return;
    }
    if(today>=resume){
      daysEl.textContent='School\u2019s back!';
      if(suffixEl)suffixEl.textContent='';
      if(subEl)subEl.textContent='Winter break is over';
      if(bigEl)bigEl.classList.add('detailed');
      return;
    }
    var n=0,start=new Date(today);if(now.getHours()>=14)start.setDate(start.getDate()+1);
    for(var d=new Date(start);d<=last;d.setDate(d.getDate()+1)){
      var wd=d.getDay();if(wd===0||wd===6)continue;
      var k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      if(NSCSD_OFF.indexOf(k)>=0)continue;
      n++;
    }
    daysEl.textContent=n;
    if(suffixEl)suffixEl.textContent=n===1?' day':' days';
    if(subEl)subEl.textContent='until winter break \u00B7 NSCSD';
    if(bigEl)bigEl.classList.remove('detailed');
  }
  updateSchoolDays();
  // Christmas Eve countdown \u2014 Dec 24, rolls to next year after the day
  // passes. On the day itself it says so; a week or less out it shows
  // the exact time left, like the Christmas countdown.
  function updateEveCountdown(){
    var daysEl=document.getElementById('xEveDays');
    var suffixEl=document.getElementById('xEveSuffix');
    var bigEl=document.getElementById('xEveBig');
    var subEl=document.getElementById('xEveSub');
    var now=new Date();
    var year=now.getFullYear();var eve=new Date(year,11,24);
    if(now>eve&&now.toDateString()!==eve.toDateString()){year+=1;eve=new Date(year,11,24);}
    var isEveDay=(now.toDateString()===eve.toDateString());
    // Compact Home Eve tiles tick with the Christmas ones (Dec 21 2026).
    var heMs=Math.max(0,eve.getTime()-now.getTime());
    var heSecs=Math.floor(heMs/1000);
    var heD=document.getElementById('homeEveDays');if(heD)heD.textContent=isEveDay?'0':Math.floor(heSecs/86400);
    var heH=document.getElementById('homeEveHours');if(heH)heH.textContent=isEveDay?'0':Math.floor((heSecs%86400)/3600);
    var heM=document.getElementById('homeEveMins');if(heM)heM.textContent=isEveDay?'0':String(Math.floor((heSecs%3600)/60)).padStart(2,'0');
    var heS=document.getElementById('homeEveSecs');if(heS)heS.textContent=isEveDay?'0':String(heSecs%60).padStart(2,'0');
    var heSuffix=document.getElementById('homeEveSuffix');if(heSuffix)heSuffix.textContent=isEveDay?'MERRY CHRISTMAS EVE!':'UNTIL CHRISTMAS EVE';
    if(!daysEl)return;
    if(isEveDay){
      daysEl.textContent='It\u2019s Christmas Eve! \uD83C\uDF84';
      if(suffixEl)suffixEl.textContent='';
      if(subEl)subEl.textContent='Merry Christmas Eve';
      if(bigEl)bigEl.classList.add('detailed');
      return;
    }
    var days=Math.ceil((new Date(eve.getFullYear(),11,24)-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
    var detailed=days<=7?dnCountdownText(eve):null;
    daysEl.textContent=detailed||days;
    if(suffixEl)suffixEl.textContent=detailed?'':' days';
    if(subEl)subEl.textContent=eve.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
    if(bigEl)bigEl.classList.toggle('detailed',!!detailed);
  }
  updateEveCountdown();
  // Swipeable countdown carousel \u2014 2 slides, dots below. The track is
  // a native scroll-snap scroller, so the tab pager yields to it
  // (inHorizontalScroller) and a swipe here never changes tabs.
  (function(){
    var track=document.getElementById('xCountTrack');
    var dotsEl=document.getElementById('xCountDots');
    if(!track||!dotsEl)return;
    var dots=Array.prototype.slice.call(dotsEl.querySelectorAll('.xmas-dot'));
    function setDot(i){dots.forEach(function(d,j){d.classList.toggle('on',j===i);});}
    function curIdx(){
      var w=track.clientWidth||1;
      return Math.max(0,Math.min(dots.length-1,Math.round(track.scrollLeft/w)));
    }
    track.addEventListener('scroll',function(){setDot(curIdx());},{passive:true});
    dots.forEach(function(d,i){
      d.addEventListener('click',function(){
        track.scrollTo({left:i*(track.clientWidth||0),behavior:'smooth'});
        setDot(i);
      });
    });
    setDot(0);
  })();
  // Thanksgiving countdown — the fourth Thursday of November, computed
  // in-page (2026: Thu Nov 26) and rolling to next year on its own once
  // the day passes. The Home widget follows the Christmas rule: it only
  // shows within 60 days of Thanksgiving, or on the day itself, and
  // disappears on its own the rest of the year. No Thanksgiving tab.
  // In its last 2 days it shows the exact time left (days, hours,
  // minutes), ticking live. Derek, Nov 24, 2026.
  function thanksgivingFor(yr){var n1=new Date(yr,10,1);var firstThu=1+((4-n1.getDay())+7)%7;return new Date(yr,10,firstThu+21);}
  function updateTGCountdown(){
    var now=new Date();
    var tgYear=now.getFullYear();var tgiving=thanksgivingFor(tgYear);
    if(now>new Date(tgYear,10,tgiving.getDate())&&now.toDateString()!==tgiving.toDateString()){tgYear+=1;tgiving=thanksgivingFor(tgYear);}
    var tgDays=Math.ceil((new Date(tgiving.getFullYear(),10,tgiving.getDate())-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);
    var tgIsDay=(now.toDateString()===tgiving.toDateString());
    var tgDetailed=!tgIsDay&&tgDays<=2?dnCountdownText(tgiving):null;
    var tgD=document.getElementById('homeTGDays');if(tgD)tgD.textContent=tgDetailed||tgDays;
    var tgSuffix=document.getElementById('homeTGSuffix');if(tgSuffix)tgSuffix.textContent=tgDetailed?' until Thanksgiving':' days until Thanksgiving';
    var tgBig=document.getElementById('homeTGBig');
    if(tgBig&&tgIsDay)tgBig.textContent='HAPPY THANKSGIVING!';
    if(tgBig){tgBig.classList.toggle('detailed',!!tgDetailed);tgBig.classList.toggle('tg-day',tgIsDay);}
    var tgW=document.getElementById('homeThanksgivingWidget');
    if(tgW){var tgRelevant=tgIsDay||tgDays<=60;tgW.style.display=tgRelevant?'':'none';}
    if(window.dnYcRender)window.dnYcRender();
  }
  updateTGCountdown();
  // Countdowns tick live (minutes) while the page is open.
  setInterval(updateXmasCountdown,30000);
  setInterval(updateEveCountdown,30000);
  setInterval(function(){updateTGCountdown();updateTreeCountdown();updateSchoolDays();},30000);
  if(location.hash && tabOrder.indexOf(location.hash.slice(1))>=0) show(location.hash.slice(1));
  // Live weather — Open-Meteo, no API key, Cicero NY (43.1713, -76.1250)
  var codes={0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',51:'Light drizzle',53:'Drizzle',55:'Drizzle',56:'Freezing drizzle',57:'Freezing drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Freezing rain',71:'Light snow',73:'Snow',75:'Heavy snow',77:'Snow grains',80:'Light showers',81:'Showers',82:'Heavy showers',85:'Snow showers',86:'Snow showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Thunderstorm with hail'};
  function info(c){return [wxAppleIcon(c,1),codes[c]||'—'];}
  /* Day / night icons — Open-Meteo sends is_day with the current
     conditions and with every hour. After sunset (is_day 0) a clear
     or partly-cloudy hour must show the moon, never the sun: Derek —
     "its not gonna be sunny and clear after sunset". Only codes
     0 / 1 / 2 have sun icons, so only they swap at night; every
     other condition (cloud, rain, snow, storm) reads the same day
     and night. Daily rows keep the plain day icon on purpose: a
     daily code summarises the whole day. */
  /* Apple Weather icons — Home widget ONLY. Derek (Nov 16, late)
     sent his iOS home screen: in Apple's widget every icon is a
     FLAT WHITE silhouette — a white crescent moon with a small star,
     a white cloud with the moon peeking out top-right, a single
     solid white cloud. No colour at all: no yellow moon, no shaded
     or grey cloud, no blue rain, no yellow bolt, no gradients, no
     shadows. This set copies that exactly: every fill and stroke
     below is #FFFFFF. SUPERSEDED Nov 16 (later): the Home widget
     now uses wxHomeIcon — the Weather tab's exact emoji glyphs —
     so this SVG set is unused, kept only for an easy revert.
     wxAppleIcon(code, isDay) returns the SVG
     markup; the label still comes from infoAt, so wording and the
     after-sunset moon rule are unchanged. The Weather tab keeps
     its emoji icons. */
  /* Animated weather icons (Dec 30, 2026, Derek chose the LINE style,
     moving: lightning flashes, snow/rain fall, sun glistens).
     Meteocons by Bas Milius, MIT License — Copyright (c) Bas Milius.
     Permission is hereby granted, free of charge, to any person
     obtaining a copy of this software and associated documentation
     files, to deal in the Software without restriction, subject to
     including the above copyright notice and this permission notice
     in all copies or substantial portions of the Software. The
     software is provided "as is", without warranty of any kind.
     Embedded inline (no CDN) so the installed app works offline;
     each icon renders as a data-URI <img>, which keeps its SMIL
     animation running and isolates its internal ids per instance. */
  var WX_ICONS={
    clearDay:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g><g><circle cx=\"64\" cy=\"64\" r=\"18\" stroke=\"#f8af18\" stroke-width=\"4\"/><path fill=\"#f8af18\" fill-rule=\"evenodd\" d=\"M64 16a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0V18a2 2 0 0 1 2-2M30.05 30.05a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 0 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82m67.88 0a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 0 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0M16 64a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H18a2 2 0 0 1-2-2m80 0a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H98a2 2 0 0 1-2-2M41.37 86.62a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 1 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0m45.25 0a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 1 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82M64 96a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0V98a2 2 0 0 1 2-2\" clip-rule=\"evenodd\"><animateTransform attributeName=\"transform\" begin=\"0s\" dur=\"6s\" repeatCount=\"indefinite\" type=\"rotate\" values=\"0 64.0 64.0;360 64.0 64.0\"/></path></g></g></svg>",
    clearNight:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g><g><path stroke=\"#72b9d5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"4\" d=\"M58.4 34.41c-3.48 20.81 14.12 40.03 34.82 39.70C88.98 85.69 77.76 94 64.53 94 47.64 94 34 80.49 34 63.89c0-14.53 10.46-26.68 24.4-29.48\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"rotate\" values=\"-6 63.6 64.2;6 63.6 64.2;-6 63.6 64.2\"/></g></g></svg>",
    partlyDay:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><mask id=\"q1\" width=\"128\" height=\"128\" x=\"0\" y=\"0\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><g><path fill=\"#000\" fill-rule=\"evenodd\" d=\"M128 0H0v128h128zM37.95 93h53.02c9.25 0 17.02-7.64 17.02-16.97 0-8.00-5.69-14.67-13.07-16.47.437-9.65-5.25-18.94-14.37-22.75-9.44-3.95-20.48-1.18-27.02 6.44-4.96-1.64-10.55-.942-14.95 2.05-4.42 3.00-7.14 7.99-7.39 13.24-7.12 2.92-11.85 10.31-11.10 18.24.864 9.14 8.75 16.21 17.87 16.21\" clip-rule=\"evenodd\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></mask><g mask=\"url(#q1)\"><g><circle cx=\"39\" cy=\"51\" r=\"9\" fill=\"#f8af18\"/><g><path fill=\"#f8af18\" d=\"M37.68 31.31a1.31 1.31 0 1 1 2.62 0v6.12a1.31 1.31 0 1 1-2.62 0zM51.99 36.15a1.31 1.31 0 1 1 1.85 1.85l-4.33 4.33a1.31 1.31 0 1 1-1.85-1.85zM58.68 49.68a1.31 1.31 0 1 1 0 2.62h-6.12a1.31 1.31 0 1 1 0-2.62zM53.85 63.99a1.31 1.31 0 1 1-1.85 1.85l-4.33-4.33a1.31 1.31 0 1 1 1.85-1.85zM37.68 64.56a1.31 1.31 0 1 1 2.62 0v6.12a1.31 1.31 0 1 1-2.62 0zM28.48 59.66a1.31 1.31 0 1 1 1.85 1.85l-4.33 4.33a1.31 1.31 0 1 1-1.85-1.85zM25.43 49.68a1.31 1.31 0 1 1 0 2.62h-6.12a1.31 1.31 0 1 1 0-2.62zM30.33 40.48a1.31 1.31 0 1 1-1.85 1.85l-4.33-4.33a1.31 1.31 0 1 1 1.85-1.85z\"/><animateTransform attributeName=\"transform\" begin=\"0s\" dur=\"6s\" repeatCount=\"indefinite\" type=\"rotate\" values=\"0 39.0 51.0;360 39.0 51.0\"/></g></g></g></g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c-3.76-2.26-8.49-2.43-12.39-.546q-.837.40-1.61.933c-4.14 2.81-6.32 7.91-5.47 12.85-6.96 1.31-11.95 7.88-11.28 14.95C24.73 83.47 30.86 89 37.95 89h53.02c.884 0 1.75-.092 2.59-.267a13 13 0 0 0 4.15-1.65 13.4 13.4 0 0 0 4.02-3.83 13 13 0 0 0 1.42-2.71 12.6 12.6 0 0 0 .827-4.84c-.155-5.78-4.25-10.65-9.60-12.14a12.8 12.8 0 0 0-4.00-.46c.332-1.33.513-2.67.552-4.01.23-7.88-4.46-15.46-11.93-18.58-8.74-3.65-19.18-.344-24.17 7.73m36.14 36.78c4.88 0 9.02-4.11 9.02-8.96 0-4.37-3.35-8.11-7.57-8.82a8.8 8.8 0 0 0-1.86-.115l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6q.17-.682.27-1.36c1.03-6.85-2.82-13.85-9.31-16.57-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68V52a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268q-.535.36-1.00.799c-2.19 2.02-3.28 5.10-2.77 8.06l.334 1.94v.002a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.98 4.86 8.96 9.90 8.96z\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    partlyNight:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><mask id=\"q1\" width=\"128\" height=\"128\" x=\"0\" y=\"0\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><g><path fill=\"#000\" fill-rule=\"evenodd\" d=\"M128 0H0v128h128zM37.95 93h53.02c9.25 0 17.02-7.64 17.02-16.97 0-8.00-5.69-14.67-13.07-16.47.437-9.65-5.25-18.94-14.37-22.75-9.44-3.95-20.48-1.18-27.02 6.44-4.96-1.64-10.55-.942-14.95 2.05-4.42 3.00-7.14 7.99-7.39 13.24-7.12 2.92-11.85 10.31-11.10 18.24.864 9.14 8.75 16.21 17.87 16.21\" clip-rule=\"evenodd\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></mask><g mask=\"url(#q1)\"><g><path fill=\"#72b9d5\" d=\"M35.76 34C29.15 34.71 24 40.24 24 46.95 24 54.16 29.91 60 37.21 60 43.37 60 48.52 55.84 50 50.23c-8.78.941-16.52-7.51-14.23-16.23\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"rotate\" values=\"-6 37.0 47.0;6 37.0 47.0;-6 37.0 47.0\"/></g></g></g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c-3.76-2.26-8.49-2.43-12.39-.546q-.837.40-1.61.933c-4.14 2.81-6.32 7.91-5.47 12.85-6.96 1.31-11.95 7.88-11.28 14.95C24.73 83.47 30.86 89 37.95 89h53.02c.884 0 1.75-.092 2.59-.267a13 13 0 0 0 4.15-1.65 13.4 13.4 0 0 0 4.02-3.83 13 13 0 0 0 1.42-2.71 12.6 12.6 0 0 0 .827-4.84c-.155-5.78-4.25-10.65-9.60-12.14a12.8 12.8 0 0 0-4.00-.46c.332-1.33.513-2.67.552-4.01.23-7.88-4.46-15.46-11.93-18.58-8.74-3.65-19.18-.344-24.17 7.73m36.14 36.78c4.88 0 9.02-4.11 9.02-8.96 0-4.37-3.35-8.11-7.57-8.82a8.8 8.8 0 0 0-1.86-.115l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6q.17-.682.27-1.36c1.03-6.85-2.82-13.85-9.31-16.57-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68V52a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268q-.535.36-1.00.799c-2.19 2.02-3.28 5.10-2.77 8.06l.334 1.94v.002a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.98 4.86 8.96 9.90 8.96z\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    overcast:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g clip-path=\"url(#q1)\"><g><mask id=\"q2\" width=\"128\" height=\"128\" x=\"0\" y=\"0\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><g><path fill=\"#000\" fill-rule=\"evenodd\" d=\"M128 0H0v128h128zM37.95 93h53.02c9.25 0 17.02-7.64 17.02-16.97 0-8.00-5.69-14.67-13.07-16.47.437-9.65-5.25-18.94-14.37-22.75-9.44-3.95-20.48-1.18-27.02 6.44-4.96-1.64-10.55-.942-14.95 2.05-4.42 3.00-7.14 7.99-7.39 13.24-7.12 2.92-11.85 10.31-11.10 18.24.864 9.14 8.75 16.21 17.87 16.21\" clip-rule=\"evenodd\"/></g></mask><g mask=\"url(#q2)\"><g><path fill=\"#94a3b8\" d=\"M101.19 55.56c1.17-4.51-1.43-9.14-5.69-10.84-4.31-1.73-9.54-.239-12.08 3.71-2.15-1.24-4.92-1.17-7.00.186-2.03 1.32-3.16 3.76-2.73 6.17-3.37.612-5.98 3.69-5.64 7.17.344 3.49 3.50 6.04 6.94 6.04 8.83 0 17.67-.007 26.51 0 3.42 0 6.51-2.71 6.51-6.22 0-3.63-3.27-6.36-6.80-6.21\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 -3;0 0;0 -3\"/></g></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c-3.76-2.26-8.49-2.43-12.39-.546q-.837.40-1.61.933c-4.14 2.81-6.32 7.91-5.47 12.85-6.96 1.31-11.95 7.88-11.28 14.95C24.73 83.47 30.86 89 37.95 89h53.02c.884 0 1.75-.092 2.59-.267a13 13 0 0 0 4.15-1.65 13.4 13.4 0 0 0 4.02-3.83 13 13 0 0 0 1.42-2.71 12.6 12.6 0 0 0 .827-4.84c-.155-5.78-4.25-10.65-9.60-12.14a12.8 12.8 0 0 0-4.00-.46c.332-1.33.513-2.67.552-4.01.23-7.88-4.46-15.46-11.93-18.58-8.74-3.65-19.18-.344-24.17 7.73m36.14 36.78c4.88 0 9.02-4.11 9.02-8.96 0-4.37-3.35-8.11-7.57-8.82a8.8 8.8 0 0 0-1.86-.115l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6q.17-.682.27-1.36c1.03-6.85-2.82-13.85-9.31-16.57-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68V52a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268q-.535.36-1.00.799c-2.19 2.02-3.28 5.10-2.77 8.06l.334 1.94v.002a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.98 4.86 8.96 9.90 8.96z\" clip-rule=\"evenodd\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath><clipPath id=\"q1\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    cloudy:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c-3.76-2.26-8.49-2.43-12.39-.546q-.837.40-1.61.933c-4.14 2.81-6.32 7.91-5.47 12.85-6.96 1.31-11.95 7.88-11.28 14.95C24.73 83.47 30.86 89 37.95 89h53.02c.884 0 1.75-.092 2.59-.267a13 13 0 0 0 4.15-1.65 13.4 13.4 0 0 0 4.02-3.83 13 13 0 0 0 1.42-2.71 12.6 12.6 0 0 0 .827-4.84c-.155-5.78-4.25-10.65-9.60-12.14a12.8 12.8 0 0 0-4.00-.46c.332-1.33.513-2.67.552-4.01.23-7.88-4.46-15.46-11.93-18.58-8.74-3.65-19.18-.344-24.17 7.73m36.14 36.78c4.88 0 9.02-4.11 9.02-8.96 0-4.37-3.35-8.11-7.57-8.82a8.8 8.8 0 0 0-1.86-.115l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6q.17-.682.27-1.36c1.03-6.85-2.82-13.85-9.31-16.57-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68V52a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268q-.535.36-1.00.799c-2.19 2.02-3.28 5.10-2.77 8.06l.334 1.94v.002a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.98 4.86 8.96 9.90 8.96z\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    fog:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><path stroke=\"#e2e8f0\" stroke-linecap=\"round\" stroke-miterlimit=\"10\" stroke-width=\"3\" d=\"M40 95h48\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;3 0;0 0\"/></path><path stroke=\"#e2e8f0\" stroke-linecap=\"round\" stroke-miterlimit=\"10\" stroke-width=\"3\" d=\"M40 103h48\"><animateTransform attributeName=\"transform\" begin=\"-2.8s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;3 0;0 0\"/></path></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    drizzle:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><g><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M52 87v3\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"0s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M64 87v3\"><animateTransform attributeName=\"transform\" begin=\"-0.6s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.6s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M76 87v3\"><animateTransform attributeName=\"transform\" begin=\"-0.19s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.19s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    rain:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><g><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M52 83v12\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"0s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M64 83v12\"><animateTransform attributeName=\"transform\" begin=\"-0.6s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.6s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M76 83v12\"><animateTransform attributeName=\"transform\" begin=\"-0.19s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.19s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    heavyRain:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g clip-path=\"url(#q1)\"><g><mask id=\"q2\" width=\"128\" height=\"128\" x=\"0\" y=\"0\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><g><path fill=\"#000\" fill-rule=\"evenodd\" d=\"M128 0H0v128h128zM37.95 93h53.02c9.25 0 17.02-7.64 17.02-16.97 0-8.00-5.69-14.67-13.07-16.47.437-9.65-5.25-18.94-14.37-22.75-9.44-3.95-20.48-1.18-27.02 6.44-4.96-1.64-10.55-.942-14.95 2.05-4.42 3.00-7.14 7.99-7.39 13.24-7.12 2.92-11.85 10.31-11.10 18.24.864 9.14 8.75 16.21 17.87 16.21\" clip-rule=\"evenodd\"/></g></mask><g mask=\"url(#q2)\"><g><path fill=\"#94a3b8\" d=\"M101.19 55.56c1.17-4.51-1.43-9.14-5.69-10.84-4.31-1.73-9.54-.239-12.08 3.71-2.15-1.24-4.92-1.17-7.00.186-2.03 1.32-3.16 3.76-2.73 6.17-3.37.612-5.98 3.69-5.64 7.17.344 3.49 3.50 6.04 6.94 6.04 8.83 0 17.67-.007 26.51 0 3.42 0 6.51-2.71 6.51-6.22 0-3.63-3.27-6.36-6.80-6.21\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 -3;0 0;0 -3\"/></g></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g><g><path fill=\"#64748b\" d=\"M72.24 39.04a19.4 19.4 0 0 1 3.84.517 19.05 19.05 0 0 1 8.39 4.43 19.6 19.6 0 0 1 3.52 4.24 20 20 0 0 1 2.21 5.03 20 20 0 0 1 .39 1.65q.24 1.25.312 2.54a18.9 18.9 0 0 1-.533 5.61 13 13 0 0 1 2.35.114c5.59.79 10.19 5.21 11.09 10.80q.026.16.049.33a12.5 12.5 0 0 1 .109 2.02c-.168 6.38-5.16 11.71-11.38 12.52q-.805.10-1.63.106a2 2 0 0 1 0-4 9 9 0 0 0 .455-.012c2.26-.119 4.34-1.11 5.88-2.65a9.4 9.4 0 0 0 1.11-1.33 9 9 0 0 0 1.01-1.92 8.7 8.7 0 0 0 .545-2.58 8.5 8.5 0 0 0-.038-1.37 8.6 8.6 0 0 0-.54-2.19c-1.19-3.06-4.07-5.37-7.44-5.76a9 9 0 0 0-1.40-.05l-2.67.117a2 2 0 0 1-2.02-2.48l.648-2.6a14 14 0 0 0 .218-1.02 15 15 0 0 0 .222-2.39 15 15 0 0 0-.339-3.37 15.6 15.6 0 0 0-1.05-3.2q-.278-.615-.607-1.20c-1.64-2.94-4.23-5.37-7.48-6.73a15.3 15.3 0 0 0-6.05-1.17 16 16 0 0 0-2.70.262 16 16 0 0 0-5.07 1.85 15.7 15.7 0 0 0-2.23 1.55 15.3 15.3 0 0 0-2.15 2.20q-.54.67-1.00 1.42l-1.03 1.67a2 2 0 0 1-2.73.663l-1.69-1.01a8.9 8.9 0 0 0-3.62-1.21c-2.11-.233-4.29.264-6.08 1.47a8.6 8.6 0 0 0-1.00.798 9.01 9.01 0 0 0-2.04 2.80q-.135.28-.248.58a8.84 8.84 0 0 0-.483 4.67l.334 1.94a2 2 0 0 1-1.6 2.30l-1.93.365a9.6 9.6 0 0 0-1.35.36 9.8 9.8 0 0 0-1.66.76 10.1 10.1 0 0 0-2.45 1.98 10.3 10.3 0 0 0-1.08 1.43 10 10 0 0 0-.818 1.60 9.7 9.7 0 0 0-.703 3.55 9.4 9.4 0 0 0 .175 1.85 9.6 9.6 0 0 0 .706 2.17 9.9 9.9 0 0 0 1.75 2.61q.154.16.315.32a10.3 10.3 0 0 0 3.38 2.22q.636.25 1.30.419a9.6 9.6 0 0 0 2.30.279 2 2 0 0 1 0 4 13.6 13.6 0 0 1-2.60-.251c-3.6-.7-6.77-2.81-8.84-5.75q-.183-.26-.354-.527a13.8 13.8 0 0 1-1.49-3.17 13.47 13.47 0 0 1-.257-7.39c1.07-4.34 4.23-8.02 8.44-9.70a13.5 13.5 0 0 1 2.51-.73 12.7 12.7 0 0 1 .059-4.6 13 13 0 0 1 .634-2.19 12.95 12.95 0 0 1 4.78-6.05c4.15-2.82 9.71-2.97 14.01-.388a19 19 0 0 1 3.65-4.30q.161-.143.32-.28a19.4 19.4 0 0 1 2.80-1.95 20 20 0 0 1 2.68-1.28 21 21 0 0 1 1.61-.55q.409-.122.82-.225a20 20 0 0 1 4.64-.597q.428-.004.85.01\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g><g><g><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M52 83v12\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"0s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M64 83v12\"><animateTransform attributeName=\"transform\" begin=\"-0.6s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.6s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M76 83v12\"><animateTransform attributeName=\"transform\" begin=\"-0.19s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.19s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath><clipPath id=\"q1\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    snow:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><g><path fill=\"#86c3db\" d=\"m52.57 90.36-1.20-.689a2.9 2.9 0 0 0-.002-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 48.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m67.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 63.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.30s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.30s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m82.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 78.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    heavySnow:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g clip-path=\"url(#q1)\"><g><mask id=\"q2\" width=\"128\" height=\"128\" x=\"0\" y=\"0\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><g><path fill=\"#000\" fill-rule=\"evenodd\" d=\"M128 0H0v128h128zM37.95 93h53.02c9.25 0 17.02-7.64 17.02-16.97 0-8.00-5.69-14.67-13.07-16.47.437-9.65-5.25-18.94-14.37-22.75-9.44-3.95-20.48-1.18-27.02 6.44-4.96-1.64-10.55-.942-14.95 2.05-4.42 3.00-7.14 7.99-7.39 13.24-7.12 2.92-11.85 10.31-11.10 18.24.864 9.14 8.75 16.21 17.87 16.21\" clip-rule=\"evenodd\"/></g></mask><g mask=\"url(#q2)\"><g><path fill=\"#94a3b8\" d=\"M101.19 55.56c1.17-4.51-1.43-9.14-5.69-10.84-4.31-1.73-9.54-.239-12.08 3.71-2.15-1.24-4.92-1.17-7.00.186-2.03 1.32-3.16 3.76-2.73 6.17-3.37.612-5.98 3.69-5.64 7.17.344 3.49 3.50 6.04 6.94 6.04 8.83 0 17.67-.007 26.51 0 3.42 0 6.51-2.71 6.51-6.22 0-3.63-3.27-6.36-6.80-6.21\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 -3;0 0;0 -3\"/></g></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g><g><path fill=\"#64748b\" d=\"M72.24 39.04a19.4 19.4 0 0 1 3.84.517 19.05 19.05 0 0 1 8.39 4.43 19.6 19.6 0 0 1 3.52 4.24 20 20 0 0 1 2.21 5.03 20 20 0 0 1 .39 1.65q.24 1.25.312 2.54a18.9 18.9 0 0 1-.533 5.61 13 13 0 0 1 2.35.114c5.59.79 10.19 5.21 11.09 10.80q.026.16.049.33a12.5 12.5 0 0 1 .109 2.02c-.168 6.38-5.16 11.71-11.38 12.52q-.805.10-1.63.106a2 2 0 0 1 0-4 9 9 0 0 0 .455-.012c2.26-.119 4.34-1.11 5.88-2.65a9.4 9.4 0 0 0 1.11-1.33 9 9 0 0 0 1.01-1.92 8.7 8.7 0 0 0 .545-2.58 8.5 8.5 0 0 0-.038-1.37 8.6 8.6 0 0 0-.54-2.19c-1.19-3.06-4.07-5.37-7.44-5.76a9 9 0 0 0-1.40-.05l-2.67.117a2 2 0 0 1-2.02-2.48l.648-2.6a14 14 0 0 0 .218-1.02 15 15 0 0 0 .222-2.39 15 15 0 0 0-.339-3.37 15.6 15.6 0 0 0-1.05-3.2q-.278-.615-.607-1.20c-1.64-2.94-4.23-5.37-7.48-6.73a15.3 15.3 0 0 0-6.05-1.17 16 16 0 0 0-2.70.262 16 16 0 0 0-5.07 1.85 15.7 15.7 0 0 0-2.23 1.55 15.3 15.3 0 0 0-2.15 2.20q-.54.67-1.00 1.42l-1.03 1.67a2 2 0 0 1-2.73.663l-1.69-1.01a8.9 8.9 0 0 0-3.62-1.21c-2.11-.233-4.29.264-6.08 1.47a8.6 8.6 0 0 0-1.00.798 9.01 9.01 0 0 0-2.04 2.80q-.135.28-.248.58a8.84 8.84 0 0 0-.483 4.67l.334 1.94a2 2 0 0 1-1.6 2.30l-1.93.365a9.6 9.6 0 0 0-1.35.36 9.8 9.8 0 0 0-1.66.76 10.1 10.1 0 0 0-2.45 1.98 10.3 10.3 0 0 0-1.08 1.43 10 10 0 0 0-.818 1.60 9.7 9.7 0 0 0-.703 3.55 9.4 9.4 0 0 0 .175 1.85 9.6 9.6 0 0 0 .706 2.17 9.9 9.9 0 0 0 1.75 2.61q.154.16.315.32a10.3 10.3 0 0 0 3.38 2.22q.636.25 1.30.419a9.6 9.6 0 0 0 2.30.279 2 2 0 0 1 0 4 13.6 13.6 0 0 1-2.60-.251c-3.6-.7-6.77-2.81-8.84-5.75q-.183-.26-.354-.527a13.8 13.8 0 0 1-1.49-3.17 13.47 13.47 0 0 1-.257-7.39c1.07-4.34 4.23-8.02 8.44-9.70a13.5 13.5 0 0 1 2.51-.73 12.7 12.7 0 0 1 .059-4.6 13 13 0 0 1 .634-2.19 12.95 12.95 0 0 1 4.78-6.05c4.15-2.82 9.71-2.97 14.01-.388a19 19 0 0 1 3.65-4.30q.161-.143.32-.28a19.4 19.4 0 0 1 2.80-1.95 20 20 0 0 1 2.68-1.28 21 21 0 0 1 1.61-.55q.409-.122.82-.225a20 20 0 0 1 4.64-.597q.428-.004.85.01\"/><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g></g><g><g><path fill=\"#86c3db\" d=\"m52.57 90.36-1.20-.689a2.9 2.9 0 0 0-.002-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 48.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m67.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 63.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.30s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.30s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m82.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 78.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath><clipPath id=\"q1\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    storm:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.663l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59s4.32-13.64 11.28-14.95c-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><path fill=\"#f6a823\" d=\"m60 68-8 22.91h8L56 110l20-26.72H64L72 68z\"><animate attributeName=\"opacity\" begin=\"0s\" dur=\"2s\" keyTimes=\"0;0.25;0.33;0.42;0.5;0.57;0.63;0.67;1\" repeatCount=\"indefinite\" values=\"1;1;0;1;0;1;0;1;1\"/></path></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    hail:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><g><path fill=\"#86c3db\" d=\"M52 86a3 3 0 1 0 0 5.99A3 3 0 0 0 52 86\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"0s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"M64 86a3 3 0 1 0 0 5.99A3 3 0 0 0 64 86\"><animateTransform attributeName=\"transform\" begin=\"-0.7s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.7s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"M76 86a3 3 0 1 0 0 5.99A3 3 0 0 0 76 86\"><animateTransform attributeName=\"transform\" begin=\"-0.4s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.4s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    sleet:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><g><g><path fill=\"#e6effc\" fill-rule=\"evenodd\" d=\"M54.83 48.21c4.99-8.07 15.42-11.38 24.17-7.73 8.73 3.65 13.67 13.4 11.38 22.60C97.68 62.76 104 68.70 104 76.02 104 83.11 98.04 89 90.97 89a2 2 0 0 1 0-4.00c4.88 0 9.02-4.11 9.02-8.96 0-5.00-4.37-9.16-9.43-8.94l-2.67.116a2 2 0 0 1-2.02-2.48l.649-2.6c1.81-7.26-2.11-15.04-9.04-17.94-6.94-2.90-15.27-.248-19.22 6.14l-1.03 1.68a2 2 0 0 1-2.73.66l-1.69-1.01c-2.96-1.78-6.84-1.67-9.70.268-2.85 1.93-4.36 5.48-3.78 8.86l.335 1.94a2 2 0 0 1-1.6 2.30l-1.93.365c-4.95.93-8.52 5.65-8.04 10.64.471 4.99 4.86 8.96 9.90 8.96a2 2 0 0 1 0 4.00c-7.08.001-13.22-5.52-13.89-12.59-.668-7.06 4.32-13.64 11.28-14.95-.85-4.94 1.33-10.04 5.47-12.85 4.15-2.82 9.71-2.97 14.01-.387\" clip-rule=\"evenodd\"/></g><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 -3;0 0\"/></g></g><g><g><path fill=\"#86c3db\" d=\"m52.57 90.36-1.20-.689a2.9 2.9 0 0 0-.002-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 48.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m67.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 63.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.30s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.30s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path fill=\"#86c3db\" d=\"m82.57 90.36-1.20-.689a2.9 2.9 0 0 0-.003-1.35l1.20-.69a.83.83 0 0 0 .309-1.14.85.85 0 0 0-1.15-.306l-1.20.69a2.9 2.9 0 0 0-1.18-.677v-1.38A.85.85 0 0 0 78.5 84a.843.84 0 0 0-.844.82v1.38a2.96 2.96 0 0 0-1.18.674l-1.20-.689a.848.84 0 0 0-1.25.616.83.83 0 0 0 .415.83l1.20.689c-.106.44-.105.90.003 1.35l-1.20.69a.83.83 0 0 0-.415.83.83.83 0 0 0 .62.7.85.85 0 0 0 .64-.084l1.20-.69c.334.31.74.55 1.18.675v1.38a.85.85 0 0 0 .844.82.84.843 0 0 0 .844-.82v-1.38c.441-.129.84-.36 1.18-.673l1.20.69a.847.84 0 0 0 1.25-.616.83.83 0 0 0-.415-.832m-4.71-.28a1.24 1.24 0 0 1-.622-1.25 1.25 1.25 0 0 1 .93-1.04 1.27 1.27 0 0 1 1.32.445 1.25 1.25 0 0 1 .093 1.39 1.28 1.28 0 0 1-1.73.46\"><animateTransform attributeName=\"transform\" begin=\"-0.8s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.8s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g><g><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M52 88v3\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"0s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M64 88v3\"><animateTransform attributeName=\"transform\" begin=\"-0.6s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.6s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path><path stroke=\"#0a5ad4\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M76 88v3\"><animateTransform attributeName=\"transform\" begin=\"-0.19s\" calcMode=\"spline\" dur=\"1s\" keySplines=\".42 0 1 1\" repeatCount=\"indefinite\" type=\"translate\" values=\"0 0;0 20\"/><animate attributeName=\"opacity\" begin=\"-0.19s\" dur=\"1s\" keyTimes=\"0;0.15;0.85;1\" repeatCount=\"indefinite\" values=\"0;1;1;0\"/></path></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    sunrise:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><path stroke=\"#202939\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M37 92h16.74a6 6 0 0 0 3.95-1.48l4.32-3.78a3 3 0 0 1 3.95 0l4.32 3.78A6 6 0 0 0 74.25 92H91\"/></g><g><mask id=\"q1\" width=\"128\" height=\"77\" x=\"0\" y=\"9\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><path fill=\"#000\" d=\"M0 9h128v77H75.05a3 3 0 0 1-1.87-.657l-5.43-4.34a6 6 0 0 0-7.49 0l-5.43 4.34a3 3 0 0 1-1.87.657H0z\"/></mask><g mask=\"url(#q1)\"><g><circle cx=\"64\" cy=\"82\" r=\"18\" stroke=\"#f8af18\" stroke-width=\"4\"/><path fill=\"#f8af18\" fill-rule=\"evenodd\" d=\"M64 34a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0V36a2 2 0 0 1 2-2M30.05 48.05a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 0 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82m67.88 0a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 0 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0M16 82a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H18a2 2 0 0 1-2-2m80 0a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H98a2 2 0 0 1-2-2m-54.62 22.62a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 0 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0m45.25 0a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 1 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82M64 114a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0v-12a2 2 0 0 1 2-2\" clip-rule=\"evenodd\"><animateTransform attributeName=\"transform\" begin=\"0s\" dur=\"6s\" repeatCount=\"indefinite\" type=\"rotate\" values=\"0 64.0 82.0;360 64.0 82.0\"/></path></g></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    sunset:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><path stroke=\"#202939\" stroke-linecap=\"round\" stroke-width=\"4\" d=\"M37 91.98h16.74a6 6 0 0 1 3.95 1.48l4.32 3.78a3 3 0 0 0 3.95 0l4.32-3.78a6 6 0 0 1 3.95-1.48H91\"/></g><g><mask id=\"q1\" width=\"128\" height=\"83\" x=\"0\" y=\"9\" maskUnits=\"userSpaceOnUse\" style=\"mask-type:alpha\"><path fill=\"#000\" d=\"M0 9h128v77H73.22a6 6 0 0 0-3.90 1.44L64 92l-5.31-4.55A6 6 0 0 0 54.78 86H0z\"/></mask><g mask=\"url(#q1)\"><g><circle cx=\"64\" cy=\"82\" r=\"18\" stroke=\"#f8af18\" stroke-width=\"4\"/><path fill=\"#f8af18\" fill-rule=\"evenodd\" d=\"M64 34a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0V36a2 2 0 0 1 2-2M30.05 48.05a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 0 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82m67.88 0a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 0 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0M16 82a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H18a2 2 0 0 1-2-2m80 0a2 2 0 0 1 2-2h12a2 2 0 1 1 0 4H98a2 2 0 0 1-2-2m-54.62 22.62a2 2 0 0 1 0 2.82l-8.48 8.48a2 2 0 0 1-2.82-2.82l8.48-8.48a2 2 0 0 1 2.82 0m45.25 0a2 2 0 0 1 2.82 0l8.48 8.48a2 2 0 1 1-2.82 2.82l-8.48-8.48a2 2 0 0 1 0-2.82M64 114a2 2 0 0 1 2 2v12a2 2 0 1 1-4 0v-12a2 2 0 0 1 2-2\" clip-rule=\"evenodd\"><animateTransform attributeName=\"transform\" begin=\"0s\" dur=\"6s\" repeatCount=\"indefinite\" type=\"rotate\" values=\"0 64.0 82.0;360 64.0 82.0\"/></path></g></g></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    moon:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g clip-path=\"url(#q0)\"><g><circle cx=\"64\" cy=\"64\" r=\"30.5\" stroke=\"#72b9d5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"3\"><animateTransform attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"rotate\" values=\"-6 64.0 64.0;6 64.0 64.0;-6 64.0 64.0\"/></circle></g></g><defs><clipPath id=\"q0\"><rect width=\"128\" height=\"128\" fill=\"#fff\"/></clipPath></defs></svg>",
    drop:"<svg xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\" viewBox=\"0 0 128 128\"><g><g transform=\"translate(64.5 64.8)\"><g transform=\"translate(-64.5 -64.8)\"><path stroke=\"#1d4ed8\" stroke-miterlimit=\"10\" stroke-width=\"4\" d=\"M64.50 37.63c5.19 7.86 9.41 14.30 12.43 20.02C80.25 63.96 82 69.17 82 74.17 82 84.05 74.13 92 64.5 92 54.86 92 47 84.02 47 74.17c0-4.99 1.74-10.19 5.06-16.50 3.01-5.71 7.24-12.16 12.43-20.04Z\"/></g><animateTransform additive=\"sum\" attributeName=\"transform\" begin=\"0s\" calcMode=\"spline\" dur=\"3s\" keySplines=\".42 0 .58 1; .42 0 .58 1\" repeatCount=\"indefinite\" type=\"scale\" values=\"1 1;1.1 1.1;1 1\"/></g></g></svg>"
  };
  var wxIconCache={};
  function wxIconImg(name,cls){
    if(!wxIconCache[name])wxIconCache[name]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(WX_ICONS[name]||WX_ICONS.cloudy);
    return '<img class="'+(cls||'wx-ic-svg')+'" src="'+wxIconCache[name]+'" alt="" aria-hidden="true" draggable="false">';
  }
  function wxDropImg(){return wxIconImg('drop','wx-drop');}
  function wxAppleIcon(c,isDay){
    var night=(isDay===0||isDay===false),name='cloudy';
    if(c===0||c===1)name=night?'clearNight':'clearDay';
    else if(c===2)name=night?'partlyNight':'partlyDay';
    else if(c===3)name='overcast';
    else if(c===45||c===48)name='fog';
    else if(c>=51&&c<=55)name='drizzle';
    else if(c===56||c===57||c===66||c===67)name='sleet';
    else if(c===61||c===63||c===80||c===81)name='rain';
    else if(c===65||c===82)name='heavyRain';
    else if(c===71||c===73||c===85)name='snow';
    else if(c===75||c===77||c===86)name='heavySnow';
    else if(c===95)name='storm';
    else if(c===96||c===99)name='hail';
    return wxIconImg(name);
  }
  function infoApple(c,isDay){var base=infoAt(c,isDay);return [wxAppleIcon(c,isDay?1:0),base[1]];}

  /* 10-day icon (Derek, Dec 23, 2026): the MAIN daytime condition
     (7 AM-7 PM hourly), not the daily code — Open-Meteo's daily code
     is the day's most severe hour, so a rainy Thursday turning to
     heavy snow at 10 PM listed as heavy snow all day. When the night
     (7 PM-5 AM) brings a major precipitation-type change (rain->snow,
     snow->rain, thunder/ice arriving), show a split day/night symbol
     like rain/snow so the change is visible at a glance. */
  function wxPrecipType(c){
    if(c===95||c===96||c===99)return 'thunder';
    if(c===56||c===57||c===66||c===67)return 'ice';
    if(c===71||c===73||c===75||c===77||c===85||c===86)return 'snow';
    if((c>=51&&c<=55)||(c>=61&&c<=65)||(c>=80&&c<=82))return 'rain';
    return null;
  }
  function wxMainCode(hours){
    if(!hours.length)return null;
    var byType={},byCode={};
    hours.forEach(function(c){byCode[c]=(byCode[c]||0)+1;var t=wxPrecipType(c);if(t)byType[t]=(byType[t]||0)+1;});
    var bestType=null,bestN=0;
    ['thunder','ice','snow','rain'].forEach(function(t){if((byType[t]||0)>bestN){bestN=byType[t];bestType=t;}});
    var pool=bestType&&bestN>=2?hours.filter(function(c){return wxPrecipType(c)===bestType;}):hours;
    var counts={},best=null,bn=0;
    pool.forEach(function(c){counts[c]=(counts[c]||0)+1;if(counts[c]>bn||(counts[c]===bn&&c>best)){bn=counts[c];best=c;}});
    return best;
  }

  function wxDayIcon(d,idx){
    var fallback=info(d.daily.weather_code[idx]);
    if(!d.hourly||!d.hourly.time||!d.hourly.weather_code)return{icon:fallback[0],label:fallback[1]};
    var dateStr=d.daily.time[idx];
    var next=new Date(dateStr+'T12:00:00');next.setDate(next.getDate()+1);
    var nextStr=next.getFullYear()+'-'+String(next.getMonth()+1).padStart(2,'0')+'-'+String(next.getDate()).padStart(2,'0');
    var dayH=[],nightH=[],nightPrecip=0;
    for(var h=0;h<d.hourly.time.length;h++){
      var t=d.hourly.time[h],ds=t.slice(0,10),hr=parseInt(t.slice(11,13),10),c=d.hourly.weather_code[h];
      if(ds===dateStr&&hr>=7&&hr<19)dayH.push(c);
      else if((ds===dateStr&&hr>=19)||(ds===nextStr&&hr<5)){nightH.push(c);if(d.hourly.precipitation&&d.hourly.precipitation[h]!=null)nightPrecip+=d.hourly.precipitation[h];}
    }
    var dayCode=wxMainCode(dayH);
    if(dayCode==null)return{icon:fallback[0],label:fallback[1]};
    var di=info(dayCode),dayType=wxPrecipType(dayCode);
    var nightCode=wxMainCode(nightH),nightType=nightCode==null?null:wxPrecipType(nightCode);
    var nightTypeHrs=nightType?nightH.filter(function(c){return wxPrecipType(c)===nightType;}).length:0;
    if(nightType&&nightType!==dayType&&(nightTypeHrs>=2||nightPrecip>=1)){
      var ni=info(nightCode);
      return{icon:'<span class="wx-split-ic" aria-hidden="true"><span>'+di[0]+'</span><span class="wx-split-sep">/</span><span>'+ni[0]+'</span></span>',
             label:di[1]+', then '+ni[1].toLowerCase()+' at night'};
    }
    return{icon:di[0],label:di[1]};
  }
  function infoAt(c,isDay){if(!isDay&&(c===0||c===1||c===2))return [wxAppleIcon(c,0),codes[c]||'—'];return info(c);}
  /* Home widget icon — the Weather tab's exact glyph (infoAt) for
     every code, EXCEPT night partly cloudy (code 2 after sunset):
     there the moon goes BEHIND the cloud (layered .wx-behind spans,
     styled in the Nov 16 later CSS block) instead of sitting next
     to it. Day partly cloudy keeps its single glyph — its sun is
     already behind the cloud. Home widget only; the Weather tab
     keeps infoAt exactly as-is. */
  function wxHomeIcon(c,isDay){return infoAt(c,isDay)[0];}
  /* is_day for hourly index idx; if the feed ever omits it, fall
     back to comparing the hour against that date's live sunrise /
     sunset from the same forecast — still never a guessed icon. */
  function isDayAt(d,idx){
    if(d&&d.hourly&&d.hourly.is_day&&d.hourly.is_day[idx]!=null)return d.hourly.is_day[idx];
    if(d&&d.hourly&&d.hourly.time&&d.daily&&d.daily.time&&d.daily.sunrise&&d.daily.sunset){
      var di=d.daily.time.indexOf(String(d.hourly.time[idx]).slice(0,10));
      if(di>-1){var ht2=String(d.hourly.time[idx]).slice(0,16);return (ht2>=String(d.daily.sunrise[di]).slice(0,16)&&ht2<String(d.daily.sunset[di]).slice(0,16))?1:0;}
    }
    return 1;
  }
  // Weather-tab background — LIVE animated scene driven by the live
  // Open-Meteo condition: falling snow, rain, drifting clouds, sun /
  // moon glow and stars, storm flashes — canvas + CSS in-page, no
  // video and no still photo. Sky tint shifts with the time of day.
  function wxModeFor(code){
    if(code===0||code===1)return 'clear';
    if(code===2)return 'partly';
    if(code===3)return 'cloudy';
    if(code===45||code===48)return 'fog';
    if(code>=51&&code<=57)return 'drizzle';
    if(code===71||code===73||code===75||code===77||code===85||code===86)return 'snow';
    if(code===95||code===96||code===99)return 'storm';
    if((code>=61&&code<=67)||(code>=80&&code<=82))return 'rain';
    return 'cloudy';
  }
  /* Sun up or down for the CURRENT conditions (Nov 16 evening,
     Derek: clear after dark "should just be darker"). The feed's own
     sunrise/sunset for today decide whenever they are present —
     that is the actual sun, not a flag that can disagree with it —
     and is_day is the fallback, normalised to 1 / 0 either way. */
  function wxIsDayNow(cur,daily){
    if(cur&&cur.time&&daily&&daily.sunrise&&daily.sunrise[0]&&daily.sunset&&daily.sunset[0]){
      var t=String(cur.time).slice(0,16);
      return (t>=String(daily.sunrise[0]).slice(0,16)&&t<String(daily.sunset[0]).slice(0,16))?1:0;
    }
    if(cur&&cur.is_day!=null)return cur.is_day?1:0;
    return 1;
  }
  /* Home widget theme: condition x day/night — every condition has
     both versions, so the widget darkens after sunset no matter
     what the sky is doing. */
  function wxThemeClass(code,isDay){
    var dn=(isDay===0||isDay===false)?'night':'day';
    if(code===0||code===1) return 'wxth-clear-'+dn;
    if(code===2) return 'wxth-partly-'+dn;
    if(code===3) return 'wxth-cloudy-'+dn;
    if(code===45||code===48) return 'wxth-fog-'+dn;
    if(code===71||code===73||code===75||code===77||code===85||code===86) return 'wxth-snow-'+dn;
    if(code===95||code===96||code===99) return 'wxth-storm-'+dn;
    if((code>=51&&code<=67)||(code>=80&&code<=82)) return 'wxth-rain-'+dn;
    return 'wxth-cloudy-'+dn;
  }
  var wxLive={mode:'cloudy',day:1,wind:0,gust:0,parts:[],clouds:[],flash:0,nextFlash:3000,started:false,reduced:false,introStart:0,introDone:false,introParts:[]};
  try{wxLive.reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){}
  function wxLiveCanvas(){var c=document.getElementById('wxLiveSkyCanvas');if(c&&c.parentNode&&c.parentNode.id==='wxLiveSky'){var sec=document.getElementById('view-weather');if(sec)sec.appendChild(c);}return c;}
  function wxLiveSize(){var c=wxLiveCanvas();if(!c)return null;var sec=document.getElementById('view-weather');var d=Math.min(2,window.devicePixelRatio||1);var w=sec?sec.clientWidth:window.innerWidth,h=620;c.style.width=w+'px';c.style.height=h+'px';c.width=Math.round(w*d);c.height=Math.round(h*d);return c;}
  function wxLiveBuild(){
    wxLive.parts=[];var secEl=document.getElementById('view-weather');var W=(secEl&&secEl.clientWidth)||window.innerWidth||360,H=620;
    var n=0,kind='';
    if(wxLive.mode==='snow'){n=150;kind='snow';} /* live snow restored Dec 28, 2026 (Derek) */
    else if(wxLive.mode==='rain'){n=220;kind='rain';}
    else if(wxLive.mode==='storm'){n=170;kind='rain';}
    else if(wxLive.mode==='drizzle'){n=110;kind='rain';}
    else if(wxLive.mode==='clear'&&!wxLive.day){n=80;kind='star';}
    for(var i=0;i<n;i++){
      if(kind==='snow')wxLive.parts.push({x:Math.random()*W,y:Math.random()*H,r:.8+Math.random()*2.2,v:.35+Math.random()*.85,ph:Math.random()*6.28,sw:.3+Math.random()*.9});
      else if(kind==='rain')wxLive.parts.push({x:Math.random()*(W+80)-40,y:Math.random()*H,l:9+Math.random()*9,v:8.5+Math.random()*5.5});
      else if(kind==='star')wxLive.parts.push({x:Math.random()*W,y:Math.random()*H*.75,r:.5+Math.random()*1.1,ph:Math.random()*6.28});
    }
    wxLive.clouds=[];
    var cn=(wxLive.mode==='cloudy'||wxLive.mode==='fog')?9:(wxLive.mode==='partly'?6:(wxLive.mode==='rain'||wxLive.mode==='storm'||wxLive.mode==='snow'||wxLive.mode==='drizzle')?5:0);
    for(var ci=0;ci<cn;ci++)wxLive.clouds.push({x:Math.random()*W,y:Math.random()*H*.55,r:46+Math.random()*74,v:.12+Math.random()*.3,a:.20+Math.random()*.22});
    wxLive.windParts=[];
    if(wxLive.wind>=12||wxLive.gust>=22){var wn=Math.min(46,Math.round(wxLive.wind+wxLive.gust*.5));for(var wi=0;wi<wn;wi++)wxLive.windParts.push({x:Math.random()*W,y:Math.random()*H,l:34+Math.random()*70,v:3+Math.random()*5+wxLive.wind*.12});}
    wxLive.kind=kind;
  }
  function wxLiveDraw(ts){
    var c=wxLiveCanvas();if(!c)return;
    var ctx=c.getContext('2d');if(!ctx)return;
    var d=Math.min(2,window.devicePixelRatio||1),W=c.width/d,H=c.height/d;
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);
    var tsec=ts/1000,i,p;
    /* Snow intro (Derek, Dec 14): decorative snow for ~3s when
       Weather first appears, fading into the live-condition
       animation. Hero temp/condition/icon always show the true
       live condition; this is particles only. Skipped entirely
       when it is actually snowing (live snow just continues). */
    var introA=0,liveA=1;
    if(wxLive.introStart&&!wxLive.introDone){
      if(wxLive.mode==='snow'){wxLive.introDone=true;}
      else{
        var ie=(ts-wxLive.introStart)/1000;
        if(ie>=3){wxLive.introDone=true;}
        else if(ie>2){introA=3-ie;liveA=ie-2;}
        else{introA=1;liveA=0;}
      }
    }
    ctx.globalAlpha=liveA;
    if(wxLive.kind==='snow'){
      ctx.fillStyle='rgba(255,255,255,.92)';
      for(i=0;i<wxLive.parts.length;i++){p=wxLive.parts[i];p.y+=p.v;p.x+=Math.sin(tsec*1.2+p.ph)*p.sw*.4;if(p.y>H+6){p.y=-6;p.x=Math.random()*W;}ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();}
    }else if(wxLive.kind==='rain'){
      ctx.strokeStyle=wxLive.mode==='storm'?'rgba(205,228,255,.9)':'rgba(195,222,250,.85)';ctx.lineWidth=Math.max(1.6,1.8*d);ctx.beginPath();
      var sl=wxLive.mode==='drizzle'?.35:1;
      for(i=0;i<wxLive.parts.length;i++){p=wxLive.parts[i];p.y+=p.v;p.x-=2;if(p.y>H+20){p.y=-20;p.x=Math.random()*(W+80);}ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.l*.22,p.y+p.l*sl+4);}
      ctx.stroke();
      if(wxLive.mode==='storm'){
        if(ts>wxLive.nextFlash){wxLive.flash=.28;wxLive.nextFlash=ts+2600+Math.random()*4200;}
        if(wxLive.flash>.01){ctx.fillStyle='rgba(235,240,255,'+wxLive.flash+')';ctx.fillRect(0,0,W,H);wxLive.flash*=.86;}
      }
    }else if(wxLive.kind==='star'){
      for(i=0;i<wxLive.parts.length;i++){p=wxLive.parts[i];var a=.35+.65*Math.abs(Math.sin(tsec*.8+p.ph));ctx.fillStyle='rgba(255,255,255,'+a.toFixed(2)+')';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();}
    }
    /* Moving sun, drifting clouds, fog, wind (Derek, Dec 28) */
    if(wxLive.day&&(wxLive.mode==='clear'||wxLive.mode==='partly')){
      var sx=W*.80,sy=H*.10,sr=Math.min(W,H)*.085*(1+.04*Math.sin(tsec*1.4));
      var grd=ctx.createRadialGradient(sx,sy,0,sx,sy,sr*3.4);grd.addColorStop(0,'rgba(255,226,130,.85)');grd.addColorStop(.35,'rgba(255,205,80,.34)');grd.addColorStop(1,'rgba(255,205,80,0)');ctx.fillStyle=grd;ctx.beginPath();ctx.arc(sx,sy,sr*3.4,0,6.283);ctx.fill();
      ctx.strokeStyle='rgba(255,220,120,.55)';ctx.lineWidth=Math.max(2,2.4*d);ctx.lineCap='round';ctx.beginPath();
      for(var ri=0;ri<12;ri++){var ra=tsec*.12+ri*Math.PI/6;ctx.moveTo(sx+Math.cos(ra)*sr*1.25,sy+Math.sin(ra)*sr*1.25);ctx.lineTo(sx+Math.cos(ra)*sr*1.75,sy+Math.sin(ra)*sr*1.75);}ctx.stroke();
      ctx.fillStyle='rgba(255,236,160,.95)';ctx.beginPath();ctx.arc(sx,sy,sr,0,6.283);ctx.fill();
    }
    if(wxLive.clouds&&wxLive.clouds.length){
      for(i=0;i<wxLive.clouds.length;i++){p=wxLive.clouds[i];p.x+=p.v*d*(1+wxLive.wind*.06);if(p.x-p.r*2>W){p.x=-p.r*2;p.y=Math.random()*H*.55;}
        var ca=wxLive.mode==='fog'?p.a*.55:p.a;ctx.fillStyle=(wxLive.day?'rgba(255,255,255,':'rgba(190,205,230,')+ca.toFixed(2)+')';
        ctx.beginPath();ctx.ellipse(p.x,p.y,p.r*1.7,p.r*.52,0,0,6.283);ctx.ellipse(p.x-p.r*.8,p.y+p.r*.14,p.r,p.r*.42,0,0,6.283);ctx.ellipse(p.x+p.r*.85,p.y+p.r*.12,p.r*1.05,p.r*.44,0,0,6.283);ctx.fill();}
    }
    if(wxLive.mode==='fog'){
      for(var fi=0;fi<5;fi++){var fy=H*(.18+fi*.16)+Math.sin(tsec*.35+fi)*8*d;var fg=ctx.createLinearGradient(0,fy-26*d,0,fy+26*d);fg.addColorStop(0,'rgba(220,228,238,0)');fg.addColorStop(.5,'rgba(220,228,238,.20)');fg.addColorStop(1,'rgba(220,228,238,0)');ctx.fillStyle=fg;ctx.fillRect(0,fy-26*d,W,52*d);}
    }
    if(wxLive.windParts&&wxLive.windParts.length){
      ctx.strokeStyle='rgba(230,242,255,.65)';ctx.lineWidth=Math.max(1,1.4*d);ctx.lineCap='round';ctx.beginPath();
      for(i=0;i<wxLive.windParts.length;i++){p=wxLive.windParts[i];p.x+=p.v*d;if(p.x-p.l>W){p.x=-p.l;p.y=Math.random()*H;}ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+p.l*.55,p.y-7*d,p.x+p.l,p.y);}
      ctx.stroke();
    }
    if(introA>0){
      ctx.globalAlpha=introA;
      ctx.fillStyle='rgba(255,255,255,.92)';
      for(i=0;i<wxLive.introParts.length;i++){p=wxLive.introParts[i];p.y+=p.v;p.x+=Math.sin(tsec*1.2+p.ph)*p.sw*.4;if(p.y>H+6){p.y=-6;p.x=Math.random()*W;}ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();}
    }
    ctx.globalAlpha=1;
  }
  function wxLiveTick(ts){
    requestAnimationFrame(wxLiveTick);
    if(document.hidden)return;var skyT=document.getElementById('wxLiveSky');if(skyT){var r=skyT.getBoundingClientRect();if(r.bottom<0||r.top>window.innerHeight)return;}
    wxLiveDraw(ts||0);
  }
  function wxLiveStart(){if(wxLive.started)return;wxLive.started=true;wxLiveSize();wxLiveBuild();if(wxLive.reduced){wxLiveDraw(600);return;}requestAnimationFrame(wxLiveTick);}
  function wxSnowIntro(){
    return; /* snow intro removed Dec 25, 2026 (Derek) */
    if(wxLive.introStart||wxLive.introDone||wxLive.reduced)return;
    /* Christmas-theme header flakes share the 3s intro (Derek,
       Dec 15): start with the canvas snow, fade out over the
       last second, gone by 3s. Live snow (canvas) continues
       only when it is actually snowing. */
    try{
      var xmas=document.querySelector('.wx-xmas-snow');
      if(xmas){xmas.classList.add('intro-on');setTimeout(function(){xmas.classList.add('intro-done');},2000);}
    }catch(e){}
    var skyEl=document.getElementById('wxLiveSky');
    var W=(skyEl&&skyEl.clientWidth)||window.innerWidth||360,H=(skyEl&&skyEl.clientHeight)||window.innerHeight||640;
    wxLive.introParts=[];
    for(var i=0;i<120;i++)wxLive.introParts.push({x:Math.random()*W,y:Math.random()*H,r:.8+Math.random()*2.2,v:.35+Math.random()*.85,ph:Math.random()*6.28,sw:.3+Math.random()*.9});
    wxLive.introStart=performance.now();
    wxLiveStart();
  }
  try{
    var wxIntroIO=new IntersectionObserver(function(es){
      for(var i=0;i<es.length;i++){if(es[i].isIntersecting){wxSnowIntro();wxIntroIO.disconnect();break;}}
    },{threshold:.05});
    var wxSecIO=document.getElementById('view-weather');
    if(wxSecIO)wxIntroIO.observe(wxSecIO);
  }catch(e){wxSnowIntro();}
  window.addEventListener('resize',function(){wxLiveSize();});
  function wxLiveSkyFit(){
    var sky=document.getElementById('wxLiveSky');if(!sky)return;
    var sec=document.getElementById('view-weather');if(!sec)return;
    /* Dec 14, 2026 (Derek): live sky throughout the whole Weather
       section, title to bottom. CSS inset:0 sizes it; refit only
       rebuilds precip when the section height changes a lot. */
    var h=sec.clientHeight;
    if(h>200&&Math.abs(h-(wxLive.fitH||0))>240){wxLive.fitH=h;wxLiveSize();wxLiveBuild();}
  }
  /* Refit when alerts/outlook/storm cards expand or collapse so the
     blend never lands mid-card or leaves sky short. Sky is absolute,
     so resizing it cannot retrigger the observer. */
  try{
    var wxSkyRO=new ResizeObserver(function(){wxLiveSkyFit();});
    var wxHeroEl=document.getElementById('wxHero');
    if(wxHeroEl)wxSkyRO.observe(wxHeroEl);var wxSecEl=document.getElementById('view-weather');if(wxSecEl)wxSkyRO.observe(wxSecEl);
  }catch(e){}
  window.addEventListener('resize',function(){wxLiveSkyFit();wxLiveSize();wxLiveBuild();});
  window.addEventListener('load',function(){wxLiveSkyFit();});
  if(document.readyState!=='loading')wxLiveSkyFit();else document.addEventListener('DOMContentLoaded',wxLiveSkyFit);
  setTimeout(wxLiveSkyFit,600);setTimeout(wxLiveSkyFit,2500);
  function applyWxBg(code,isDay,condText,timeIso,windMph,gustMph){
    var bg=document.getElementById('wxBg');
    var base=wxModeFor(code);
    var full=(base==='clear'||base==='partly')?base+(isDay?'-day':'-night'):base;
    var hr=null;
    if(timeIso&&String(timeIso).length>=13)hr=parseInt(String(timeIso).slice(11,13),10);
    if(hr==null||isNaN(hr))hr=new Date().getHours();
    var phase='';
    if(isDay&&(base==='clear'||base==='partly')){if(hr>=6&&hr<9)phase='dawn';else if(hr>=16&&hr<19)phase='dusk';}
    if(bg){bg.style.backgroundImage='';bg.style.background='';bg.setAttribute('data-mode',full);if(phase)bg.setAttribute('data-phase',phase);else bg.removeAttribute('data-phase');}
    try{localStorage.setItem('dn-wx-mode',full);document.documentElement.setAttribute('data-dn-wxmode',full);}catch(e){}
    var heroSky=document.getElementById('wxLiveSky');if(heroSky){heroSky.setAttribute('data-mode',full);heroSky.setAttribute('data-wind',((windMph||0)>=12||(gustMph||0)>=22)?'high':'low');var wxSec=document.getElementById('view-weather');if(wxSec){wxSec.setAttribute('data-wxmode',full);wxSec.setAttribute('data-wxwind',((windMph||0)>=12||(gustMph||0)>=22)?'high':'low');}if(phase)heroSky.setAttribute('data-phase',phase);else heroSky.removeAttribute('data-phase');wxLiveSkyFit();}
    wxLive.mode=base;wxLive.day=isDay?1:0;wxLive.wind=windMph||0;wxLive.gust=gustMph||0;wxLiveSize();wxLiveBuild();wxLiveStart();
    var th=wxThemeClass(code,isDay);
    var hw=document.getElementById('homeWxWidget');if(hw){hw.classList.remove('wxth-clear-day','wxth-clear-night','wxth-partly-day','wxth-partly-night','wxth-cloudy-day','wxth-cloudy-night','wxth-fog-day','wxth-fog-night','wxth-rain-day','wxth-rain-night','wxth-snow-day','wxth-snow-night','wxth-storm-day','wxth-storm-night','wxth-cloudy','wxth-fog','wxth-rain','wxth-snow','wxth-storm');hw.classList.add(th);}
  }
  // Snow Day Calculator — built in, no outside site. The percent is figured
  // right here from the same live data this page already loads: the
  // Open-Meteo forecast for the visitor's location (snowfall amount +
  // timing, temps, wind) and any active NWS winter alerts there.
  // If the live forecast cannot load, the widget shows a dash, never a guess.
  var snowWx=null,snowAlerts=null,snowWxFailed=false;
  function snowHours(d,dateStr,hFrom,hTo){
    // Sum hourly snowfall (cm) on dateStr for hours hFrom <= h < hTo.
    if(!d||!d.hourly||!d.hourly.time||!d.hourly.snowfall)return 0;
    var s=0;
    for(var i=0;i<d.hourly.time.length;i++){
      var t=d.hourly.time[i];
      if(t.slice(0,10)!==dateStr)continue;
      var h=parseInt(t.slice(11,13),10);
      if(h>=hFrom&&h<hTo)s+=(d.hourly.snowfall[i]||0);
    }
    return s/2.54; // cm -> inches
  }
  function snowEffHours(d,dateStr,hFrom,hTo){
    // Probability-weighted snowfall (inches): each hour's snow counts
    // less when the forecast itself gives it low odds, so a model blip
    // at 15% precip chance cannot drive the percent like a sure thing.
    if(!d||!d.hourly||!d.hourly.time||!d.hourly.snowfall)return 0;
    var s=0;
    for(var i=0;i<d.hourly.time.length;i++){
      var t=d.hourly.time[i];
      if(t.slice(0,10)!==dateStr)continue;
      var h=parseInt(t.slice(11,13),10);
      if(h>=hFrom&&h<hTo){
        var p=(d.hourly.precipitation_probability&&d.hourly.precipitation_probability[i]!=null)?d.hourly.precipitation_probability[i]:null;
        var w=(p==null)?0.8:(0.5+0.5*(p/100));
        s+=(d.hourly.snowfall[i]||0)*w;
      }
    }
    return s/2.54;
  }
  function snowDayFmtIn(v){
    if(v<0.3)return 'Less than \u00BD inch expected';
    var r=Math.round(v*2)/2;
    var txt=(r%1===0)?String(r.toFixed(0)):String(r);
    return 'About '+txt+(r===1?' inch':' inches')+' expected';
  }
  /* Snow Day model (Dec 20, 2026): calibrated to Snow Day Risk's
     published methodology (snowdayrisk.com/how-it-works), checked
     against real closings there. Snow counts by when it falls
     (day before 25%, evening 60%, midnight-8 AM 100%, school hours
     70%), divided by the state's closing line — the overnight inches
     that make closing a coin flip (NY "used to snow": 6 in, ice
     0.15 in, wind chill -25F). Ice, bus-hour wind chill, wind with
     snow to move, and the strongest NWS winter alert add to the
     score; an S-curve turns score 1 into 50%. Delay = chance of any
     disruption (score x1.7 on the same curve) minus closure. */
  /* Snow Day Risk link (Dec 20, 2026): point at the calculator for the
     visitor's own location — the page that shows the chance around
     them and how the percent was reached — not the method explainer.
     Verified URL pattern: /snow-day-calculator/<state>/<town> for
     towns with their own page (e.g. new-york/syracuse), and
     /snow-day-calculator/<state>?zip=<zip> for everywhere else
     (state page verified, ?zip= form verified in search results).
     Only towns verified on the New York state page get a town URL;
     other places use their state page with their ZIP resolved from
     their coordinates, so the link never lands on a 404 town page. */
  var snowZipCache={};
  function snowSlug(t){return String(t||'').toLowerCase().replace(/['.]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
  function snowDayLink(){
    var loc=null;try{loc=window.__dnLoc.get();}catch(e){}
    var label=String((loc&&loc.label)||'').replace(/,\s*(United States|USA|US)$/i,'').trim();
    var m=label.match(/^([^,]+),\s*([A-Za-z ]+)$/);
    var city=m?m[1].trim():'', stRaw=m?m[2].trim():'';
    var ABBR={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
    var stateName=ABBR[stRaw.toUpperCase()]||'';
    if(!stateName){for(var k in ABBR){if(ABBR[k].toLowerCase()===stRaw.toLowerCase()){stateName=ABBR[k];break;}}}
    if(!city||!stateName)return{href:'https://snowdayrisk.com/',text:'Snow Day Risk calculator',key:'home'};
    var stateSlug=snowSlug(stateName), citySlug=snowSlug(city);
    var text='Snow Day Risk \u2014 '+city+' calculator';
    /* Towns verified on snowdayrisk.com's New York page (Dec 20, 2026). */
    var NY_TOWNS={buffalo:1,rochester:1,syracuse:1,albany:1,'new-york':1,binghamton:1,utica:1,watertown:1,yonkers:1};
    if(stateSlug==='new-york'&&NY_TOWNS[citySlug])
      return{href:'https://snowdayrisk.com/snow-day-calculator/new-york/'+citySlug,text:text,key:stateSlug+'/'+citySlug};
    var key=stateSlug+'/'+citySlug;
    var href='https://snowdayrisk.com/snow-day-calculator/'+stateSlug;
    /* Resolve the visitor's ZIP from their coordinates so the state
       calculator opens on their own percent; cached per place. */
    if(loc&&isFinite(loc.lat)&&isFinite(loc.lon)){
      var ck=(+loc.lat).toFixed(2)+','+(+loc.lon).toFixed(2);
      var zip=snowZipCache[ck];
      if(zip===undefined){
        try{var saved=JSON.parse(localStorage.getItem('dn-snow-zip')||'null');zip=(saved&&saved.k===ck)?saved.zip:null;}catch(e){zip=null;}
        snowZipCache[ck]=zip;
        if(!zip){
          snowZipCache[ck]='pending';
          fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+loc.lat+'&longitude='+loc.lon+'&localityLanguage=en')
            .then(function(r){return r.json();})
            .then(function(d){
              var z=String((d&&d.postcode)||'').slice(0,5);
              snowZipCache[ck]=/^\d{5}$/.test(z)?z:null;
              if(snowZipCache[ck]){try{localStorage.setItem('dn-snow-zip',JSON.stringify({k:ck,zip:snowZipCache[ck]}));}catch(e){}}
              if(snowZipCache[ck]){var links=document.querySelectorAll('.snowday-risk-link');for(var li=0;li<links.length;li++){if(links[li].getAttribute('data-loc-key')===key)links[li].href='https://snowdayrisk.com/snow-day-calculator/'+stateSlug+'?zip='+snowZipCache[ck];}}
            }).catch(function(){snowZipCache[ck]=null;});
        }
      }
      if(zip&&zip!=='pending')href+='?zip='+zip;
    }
    return{href:href,text:text,key:key};
  }
  function snowDayTier(){
    var label='';try{label=window.__dnLoc.get().label||'';}catch(e){}
    /* Per-visitor tier: state parsed from the saved/auto location label
       ("City, ST", "City, State Name", or a state name alone from a GPS
       reverse-geocode). Forecast + alerts use that location's coords. */
    var clean=String(label).replace(/,\s*(United States|USA|US)$/i,'').trim();
    var m=clean.match(/,\s*([A-Za-z ]+)$/);var st=(m?m[1]:clean).trim().toUpperCase();
    var NAMES={'NEW YORK':'NY','NEW JERSEY':'NJ','PENNSYLVANIA':'PA','CONNECTICUT':'CT','MASSACHUSETTS':'MA','OHIO':'OH','INDIANA':'IN','ILLINOIS':'IL','IOWA':'IA','KANSAS':'KS','NEBRASKA':'NE','COLORADO':'CO','UTAH':'UT','WEST VIRGINIA':'WV','RHODE ISLAND':'RI','IDAHO':'ID','TEXAS':'TX','FLORIDA':'FL','GEORGIA':'GA','ALABAMA':'AL','ARIZONA':'AZ','CALIFORNIA':'CA','HAWAII':'HI','LOUISIANA':'LA','MISSISSIPPI':'MS','NEVADA':'NV','SOUTH CAROLINA':'SC','ARKANSAS':'AR','DELAWARE':'DE','KENTUCKY':'KY','MARYLAND':'MD','MISSOURI':'MO','NORTH CAROLINA':'NC','NEW MEXICO':'NM','OKLAHOMA':'OK','OREGON':'OR','TENNESSEE':'TN','VIRGINIA':'VA','WASHINGTON':'WA','ALASKA':'AK','MAINE':'ME','MICHIGAN':'MI','MINNESOTA':'MN','MONTANA':'MT','NORTH DAKOTA':'ND','NEW HAMPSHIRE':'NH','SOUTH DAKOTA':'SD','VERMONT':'VT','WISCONSIN':'WI','WYOMING':'WY'};
    if(NAMES[st])st=NAMES[st];
    if(' AK ME MI MN MT ND NH SD VT WI WY '.indexOf(' '+st+' ')>-1)return{snow:9,ice:0.2,cold:-35};
    if(' CO CT IA ID IL IN KS MA NE NJ NY OH PA RI UT WV '.indexOf(' '+st+' ')>-1)return{snow:6,ice:0.15,cold:-25};
    if(' AR DC DE KY MD MO NC NM OK OR TN VA WA '.indexOf(' '+st+' ')>-1)return{snow:3,ice:0.1,cold:-15};
    if(' AL AZ CA FL GA HI LA MS NV SC TX '.indexOf(' '+st+' ')>-1)return{snow:1,ice:0.05,cold:-5};
    return{snow:6,ice:0.15,cold:-25};
  }
  function calcSnowDay(){
    if(!snowWx||!snowWx.daily||!snowWx.daily.time)return null;
    var d=snowWx,ti=-1;
    for(var i=1;i<d.daily.time.length;i++){
      var wd=new Date(d.daily.time[i]+'T12:00:00').getDay();
      if(wd>=1&&wd<=5){ti=i;break;}
    }
    if(ti<0)return null;
    var dateStr=d.daily.time[ti],prevStr=d.daily.time[ti-1];
    var tier=snowDayTier();
    // Timing-weighted snow (inches), Snow Day Risk weights.
    var weighted=snowHours(d,prevStr,6,18)*0.25+snowHours(d,prevStr,18,24)*0.6
      +snowHours(d,dateStr,0,8)+snowHours(d,dateStr,8,15)*0.7;
    var overnight=snowHours(d,prevStr,18,24)+snowHours(d,dateStr,0,8);
    var rawTotal=snowHours(d,prevStr,18,24)+snowHours(d,dateStr,0,15);
    // Ice: freezing-rain hours (codes 66/67), 6 PM before to 10 AM.
    var iceIn=0,gustMax=null,windChill=null;
    if(d.hourly&&d.hourly.time){
      for(var j=0;j<d.hourly.time.length;j++){
        var t=d.hourly.time[j],ds=t.slice(0,10),h=parseInt(t.slice(11,13),10);
        var inIce=(ds===prevStr&&h>=18)||(ds===dateStr&&h<10);
        if(inIce&&d.hourly.weather_code&&(d.hourly.weather_code[j]===66||d.hourly.weather_code[j]===67))
          iceIn+=((d.hourly.precipitation&&d.hourly.precipitation[j])||0)/25.4;
        if(((ds===prevStr&&h>=18)||(ds===dateStr&&h<12))&&d.hourly.wind_gusts_10m&&d.hourly.wind_gusts_10m[j]!=null)
          gustMax=gustMax==null?d.hourly.wind_gusts_10m[j]:Math.max(gustMax,d.hourly.wind_gusts_10m[j]);
        if(ds===dateStr&&h>=5&&h<9&&d.hourly.apparent_temperature&&d.hourly.apparent_temperature[j]!=null)
          windChill=windChill==null?d.hourly.apparent_temperature[j]:Math.min(windChill,d.hourly.apparent_temperature[j]);
      }
    }
    var score=weighted/tier.snow+iceIn/tier.ice;
    if(windChill!=null)score+=Math.max(0,Math.min(1,(tier.cold+20-windChill)/20));
    if(rawTotal>=2&&gustMax!=null){if(gustMax>=45)score+=0.4;else if(gustMax>=35)score+=0.25;}
    var evts=[];
    if(snowAlerts)snowAlerts.forEach(function(f){evts.push(((f.properties||{}).event||'').toLowerCase());});
    function hasAlert(txt){return evts.some(function(e){return e.indexOf(txt)>-1;});}
    var alertScore=0,alertName='';
    var ALERTS=[['blizzard warning',1.5,'Blizzard Warning'],['ice storm warning',1.5,'Ice Storm Warning'],['winter storm warning',1.3,'Winter Storm Warning'],['lake effect snow warning',1.3,'Lake Effect Snow Warning'],['extreme cold warning',1.2,'Extreme Cold Warning'],['wind chill warning',1.2,'Wind Chill Warning'],['winter weather advisory',0.45,'Winter Weather Advisory'],['cold weather advisory',0.45,'Cold Weather Advisory'],['wind chill advisory',0.45,'Wind Chill Advisory'],['winter storm watch',0.3,'Winter Storm Watch'],['lake effect snow watch',0.3,'Lake Effect Snow Watch']];
    for(var a=0;a<ALERTS.length;a++){if(hasAlert(ALERTS[a][0])&&ALERTS[a][1]>alertScore){alertScore=ALERTS[a][1];alertName=ALERTS[a][2];}}
    score+=alertScore;
    function curve(s){return s<=0?0:Math.min(99,100/(1+Math.exp(-3.93*(s-1))));}
    var pct=Math.round(curve(score));
    var delayPct=Math.max(0,Math.round(curve(score*1.7))-pct);
    var dayName=new Date(dateStr+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'});
    var line=rawTotal<0.05?'No snow expected':snowDayFmtIn(rawTotal);
    var why='Overnight '+(Math.round(overnight*10)/10)+'\u2033';
    if(iceIn>=0.01)why+=' \u00B7 Ice '+(Math.round(iceIn*100)/100)+'\u2033';
    if(windChill!=null)why+=' \u00B7 Wind chill '+Math.round(windChill)+'\u00B0';
    if(alertName)why+=' \u00B7 '+alertName;
    return {pct:pct,delayPct:delayPct,dayName:dayName,line:line,why:why};
  }
  /* Snow Day visibility (Derek, Dec 16, 2026): show ONLY when snow is
     forecasted within the next 10 days OR extreme cold is in the
     10-day forecast; otherwise hidden completely (warm / not-applicable
     locations like Texas never see it). Uses the existing Open-Meteo
     10-day data already loaded for Weather — no extra fetch.
     Snow = any daily snowfall_sum > 0, any hourly snowfall > 0, or a
     snow weather code (71/73/75 snow, 77 snow grains, 85/86 snow
     showers) daily or hourly in the next 10 days.
     Extreme cold = any daily low <= 10°F, or any daily/hourly
     feels-like (apparent temperature) <= 0°F (dangerous wind chill
     for kids waiting on a bus). No data yet = hidden until proven. */
  function snowDayApplicable(d){
    if(!d||!d.daily||!d.daily.time)return false;
    var n=Math.min(10,d.daily.time.length),i,v;
    var snowCodes={71:1,73:1,75:1,77:1,85:1,86:1};
    for(i=0;i<n;i++){
      if(d.daily.snowfall_sum&&d.daily.snowfall_sum[i]>0)return true;
      if(d.daily.weather_code&&snowCodes[d.daily.weather_code[i]])return true;
      v=d.daily.temperature_2m_min?d.daily.temperature_2m_min[i]:null;
      if(v!=null&&v<=10)return true;
      v=d.daily.apparent_temperature_min?d.daily.apparent_temperature_min[i]:null;
      if(v!=null&&v<=0)return true;
    }
    if(d.hourly&&d.hourly.time){
      var lastDate=d.daily.time[n-1];
      for(i=0;i<d.hourly.time.length;i++){
        if(d.hourly.time[i].slice(0,10)>lastDate)break;
        if(d.hourly.snowfall&&d.hourly.snowfall[i]>0)return true;
        if(d.hourly.weather_code&&snowCodes[d.hourly.weather_code[i]])return true;
        v=d.hourly.apparent_temperature?d.hourly.apparent_temperature[i]:null;
        if(v!=null&&v<=0)return true;
      }
    }
    return false;
  }
  /* Snow Day Christmas break (Derek, Dec 30, 2026): calculator is
     inactive until Jan 3, 2027 — school is on Christmas break until
     Jan 4, and on Jan 3 they can check a day ahead. Before Jan 3
     (local date) the Weather tile shows the inactive note instead of
     odds, whatever the forecast says. From Jan 3 on it is active
     again showing ONLY the snow day percent and the delay odds —
     no inches line, no why/alerts text, no outside link. */
  function snowDayInactive(now){
    return (now||new Date())<new Date(2027,0,3);
  }
  function renderSnowDay(prefix,r){
    /* Weather copy IDs are snowDay* (lowercase s), Home copy homeSnowDay* —
       prefix '' must map to 'snowDay', not 'SnowDay' (case bug hid Weather). */
    var base=prefix?prefix+'SnowDay':'snowDay';
    var pctEl=document.getElementById(base+'Pct'),labEl=document.getElementById(base+'Label'),lineEl=document.getElementById(base+'Line');
    var ring=document.getElementById(base+'DialRing'),delayEl=document.getElementById(base+'Delay');
    var w=document.getElementById(base+'Widget');
    if(!pctEl||!w)return;
    if(snowDayInactive()){
      pctEl.textContent='\u2014';
      if(labEl)labEl.textContent='\u2744\uFE0F Snow Day';
      if(lineEl)lineEl.textContent='';
      if(ring)ring.style.strokeDashoffset='552.9';
      if(delayEl)delayEl.textContent='Inactive until Jan 3 \u2014 Christmas break';
      w.hidden=prefix==='home';w.style.display='';return;
    }
    if(!r){pctEl.textContent='\u2014';if(labEl)labEl.textContent='Snow Day Chance';if(lineEl)lineEl.textContent=snowWxFailed?'Live forecast unavailable':'Checking the live forecast\u2026';if(ring)ring.style.strokeDashoffset='552.9';if(delayEl)delayEl.textContent='';w.hidden=true;return;}
    if(labEl)labEl.textContent='\u2744\uFE0F Snow Day? \u2022 '+({Thursday:'Thurs',Friday:'Fri',Monday:'Mon',Tuesday:'Tues',Wednesday:'Wed',Saturday:'Sat',Sunday:'Sun'}[r.dayName]||r.dayName);
    pctEl.textContent=r.pct+'%';
    if(lineEl)lineEl.textContent='';
    if(ring)ring.style.strokeDashoffset=String((552.9*(1-r.pct/100)).toFixed(1));
    if(delayEl)delayEl.textContent='Delay: '+(r.delayPct!=null?r.delayPct+'%':'\u2014');
    /* Gate (above): snow in next 10 days or extreme cold only.
       Placement (Derek, Dec 21, 2026): Weather Today's Details is the
       calculator's main home. The Home/top copy only pops up when
       chances are high: snow day >= 30%, or snow-day + delay >= 50%
       (delayPct is the extra chance beyond a full snow day, so the
       sum is the chance school is disrupted at all). Both copies use
       the visitor's weather location. */
    var highChance=r.pct>=30||(r.pct+(r.delayPct||0))>=50;
    w.hidden=prefix==='home'||!snowDayApplicable(snowWx); /* Derek Dec 25: no snow-day feature up top, closings post if any; calculator stays in Weather */w.style.display='';
  }
  function updateSnowDay(){
    var r=calcSnowDay();
    /* Weather Today's Details widget (main home) + Home widget
       (kept hidden, gate in renderSnowDay), both from the
       visitor's weather location. */
    renderSnowDay('',r);
    renderSnowDay('home',r);
  }
  // ---- Tappable 7-day detail (Weather tab only) ----
  var wxData=null, wxOpenDay=-1, wxDragDist=0, wxDragX=null, wxDragY=null;
  function fmtAmtIn(v){if(v==null||isNaN(v))return '\u2014';if(v<0.005)return '0 in';var r=Math.round(v*100)/100;return (r%1===0?r.toFixed(0):String(r))+' in';}
  function closeWxDay(){
    wxOpenDay=-1;
    var box=document.getElementById('wxDayDetail');if(box){box.hidden=true;box.innerHTML='';}
    var cards=document.querySelectorAll('#wxDays .day');
    for(var i=0;i<cards.length;i++){cards[i].classList.remove('selected');cards[i].setAttribute('aria-expanded','false');}
  }
  function openWxDay(idx){
    var d=wxData;if(!d||!d.daily||!d.daily.time||!d.daily.time[idx])return;
    if(wxOpenDay===idx){closeWxDay();return;}
    wxOpenDay=idx;
    var dateStr=d.daily.time[idx];
    var dt=new Date(dateStr+'T12:00:00');
    var dIcon=wxDayIcon(d,idx), di=[dIcon.icon,dIcon.label];
    var hiV=Math.round(d.daily.temperature_2m_max[idx]), loV=Math.round(d.daily.temperature_2m_min[idx]);
    var ppmax=(d.daily.precipitation_probability_max&&d.daily.precipitation_probability_max[idx]!=null)?Math.round(d.daily.precipitation_probability_max[idx]):null;
    var rainIn=(d.daily.rain_sum&&d.daily.rain_sum[idx]!=null)?d.daily.rain_sum[idx]/25.4:null;
    var snowIn=(d.daily.snowfall_sum&&d.daily.snowfall_sum[idx]!=null)?d.daily.snowfall_sum[idx]/2.54:null;
    var precipIn=(d.daily.precipitation_sum&&d.daily.precipitation_sum[idx]!=null)?d.daily.precipitation_sum[idx]/25.4:null;
    var wMax=(d.daily.wind_speed_10m_max&&d.daily.wind_speed_10m_max[idx]!=null)?Math.round(d.daily.wind_speed_10m_max[idx]):null;
    var gMax2=(d.daily.wind_gusts_10m_max&&d.daily.wind_gusts_10m_max[idx]!=null)?Math.round(d.daily.wind_gusts_10m_max[idx]):null;
    var wDir=(d.daily.wind_direction_10m_dominant&&d.daily.wind_direction_10m_dominant[idx]!=null)?compass(d.daily.wind_direction_10m_dominant[idx]):null;
    var fHi=(d.daily.apparent_temperature_max&&d.daily.apparent_temperature_max[idx]!=null)?Math.round(d.daily.apparent_temperature_max[idx]):null;
    var fLo=(d.daily.apparent_temperature_min&&d.daily.apparent_temperature_min[idx]!=null)?Math.round(d.daily.apparent_temperature_min[idx]):null;
    var hums=[], hoursHtml='';
    if(d.hourly&&d.hourly.time){
      for(var h=0;h<d.hourly.time.length;h++){
        if(d.hourly.time[h].slice(0,10)!==dateStr)continue;
        if(d.hourly.relative_humidity_2m&&d.hourly.relative_humidity_2m[h]!=null)hums.push(d.hourly.relative_humidity_2m[h]);
        var hh=new Date(d.hourly.time[h]), hii=infoAt(d.hourly.weather_code?d.hourly.weather_code[h]:0,isDayAt(d,h));
        var hpp=(d.hourly.precipitation_probability&&d.hourly.precipitation_probability[h]!=null)?Math.round(d.hourly.precipitation_probability[h]):null;
        hoursHtml+='<div class="wdd-hour"><div class="h">'+hh.toLocaleTimeString('en-US',{hour:'numeric'})+'</div><div class="i">'+hii[0]+'</div><div class="t">'+Math.round(d.hourly.temperature_2m[h])+'\u00B0</div><div class="pp">\uD83D\uDCA7 '+(hpp==null?'\u2014':hpp+'%')+'</div></div>';
      }
    }
    if(fHi==null&&d.hourly&&d.hourly.apparent_temperature){
      var av=[];for(var q=0;q<d.hourly.time.length;q++){if(d.hourly.time[q].slice(0,10)===dateStr&&d.hourly.apparent_temperature[q]!=null)av.push(d.hourly.apparent_temperature[q]);}
      if(av.length){fHi=Math.round(Math.max.apply(null,av));fLo=Math.round(Math.min.apply(null,av));}
    }
    var humAvg=hums.length?Math.round(hums.reduce(function(a,b){return a+b;},0)/hums.length):null;
    function tile2(l,v,u){return '<div class="wdd-tile"><div class="l">'+l+'</div><div class="v">'+v+'</div>'+(u?'<div class="u">'+u+'</div>':'')+'</div>';}
    var fullDay=dt.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
    var html='<div class="wdd-head"><div class="wdd-ic" aria-hidden="true">'+di[0]+'</div><div><p class="wdd-title">'+fullDay+'</p><p class="wdd-sub">'+di[1]+' \u00B7 H:'+hiV+'\u00B0  L:'+loV+'\u00B0</p></div><button type="button" class="wdd-x" id="wxDayDetailClose" aria-label="Close day detail">\u00D7</button></div>';
    html+='<div class="wdd-grid">';
    html+=tile2('High / Low',hiV+'\u00B0 / '+loV+'\u00B0','');
    html+=tile2('Precip chance',ppmax==null?'\u2014':ppmax+'%','');
    /* Derek Dec 30: hide precip inches when none expected. */
    if((rainIn!=null&&rainIn>=0.005)||(precipIn!=null&&precipIn>=0.005&&(snowIn==null||snowIn<0.005)))html+=tile2('Rain expected',fmtAmtIn(rainIn),precipIn!=null&&precipIn>=0.005?'Total precip '+fmtAmtIn(precipIn):'');
    if(snowIn!=null&&snowIn>=0.005)html+=tile2('Snow expected',fmtAmtIn(snowIn),'');
    html+=tile2('Wind',wMax==null?'\u2014':wMax+' mph'+(wDir?' '+wDir:''),gMax2!=null?'Gusts to '+gMax2+' mph':'');
    html+=tile2('Feels like',(fHi!=null&&fLo!=null)?fHi+'\u00B0 / '+fLo+'\u00B0':'\u2014','High / low');
    html+=tile2('Humidity',humAvg==null?'\u2014':humAvg+'%','Average for the day');
    html+=tile2('Sunrise',d.daily.sunrise?fmtClock(d.daily.sunrise[idx]):'\u2014','');
    html+=tile2('Sunset',d.daily.sunset?fmtClock(d.daily.sunset[idx]):'\u2014','');
    html+='</div>';
    html+='<p class="wdd-hours-h">Hour by hour</p><div class="wdd-hours">'+(hoursHtml||'<p style="margin:4px;font-size:13px;opacity:.9">Hourly detail unavailable for this day.</p>')+'</div>';
    var box=document.getElementById('wxDayDetail');
    box.innerHTML=html;box.hidden=false;
    var cards=document.querySelectorAll('#wxDays .day');
    for(var c=0;c<cards.length;c++){var on=parseInt(cards[c].getAttribute('data-wxday'),10)===idx;cards[c].classList.toggle('selected',on);cards[c].setAttribute('aria-expanded',on?'true':'false');}
    var x=document.getElementById('wxDayDetailClose');if(x)x.addEventListener('click',closeWxDay);
  }
  (function(){
    var row=document.getElementById('wxDays');if(!row)return;
    row.addEventListener('pointerdown',function(e){wxDragX=e.clientX;wxDragY=e.clientY;wxDragDist=0;});
    row.addEventListener('pointermove',function(e){if(wxDragX==null)return;var dx=e.clientX-wxDragX,dy=e.clientY-wxDragY;wxDragDist=Math.max(wxDragDist,Math.sqrt(dx*dx+dy*dy));});
    row.addEventListener('click',function(e){
      if(wxDragDist>14)return;
      var el=e.target;while(el&&el!==row&&!(el.classList&&el.classList.contains('day')))el=el.parentNode;
      if(!el||el===row)return;
      var idx=parseInt(el.getAttribute('data-wxday'),10);if(isNaN(idx))return;
      openWxDay(idx);
    });
  })();
  // ---- Sunrise / sunset icons (drawn SVG, no emoji) ----
  var SUNRISE_SVG=wxIconImg('sunrise','sun-ic');
  var SUNSET_SVG=wxIconImg('sunset','sun-ic');
  /* Apple-style detail-tile visuals (Weather tab only): a wind compass
     whose needle points where the wind is headed, and a sunrise /
     sunset arc with the sun dot at the rising / setting end. */
  function wxCompassSvg(deg){
    var d=((+deg||0)%360+360)%360, to=(d+180)%360;
    return '<svg class="wx-compass" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/><text x="20" y="9.5" text-anchor="middle" fill="rgba(255,255,255,.85)" font-size="8" font-weight="700">N</text><g transform="rotate('+to+' 20 20)"><path d="M20 7.5 L23.5 22 L20 19.5 L16.5 22 Z" fill="#fff"/></g><circle cx="20" cy="20" r="2.2" fill="#fff"/></svg>';
  }
  function wxSunArcSvg(kind){
    var cx=(kind==='set')?41:7;
    return '<svg class="wx-sunarc" viewBox="0 0 48 28" width="44" height="26" aria-hidden="true" focusable="false"><path d="M4 24 A20 20 0 0 1 44 24" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/><line x1="2" y1="24" x2="46" y2="24" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-linecap="round"/><circle cx="'+cx+'" cy="19" r="4.5" fill="#FFD166"/></svg>';
  }
  // ---- Moon phase (calculated on the page, no outside site) ----
  // Shown as a tile inside Today's Details, alongside the other details.
  var wxMoon=null;
  (function(){
    var synodic=29.530588853;
    var known=Date.UTC(2000,0,6,18,14)/86400000;
    var nowD=Date.now()/86400000;
    var age=((nowD-known)%synodic+synodic)%synodic;
    var illum=Math.round(((1-Math.cos(2*Math.PI*age/synodic))/2)*100);
    var names=['New Moon','Waxing Crescent','First Quarter','Waxing Gibbous','Full Moon','Waning Gibbous','Last Quarter','Waning Crescent'];
    var icons=['\uD83C\uDF11','\uD83C\uDF12','\uD83C\uDF13','\uD83C\uDF14','\uD83C\uDF15','\uD83C\uDF16','\uD83C\uDF17','\uD83C\uDF18'];
    var pi=Math.floor((age/synodic)*8+0.5)%8;
    wxMoon={icon:wxIconImg('moon'),name:names[pi],illum:illum,age:Math.floor(age)};
  })();
  function wxMoonTileHtml(){
    if(!wxMoon)return '';
    return '<div class="wdet"><div class="wl">Moon Phase</div><div class="wdet-ic" aria-hidden="true"><span class="moon-glyph">'+wxMoon.icon+'</span></div><div class="wv">'+wxMoon.name+'</div><div class="ws">'+wxMoon.illum+'% lit \u00B7 Moon age about '+wxMoon.age+' days</div></div>';
  }
  var __wxLoc=(window.__dnLoc?window.__dnLoc.get():{lat:43.1713,lon:-76.1250,label:'Cicero, NY',live:false});
  window.__wxLocRef=function(){return __wxLoc;};
  var url='https://api.open-meteo.com/v1/forecast?latitude='+__wxLoc.lat+'&longitude='+__wxLoc.lon+'&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day,snowfall,relative_humidity_2m,apparent_temperature,precipitation,rain,uv_index,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max,snowfall_sum,wind_gusts_10m_max,precipitation_sum,rain_sum,apparent_temperature_max,apparent_temperature_min,wind_direction_10m_dominant&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone='+(__wxLoc.live?'auto':'America%2FNew_York')+'&forecast_days=10';
  function compass(deg){var dirs=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];return dirs[Math.round(((deg%360)+360)%360/22.5)%16];}
  function fmtClock(iso){if(!iso)return'—';var dt=new Date(iso);if(isNaN(dt))return'—';return dt.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});}
  /* Temperature colour — cold is blue, warm is red (Apple-style anchors,
     interpolated): a day's range bar runs from its low's colour to its
     high's colour, so the gradient reflects the actual temperatures. */
  function wxTempColor(f){var A=[[0,222],[32,200],[50,160],[65,95],[75,55],[85,25],[95,0]];if(f<=A[0][0])return 'hsl('+A[0][1]+',85%,55%)';for(var i=1;i<A.length;i++){if(f<=A[i][0]){var p=(f-A[i-1][0])/(A[i][0]-A[i-1][0]);var h=A[i-1][1]+(A[i][1]-A[i-1][1])*p;return 'hsl('+Math.round(h)+',85%,55%)';}}return 'hsl(0,85%,55%)';}
  /* Softer variant for the daily range bars (Apple-quiet): same hue
     anchors as wxTempColor, lower saturation and a touch lighter — the
     85% version is too loud on the dark day cards. */
  function wxTrendChartSvg(hi,lo,pp,days){
    var W=680,H=172,PL=34,PR=22,PT=26,PB=30,PW=W-PL-PR,PH=H-PT-PB,n=hi.length;
    var yMin=Math.min.apply(null,lo)-4,yMax=Math.max.apply(null,hi)+4,yRg=(yMax-yMin)||1;
    function X(i){return n===1?PL+PW/2:PL+i*(PW/(n-1));}
    function Y(v){return PT+(yMax-v)/yRg*PH;}
    var s='<svg class="wxtrend-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Chart of daily highs and lows for the week" preserveAspectRatio="xMidYMid meet">';
    [yMin,Math.round((yMin+yMax)/2),yMax].forEach(function(t,gi){var gy=Y(t);s+='<line x1="'+PL+'" y1="'+gy.toFixed(1)+'" x2="'+(W-PR)+'" y2="'+gy.toFixed(1)+'" stroke="rgba(255,255,255,.16)" stroke-width="1"/>';if(gi>0)s+='<text x="'+PL+'" y="'+(gy-4).toFixed(1)+'" fill="rgba(255,255,255,.95)" font-size="11">'+t+'\u00B0</text>';});
    for(var b=0;b<n;b++){if(pp[b]==null)continue;var bh=pp[b]/100*PH,bx=X(b)-13;s+='<rect x="'+bx.toFixed(1)+'" y="'+(PT+PH-bh).toFixed(1)+'" width="26" height="'+bh.toFixed(1)+'" rx="4" fill="rgba(125,211,252,.20)"/>';}
    function line(arr,col){var pts=arr.map(function(v,i){return X(i).toFixed(1)+','+Y(v).toFixed(1);}).join(' ');return '<polyline points="'+pts+'" fill="none" stroke="'+col+'" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';}
    s+=line(hi,'#ffd9a0')+line(lo,'#bfe3ff');
    for(var i=0;i<n;i++){
      s+='<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(hi[i]).toFixed(1)+'" r="4.5" fill="#ffd9a0" stroke="rgba(8,32,64,.65)" stroke-width="1.5"/>';
      s+='<text x="'+X(i).toFixed(1)+'" y="'+(Y(hi[i])-10).toFixed(1)+'" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">'+hi[i]+'\u00B0</text>';
      s+='<circle cx="'+X(i).toFixed(1)+'" cy="'+Y(lo[i]).toFixed(1)+'" r="4.5" fill="#bfe3ff" stroke="rgba(8,32,64,.65)" stroke-width="1.5"/>';
      s+='<text x="'+X(i).toFixed(1)+'" y="'+(Y(lo[i])+19).toFixed(1)+'" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">'+lo[i]+'\u00B0</text>';
      if(i%2===0||i===n-1)s+='<text x="'+X(i).toFixed(1)+'" y="'+(H-8)+'" text-anchor="'+(i===0?'start':(i===n-1?'end':'middle'))+'" fill="rgba(255,255,255,.92)" font-size="12.5">'+days[i]+'</text>';
    }
    return s+'</svg>';
  }
  /* Apple-style hourly temperature curve (Weather tab only): a smooth
     SVG line through the next-24-hours temps with a dot at each hour,
     drawn above the hourly cards and scrolling with them. Sunrise /
     sunset marker cards carry no temperature and are skipped. */
  function wxHourCurveSvg(cards){
    var pts=[],i;
    for(i=0;i<cards.length;i++){if(!cards[i].sun&&typeof cards[i].temp==='number')pts.push({x:40+i*90,t:cards[i].temp});}
    if(pts.length<2)return '';
    var W=4+cards.length*76+(cards.length-1)*14,H=44;
    var mn=pts[0].t,mx=pts[0].t;
    for(i=1;i<pts.length;i++){if(pts[i].t<mn)mn=pts[i].t;if(pts[i].t>mx)mx=pts[i].t;}
    var rg=(mx-mn)||1;
    function Y(v){return 18+(mx-v)/rg*20;}
    var d='M '+pts[0].x.toFixed(1)+' '+Y(pts[0].t).toFixed(1);
    for(i=0;i<pts.length-1;i++){
      var p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
      var c1x=p1.x+(p2.x-p0.x)/6,c1y=Y(p1.t)+(Y(p2.t)-Y(p0.t))/6;
      var c2x=p2.x-(p3.x-p1.x)/6,c2y=Y(p2.t)-(Y(p3.t)-Y(p1.t))/6;
      d+=' C '+c1x.toFixed(1)+' '+c1y.toFixed(1)+', '+c2x.toFixed(1)+' '+c2y.toFixed(1)+', '+p2.x.toFixed(1)+' '+Y(p2.t).toFixed(1);
    }
    var s='<svg class="wx-hour-curve" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" aria-hidden="true" focusable="false"><path d="'+d+'" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="2" stroke-linecap="round"/>';
    for(i=0;i<pts.length;i++){
      s+='<circle cx="'+pts[i].x.toFixed(1)+'" cy="'+Y(pts[i].t).toFixed(1)+'" r="3.2" fill="#fff"/>';
      if(i%3===0||pts[i].t===mx||pts[i].t===mn)s+='<text x="'+pts[i].x.toFixed(1)+'" y="'+(Y(pts[i].t)-8).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">'+pts[i].t+'°</text>';
    }
    return s+'</svg>';
  }

  /* Precip inches widget (Dec 24, 2026): rain/snow inches for
     today, next 24h, and next 48h, from the same
     Open-Meteo daily/hourly sums (rain mm, snowfall cm).
     Lives under the Weather More dropdown. */
  function renderWxPrecipInches(d){
    var grid=document.getElementById('wxPiGrid'),badge=document.getElementById('wxPiBadge'),note=document.getElementById('wxPiNote');
    if(!grid)return;
    if(!d||!d.daily||!d.daily.time){grid.innerHTML='<p class="wx-pi-loading">Precip totals unavailable right now.</p>';return;}
    function fmt(v){if(v==null||isNaN(v))return '—';if(v<0.005)return '0"';if(v<0.1)return v.toFixed(2)+'"';return (Math.round(v*10)/10).toFixed(1)+'"';}
    function day(i){var r=(d.daily.rain_sum&&d.daily.rain_sum[i]!=null)?d.daily.rain_sum[i]/25.4:0;var sn=(d.daily.snowfall_sum&&d.daily.snowfall_sum[i]!=null)?d.daily.snowfall_sum[i]/2.54:0;return{rain:r,snow:sn};}
    var today=day(0);
    var n24={rain:0,snow:0},n48={rain:0,snow:0};
    if(d.hourly&&d.hourly.time&&d.current){
      var hi=0;for(var k=0;k<d.hourly.time.length;k++){if(d.hourly.time[k]<=d.current.time)hi=k;else break;}
      for(var j=hi;j<Math.min(hi+48,d.hourly.time.length);j++){
        var hr=(d.hourly.rain&&d.hourly.rain[j]!=null)?d.hourly.rain[j]/25.4:0;
        var hs=(d.hourly.snowfall&&d.hourly.snowfall[j]!=null)?d.hourly.snowfall[j]/2.54:0;
        n48.rain+=hr;n48.snow+=hs;
        if(j<hi+24){n24.rain+=hr;n24.snow+=hs;}
      }
    }
    /* Derek Dec 30: hide the whole inches widget when no precip is
       expected in the next 48h, and hide zero rain/snow lines. */
    var section=document.getElementById('wxPrecipInches');
    var anyPrecip=n48.rain>=0.01||n48.snow>=0.05||today.rain>=0.01||today.snow>=0.05;
    if(section)section.hidden=!anyPrecip;
    if(!anyPrecip){grid.innerHTML='';if(note)note.textContent='';if(badge)badge.textContent='Dry';return;}
    function cell(label,v){var main=v.snow>=0.05&&v.snow>=v.rain?fmt(v.snow):(v.rain>=0.01?fmt(v.rain):'Dry');var parts=[];if(v.rain>=0.01)parts.push('🌧️ '+fmt(v.rain)+' rain');if(v.snow>=0.05)parts.push('❄️ '+fmt(v.snow)+' snow');return '<div class="wx-pi-cell"><div class="wx-pi-l">'+label+'</div><div class="wx-pi-v">'+main+'</div>'+(parts.length?'<div class="wx-pi-s">'+parts.join('<br>')+'</div>':'')+'</div>';}
    grid.innerHTML=cell('Today',today)+cell('Next 24h',n24)+cell('Next 48h',n48);
    var wet=today.rain>=0.05||today.snow>=0.1||n24.rain>=0.05||n24.snow>=0.1;
    if(badge)badge.textContent=wet?'Wet':'Dry';
    if(note){
      if(today.snow>=0.1&&today.rain>=0.05)note.textContent='Rain and snow both expected today — '+fmt(today.rain)+' of rain and '+fmt(today.snow)+' of snow.';
      else if(today.snow>=0.1)note.textContent='About '+fmt(today.snow)+' of snow expected today.';
      else if(today.rain>=0.05)note.textContent='About '+fmt(today.rain)+' of rain expected today.';
      else if(n48.snow>=0.1)note.textContent='Dry today, but about '+fmt(n48.snow)+' of snow is expected in the next 48 hours.';
      else if(n48.rain>=0.05)note.textContent='Dry today, with about '+fmt(n48.rain)+' of rain over the next 48 hours.';
      else note.textContent='Little to no precipitation expected.';
    }
  }
  function renderWxTrend(d){
    var sumEl=document.getElementById('wxTrendSummary'),subEl=document.getElementById('wxTrendSub'),chEl=document.getElementById('wxTrendChart'),stEl=document.getElementById('wxTrendStats');
    if(!sumEl)return;
    if(!d||!d.daily||!d.daily.time||!d.daily.temperature_2m_max||!d.daily.temperature_2m_min){sumEl.textContent='Live trend unavailable \u2014 reload to try again.';if(subEl)subEl.textContent='';if(chEl)chEl.innerHTML='';if(stEl)stEl.innerHTML='';return;}
    var n=d.daily.time.length,hi=[],lo=[],pp=[],days=[],full=[];
    for(var i=0;i<n;i++){hi.push(Math.round(d.daily.temperature_2m_max[i]));lo.push(Math.round(d.daily.temperature_2m_min[i]));pp.push((d.daily.precipitation_probability_max&&d.daily.precipitation_probability_max[i]!=null)?Math.round(d.daily.precipitation_probability_max[i]):null);var dt=new Date(d.daily.time[i]+'T12:00:00');days.push(i===0?'Today':dt.toLocaleDateString('en-US',{weekday:'short'}));full.push(i===0?'today':dt.toLocaleDateString('en-US',{weekday:'long'}));}
    var peak=0,trough=0,wet=0;for(var j=1;j<n;j++){if(hi[j]>hi[peak])peak=j;if(lo[j]<lo[trough])trough=j;if(pp[j]!=null&&pp[wet]!=null&&pp[j]>pp[wet])wet=j;if(pp[wet]==null&&pp[j]!=null)wet=j;}
    var avgHi=Math.round(hi.reduce(function(a,b){return a+b;},0)/n),avgLo=Math.round(lo.reduce(function(a,b){return a+b;},0)/n);
    var head;
    if(peak>0&&peak<n-1&&(hi[peak]-hi[0])>=4&&(hi[n-1]-hi[peak])<=-4)head='Warming '+(hi[peak]-hi[0])+'\u00B0 into '+full[peak]+' ('+hi[peak]+'\u00B0), then cooling '+(hi[peak]-hi[n-1])+'\u00B0 by '+full[n-1]+' ('+hi[n-1]+'\u00B0).';
    else if((hi[n-1]-hi[0])>=4)head='Warming through the week \u2014 highs climb from '+hi[0]+'\u00B0 today to '+hi[n-1]+'\u00B0 by '+full[n-1]+'.';
    else if((hi[n-1]-hi[0])<=-4)head='Cooling through the week \u2014 highs fall from '+hi[0]+'\u00B0 today to '+hi[n-1]+'\u00B0 by '+full[n-1]+'.';
    else head='Highs hold fairly steady around '+avgHi+'\u00B0 this week, ranging from '+Math.min.apply(null,hi)+'\u00B0 to '+Math.max.apply(null,hi)+'\u00B0.';
    sumEl.textContent=head+' Warmest is '+full[peak]+' at '+hi[peak]+'\u00B0. Coldest night is '+full[trough]+' at '+lo[trough]+'\u00B0.';
    var wetNames=[];for(var w=0;w<n;w++){if(pp[w]!=null&&pp[w]>=50)wetNames.push(full[w]+' ('+pp[w]+'%)');}
    var sub;
    if(wetNames.length)sub='Precip is most likely on '+wetNames.join(', ')+'.';
    else if(pp[wet]!=null&&pp[wet]>=30)sub='Highest precip chance is '+full[wet]+' at '+pp[wet]+'% \u2014 no day looks like a washout.';
    else sub='Little precip expected \u2014 every day stays at '+(pp[wet]==null?'\u2014':pp[wet]+'%')+' or under.';
    var rainTot=0,snowTot=0;if(d.daily.rain_sum)for(var r2=0;r2<n;r2++)rainTot+=(d.daily.rain_sum[r2]||0);if(d.daily.snowfall_sum)for(var s2=0;s2<n;s2++)snowTot+=(d.daily.snowfall_sum[s2]||0);
    var rainIn=rainTot/25.4,snowIn=snowTot/2.54;
    if(rainIn>=0.01)sub+=' About '+(Math.round(rainIn*100)/100)+' in of rain expected over the week.';
    if(snowIn>=0.1)sub+=' About '+(Math.round(snowIn*10)/10)+' in of snow expected over the week.';
    if(subEl)subEl.textContent=sub;
    if(chEl)chEl.innerHTML=wxTrendChartSvg(hi,lo,pp,days);
    function stat(l,v,u){return '<div class="wxtrend-stat"><div class="l">'+l+'</div><div class="v">'+v+'</div>'+(u?'<div class="u">'+u+'</div>':'')+'</div>';}
    if(stEl)stEl.innerHTML=stat('Warmest day',hi[peak]+'\u00B0',full[peak])+stat('Coldest night',lo[trough]+'\u00B0',full[trough])+stat('Average high',avgHi+'\u00B0','Average low '+avgLo+'\u00B0')+stat('Wettest day',pp[wet]==null?'\u2014':pp[wet]+'% chance',full[wet]);
  }
  var __wxTry=0;
  /* Weather resilience (Dec 10, 2026): the last good forecast is kept
     on the device and painted instantly on load, so a flaky network
     never leaves the Weather tab (or the stacked All on One Page
     view) blank. Live data replaces it the moment a fetch lands;
     failures keep retrying every minute instead of giving up. */
  var __wxLocKey=__wxLoc.lat+','+__wxLoc.lon;
  function __wxCacheSave(d){try{localStorage.setItem('dn-wx-cache',JSON.stringify({t:Date.now(),loc:__wxLocKey,d:d}));}catch(e){}}
  function __wxCacheLoad(){try{var c=JSON.parse(localStorage.getItem('dn-wx-cache')||'null');if(c&&c.loc===__wxLocKey&&c.d&&c.d.current&&(Date.now()-c.t)<6*60*60*1000)return c;}catch(e){}return null;}
  var __wxCacheShown=false;
  function __wxRender(d){window.__wxLastData=d;
    snowWx=d; wxData=d; __wxTry=0; document.getElementById('wxError').style.display='none'; updateSnowDay(); 
    var cur=d.current, dayNow=wxIsDayNow(cur,d.daily), ci=infoAt(cur.weather_code,dayNow);
    document.getElementById('wxIcon').innerHTML=ci[0];
    document.getElementById('wxTemp').textContent=Math.round(cur.temperature_2m)+'°';
    var __wgI=document.getElementById('wxGlanceIcon'),__wgT=document.getElementById('wxGlanceTemp');if(__wgI)__wgI.innerHTML=ci[0];if(__wgT)__wgT.textContent=Math.round(cur.temperature_2m)+'°';
    document.getElementById('wxDesc').textContent=ci[1];
    var __fl=document.getElementById('wxFeelsLine');if(__fl)__fl.textContent='Feels Like: '+Math.round(cur.apparent_temperature)+'°';
    if(d.daily&&d.daily.temperature_2m_max&&d.daily.temperature_2m_max[0]!=null){var hlTxt='H:'+Math.round(d.daily.temperature_2m_max[0])+'° L:'+Math.round(d.daily.temperature_2m_min[0])+'°';var hlA=document.getElementById('homeWxHL');if(hlA)hlA.textContent=hlTxt;var hlB=document.getElementById('wxHL');if(hlB)hlB.textContent=hlTxt;var __fl2=document.getElementById('wxFeelsLine');var __hf=document.getElementById('homeWxFeelsLine');if(__hf)__hf.textContent='Feels like '+Math.round(cur.apparent_temperature)+'\u00B0 | H '+Math.round(d.daily.temperature_2m_max[0])+'\u00B0 | L '+Math.round(d.daily.temperature_2m_min[0])+'\u00B0';if(__fl2)__fl2.textContent='Feels Like: '+Math.round(cur.apparent_temperature)+'°';}
    // Today's Details grid
    var det='';
    function tile(l,v,s){det+='<div class="wdet"><div class="wl">'+l+'</div><div class="wv">'+v+'</div>'+(s?'<div class="ws">'+s+'</div>':'')+'</div>';}
    function tileIc(l,ic,v,s){det+='<div class="wdet"><div class="wl">'+l+'</div><div class="wdet-ic" aria-hidden="true">'+ic+'</div><div class="wv">'+v+'</div>'+(s?'<div class="ws">'+s+'</div>':'')+'</div>';}
    var __fd=Math.round(cur.apparent_temperature)-Math.round(cur.temperature_2m);
    tile('Feels Like',Math.round(cur.apparent_temperature)+'°F',__fd===0?'Same as actual':(__fd<0?'Feels '+Math.abs(__fd)+'° colder':'Feels '+__fd+'° warmer'));
    tile('Humidity',Math.round(cur.relative_humidity_2m)+'%','');
    det+='<div class="wdet"><div class="wl">Wind</div><div class="wdet-ic" aria-hidden="true">'+wxCompassSvg(cur.wind_direction_10m)+'</div><div class="wv">'+Math.round(cur.wind_speed_10m)+' mph</div><div class="ws">'+compass(cur.wind_direction_10m)+' · '+Math.round(cur.wind_direction_10m)+'°</div></div>';
    tile('Gusts',Math.round(cur.wind_gusts_10m)+' mph','');
    tile('Pressure',(cur.pressure_msl*0.02953).toFixed(2)+' inHg',Math.round(cur.pressure_msl)+' hPa');
    if(d.daily&&d.daily.sunrise&&d.daily.sunrise[0])tileIc('Sunrise',wxSunArcSvg('rise'),fmtClock(d.daily.sunrise[0]),'');
    if(d.daily&&d.daily.sunset&&d.daily.sunset[0]){
      var __dl='';
      if(d.daily.sunrise&&d.daily.sunrise[0]){var __ms=new Date(d.daily.sunset[0])-new Date(d.daily.sunrise[0]);if(__ms>0)__dl='Day '+Math.floor(__ms/3600000)+'h '+Math.round(__ms%3600000/60000)+'m';}
      tileIc('Sunset',wxSunArcSvg('set'),fmtClock(d.daily.sunset[0]),__dl);
    }
    if(d.hourly&&d.hourly.uv_index){
      var __uvi=0;for(var __k=0;__k<d.hourly.time.length;__k++){if(d.hourly.time[__k]<=cur.time)__uvi=__k;else break;}
      var __uv=d.hourly.uv_index[__uvi],__uvMax=(d.daily&&d.daily.uv_index_max)?d.daily.uv_index_max[0]:null;
      if(__uv!=null){
        var __uvLbl=__uv<3?'Low':(__uv<6?'Moderate':(__uv<8?'High':(__uv<11?'Very high':'Extreme')));
        det+='<div class="wdet"><div class="wl">UV Index</div><div class="wv">'+(Math.round(__uv*10)/10)+' · '+__uvLbl+'</div><div class="wx-uvbar"><span style="left:'+Math.min(100,__uv/11*100)+'%"></span></div>'+(__uvMax!=null?'<div class="ws">Peak '+(Math.round(__uvMax*10)/10)+' today</div>':'')+'</div>';
      }
    }
    det+=wxMoonTileHtml();
    document.getElementById('wxDetails').innerHTML=det;
    // Hourly — next 24 hours starting at the current hour
    if(d.hourly&&d.hourly.time){
      var hi=0;
      var __nowLoc=new Date(Date.now()+((d.utc_offset_seconds||0)*1000)).toISOString().slice(0,16);
      var __anchor=(cur.time&&cur.time>__nowLoc)?cur.time:__nowLoc;
      for(var k=0;k<d.hourly.time.length;k++){if(d.hourly.time[k]<=__anchor)hi=k;else break;}
      var hs='',heroCards=[];
      for(var j=hi;j<Math.min(hi+24,d.hourly.time.length);j++){
        var ht=new Date(d.hourly.time[j]), hii=infoAt(d.hourly.weather_code[j],isDayAt(d,j));
        var lbl=(j===hi)?'Now':ht.toLocaleTimeString('en-US',{hour:'numeric'});
        var pp=d.hourly.precipitation_probability?d.hourly.precipitation_probability[j]:null;
        var strip='<div class="wxd-h"><div class="t">'+lbl+'</div><div class="i">'+wxHomeIcon(d.hourly.weather_code[j],isDayAt(d,j))+'</div><div class="tp">'+Math.round(d.hourly.temperature_2m[j])+'°</div></div>';
        if(j<hi+6)hs+=strip; /* Home widget: 6 hours only (simple Apple-style, Nov 16) */
        heroCards.push({t:new Date(d.hourly.time[j]).getTime(),temp:Math.round(d.hourly.temperature_2m[j]),pp:(pp==null?null:Math.round(pp)),sun:false,lbl:lbl,ic:hii[0],amt:(d.hourly.precipitation&&d.hourly.precipitation[j]!=null)?d.hourly.precipitation[j]/25.4:null,wind:(d.hourly.wind_speed_10m&&d.hourly.wind_speed_10m[j]!=null)?Math.round(d.hourly.wind_speed_10m[j]):null});
      }
      var hHour=document.getElementById('homeHourly');if(hHour)hHour.innerHTML=hs;
      var wHour=document.getElementById('wxHeroHourly');
      if(wHour){
        /* Sunrise / sunset markers — Weather tab hourly ONLY, set into
           the Next 24 hours strip at their live Cicero times. */
        if(d.daily&&d.daily.sunrise&&heroCards.length){
          var winStart=heroCards[0].t,winEnd=heroCards[heroCards.length-1].t+3599999;
          [['sunrise',SUNRISE_SVG,'Sunrise'],['sunset',SUNSET_SVG,'Sunset']].forEach(function(kind){
            (d.daily[kind[0]]||[]).forEach(function(iso){
              var mt=new Date(iso).getTime();
              if(mt>=winStart&&mt<=winEnd)heroCards.push({t:mt,temp:null,sun:true,lbl:kind[2],ic:kind[1],clock:fmtClock(iso)});
            });
          });
          heroCards.sort(function(a,b){return a.t-b.t;});
        }
        window.__wxHeroCards=heroCards;
        var __mode=window.__wxCondMode||'temp';
        wHour.innerHTML=heroCards.map(function(c){
          var val,sub='';
          if(c.sun){val=c.clock;}
          else if(__mode==='precip'){val=(c.pp==null?'\u2014':c.pp+'%');sub=(c.amt!=null&&c.amt>0)?c.amt.toFixed(2)+' in':'';}
          else if(__mode==='wind'){val=(c.wind==null?'\u2014':c.wind+' mph');}
          else{val=c.temp+'\u00B0';}
          return '<div class="hour'+(c.sun?' sun':'')+(c.lbl==='Now'?' now':'')+'"><div class="hh">'+c.lbl+'</div><div class="ic">'+c.ic+'</div><div class="ht">'+val+'</div>'+(sub?'<div class="hp">'+sub+'</div>':'')+'</div>';
        }).join('');
        if(!window.__wxCondWired){window.__wxCondWired=true;
          document.querySelectorAll('[data-wxcond]').forEach(function(b){b.addEventListener('click',function(){
            window.__wxCondMode=b.getAttribute('data-wxcond');
            document.querySelectorAll('[data-wxcond]').forEach(function(x){var on=x===b;x.classList.toggle('is-on',on);x.setAttribute('aria-selected',on?'true':'false');});
            var sub=document.getElementById('wxCondSub');
            if(sub)sub.textContent=window.__wxCondMode==='precip'?'Precipitation chance':(window.__wxCondMode==='wind'?'Wind (mph)':'Temperature (\u00B0F)');
            var wh=document.getElementById('wxHeroHourly'),sl=wh?wh.scrollLeft:0;if(window.__wxLastData)__wxRender(window.__wxLastData);var wh2=document.getElementById('wxHeroHourly');if(wh2)wh2.scrollLeft=sl;
          });});
        }
      }
    }
    if(typeof hi==='number'&&d.hourly&&d.hourly.precipitation_probability&&d.hourly.time){var __ni=Math.min(hi+1,d.hourly.time.length-1);var __pp=d.hourly.precipitation_probability[__ni];var __nc=d.hourly.weather_code?d.hourly.weather_code[__ni]:0;var __kind=(__nc===71||__nc===73||__nc===75||__nc===77||__nc===85||__nc===86)?'snow':(__nc===95||__nc===96||__nc===99)?'storm':((__nc>=51&&__nc<=67)||(__nc>=80&&__nc<=82))?'rain':'precip';/* Home widget: the next-hour chance rides on the Feels like | H | L line
   (homeWxFeelsLine, set above) instead of floating on its own under
   the condition icon. */if(__pp!=null){var __hf3=document.getElementById('homeWxFeelsLine');if(__hf3&&__hf3.textContent&&__hf3.textContent.indexOf('Next hour')<0)__hf3.textContent+=' \u00b7 Next hour '+__kind+' chance '+Math.round(__pp)+'%';var __nh=document.getElementById('wxNextHour');if(__nh){var __amt=(d.hourly.precipitation&&d.hourly.precipitation[__ni]!=null)?(d.hourly.precipitation[__ni]/25.4):null;__nh.textContent='Next hour '+__kind+' chance '+Math.round(__pp)+'%'+(__amt!=null&&__amt>0?' | '+__amt.toFixed(2)+' in':'');}}}
    // Lake-effect band watch (Dec 10, 2026): south/east Lake Ontario
    // & Erie shore zone only. Favorable = wind off the lake
    // (WSW-WNW, 230-340 deg) at 9+ mph with cold air (<=36F).
    (function(){
      var el=document.getElementById('wxBand');if(!el)return;
      var lat=__wxLoc.lat,lon=__wxLoc.lon;
      var inZone=(lat>=42.2&&lat<=44.6&&lon>=-80.6&&lon<=-75.2);
      if(!inZone||!d.hourly||!d.hourly.wind_direction_10m){el.hidden=true;return;}
      var hi2=0;for(var k2=0;k2<d.hourly.time.length;k2++){if(d.hourly.time[k2]<=cur.time)hi2=k2;else break;}
      var fav=0,firstFav=-1,maxT=-99;
      for(var j2=hi2;j2<Math.min(hi2+12,d.hourly.time.length);j2++){
        var wd=d.hourly.wind_direction_10m[j2],ws=d.hourly.wind_speed_10m[j2],tt=d.hourly.temperature_2m[j2];
        if(tt>maxT)maxT=tt;
        if(wd>=230&&wd<=340&&ws>=9&&tt<=36){fav++;if(firstFav<0)firstFav=j2;}
      }
      if(maxT>42){el.hidden=true;return;}
      /* Derek Dec 30 root-cause fix: score was ONLY cold wind off the
         lake (230-340deg, 9+ mph, <=36F over 12h) — it never checked
         whether snow is actually forecast, so a cold NW wind read HIGH
         on a dry day. Gate the level on forecast snowfall (next 12h):
         <0.1in snow (or no snow codes) caps at LOW, <0.5in caps at
         MODERATE, HIGH needs real snow in the forecast. */
      var snow12=0,snowCodeHrs=0,ppMax12=0;
      for(var j3=hi2;j3<Math.min(hi2+12,d.hourly.time.length);j3++){
        if(d.hourly.snowfall&&d.hourly.snowfall[j3]!=null)snow12+=d.hourly.snowfall[j3]/2.54;
        var wc3=d.hourly.weather_code?d.hourly.weather_code[j3]:0;
        if(wc3===71||wc3===73||wc3===75||wc3===77||wc3===85||wc3===86)snowCodeHrs++;
        if(d.hourly.precipitation_probability&&d.hourly.precipitation_probability[j3]!=null&&d.hourly.precipitation_probability[j3]>ppMax12)ppMax12=d.hourly.precipitation_probability[j3];
      }
      var score=fav/12;
      var lvl=score>=0.55?'HIGH':(score>=0.25?'MODERATE':'LOW');
      if(snow12<0.1||snowCodeHrs===0||ppMax12<20){lvl='LOW';score=Math.min(score,0.1);}
      else if(snow12<0.5&&lvl==='HIGH'){lvl='MODERATE';score=Math.min(score,0.45);}
      var badge=document.getElementById('wxBandBadge'),txt=document.getElementById('wxBandText'),fill=document.getElementById('wxBandFill'),arr=document.getElementById('wxBandArrow');
      if(badge){badge.textContent=lvl;badge.className='wx-band-badge '+(lvl==='HIGH'?'hi':(lvl==='MODERATE'?'mod':'low'));}
      if(fill)fill.style.width=Math.round(Math.max(6,score*100))+'%';
      if(arr)arr.setAttribute('transform','rotate('+Math.round(cur.wind_direction_10m+180)+' 30 30)');
      var dirTxt=compass(cur.wind_direction_10m)+' '+Math.round(cur.wind_speed_10m)+' mph';
      var msg;
      if(lvl==='HIGH')msg='Wind <b>'+dirTxt+'</b> off the lake with cold air — prime band setup. A snow band could lock in over the next 12 hours; sharp cutoffs mean one town gets buried while the next stays dry.';
      else if(lvl==='MODERATE')msg='Wind <b>'+dirTxt+'</b> off the lake. Band ingredients are coming together'+(firstFav>=0?' around <b>'+new Date(d.hourly.time[firstFav]).toLocaleTimeString('en-US',{hour:'numeric'})+'</b>':'')+' — watch for bursts of snow with quick accumulations.';
      else if(snow12<0.1||snowCodeHrs===0)msg='Wind <b>'+dirTxt+'</b> is off the lake, but no snow is in the forecast for the next 12 hours — a lake-effect band is unlikely right now.';
      else msg='Wind <b>'+dirTxt+'</b>. Lake-effect ingredients are weak right now — no organized band expected in the next 12 hours.';
      if(txt)txt.innerHTML=msg;
      /* Derek Dec 30: hide the whole lake-effect watch unless the
         level is MODERATE or higher — LOW doesn't earn screen space. */
      el.hidden=(lvl==='LOW');
    })();
    applyWxBg(cur.weather_code,dayNow,ci[1],cur.time,cur.wind_speed_10m,cur.wind_gusts_10m);
    document.getElementById('stripIcon').innerHTML=wxHomeIcon(cur.weather_code,dayNow);
    document.getElementById('stripTemp').textContent=Math.round(cur.temperature_2m)+'°';
    document.getElementById('stripCond').textContent=ci[1];
    var html='';
    var gLo=Math.min.apply(null,d.daily.temperature_2m_min),gHi=Math.max.apply(null,d.daily.temperature_2m_max),gRg=(gHi-gLo)||1;
    d.daily.time.forEach(function(t,i){
      var dt=new Date(t+'T12:00:00'), dIcon=wxDayIcon(d,i), di=[dIcon.icon,dIcon.label];
      var ppmax=(d.daily.precipitation_probability_max&&d.daily.precipitation_probability_max[i]!=null)?Math.round(d.daily.precipitation_probability_max[i]):null;
      var dLo=Math.round(d.daily.temperature_2m_min[i]),dHi=Math.round(d.daily.temperature_2m_max[i]);
      var bL=Math.max(0,Math.min(100,(dLo-gLo)/gRg*100)),bW=Math.max(4,Math.min(100-bL,(dHi-dLo)/gRg*100));
      var dot='';
      if(i===0&&cur&&cur.temperature_2m!=null){var dp=Math.max(0,Math.min(100,(cur.temperature_2m-gLo)/gRg*100));dot='<span class="wx-range-dot" style="left:'+dp.toFixed(1)+'%"></span>';}
      html+='<button type="button" class="day wx-day-row'+(i===0?' today':'')+'" data-wxday="'+i+'" aria-expanded="false" aria-controls="wxDayDetail" aria-label="'+(i===0?'Today':dt.toLocaleDateString('en-US',{weekday:'long'}))+': '+di[1]+'" title="'+di[1]+'"><span class="d">'+(i===0?'Today':dt.toLocaleDateString('en-US',{weekday:'short'}))+'</span><span class="ic">'+di[0]+(ppmax!=null&&ppmax>0?'<span class="pp">'+ppmax+'%</span>':'')+'</span><span class="lo">'+dLo+'\u00B0</span><span class="wx-range"><span class="wx-range-fill" style="left:'+bL.toFixed(1)+'%;width:'+bW.toFixed(1)+'%;background:linear-gradient(90deg,'+wxTempColor(dLo)+','+wxTempColor(dHi)+')"></span>'+dot+'</span><span class="hi">'+dHi+'\u00B0</span></button>';
    });
    document.getElementById('wxDays').innerHTML=html;
    renderWxTrend(d);renderWxPrecipInches(d);
    var hmd=document.getElementById('homeMiniDays');
    if(hmd){var mh='';var mCount=Math.min(3,d.daily.time.length);for(var mi=0;mi<mCount;mi++){var mdt=new Date(d.daily.time[mi]+'T12:00:00'),mIcon=wxDayIcon(d,mi),mdi=[mIcon.icon,mIcon.label];var mpp=(d.daily.precipitation_probability_max&&d.daily.precipitation_probability_max[mi]!=null)?Math.round(d.daily.precipitation_probability_max[mi]):null;var mdLo=Math.round(d.daily.temperature_2m_min[mi]),mdHi=Math.round(d.daily.temperature_2m_max[mi]);var mbL=Math.max(0,Math.min(100,(mdLo-gLo)/gRg*100)),mbW=Math.max(6,Math.min(100-mbL,(mdHi-mdLo)/gRg*100));var mName=(mi===0?'Today':mdt.toLocaleDateString('en-US',{weekday:'short'}));mh+='<div class="wxd-day"><span class="wxd-dname">'+mName+'</span><span class="wxd-dic">'+mdi[0]+'<span class="wxd-pp">'+wxDropImg()+' '+(mpp==null?'—':mpp+'%')+'</span></span><span class="wxd-dlo">'+mdLo+'°</span><span class="wxd-bar"><span class="wxd-barfill" style="left:'+mbL.toFixed(1)+'%;width:'+mbW.toFixed(1)+'%;background:linear-gradient(90deg,'+wxTempColor(mdLo)+','+wxTempColor(mdHi)+')"></span></span><span class="wxd-dhi">'+mdHi+'°</span></div>';}hmd.innerHTML=mh;}
    var hwm=document.getElementById('homeWxMeta');if(hwm)hwm.textContent='Feels like '+Math.round(cur.apparent_temperature)+'° · Wind '+Math.round(cur.wind_speed_10m)+' mph '+compass(cur.wind_direction_10m);
    document.getElementById('wxStamp').textContent='Live data: Open-Meteo · Alerts: NWS · '+__wxLoc.label+' · Loaded '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  }
  function loadWxTab(){
    if(!__wxCacheShown){__wxCacheShown=true;var c0=__wxCacheLoad();if(c0){__wxRender(c0.d);var st0=document.getElementById('wxStamp');if(st0)st0.textContent='Showing weather loaded '+new Date(c0.t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+' · updating live…';}}
    (function(){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(url+'&_='+Date.now(),{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});})().then(function(d){__wxCacheSave(d);__wxRender(d);}).catch(function(){__wxTry++;var delay=__wxTry<=3?[4000,10000,20000][__wxTry-1]:60000;setTimeout(loadWxTab,delay);if(__wxTry<=3)return;var c1=__wxCacheLoad();if(c1)return;snowWxFailed=true;updateSnowDay();renderWxTrend(null);document.getElementById('wxError').style.display='block';document.getElementById('wxDesc').textContent='Live weather unavailable';document.getElementById('stripCond').textContent='Live weather unavailable';var hx=document.getElementById('wxHeroHourly');if(hx)hx.innerHTML='<p style="margin:6px 2px;font-size:14px;opacity:.9">Hourly forecast unavailable right now — retrying automatically.</p>';var md=document.getElementById('wxDetails');if(md&&!md.innerHTML)md.innerHTML=wxMoonTileHtml();});
  }
  loadWxTab();
  /* Refresh the Weather tab every 10 minutes so it never goes days-old on a page left open. */
  setInterval(function(){__wxTry=0;loadWxTab();},5*60*1000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden){__wxTry=0;loadWxTab();}});
  window.addEventListener('pageshow',function(){__wxTry=0;loadWxTab();});
  // Live weather alerts — National Weather Service (api.weather.gov), visitor location point. Shown only when active.
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fmtT(iso){if(!iso)return'';var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});}
  function sevClass(p){var e=(p.event||'').toLowerCase(),s=(p.severity||'').toLowerCase();if(e.indexOf('warning')>-1||s==='extreme'||s==='severe')return'sev-warning';if(e.indexOf('watch')>-1||s==='moderate')return'sev-watch';if(e.indexOf('advisory')>-1||s==='minor')return'sev-advisory';return'sev-statement';}
  function sevRank(p){var c=sevClass(p);return c==='sev-warning'?0:c==='sev-watch'?1:c==='sev-advisory'?2:3;}
  /* Local coverage rides on the physical alert card (Derek, Dec 23,
     2026 — Severe Weather section removed, alert serves that purpose;
     keep the matched local story like the Syracuse one). Local items
     are CNY (LocalSYR/CNY Central), so only attach near CNY — never
     leak Syracuse coverage to other towns. */
  function alertLocalCoverage(p){
    var L=(window.__dnLoc&&window.__dnLoc.get())||{lat:43.1713,lon:-76.1250};
    if(!(L.lat>=42.2&&L.lat<=44.6&&L.lon>=-80.6&&L.lon<=-75.2))return null;
    var ev=String((p&&p.event)||'').toLowerCase(),words;
    if(/wind/.test(ev))words=['wind','gust'];
    else if(/snow|blizzard|winter/.test(ev))words=['snow','blizzard','winter storm','lake effect'];
    else if(/ice|freezing/.test(ev))words=['ice','freezing rain'];
    else if(/flood/.test(ev))words=['flood','flooding'];
    else if(/thunder|tornado/.test(ev))words=['storm','thunderstorm','tornado'];
    else if(/heat/.test(ev))words=['heat'];
    else if(/cold|freeze|frost/.test(ev))words=['cold','freeze','frost'];
    else if(/rain/.test(ev))words=['rain'];
    else words=['storm','weather'];
    var items=(window.__dnLocalItems||[]);
    for(var i=0;i<items.length;i++){
      var t=String(items[i].title||'').toLowerCase();
      for(var j=0;j<words.length;j++){if(t.indexOf(words[j])>-1&&items[i].link)return items[i];}
    }
    return null;
  }
  /* TV-style alert ticker (Derek, Dec 30, 2026): the same small red
     banner, but the text inside scrolls and says WHAT the alert is —
     event, area, expiry — cycling every active alert. Tap pauses the
     scroll and opens the full alert details below. */
  function alertTickerItem(p){
    var ev=String(p.event||'Weather Alert').trim();
    var bits=[ev.toUpperCase()];
    var head=String(p.headline||'').replace(/^\.+/,'').replace(/\s+/g,' ').trim();
    /* NWS headlines usually repeat the event in caps ("...WINTER STORM
       WARNING IN EFFECT UNTIL 7 PM EST THURSDAY...") — keep the part
       after the event name so the ticker isn't the same words twice. */
    if(head){
      var hi=head.toLowerCase().indexOf(ev.toLowerCase());
      if(hi>-1)head=head.slice(hi+ev.length).replace(/^[\s\.\-]+/,'').trim();
      head=head.replace(/\.\.\.$/,'').trim();
      if(head.length>110)head=head.slice(0,107).trim()+'…';
      if(/^issued\b/i.test(head))head=''; /* "issued Dec 29...until..." duplicates event+expiry */
      if(head){
        var letters=head.replace(/[^A-Za-z]/g,''),upper=head.replace(/[^A-Z]/g,'').length;
        if(letters.length&&upper/letters.length>0.7)head=head.charAt(0).toUpperCase()+head.slice(1).toLowerCase().replace(/\b(est|edt|cst|cdt|mst|mdt|pst|pdt|akst|akdt|hst)\b/g,function(m){return m.toUpperCase();});
        bits.push(head);
      }
    }
    if(p.areaDesc){
      var areas=String(p.areaDesc).split(';').map(function(a){return a.trim();}).filter(Boolean);
      if(areas.length)bits.push(areas.slice(0,3).join(', ')+(areas.length>3?' +'+(areas.length-3)+' more areas':''));
    }
    var end=fmtT(p.expires||p.ends);
    if(end)bits.push('Until '+end);
    return bits.join(' — ');
  }
  function fillAlertTicker(trackId,feats){
    var track=document.getElementById(trackId);if(!track)return;
    var items=feats.map(function(f){return alertTickerItem(f.properties||{});});
    var one=items.map(function(t){return '<span class="dn-alert-ticker-item">'+esc(t)+'</span><span class="dn-alert-ticker-sep" aria-hidden="true">⚠️</span>';}).join('');
    /* Two identical halves = seamless -50% loop. */
    track.innerHTML='<span class="dn-alert-ticker-half">'+one+'</span><span class="dn-alert-ticker-half" aria-hidden="true">'+one+'</span>';
    var chars=items.join(' ').length;
    var dur=Math.max(14,Math.min(75,Math.round(chars*8/68)));
    track.style.setProperty('--dn-ticker-dur',dur+'s');
    var head=track.closest('.wxalerts-head');
    if(head)head.setAttribute('aria-label',items.join('. ')+'. Tap for full alert details.');
  }
  var __alertsP=window.__dnAlertsP||fetch('https://api.weather.gov/alerts/active?point='+((window.__dnLoc&&window.__dnLoc.get())?(window.__dnLoc.get().lat+','+window.__dnLoc.get().lon):(window.__dnLocPoint||'43.1713,-76.1250')),{headers:{'Accept':'application/geo+json'}}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});
  var __localP=(window.__dnLocalItems&&window.__dnLocalItems.length)?Promise.resolve(null):fetch('news.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(d){window.__dnLocalItems=((d&&d.sections&&d.sections.local)||[]);return null;}).catch(function(){return null;});
  __alertsP.then(function(d){
    var feats=(d&&d.features)||[];
    snowAlerts=feats; updateSnowDay();
    var __wg=document.getElementById('wxGlance');
    if(__wg){__wg.classList.toggle('has-alert',feats.length>0);__wg.setAttribute('aria-label',feats.length?('Weather — '+feats.length+' active weather alert'+(feats.length===1?'':'s')+' — tap for forecast'):'Weather — tap for forecast');__wg.title=feats.length?(feats.length+' active weather alert'+(feats.length===1?'':'s')):'';}
    if(!feats.length)return; // No active alerts — section stays hidden
    feats.sort(function(a,b){return sevRank(a.properties)-sevRank(b.properties);});
    var html='';
    feats.forEach(function(f){
      var p=f.properties||{};
      var when='';
      var start=fmtT(p.effective||p.onset), end=fmtT(p.expires||p.ends);
      if(start||end) when=(start?esc(start):'')+((start&&end)?' → ':'Until ')+esc(end);
      html+='<article class="alert-card '+sevClass(p)+'">';
      html+='<h3 class="alert-event">'+esc(p.event||'Weather Alert')+'</h3>';
      if(when) html+='<p class="alert-meta">'+when+(p.senderName?' · '+esc(p.senderName):'')+'</p>';
      else if(p.senderName) html+='<p class="alert-meta">'+esc(p.senderName)+'</p>';
      if(p.headline) html+='<p class="alert-headline">'+esc(p.headline)+'</p>';
      if(p.description) html+='<p class="alert-desc">'+esc(p.description)+'</p>';
      if(p.instruction) html+='<p class="alert-instr"><strong>What to do:</strong> '+esc(p.instruction)+'</p>';
      if(p.areaDesc) html+='<p class="alert-src">Area: '+esc(p.areaDesc)+' · Source: National Weather Service</p>';
      var cov=alertLocalCoverage(p);
      if(cov) html+='<a class="sev-cov" href="'+esc(cov.link)+'" target="_blank" rel="noopener"><b>Local coverage:</b> '+esc(cov.title)+' — '+esc(cov.source||'Local news')+'</a>';
      html+='</article>';
    });
    fillAlertTicker('wxAlertsTicker',feats);
    fillAlertTicker('homeAlertsTicker',feats);
    document.getElementById('wxAlertsList').innerHTML=html;
    document.getElementById('wxAlertsCount').textContent=feats.length+(feats.length===1?' active':' active');
    document.getElementById('wxAlerts').hidden=false;
    var hl=document.getElementById('homeAlertsList'),hc=document.getElementById('homeAlertsCount'),ha=document.getElementById('homeAlerts');
    if(hl) hl.innerHTML=html;
    if(hc) hc.textContent=feats.length+(feats.length===1?' active':' active');
    if(ha) ha.hidden=false;
    [document.getElementById('homeAlerts'),document.getElementById('wxAlerts')].forEach(function(box){
      if(!box||box.dataset.dnAlertToggle)return; box.dataset.dnAlertToggle='1';
      box.classList.add('collapsed');
      var head=box.querySelector('.wxalerts-head');
      if(head){head.setAttribute('aria-expanded','false');head.addEventListener('click',function(){
        var isCollapsed=box.classList.toggle('collapsed');
        head.setAttribute('aria-expanded',isCollapsed?'false':'true');
      });}
    });
  }).catch(function(){severeAlertsFailed=true;var e=document.getElementById('wxAlertsErr');if(e)e.style.display='block';var he=document.getElementById('homeAlertsErr');if(he)he.style.display='block';});
})();

;

/* Polymarket moneyline % — same-origin polymarket.json only.
   A GitHub Action refreshes polymarket.json server-side every 5
   minutes from Polymarket's public Gamma API (no key needed). The
   file has the same shape as the old kalshi.json, so the matcher
   below is unchanged. Switched from Kalshi Nov 18, 2026: the Kalshi
   % kept not loading because the Kalshi Action lands ~hourly while
   the site discards data older than 30 minutes. Missing file,
   stale data (updated_at more than 30 minutes old), or no exact
   game match = show nothing — never a fake or guessed %.
   NOTE: the __kalshi* loader names and .kalshi-line class below
   are unchanged legacy identifiers; the data is Polymarket now. */
(function(){
  var SERIES={nba:'KXNBAGAME',nfl:'KXNFLGAME',mlb:'KXMLBGAME',nhl:'KXNHLGAME'};
  var NBA_ABBR_BY_ID={'1':'ATL','2':'BOS','3':'NO','4':'CHI','5':'CLE','6':'DAL','7':'DEN','8':'DET','9':'GS','10':'HOU','11':'IND','12':'LAC','13':'LAL','14':'MIA','15':'MIL','16':'MIN','17':'BKN','18':'NY','19':'ORL','20':'PHI','21':'PHX','22':'POR','23':'SAC','24':'SA','25':'OKC','26':'UTA','27':'WSH','28':'TOR','29':'MEM','30':'CHA'};
  var ALIASES={
    nba:{ATL:['Atlanta'],BOS:['Boston'],BKN:['Brooklyn'],CHA:['Charlotte'],CHI:['Chicago'],CLE:['Cleveland'],DAL:['Dallas'],DEN:['Denver'],DET:['Detroit'],GS:['Golden State'],GSW:['Golden State'],HOU:['Houston'],IND:['Indiana'],LAC:['Los Angeles C','LA Clippers','Clippers'],LAL:['Los Angeles L','Los Angeles Lakers','Lakers'],MEM:['Memphis'],MIA:['Miami'],MIL:['Milwaukee'],MIN:['Minnesota'],NO:['New Orleans'],NOP:['New Orleans'],NY:['New York K','New York'],NYK:['New York K','New York'],OKC:['Oklahoma City'],ORL:['Orlando'],PHI:['Philadelphia'],PHX:['Phoenix'],POR:['Portland'],SAC:['Sacramento'],SA:['San Antonio'],SAS:['San Antonio'],TOR:['Toronto'],UTA:['Utah'],UTAH:['Utah'],WSH:['Washington'],WAS:['Washington']},
    nfl:{ARI:['Arizona'],ATL:['Atlanta'],BAL:['Baltimore'],BUF:['Buffalo'],CAR:['Carolina'],CHI:['Chicago'],CIN:['Cincinnati'],CLE:['Cleveland'],DAL:['Dallas'],DEN:['Denver'],DET:['Detroit'],GB:['Green Bay'],HOU:['Houston'],IND:['Indianapolis'],JAX:['Jacksonville'],KC:['Kansas City'],LV:['Las Vegas'],LAC:['Los Angeles C','Los Angeles Chargers','Chargers'],LAR:['Los Angeles R','Los Angeles Rams','Rams'],MIA:['Miami'],MIN:['Minnesota'],NE:['New England'],NO:['New Orleans'],NYG:['New York G','New York Giants','Giants'],NYJ:['New York J','New York Jets','Jets'],PHI:['Philadelphia'],PIT:['Pittsburgh'],SF:['San Francisco'],SEA:['Seattle'],TB:['Tampa Bay'],TEN:['Tennessee'],WAS:['Washington'],WSH:['Washington']},
    mlb:{ARI:['Arizona'],ATH:['Athletics'],ATL:['Atlanta'],BAL:['Baltimore'],BOS:['Boston'],CHC:['Chicago C','Chicago Cubs','Cubs'],CWS:['Chicago W','Chicago White Sox','White Sox'],CHW:['Chicago W','Chicago White Sox','White Sox'],CIN:['Cincinnati'],CLE:['Cleveland'],COL:['Colorado'],DET:['Detroit'],HOU:['Houston'],KC:['Kansas City'],LAA:['Los Angeles A','Los Angeles Angels','Angels'],LAD:['Los Angeles D','Los Angeles Dodgers','Dodgers'],MIA:['Miami'],MIL:['Milwaukee'],MIN:['Minnesota'],NYM:['New York M','New York Mets','Mets'],NYY:['New York Y','New York Yankees','Yankees'],PHI:['Philadelphia'],PIT:['Pittsburgh'],SD:['San Diego'],SF:['San Francisco'],SEA:['Seattle'],STL:['St Louis','St. Louis'],TB:['Tampa Bay'],TEX:['Texas'],TOR:['Toronto'],WSH:['Washington'],WAS:['Washington']},
    nhl:{ANA:['Anaheim'],BOS:['Boston'],BUF:['Buffalo'],CGY:['Calgary'],CAR:['Carolina'],CHI:['Chicago'],COL:['Colorado'],CBJ:['Columbus'],DAL:['Dallas'],DET:['Detroit'],EDM:['Edmonton'],FLA:['Florida'],LA:['Los Angeles'],LAK:['Los Angeles'],MIN:['Minnesota'],MTL:['Montreal'],NSH:['Nashville'],NJ:['New Jersey'],NYI:['New York I','New York Islanders','Islanders'],NYR:['New York R','New York Rangers','Rangers'],OTT:['Ottawa'],PHI:['Philadelphia'],PIT:['Pittsburgh'],SJ:['San Jose'],SJS:['San Jose'],SEA:['Seattle'],STL:['St Louis','St. Louis'],TB:['Tampa Bay'],TBL:['Tampa Bay'],TOR:['Toronto'],UTA:['Utah'],UTAH:['Utah'],VAN:['Vancouver'],VGK:['Vegas','Las Vegas'],WSH:['Washington'],WAS:['Washington'],WPG:['Winnipeg']}
  };
  function norm(s){return String(s==null?'':s).toLowerCase().replace(/\./g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
  function candidates(league,team){
    var out=[],seen={};
    function add(v){var n=norm(v);if(n&&!seen[n]){seen[n]=1;out.push(n);}}
    if(!team)return out;
    var abbr=String(team.abbr||'').toUpperCase();
    if(!abbr&&league==='nba'&&team.id&&NBA_ABBR_BY_ID[String(team.id)])abbr=NBA_ABBR_BY_ID[String(team.id)];
    var map=(ALIASES[league]||{})[abbr];
    if(map)map.forEach(add);
    if(team.full){add(team.full);var parts=String(team.full).trim().split(/\s+/);if(parts.length>1)add(parts.slice(0,-1).join(' '));if(parts.length>2)add(parts.slice(0,-2).join(' '));}
    if(team.name)add(team.name);
    return out;
  }
  var state={data:null};
  function isStale(d){
    if(!d||!d.updated_at)return false;
    var ts=Date.parse(d.updated_at);if(isNaN(ts))return false;
    return (Date.now()-ts)>30*60*1000;
  }
  function load(){
    return fetch('polymarket.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){state.data=(d&&Array.isArray(d.games))?d:null;return state.data;}).catch(function(){return state.data;});
  }
  function pct(league,team,opp){
    var d=state.data;if(!d||isStale(d)||!Array.isArray(d.games))return null;
    var series=SERIES[league];if(!series)return null;
    var tc=candidates(league,team),oc=candidates(league,opp);
    if(!tc.length||!oc.length)return null;
    for(var i=0;i<d.games.length;i++){
      var g=d.games[i];if(!g||g.series!==series||!g.teams)continue;
      var titleN=norm(g.title||'');
      var keys=Object.keys(g.teams),tk=null,ok=null;
      keys.forEach(function(k){var nk=norm(k);if(!tk&&tc.indexOf(nk)>-1)tk=k;if(!ok&&oc.indexOf(nk)>-1)ok=k;});
      if(!tk||!ok||tk===ok)continue;
      if(titleN.indexOf(norm(tk))===-1||titleN.indexOf(norm(ok))===-1)continue;
      var v=g.teams[tk];if(typeof v!=='number'||isNaN(v))continue;
      return Math.round(v);
    }
    return null;
  }
  function line(league,team,opp){
    var v=pct(league,team,opp);
    if(v==null)return '';
    return '<span class="kalshi-line">Polymarket '+v+'%</span>';
  }
  window.__kalshiLoad=load;
  window.__kalshiPct=pct;
  window.__kalshiLine=line;
  window.__kalshiState=state;
  load();
})();

;

/* Sports team gradients + win chance + tap-for-stats (Derek, Dec 16, 2026).
   Pregame win chance = implied probability from the ESPN moneyline,
   favorite only. ESPN drops odds once a game goes live (verified
   Dec 16, 2026: live scoreboard odds=null), so live win chance comes
   from ESPN's own summary winprobability feed — never guessed.
   Tapping a card expands further stats from that same summary feed:
   quarter/period scores, team stats, leaders, venue. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function col(t,fb){var c=String((t&&t.color)||'').replace('#','');return /^[0-9a-fA-F]{6}$/.test(c)?'#'+c:fb;}
  function grad(away,home){
    return 'background:linear-gradient(100deg,'+col(away,'#14532d')+' 0%,rgba(10,14,12,.45) 46%,rgba(10,14,12,.45) 54%,'+col(home,'#1f2937')+' 100%)';
  }
  function implied(o){if(String(o).toUpperCase()==='EVEN')o=100;o=parseInt(o,10);if(isNaN(o)||o===0)return null;return o<0?(-o)/((-o)+100):100/(o+100);}
  function winLine(g,away,home){
    if(!g||g.state==='post')return '';
    var live=g.state==='in';
    var slot=live?' data-live-wp="1"':'';
    if(live&&(!g.ml||implied(g.ml.away)==null||implied(g.ml.home)==null)){
      /* Immediate fallback from score+period so live slot is NEVER blank;
         ESPN summary winprobability replaces it within seconds. */
      var sa=parseFloat(away.score),sh=parseFloat(home.score);
      if(isNaN(sa)||isNaN(sh))return '<span class="winpct"'+slot+'>50/50</span>';
      var per=Math.max(1,Math.min(4,g.period||1)),scale=[0,2.0,2.8,4.0,6.0][per];
      var ph2=1/(1+Math.exp(-(sh-sa)*scale/10));
      ph2=Math.max(.03,Math.min(.97,ph2));
      if(Math.abs(ph2-.5)<.005)return '<span class="winpct"'+slot+'>50/50</span>';
      return '<span class="winpct"'+slot+'>'+esc((ph2>.5?home:away).abbr||'')+' '+Math.round(Math.max(ph2,1-ph2)*100)+'% to win</span>';
    }
    if(!g.ml||implied(g.ml.away)==null||implied(g.ml.home)==null){
      /* No ESPN line (far-out games): Polymarket % if fresh, else blank — never guessed. */
      if(!live&&g.league&&window.__kalshiPct){var kp=window.__kalshiPct(g.league,away,home);
        if(kp!=null){if(kp===50)return '<span class="winpct">50/50</span>';
          return '<span class="winpct">'+esc((kp>50?away:home).abbr||'')+' '+Math.max(kp,100-kp)+'% to win</span>';}}
      return '';
    }
    var pa=implied(g.ml.away),ph=implied(g.ml.home);
    pa=pa/(pa+ph);ph=1-pa; /* strip the vig so the two sides sum to 100% */
    if(Math.abs(pa-ph)<0.005)return '<span class="winpct"'+slot+'>50/50</span>';
    var fav=pa>ph?away:home,p=Math.max(pa,ph);
    return '<span class="winpct"'+slot+'>'+esc(fav.abbr||fav.name||'')+' '+Math.round(p*100)+'% to win</span>';
  }
  var PATHS={nba:'basketball/nba',nfl:'football/nfl',nhl:'hockey/nhl',mlb:'baseball/mlb',ncaaf:'football/college-football',ncaam:'basketball/mens-college-basketball'};
  var cache={},expanded={};
  function fetchSummary(lg,id,state){
    var key=lg+':'+id,now=Date.now(),c=cache[key];
    var ttl=state==='in'?45000:300000;
    if(c&&c.data&&now-c.at<ttl)return Promise.resolve(c.data);
    if(c&&c.promise)return c.promise;
    var path=PATHS[lg];if(!path||!id)return Promise.resolve(null);
    var pr=fetch('https://site.api.espn.com/apis/site/v2/sports/'+path+'/summary?event='+encodeURIComponent(id))
      .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
      .then(function(d){cache[key]={data:d,at:Date.now()};return d;})
      .catch(function(){delete cache[key];return null;});
    cache[key]={promise:pr,at:now};
    return pr;
  }
  function homeWP(d){
    var wp=d&&d.winprobability;
    if(!wp||!wp.length)return null;
    var v=wp[wp.length-1].homeWinPercentage;
    if(typeof v!=='number'||isNaN(v))return null;
    if(v>1)v=v/100;
    return Math.max(0,Math.min(1,v));
  }
  var wpQueue=[],wpActive=0,wpQueued={};
  function pumpWP(){
    while(wpActive<3&&wpQueue.length){
      var job=wpQueue.shift();wpActive++;
      (function(job){
        fetchSummary(job.lg,job.id,'in').then(function(d){
          var hw=homeWP(d);
          if(hw==null&&d&&d.predictor&&d.predictor.homeTeam&&d.predictor.homeTeam.gameProjection!=null){
            var gp=parseFloat(d.predictor.homeTeam.gameProjection);if(!isNaN(gp))hw=Math.max(0,Math.min(1,gp>1?gp/100:gp));}
          document.querySelectorAll('#view-sports .agame-fx[data-game-id="'+job.id+'"][data-league="'+job.lg+'"] [data-live-wp]').forEach(function(slot){
            var card=slot.closest('.agame-fx');
            var away=card.getAttribute('data-away')||'',home=card.getAttribute('data-home')||'';
            if(hw==null)return; /* keep fallback, never blank */
            slot.textContent=Math.abs(hw-0.5)<0.005?'50/50':(hw>0.5?home:away)+' '+Math.round(Math.max(hw,1-hw)*100)+'% to win';
          });
        }).then(function(){wpActive--;delete wpQueued[job.lg+':'+job.id];pumpWP();});
      })(job);
    }
  }
  function applyLiveWP(card){
    if(card.getAttribute('data-state')!=='in')return;
    if(!card.querySelector('[data-live-wp]'))return;
    var lg=card.getAttribute('data-league'),id=card.getAttribute('data-game-id'),key=lg+':'+id;
    var c=cache[key];
    if(c&&c.data&&Date.now()-c.at<45000){
      var hw=homeWP(c.data);
      if(hw!=null){
        var slot=card.querySelector('[data-live-wp]');
        var away=card.getAttribute('data-away')||'',home=card.getAttribute('data-home')||'';
        slot.textContent=Math.abs(hw-0.5)<0.005?'50/50':(hw>0.5?home:away)+' '+Math.round(Math.max(hw,1-hw)*100)+'% to win';
      }
      return;
    }
    if(wpQueued[key])return;
    wpQueued[key]=1;wpQueue.push({lg:lg,id:id});pumpWP();
  }
  function compTeams(d){
    var comp=d&&d.header&&d.header.competitions&&d.header.competitions[0];
    var cs=(comp&&comp.competitors)||[];
    return{away:cs.filter(function(c){return c.homeAway==='away';})[0]||cs[1]||null,
           home:cs.filter(function(c){return c.homeAway==='home';})[0]||cs[0]||null};
  }
  function statsHtml(d,card){
    if(!d)return '<p class="ag-venue">Stats couldn’t load right now — tap again in a moment.</p>';
    var awayAb=card.getAttribute('data-away')||'Away',homeAb=card.getAttribute('data-home')||'Home';
    var h='',ct=compTeams(d);
    var hw=homeWP(d),hwSrc='live ESPN model';
    if(hw==null&&card.getAttribute('data-state')==='pre'&&d.predictor&&d.predictor.homeTeam&&d.predictor.homeTeam.gameProjection!=null){
      var gp2=parseFloat(d.predictor.homeTeam.gameProjection);
      if(!isNaN(gp2)){hw=Math.max(0,Math.min(1,gp2>1?gp2/100:gp2));hwSrc='ESPN Matchup Predictor';}}
    if(hw!=null&&card.getAttribute('data-state')!=='post'){
      var ap=Math.round((1-hw)*100),hp=100-ap;
      h+='<h4>Win chance</h4><div class="ag-wpbar"><i style="width:'+ap+'%"></i></div>'
        +'<div class="ag-wplab"><span>'+esc(awayAb)+' '+ap+'%</span><span>'+esc(homeAb)+' '+hp+'%</span></div>'
        +'<p class="ag-venue">'+hwSrc+'</p>';
    }
    function lineRow(c,ab){
      if(!c)return '';
      var ls=(c.linescores||[]).map(function(x){return '<td>'+esc(x.displayValue!=null?x.displayValue:(x.value!=null?x.value:''))+'</td>';}).join('');
      if(!ls)return '';
      var tot=c.score!=null?(typeof c.score==='object'?(c.score.displayValue||c.score.value||''):c.score):'';
      return '<tr><td>'+esc(ab)+'</td>'+ls+'<td><b>'+esc(tot)+'</b></td></tr>';
    }
    var lr=lineRow(ct.away,awayAb)+lineRow(ct.home,homeAb);
    if(lr){
      var n=Math.max(((ct.away||{}).linescores||[]).length,((ct.home||{}).linescores||[]).length);
      var heads='';for(var i=1;i<=n;i++)heads+='<th>'+i+'</th>';
      h+='<h4>By period</h4><table><tr><th></th>'+heads+'<th>T</th></tr>'+lr+'</table>';
    }
    var bt=(d.boxscore&&d.boxscore.teams)||[];
    function boxFor(ab,idx){
      return bt.filter(function(t){return t.team&&t.team.abbreviation===ab;})[0]||bt[idx]||null;
    }
    var ba=boxFor(awayAb,0),bh=boxFor(homeAb,1);
    if(ba&&bh&&ba.statistics&&bh.statistics){
      var hm={};bh.statistics.forEach(function(x){hm[x.name]=x;});
      var rows='';
      ba.statistics.forEach(function(x){
        if(rows.split('<tr>').length>13)return;
        var y=hm[x.name];if(!y)return;
        var lab=x.abbreviation||x.label||x.name;
        if(x.displayValue==null||y.displayValue==null)return;
        rows+='<tr><td>'+esc(lab)+'</td><td>'+esc(x.displayValue)+'</td><td>'+esc(y.displayValue)+'</td></tr>';
      });
      if(rows)h+='<h4>Team stats</h4><table><tr><th></th><th>'+esc(awayAb)+'</th><th>'+esc(homeAb)+'</th></tr>'+rows+'</table>';
    }
    var wpArr=d.winprobability||[];
    if(wpArr.length>2&&card.getAttribute('data-state')!=='pre'){
      var pts=wpArr.map(function(p,i){var v=p.homeWinPercentage;if(v>1)v=v/100;var x=(i/(wpArr.length-1)*100).toFixed(1);var y=(34-Math.max(0,Math.min(1,v))*32).toFixed(1);return x+','+y;}).join(' ');
      h+='<h4>Win probability</h4><svg class="ag-wpgraph" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="18" x2="100" y2="18" stroke="rgba(255,255,255,.35)" stroke-width=".6" stroke-dasharray="2 2"/><polyline points="'+pts+'" fill="none" stroke="#ffd782" stroke-width="1.6" stroke-linejoin="round"/></svg>'
        +'<div class="ag-wplab"><span>'+esc(awayAb)+'</span><span>'+esc(homeAb)+' win %</span></div>';
    }
    var sps=d.scoringPlays||[];
    if(sps.length){
      var sph='';
      sps.slice(-12).forEach(function(p){
        var clk=(p.period&&p.period.number?'P'+p.period.number+' ':'')+((p.clock&&p.clock.displayValue)||'');
        var sc=(p.awayScore!=null&&p.homeScore!=null)?' <b>'+esc(p.awayScore)+'–'+esc(p.homeScore)+'</b>':'';
        sph+='<p class="ag-play"><span>'+esc(clk)+'</span> '+esc(p.text||'')+sc+'</p>';
      });
      if(sph)h+='<h4>Scoring plays</h4>'+sph;
    }
    var leaders=d.leaders||[];
    if(leaders.length){
      var lh='';
      leaders.forEach(function(t){
        var ab=(t.team&&t.team.abbreviation)||'';
        (t.leaders||[]).slice(0,3).forEach(function(cat){
          var top=cat.leaders&&cat.leaders[0];if(!top||!top.athlete)return;
          lh+='<p class="ag-leader"><span>'+esc(ab)+' · '+esc(cat.displayName||cat.name||'')+':</span> <b>'+esc(top.athlete.displayName||top.athlete.shortName||'')+'</b> '+esc(top.displayValue||'')+'</p>';
        });
      });
      if(lh)h+='<h4>Leaders</h4>'+lh;
    }
    var venue=d.gameInfo&&d.gameInfo.venue;
    if(venue&&venue.fullName){
      var city=venue.address?[venue.address.city,venue.address.state].filter(Boolean).join(', '):'';
      h+='<h4>Venue</h4><p class="ag-venue">'+esc(venue.fullName)+(city?' · '+esc(city):'')+'</p>';
    }
    if(!h)h='<p class="ag-venue">Further stats post once the game is underway.</p>';
    var link=card.getAttribute('data-link');
    if(link)h+='<a class="ag-espn" href="'+esc(link)+'" target="_blank" rel="noopener">Full box score on ESPN →</a>';
    return h;
  }
  function setExpanded(card,open){
    var key=card.getAttribute('data-league')+':'+card.getAttribute('data-game-id');
    card.setAttribute('aria-expanded',open?'true':'false');
    var panel=card.querySelector('.ag-stats');
    if(!open){expanded[key]=false;if(panel)panel.hidden=true;return;}
    expanded[key]=true;
    if(window.__dnOpenGameSheet){window.__dnOpenGameSheet(card,function(){return fetchSummary(card.getAttribute('data-league'),card.getAttribute('data-game-id'),card.getAttribute('data-state')).then(function(d){return statsHtml(d,card);});});return;}
    if(!panel){panel=document.createElement('div');panel.className='ag-stats';card.appendChild(panel);}
    panel.hidden=false;
    panel.innerHTML='<p class="ag-venue">Loading stats…</p>';
    fetchSummary(card.getAttribute('data-league'),card.getAttribute('data-game-id'),card.getAttribute('data-state')).then(function(d){
      if(card.getAttribute('aria-expanded')==='true')panel.innerHTML=statsHtml(d,card);
    });
  }
  function scan(){
    document.querySelectorAll('#view-sports .agame-fx[data-game-id]').forEach(function(card){
      var lg=card.querySelector('.ag-lg');
      if(lg&&!lg.querySelector('.ag-chev')){var ch=document.createElement('span');ch.className='ag-chev';ch.textContent='▾';lg.appendChild(ch);}
      applyLiveWP(card);
      var key=card.getAttribute('data-league')+':'+card.getAttribute('data-game-id');
      if(expanded[key]&&card.getAttribute('aria-expanded')!=='true')setExpanded(card,true);
    });
  }
  document.addEventListener('click',function(ev){
    var card=ev.target&&ev.target.closest?ev.target.closest('#view-sports .agame-fx[data-game-id]'):null;
    if(!card)return;
    if(ev.target.closest('.ag-stats a'))return;
    setExpanded(card,card.getAttribute('aria-expanded')!=='true');
  });
  document.addEventListener('keydown',function(ev){
    if(ev.key!=='Enter'&&ev.key!==' ')return;
    var card=ev.target&&ev.target.classList&&ev.target.classList.contains('agame-fx')?ev.target:null;
    if(!card)return;
    ev.preventDefault();
    setExpanded(card,card.getAttribute('aria-expanded')!=='true');
  });
  var scanT=null;
  function queueScan(){if(scanT)return;scanT=setTimeout(function(){scanT=null;scan();},60);}
  if(window.MutationObserver){
    new MutationObserver(queueScan).observe(document.documentElement,{childList:true,subtree:true});
  }
  setInterval(scan,10000);scan();
  window.__dnFx={grad:grad,winLine:winLine};
})();

;

(function(){
  var TEAM_IDS=(window.__dnTeams?window.__dnTeams.favs('nba'):{'13':1,'21':1}); /* favorites for pinning/stars: My Teams picks, Derek's defaults (Lakers & Suns) otherwise */
  // Canonical logo slug per ESPN team id — verified for all 30 teams.
  // Logos are ALWAYS built from the team id, never taken from a feed's
  // logo/logos field (scoreboard uses a different variant than schedule
  // and standings, which is how broken logos slipped in before).
  var SLUG={'1':'atl','2':'bos','3':'no','4':'chi','5':'cle','6':'dal','7':'den','8':'det','9':'gs','10':'hou','11':'ind','12':'lac','13':'lal','14':'mia','15':'mil','16':'min','17':'bkn','18':'ny','19':'orl','20':'phi','21':'phx','22':'por','23':'sac','24':'sa','25':'okc','26':'utah','27':'wsh','28':'tor','29':'mem','30':'cha'};
  var ABBR={'1':'ATL','2':'BOS','3':'NO','4':'CHI','5':'CLE','6':'DAL','7':'DEN','8':'DET','9':'GS','10':'HOU','11':'IND','12':'LAC','13':'LAL','14':'MIA','15':'MIL','16':'MIN','17':'BKN','18':'NY','19':'ORL','20':'PHI','21':'PHX','22':'POR','23':'SAC','24':'SA','25':'OKC','26':'UTA','27':'WSH','28':'TOR','29':'MEM','30':'CHA'};
  function logoUrl(id){var s=SLUG[String(id||'')];return s?'https://a.espncdn.com/i/teamlogos/nba/500/'+s+'.png':'';}
  function logoAltUrl(id){var s=SLUG[String(id||'')];return s?'https://a.espncdn.com/i/teamlogos/nba/500-dark/'+s+'.png':'';}
  // Fallback so a broken "?" box NEVER shows: try the alternate ESPN
  // variant once, then swap the <img> for a team-initial badge.
  window.__logoErr=function(img){
    try{
      var step=img.getAttribute('data-step')||'0';
      if(step==='0'){img.setAttribute('data-step','1');var alt=img.getAttribute('data-alt');if(alt&&img.src!==alt){img.src=alt;return;}}
      if(step==='0'||step==='1'){var ab0=(img.getAttribute('data-abbr')||'').toLowerCase();var lg0=img.getAttribute('data-league')||'nba';if(ab0&&img.src.indexOf('/500-dark/')<0){img.setAttribute('data-step','2');img.src='https://a.espncdn.com/i/teamlogos/'+lg0+'/500-dark/'+ab0+'.png';return;}}
      var ab=img.getAttribute('data-abbr')||'NBA',sz=img.getAttribute('data-size')||'g';
      var sp=document.createElement('span');sp.className='tlogo-fb '+sz;sp.textContent=ab;sp.setAttribute('aria-label',ab+' logo unavailable');
      if(img.parentNode)img.parentNode.replaceChild(sp,img);
    }catch(e){try{img.style.display='none';}catch(_){}}
  };
  function logoImg(id,size,apiLogo){
    var u=logoUrl(id);
    if(!u){var fb=(apiLogo||'');if(!fb)return '<span class="tlogo-fb '+size+'">NBA</span>';return '<img src="'+fb+'" data-abbr="NBA" data-size="'+size+'" alt="" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';}
    var ab=ABBR[String(id||'')]||'NBA';
    var alt=logoAltUrl(id);
    if(apiLogo&&apiLogo.indexOf('https://a.espncdn.com/i/teamlogos/nba/500/')===0&&apiLogo!==u)alt=apiLogo;
    return '<img src="'+u+'" data-alt="'+alt+'" data-abbr="'+ab+'" data-size="'+size+'" alt="'+ab+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKey(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function todayKey(){return dayFmt.format(new Date());}
  function ydayKey(){var t=new Date();t.setDate(t.getDate()-1);return dayFmt.format(t);}
  function keyPlus(baseKey,n){var p=baseKey.split('-');var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+n));function z(x){return (x<10?'0':'')+x;}return d.getUTCFullYear()+'-'+z(d.getUTCMonth()+1)+'-'+z(d.getUTCDate());}
  /* Scoreboard order: favorites pinned first, then live games, then by start time. */
  function favFirstSort(list){return list.sort(function(a,b){var fa=involves(a)?0:1,fb=involves(b)?0:1;if(fa!==fb)return fa-fb;var sa=a.state==='in'?0:(a.state==='pre'?1:2),sb=b.state==='in'?0:(b.state==='pre'?1:2);if(sa!==sb)return sa-sb;return new Date(a.date)-new Date(b.date);});}
  /* Favorites: only ONE upcoming game per favorite team — the
     earliest one (the list is already favorites-first, by date).
     Extra upcoming games for the same favorite are dropped so they
     don't stack up before the other teams' games load; games with
     no favorite in them are never limited. A game between two
     favorites counts for both teams. */
  function oneUpcomingPerFav(list){
    var seen={};
    return list.filter(function(g){
      var favIds=g.teams.filter(function(t){return !!TEAM_IDS[t.id];}).map(function(t){return t.id;});
      if(!favIds.length)return true;
      if(favIds.some(function(id){return seen[id];}))return false;
      favIds.forEach(function(id){seen[id]=1;});
      return true;
    });
  }
  function timeStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  function dateStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'});}
  function norm(ev){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    var spread='';
    if(comp.odds&&comp.odds.length){spread=comp.odds[0].details||comp.odds[0].summary||'';}
    var ml=null;(comp.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    var teams=(comp.competitors||[]).map(function(c){
      var s=c.score,sv=null;
      if(s!=null){sv=(typeof s==='object')?(s.displayValue||(s.value!=null?String(Math.round(s.value)):'')):String(s);}
      var logo='';if(c.team&&c.team.logos&&c.team.logos.length)logo=c.team.logos[0].href||'';
      if(!logo&&c.team&&c.team.logo)logo=c.team.logo;
      // logo above is only a fallback candidate — teamCell() builds the
      // real src from the team id via logoImg() so every feed agrees.
      var rec='';if(c.records&&c.records.length)rec=c.records[0].summary||'';
      return{id:String((c.team&&c.team.id)||''),abbr:((c.team&&c.team.abbreviation)||''),name:(c.team&&(c.team.shortDisplayName||c.team.name))||'',full:(c.team&&(c.team.displayName))||'',logo:logo,score:sv,winner:!!c.winner,homeAway:c.homeAway||'',record:rec,color:(c.team&&c.team.color)||''};
    });
    var link='';(ev.links||[]).forEach(function(l){if(!link&&l.href&&l.href.indexOf('https://www.espn.com/nba/game/')===0)link=l.href;});
    return{id:String(ev.id||''),date:ev.date||comp.date||'',state:st.state||'',detail:st.detail||st.shortDetail||'',displayClock:(comp.status&&comp.status.displayClock)||'',period:(comp.status&&comp.status.period)||0,venue:(comp.venue&&comp.venue.fullName)||'',teams:teams,link:link,spread:spread,ml:ml};
  }
  function involves(g){return g&&g.teams.some(function(t){return !!TEAM_IDS[t.id];});}
  function teamCell(t,opp,g){
    var h='<div class="ateam">';
    h+=logoImg(t.id,'g',t.logo);
    h+=(t.abbr?'<span class="abbr">'+esc(t.abbr)+(TEAM_IDS[t.id]?' <span class="star" aria-label="favorite">★</span>':'')+'</span>':'')+'<span class="an">'+esc(t.name)+'</span>';
    h+='</div>';
    return h;
  }
  var recMap={};
  function sideVal(t,g){
    if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="aside score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</div>';
    return '<div class="aside">'+esc(t.record||recMap[t.id]||'')+'</div>';
  }
  function gameRow(g,bucket){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    var center='',sub='';
    if(g.state==='in'){center='<span class="live">● LIVE</span>';sub=esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');}
    else if(g.state==='post'){center='Final';sub=esc(dateStr(g.date));}
    else{center=esc(timeStr(g.date));sub=esc(dateStr(g.date));}
    var status=center+(sub?' · '+sub:'');
    var inner='<div class="ag-top"><span>'+status+'</span><span class="ag-lg">'+'NBA'+'</span></div>'+'<div class="ag-main"><div class="ag-side">'+teamCell(away,home,g)+sideVal(away,g)+'</div>'+'<div class="acenter"><div class="at ag-vs">vs</div>'+(window.__dnFx?window.__dnFx.winLine(g,away,home):'')+'</div>'+'<div class="ag-side">'+teamCell(home,away,g)+sideVal(home,g)+'</div></div>';
    var fx=window.__dnFx?' class="agame agame-fx" style="'+window.__dnFx.grad(away,home)+'"':' class="agame"';
    return '<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="nba" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-link="'+esc(g.link||'')+'" aria-label="'+esc((away.full||away.name)+' at '+(home.full||home.name))+'. Tap for stats">'+inner+'</div>';
  }
  var buckets={yesterday:[],today:[],upcoming:[]};
  var curDay='today';
  var emptyMsg={yesterday:'No NBA games yesterday.',today:'No NBA games today — tap Upcoming for the next games.',upcoming:'No upcoming NBA games found right now.'};
  function renderDay(){
    document.querySelectorAll('#view-sports [data-day]').forEach(function(b){b.setAttribute('aria-selected',b.getAttribute('data-day')===curDay?'true':'false');});
    var list=buckets[curDay]||[];
    var box=document.getElementById('appleGames');
    var st=document.getElementById('nbaLiveStatus');
    if(!box)return;
    if(list.length){box.innerHTML=list.map(function(g){return gameRow(g,curDay);}).join('');}
    else{box.innerHTML='<p class="anone">'+emptyMsg[curDay]+'</p>';}
  }
  document.querySelectorAll('#view-sports [data-day]').forEach(function(b){b.addEventListener('click',function(){curDay=b.getAttribute('data-day');renderDay();});});
  var loading=false;
  function loadGames(){
    if(loading)return;loading=true;
    var __nbaIds=(window.__dnTeams?window.__dnTeams.ids('nba'):['13','21']);
    var __schedPs=__nbaIds.map(function(id){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/'+id+'/schedule').catch(function(){return null;});});
    Promise.all(__schedPs).then(function(res){
      var byId={},order=[];
      function add(g){if(!g||!g.id)return;if(!byId[g.id])order.push(g.id);byId[g.id]=g;}
      res.forEach(function(d){((d&&d.events)||[]).forEach(function(ev){add(norm(ev));});});
      var tk0=todayKey();
      /* ALL teams: pull the league scoreboard for yesterday, today and
         the next 6 days — not just the favorites' schedules. */
      var dateParams={};dateParams[ydayKey().replace(/-/g,'')]=1;dateParams[tk0.replace(/-/g,'')]=1;
      for(var di=1;di<=6;di++){dateParams[keyPlus(tk0,di).replace(/-/g,'')]=1;}
      var sbPs=Object.keys(dateParams).map(function(dp){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+dp).catch(function(){return null;});});
      return Promise.all(sbPs).then(function(sbs){
        sbs.forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){var g=norm(ev);if(g)add(g);});});
        return {byId:byId,order:order};
      });
    }).then(function(ctx){
      loading=false;
      var byId=ctx.byId,order=ctx.order;
      var all=order.map(function(id){return byId[id];}); /* every team — favorites are pinned by favFirstSort, never filtered */
      var tk=todayKey(),yk=ydayKey();
      buckets.yesterday=favFirstSort(all.filter(function(g){return etKey(g.date)===yk;}));
      buckets.today=favFirstSort(all.filter(function(g){return etKey(g.date)===tk;}));
      buckets.upcoming=oneUpcomingPerFav(favFirstSort(all.filter(function(g){return g.state==='pre'&&etKey(g.date)>tk&&etKey(g.date)<=keyPlus(tk,6);})));
      var errEl=document.getElementById('nbaLiveErr');
      if(!all.length){if(errEl)errEl.hidden=false;var st=document.getElementById('nbaLiveStatus');return;}
      if(errEl)errEl.hidden=true;
      if(!buckets.today.length&&buckets.upcoming.length&&curDay==='today'){/* keep Today selected, honest empty state */}
      renderDay();
      var stamp=document.getElementById('nbaLiveStamp');
      if(stamp)stamp.textContent='Live data: ESPN · All NBA teams · Your favorites first · Times in Eastern · Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    }).catch(function(){loading=false;var e=document.getElementById('nbaLiveErr');if(e)e.hidden=false;});
  }
  function statMap(e){var m={};(e.stats||[]).forEach(function(s){m[s.name]=s;});return m;}
  function fmtPct(s){if(!s)return'';var v=s.displayValue||'';if(v.charAt(0)==='0'&&v.charAt(1)==='.')v=v.slice(1);return v;}
  function renderConf(entries,divMode){
    if(divMode){entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sb.winPercent||{}).value)||0)-(parseFloat((sa.winPercent||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0);});}
    else{entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sa.playoffSeed||{}).value)||99)-(parseFloat((sb.playoffSeed||{}).value)||99)||(parseFloat((sb.winPercent||{}).value)||0)-(parseFloat((sa.winPercent||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0);});}
    var h='<table class="stable"><thead><tr><th>Team</th><th></th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>Playoff %</th></tr></thead><tbody>';
    entries.forEach(function(e,i){
      var m=statMap(e),t=e.team||{};
      var apiLogo=(t.logos&&t.logos.length)?t.logos[0].href:'';
      var logoHtml=logoImg(t.id,'s',apiLogo);
      var gb=(m.gamesBehind||{}).displayValue||'';
      if(gb!==''&&parseFloat(gb)===0)gb='-';
      var seed=divMode?String(i+1):((m.playoffSeed||{}).displayValue||String(i+1));
      if(t.id)recMap[String(t.id)]=((m.wins||{}).displayValue||'')+'-'+((m.losses||{}).displayValue||'');
      var hl=TEAM_IDS[String(t.id||'')]?' class="hl"':'';
      var stTxt=((m.wins||{}).displayValue||'')+'-'+((m.losses||{}).displayValue||'')+' \u00b7 '+fmtPct(m.winPercent)+(gb&&gb!=='-'?' \u00b7 '+gb+' GB':' \u00b7 Leader');
      h+='<tr data-team-id="'+esc(String(t.id||''))+'" data-league="nba" data-team-name="'+esc(t.name||t.shortDisplayName||'')+'" data-stats="'+esc(stTxt)+'"'+hl+'><td class="rank">'+esc(seed)+'</td><td class="team">'+logoHtml+esc(t.name||t.shortDisplayName||'')+(TEAM_IDS[String(t.id||'')]?' <span class="star">★</span>':'')+'</td><td>'+esc((m.wins||{}).displayValue||'')+'</td><td>'+esc((m.losses||{}).displayValue||'')+'</td><td>'+esc(fmtPct(m.winPercent))+'</td><td>'+esc(gb)+'</td><td class="fpi">'+nbaPlayoffCell(t)+'</td></tr>';
    });
    return h+'</tbody></table>';
  }
  /* -- ESPN BPI playoff chances: same pattern as NFL FPI -- bpi.json is
     refreshed server-side by the BPI GitHub Action; fallback reads the
     BPI endpoint directly and parses by category NAME. A team whose %
     cannot be read shows a dash, never a guess. -- */
  var BPI_BY_ID={},BPI_BY_ABBR={};
  var NBA_CONF={west:null,east:null},NBA_DIVS=null;
  function bpiNum(v){if(v==null)return null;var n=parseFloat(v);if(isNaN(n)||n<0||n>100)return null;return Math.round(n*10)/10;}
  function bpiIngest(list){BPI_BY_ID={};BPI_BY_ABBR={};(list||[]).forEach(function(r){if(!r)return;var rec={playoff:bpiNum(r.playoff),winDiv:bpiNum(r.winDiv),top6:bpiNum(r.top6),playIn:bpiNum(r.playIn)};if(rec.playoff==null)return;if(r.id)BPI_BY_ID[String(r.id)]=rec;if(r.abbr)BPI_BY_ABBR[String(r.abbr).toUpperCase()]=rec;});}
  function parseBpiNames(d){var pn=[];((d&&d.categories)||[]).forEach(function(c){if(c&&c.name==='projections')pn=c.names||[];});var KM={probmakeplayoffs:'playoff',probwindiv:'winDiv',top6seed:'top6',playinchance:'playIn'};var out=[];((d&&d.teams)||[]).forEach(function(e){var tm=(e&&e.team)||{};var rec={id:String(tm.id||''),abbr:tm.abbreviation||''};((e&&e.categories)||[]).forEach(function(cat){if(!cat||cat.name!=='projections')return;var vals=cat.values||[];pn.forEach(function(nm,i){var k=KM[nm];if(k)rec[k]=(i<vals.length)?vals[i]:null;});});if(rec.playoff!=null)out.push(rec);});return out;}
  function bpiFor(t){if(!t)return null;return BPI_BY_ID[String(t.id||'')]||BPI_BY_ABBR[String(t.abbreviation||'').toUpperCase()]||null;}
  function nbaPlayoffCell(t){var r=bpiFor(t);if(!r||r.playoff==null)return '&mdash;';var x=Math.round(r.playoff*10)/10;return (x%1===0?String(Math.round(x)):String(x))+'%';}
  function drawNbaStandings(){[['west','standingsWest','westStatus'],['east','standingsEast','eastStatus']].forEach(function(cfg){var entries=NBA_CONF[cfg[0]];if(!entries)return;var box=document.getElementById(cfg[1]);var st=document.getElementById(cfg[2]);if(box){box.innerHTML=renderConf(entries);}});}
  function drawNbaDivisions(){var box=document.getElementById('nbaDivisions');var st=document.getElementById('nbaDivStatus');if(!box||!NBA_DIVS)return;box.innerHTML=NBA_DIVS.map(function(dv){return '<h3 class="div-h">'+esc(dv.name)+'</h3>'+renderConf(dv.entries,true);}).join('');}
  function loadBpi(){fetch('bpi.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){bpiIngest((d&&d.teams)||[]);drawNbaStandings();drawNbaDivisions();}).catch(function(){fetchJSON('https://site.web.api.espn.com/apis/fitt/v3/sports/basketball/nba/powerindex?region=us&lang=en').then(function(d){bpiIngest(parseBpiNames(d));drawNbaStandings();drawNbaDivisions();}).catch(function(){});});}
  function loadNbaDivisions(){fetchJSON('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?level=3').then(function(d){var out=[];(d.children||[]).forEach(function(ch){(ch.children||[]).forEach(function(dv){var ents=(dv.standings&&dv.standings.entries)||[];if(ents.length)out.push({name:dv.name||'',entries:ents});});});if(out.length){NBA_DIVS=out;drawNbaDivisions();}else{var st=document.getElementById('nbaDivStatus');}}).catch(function(){var st=document.getElementById('nbaDivStatus');});}
  document.querySelectorAll('[data-std^="nba:"]').forEach(function(b){b.addEventListener('click',function(){var mode=b.getAttribute('data-std').split(':')[1];document.querySelectorAll('[data-std^="nba:"]').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');});var wc=document.getElementById('nbaWestCard'),ec=document.getElementById('nbaEastCard'),dc=document.getElementById('nbaDivCard');if(wc)wc.hidden=(mode==='div');if(ec)ec.hidden=(mode==='div');if(dc)dc.hidden=(mode!=='div');});});
  function loadStandings(){
    fetchJSON('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings').then(function(d){
      (d.children||[]).forEach(function(ch){
        var entries=(ch.standings&&ch.standings.entries)||[];
        if(!entries.length)return;
        var isWest=(ch.name||'').indexOf('Western')>-1;
        NBA_CONF[isWest?'west':'east']=entries;
        var st=document.getElementById(isWest?'westStatus':'eastStatus');
        if(st&&!NBA_CONF[isWest?'west':'east'])st.textContent='Standings unavailable right now.';
      });
      if(!NBA_CONF.west){var sw=document.getElementById('westStatus');if(sw)sw.textContent='Standings unavailable right now.';}
      if(!NBA_CONF.east){var se=document.getElementById('eastStatus');if(se)se.textContent='Standings unavailable right now.';}
      drawNbaStandings();
      renderDay();
    }).catch(function(){
      ['westStatus','eastStatus'].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent='Couldn\u2019t load standings right now — reload to try again.';});
    });
  }
  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */
  var __nbaStarted=false,__nbaWatch=null;
  function __startnba(){if(__nbaStarted)return;__nbaStarted=true;if(__nbaWatch){clearInterval(__nbaWatch);__nbaWatch=null;}loadGames();loadStandings();loadBpi();loadNbaDivisions();}
  function __chknba(){var v=document.getElementById('view-sports');if(v&&v.classList.contains('pg-on'))__startnba();}
  __nbaWatch=setInterval(__chknba,2500);__chknba();
  if(window.requestIdleCallback)requestIdleCallback(__startnba,{timeout:1500});else setTimeout(__startnba,1500);
  setInterval(loadGames,60000);
})();


;

/* NFL + NHL — ALL teams on both scoreboards; favorites (NFL: Jaguars, Patriots, Saints, Eagles by default; NHL: any My Teams picks) are pinned first by the board sort, never used as a filter.
   Same Apple Sports pattern as the NBA module: logos built from the ESPN
   abbreviation slug, never from a feed logo field; badge fallback on error. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKey(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function keyPlus(baseKey,n){var p=baseKey.split('-');var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+n));function z(x){return (x<10?'0':'')+x;}return d.getUTCFullYear()+'-'+z(d.getUTCMonth()+1)+'-'+z(d.getUTCDate());}
  function todayKey(){return dayFmt.format(new Date());}
  function timeStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  function dateStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'});}
  function logoImg(league,abbr,size,fbAbbr){
    var s=(abbr||'').toLowerCase();
    if(!s)return '<span class="tlogo-fb '+size+'">?</span>';
    var u='https://a.espncdn.com/i/teamlogos/'+league+'/500/'+s+'.png';
    var alt='https://a.espncdn.com/i/teamlogos/'+league+'/500-dark/'+s+'.png';
    return '<img src="'+u+'" data-alt="'+alt+'" data-abbr="'+esc(fbAbbr||abbr)+'" data-league="'+league+'" data-size="'+size+'" alt="'+esc(fbAbbr||abbr)+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
  }
  function norm(ev,league){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    var spread='';
    if(comp.odds&&comp.odds.length){spread=comp.odds[0].details||comp.odds[0].summary||'';}
    var ml=null;(comp.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    var teams=(comp.competitors||[]).map(function(c){
      var s=c.score,sv=null;
      if(s!=null){sv=(typeof s==='object')?(s.displayValue||(s.value!=null?String(Math.round(s.value)):'')):String(s);}
      var rec='';if(c.records&&c.records.length)rec=c.records[0].summary||'';
      var t=c.team||{};
      return{id:String(t.id||''),abbr:t.abbreviation||'',name:t.shortDisplayName||t.name||'',full:t.displayName||'',score:sv,winner:!!c.winner,homeAway:c.homeAway||'',record:rec,color:t.color||''};
    });
    var linkPath={ncaaf:'college-football',ncaam:'mens-college-basketball'}[league]||league;
    var link='';(ev.links||[]).forEach(function(l){if(!link&&l.href&&l.href.indexOf('https://www.espn.com/'+linkPath+'/game/')===0)link=l.href;});
    return{id:String(ev.id||''),date:ev.date||comp.date||'',state:st.state||'',detail:st.detail||st.shortDetail||'',displayClock:(comp.status&&comp.status.displayClock)||'',period:(comp.status&&comp.status.period)||0,venue:(comp.venue&&comp.venue.fullName)||'',teams:teams,link:link,spread:spread,ml:ml};
  }
  function makeBoard(cfg){
    var recMap={};
    var buckets={yesterday:[],today:[],upcoming:[]};
    var curDay='today';
    function teamCell(t,opp,g){
      var h='<div class="ateam">'+logoImg(cfg.logoLeague||cfg.league,cfg.logoById?t.id:t.abbr,'g',t.abbr);
      h+=(t.abbr?'<span class="abbr">'+esc(t.abbr)+(cfg.favs[t.id]?' <span class="star" aria-label="favorite">★</span>':'')+'</span>':'')+'<span class="an">'+esc(t.name)+'</span>';
      h+='</div>';
      return h;
    }
    function sideVal(t,g){
      if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="aside score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</div>';
      return '<div class="aside">'+esc(t.record||recMap[t.id]||'')+'</div>';
    }
    function gameRow(g,bucket){
      var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
      var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
      var center='',sub='';
      if(g.state==='in'){center='<span class="live">● LIVE</span>';sub=esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');}
      else if(g.state==='post'){center='Final';sub=esc(dateStr(g.date));}
      else{
        /* Every sport, every tab: an upcoming game shows its time on
           top and its DATE directly under it — even when a spread
           exists (the spread follows the date) and even when the
           game is today. */
        center=esc(timeStr(g.date));sub=esc(dateStr(g.date));
      }
      var status=center+(sub?' · '+sub:'');
    var inner='<div class="ag-top"><span>'+status+'</span><span class="ag-lg">'+esc(cfg.label||String(cfg.league||'').toUpperCase())+'</span></div>'+'<div class="ag-main"><div class="ag-side">'+teamCell(away,home,g)+sideVal(away,g)+'</div>'+'<div class="acenter"><div class="at ag-vs">vs</div>'+(window.__dnFx?window.__dnFx.winLine(g,away,home):'')+'</div>'+'<div class="ag-side">'+teamCell(home,away,g)+sideVal(home,g)+'</div></div>';
      var fx=window.__dnFx?' class="agame agame-fx" style="'+window.__dnFx.grad(away,home)+'"':' class="agame"';
      return '<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="'+esc(cfg.league)+'" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-link="'+esc(g.link||'')+'" aria-label="'+esc((away.full||away.name)+' at '+(home.full||home.name))+'. Tap for stats">'+inner+'</div>';
    }
    /* Scoreboard order: favorites pinned first, then live games, then by start time. */
    function favRank(g){return g.teams.some(function(t){return !!cfg.favs[t.id];})?0:1;}
    function stateRank(g){return g.state==='in'?0:(g.state==='pre'?1:2);}
    function sortGames(list){return list.sort(function(a,b){var d=favRank(a)-favRank(b);if(d)return d;d=stateRank(a)-stateRank(b);if(d)return d;return new Date(a.date)-new Date(b.date);});}
    /* Favorites: only ONE upcoming game per favorite team — the
       earliest one (the list is already favorites-first, by date).
       Extra upcoming games for the same favorite are dropped so they
       don't stack up before the other teams' games load; games with
       no favorite in them are never limited. A game between two
       favorites counts for both teams. */
    function oneUpcomingPerFav(list){
      var seen={};
      return list.filter(function(g){
        var favIds=g.teams.filter(function(t){return !!cfg.favs[t.id];}).map(function(t){return t.id;});
        if(!favIds.length)return true;
        if(favIds.some(function(id){return seen[id];}))return false;
        favIds.forEach(function(id){seen[id]=1;});
        return true;
      });
    }
    function renderDay(){
      document.querySelectorAll('#view-sports [data-'+cfg.prefix+'-day]').forEach(function(b){b.setAttribute('aria-selected',b.getAttribute('data-'+cfg.prefix+'-day')===curDay?'true':'false');});
      var box=document.getElementById(cfg.gamesId);if(!box)return;
      var st=document.getElementById(cfg.statusId);
      var list=buckets[curDay]||[];
      if(list.length){box.innerHTML=list.map(function(g){return gameRow(g,curDay);}).join('');}
      else{box.innerHTML='<p class="anone">'+cfg.emptyMsg[curDay]+'</p>';}
      
    }
    document.querySelectorAll('#view-sports [data-'+cfg.prefix+'-day]').forEach(function(b){b.addEventListener('click',function(){curDay=b.getAttribute('data-'+cfg.prefix+'-day');renderDay();});});
    return {buckets:buckets,recMap:recMap,renderDay:renderDay,
      fill:function(all){
        var tk=todayKey(),yk=keyPlus(tk,-1);
        buckets.yesterday=sortGames(all.filter(function(g){return etKey(g.date)===yk;}));
        buckets.today=sortGames(all.filter(function(g){return etKey(g.date)===tk;}));
        buckets.upcoming=oneUpcomingPerFav(sortGames(all.filter(function(g){return g.state==='pre'&&etKey(g.date)>tk;}))).slice(0,cfg.upcomingMax||8);
        renderDay();
      }};
  }
  function statMap(e){var m={};(e.stats||[]).forEach(function(s){m[s.name]=s;});return m;}
  function fmtPct(s){if(!s)return'';var v=s.displayValue||'';if(v.charAt(0)==='0'&&v.charAt(1)==='.')v=v.slice(1);return v;}
  function sv(m,k){return (m[k]||{}).displayValue||'';}

  /* ---------------- NFL ---------------- */
  var NFL_FAVS=(window.__dnTeams?window.__dnTeams.favs('nfl'):{'30':1,'17':1,'18':1,'21':1});
  var nflBoard=makeBoard({league:'nfl',prefix:'nfl',favs:NFL_FAVS,gamesId:'nflGames',statusId:'nflLiveStatus',upcomingMax:32,showDateUnderTime:true,
    emptyMsg:{yesterday:'No NFL games yesterday.',today:'No NFL games today — tap Upcoming for the next games.',upcoming:'No upcoming NFL games found right now.'}});
  var nflLoading=false;
  /* All NFL teams are included — NFL_FAVS only pins favorites to the top (board sort + stars). */
  function loadNflGames(){
    if(nflLoading)return;nflLoading=true;
    var schedPs=Object.keys(NFL_FAVS).map(function(id){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/'+id+'/schedule').catch(function(){return null;});});
    var curSbP=fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard').catch(function(){return null;});
    Promise.all(schedPs.concat([curSbP])).then(function(res){
      var curSb=res[res.length-1];
      var wk=(curSb&&curSb.week&&curSb.week.number)||0;
      var wl=document.getElementById('nflWeekLabel');
      if(wl)wl.textContent=wk?('Week '+wk):'2026 season';
      var byId={},order=[];
      function add(g){if(!g||!g.id)return;if(!byId[g.id])order.push(g.id);byId[g.id]=g;}
      res.slice(0,schedPs.length).forEach(function(d){((d&&d.events)||[]).forEach(function(ev){add(norm(ev,'nfl'));});});
      if(curSb)((curSb&&curSb.events)||[]).forEach(function(ev){var g=norm(ev,'nfl');if(g)add(g);});
      var weekPs=[];
      if(wk){[wk-1,wk+1].forEach(function(w){if(w>=1&&w<=18)weekPs.push(fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?week='+w+'&seasontype=2').catch(function(){return null;}));});}
      return Promise.all(weekPs).then(function(sbs){
        sbs.forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){var g=norm(ev,'nfl');if(g)add(g);});});
        return {byId:byId,order:order};
      });
    }).then(function(ctx){
      nflLoading=false;
      var all=ctx.order.map(function(id){return ctx.byId[id];}); /* every NFL team */
      var errEl=document.getElementById('nflLiveErr');
      if(!all.length){if(errEl)errEl.hidden=false;var st=document.getElementById('nflLiveStatus');return;}
      if(errEl)errEl.hidden=true;
      nflBoard.fill(all);
      var stamp=document.getElementById('nflLiveStamp');
      if(stamp)stamp.textContent='Live data: ESPN · All NFL teams · Your favorites first · Times in Eastern · Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    }).catch(function(){nflLoading=false;var e=document.getElementById('nflLiveErr');if(e)e.hidden=false;});
  }
  var NFL_ENTRIES={afc:null,nfc:null};
  var NFL_SEEDS={afc:[],nfc:[]};
  function renderNflConf(entries,confKey,divMode){
    if(divMode){entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sb.winPercent||{}).value)||0)-(parseFloat((sa.winPercent||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0);});}
    else{entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sa.playoffSeed||{}).value)||99)-(parseFloat((sb.playoffSeed||{}).value)||99)||(parseFloat((sb.winPercent||{}).value)||0)-(parseFloat((sa.winPercent||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0);});}
    var seeds=[];
    var h='<table class="stable"><thead><tr><th>Team</th><th></th><th>W</th><th>L</th><th>T</th><th>PCT</th><th>Playoff %</th></tr></thead><tbody>';
    entries.forEach(function(e,i){
      var m=statMap(e),t=e.team||{};
      var seed=divMode?String(i+1):(sv(m,'playoffSeed')||String(i+1));
      var seedN=parseInt(seed,10)||(i+1);
      if(!divMode&&seedN>=1&&seedN<=7)seeds.push({seed:seedN,id:String(t.id||''),abbr:t.abbreviation||'',name:t.name||t.shortDisplayName||''});
      if(t.id)nflBoard.recMap[String(t.id)]=sv(m,'wins')+'-'+sv(m,'losses')+((sv(m,'ties')&&sv(m,'ties')!=='0')?'-'+sv(m,'ties'):'');
      var hl=NFL_FAVS[String(t.id||'')]?' class="hl"':'';
      var stTxt=sv(m,'wins')+'-'+sv(m,'losses')+((sv(m,'ties')&&sv(m,'ties')!=='0')?'-'+sv(m,'ties'):'')+' \u00b7 '+fmtPct(m.winPercent);
      h+='<tr data-team-id="'+esc(String(t.id||''))+'" data-league="nfl" data-team-name="'+esc(t.name||t.shortDisplayName||'')+'" data-stats="'+esc(stTxt)+'"'+hl+'><td class="rank">'+esc(seed)+'</td><td class="team">'+logoImg('nfl',t.abbreviation,'s')+esc(t.name||t.shortDisplayName||'')+(NFL_FAVS[String(t.id||'')]?' <span class="star">★</span>':'')+'</td><td>'+esc(sv(m,'wins'))+'</td><td>'+esc(sv(m,'losses'))+'</td><td>'+esc(sv(m,'ties'))+'</td><td>'+esc(fmtPct(m.winPercent))+'</td><td class="fpi">'+playoffPctCell(t)+'</td></tr>';
    });
    seeds.sort(function(a,b){return a.seed-b.seed;});
    if(confKey)NFL_SEEDS[confKey]=seeds;
    return h+'</tbody></table>';
  }
  function drawNflStandings(){
    ['afc','nfc'].forEach(function(k){
      var entries=NFL_ENTRIES[k];if(!entries)return;
      var box=document.getElementById(k==='afc'?'standingsAfc':'standingsNfc');
      var st=document.getElementById(k==='afc'?'nflAfcStatus':'nflNfcStatus');
      if(box){box.innerHTML=renderNflConf(entries,k);}
    });
  }

  /* ---- ESPN FPI playoff chances: read from fpi.json, a same-origin
     file refreshed SERVER-SIDE by the FPI GitHub Action (browsers cannot
     reliably read the FPI endpoint, and the old label-based parser
     misread it anyway). Fallback: fetch the FPI endpoint directly and
     parse by category NAME (probmakeplayoffs etc.) — never by display
     label. A team whose % cannot be read shows a dash, never a guess. ---- */
  var FPI_BY_ID={}, FPI_BY_ABBR={}, fpiOk=false;
  function fpiNum(v){if(v==null)return null;var n=parseFloat(v);if(isNaN(n)||n<0||n>100)return null;return Math.round(n*10)/10;}
  function fpiIngest(list){
    FPI_BY_ID={};FPI_BY_ABBR={};
    (list||[]).forEach(function(r){
      if(!r)return;
      var rec={playoff:fpiNum(r.playoff),makeDiv:fpiNum(r.makeDiv),makeConf:fpiNum(r.makeConf),makeSB:fpiNum(r.makeSB),winTitle:fpiNum(r.winTitle),winConf:fpiNum(r.winConf),winDiv:fpiNum(r.winDiv)};
      if(rec.playoff==null&&rec.winTitle==null)return;
      if(r.id)FPI_BY_ID[String(r.id)]=rec;
      if(r.abbr)FPI_BY_ABBR[String(r.abbr).toUpperCase()]=rec;
    });
    fpiOk=Object.keys(FPI_BY_ID).length>0||Object.keys(FPI_BY_ABBR).length>0;
  }
  function parseFpiNames(d){
    var projNames=[];
    ((d&&d.categories)||[]).forEach(function(c){if(c&&c.name==='projections')projNames=c.names||[];});
    var KM={probmakeplayoffs:'playoff',probmakedivplayoffs:'makeDiv',probmakeconfchamp:'makeConf',probmaketitlegame:'makeSB',probwintitle:'winTitle',probwinconf:'winConf',probwindiv:'winDiv'};
    var out=[];
    ((d&&d.teams)||[]).forEach(function(e){
      var tm=(e&&e.team)||{};var rec={id:String(tm.id||''),abbr:tm.abbreviation||''};
      ((e&&e.categories)||[]).forEach(function(cat){
        if(!cat||cat.name!=='projections')return;
        var vals=cat.values||[];
        projNames.forEach(function(nm,i){var k=KM[nm];if(k)rec[k]=(i<vals.length)?vals[i]:null;});
      });
      if(rec.playoff!=null)out.push(rec);
    });
    return out;
  }
  function fpiFor(t){
    if(!t)return null;
    return FPI_BY_ID[String(t.id||'')]||FPI_BY_ABBR[String(t.abbreviation||t.abbr||'').toUpperCase()]||null;
  }
  function fmtFpiPct(v){
    if(v==null)return '&mdash;';
    var x=Math.round(v*10)/10;
    return (x%1===0?String(Math.round(x)):String(x))+'%';
  }
  function playoffPctCell(t){
    var r=fpiFor(t);
    if(!r||r.playoff==null)return '&mdash;';
    return fmtFpiPct(r.playoff);
  }
  function loadFpi(){
    fetch('fpi.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
      fpiIngest((d&&d.teams)||[]);
      if(!fpiOk)throw new Error('fpi.json empty');
      drawNflStandings();drawNflDivisions();
      renderBracket();
    }).catch(function(){
      fetchJSON('https://site.web.api.espn.com/apis/fitt/v3/sports/football/nfl/powerindex?region=us&lang=en').then(function(d){
        fpiIngest(parseFpiNames(d));
        drawNflStandings();drawNflDivisions();
        renderBracket();
      }).catch(function(){fpiOk=false;renderBracket();});
    });
  }
  /* ---- Projected playoff bracket (visual): seeds are the live ESPN
     standings seeds; each matchup advances the team with the higher FPI
     chance to reach the NEXT round (from fpi.json). Columns run Wild
     Card -> Divisional -> Conference Championship -> Super Bowl ->
     Champion. All logos are small fixed-size (24px, 30px for the
     champion) via the .brk- CSS — never full-width. If FPI is
     unavailable, only the seeded Wild Card matchups are shown and no
     winner is projected. ---- */
  function advTeam(a,b,key){
    if(!a)return b;if(!b)return a;
    var ra=fpiFor(a),rb=fpiFor(b);
    function val(r){if(!r)return null;if(r[key]!=null)return r[key];if(r.playoff!=null)return r.playoff;if(r.winTitle!=null)return r.winTitle;return null;}
    var va=val(ra),vb=val(rb);
    if(va==null&&vb==null)return a.seed<b.seed?a:b;
    if(va==null)return b;
    if(vb==null)return a;
    return va>=vb?a:b;
  }
  function confBracket(seeds){
    var bySeed={};seeds.forEach(function(x){bySeed[x.seed]=x;});
    var wc=[[bySeed[2],bySeed[7]],[bySeed[3],bySeed[6]],[bySeed[4],bySeed[5]]];
    var wcW=wc.map(function(pr){return advTeam(pr[0],pr[1],'makeDiv');});
    var rem=wcW.slice().sort(function(x,y){return y.seed-x.seed;});
    var div=[[bySeed[1],rem[0]],[rem[1],rem[2]]];
    var divW=div.map(function(pr){return advTeam(pr[0],pr[1],'makeConf');});
    var conf=[[divW[0],divW[1]]];
    var champ=advTeam(divW[0],divW[1],'makeSB');
    return{bye:bySeed[1],wc:wc,wcW:wcW,div:div,divW:divW,conf:conf,champ:champ};
  }
  function brkRow(x,isWin){
    if(!x)return '<div class="brk-trow"><span class="brk-seed">–</span><span class="brk-tname">TBD</span></div>';
    return '<div class="brk-trow'+(isWin?' win':'')+'"><span class="brk-seed">'+x.seed+'</span>'+logoImg('nfl',x.abbr,'s')+'<span class="brk-tname">'+esc(x.name)+'</span>'+(isWin?'<span class="brk-adv">›</span>':'')+'</div>';
  }
  function brkMatch(pr,winner){
    if(!pr)return '<div class="brk-match tbd">'+brkRow(null,false)+brkRow(null,false)+'</div>';
    return '<div class="brk-match">'+brkRow(pr[0],!!winner&&winner===pr[0])+brkRow(pr[1],!!winner&&winner===pr[1])+'</div>';
  }
  function brkBye(x){
    if(!x)return '';
    return '<div class="brk-bye2">'+brkRow(x,false)+'</div>';
  }
  function renderBracket(){
    var box=document.getElementById('nflBracket');if(!box)return;
    var st=document.getElementById('nflBracketStatus');
    var afc=NFL_SEEDS.afc,nfc=NFL_SEEDS.nfc;
    if(!afc||afc.length<7||!nfc||nfc.length<7){
      
      box.innerHTML='';
      return;
    }
    function seedOnly(seeds){
      var bySeed={};seeds.forEach(function(x){bySeed[x.seed]=x;});
      return{bye:bySeed[1],wc:[[bySeed[2],bySeed[7]],[bySeed[3],bySeed[6]],[bySeed[4],bySeed[5]]],wcW:[null,null,null],div:[null,null],divW:[null,null],conf:[null],champ:null};
    }
    var sim=fpiOk;
    var A=sim?confBracket(afc):seedOnly(afc);
    var N=sim?confBracket(nfc):seedOnly(nfc);
    if(st)st.textContent=sim?'':'Seeded from the live ESPN standings. FPI chances are unavailable right now, so no winners are projected.';
    function col(title,afcHtml,nfcHtml){
      return '<div class="brk-col"><p class="brk-colh">'+title+'</p><p class="brk-conflab">AFC</p>'+afcHtml+'<p class="brk-conflab">NFC</p>'+nfcHtml+'</div>';
    }
    function confGames(B,games,winners){
      return games.map(function(pr,i){return brkMatch(pr,sim?winners[i]:null);}).join('');
    }
    var wcHtmlA=brkBye(A.bye)+confGames(A,A.wc,A.wcW);
    var wcHtmlN=brkBye(N.bye)+confGames(N,N.wc,N.wcW);
    var divHtmlA=confGames(A,A.div,A.divW), divHtmlN=confGames(N,N.div,N.divW);
    var ccHtmlA=brkMatch(A.conf[0],sim?A.champ:null), ccHtmlN=brkMatch(N.conf[0],sim?N.champ:null);
    var sbW=sim?advTeam(A.champ,N.champ,'winTitle'):null;
    var sbHtml=brkMatch(sim?[A.champ,N.champ]:null,sbW);
    var champHtml=sim?('<div class="brk-champ"><p class="brk-champlab">🏆 Projected Champion</p>'+brkRow(sbW,true)+'</div>'):'<div class="brk-match tbd">'+brkRow(null,false)+'</div>';
    var h='<div class="brk-scroll"><div class="brk-flex">'
      +col('Wild Card',wcHtmlA,wcHtmlN)
      +col('Divisional',divHtmlA,divHtmlN)
      +col('Conf. Champ',ccHtmlA,ccHtmlN)
      +col('Super Bowl','',sbHtml)
      +'<div class="brk-col"><p class="brk-colh">Champion</p>'+champHtml+'</div>'
      +'</div></div>';
    box.innerHTML=h;
  }

  var NFL_DIVS=null;
  function drawNflDivisions(){var box=document.getElementById('nflDivisions');var st=document.getElementById('nflDivStatus');if(!box||!NFL_DIVS)return;box.innerHTML=NFL_DIVS.map(function(dv){return '<h3 class="div-h">'+esc(dv.name)+'</h3>'+renderNflConf(dv.entries,null,true);}).join('');}
  function loadNflDivisions(){fetchJSON('https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3').then(function(d){var out=[];(d.children||[]).forEach(function(ch){(ch.children||[]).forEach(function(dv){var ents=(dv.standings&&dv.standings.entries)||[];if(ents.length)out.push({name:dv.name||'',entries:ents});});});if(out.length){NFL_DIVS=out;drawNflDivisions();}else{var st=document.getElementById('nflDivStatus');}}).catch(function(){var st=document.getElementById('nflDivStatus');});}
  document.querySelectorAll('[data-std^="nfl:"]').forEach(function(b){b.addEventListener('click',function(){var mode=b.getAttribute('data-std').split(':')[1];document.querySelectorAll('[data-std^="nfl:"]').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');});var ac=document.getElementById('nflAfcCard'),nc=document.getElementById('nflNfcCard'),dc=document.getElementById('nflDivCard');if(ac)ac.hidden=(mode==='div');if(nc)nc.hidden=(mode==='div');if(dc)dc.hidden=(mode!=='div');});});
  function loadNflStandings(){
    fetchJSON('https://site.api.espn.com/apis/v2/sports/football/nfl/standings').then(function(d){
      (d.children||[]).forEach(function(ch){
        var entries=(ch.standings&&ch.standings.entries)||[];
        if(!entries.length)return;
        var isAfc=(ch.name||'').indexOf('American')>-1;
        NFL_ENTRIES[isAfc?'afc':'nfc']=entries;
      });
      if(!NFL_ENTRIES.afc){var s1=document.getElementById('nflAfcStatus');if(s1)s1.textContent='Standings unavailable right now.';}
      if(!NFL_ENTRIES.nfc){var s2=document.getElementById('nflNfcStatus');if(s2)s2.textContent='Standings unavailable right now.';}
      drawNflStandings();drawNflDivisions();
      renderBracket();
      nflBoard.renderDay();
    }).catch(function(){
      ['nflAfcStatus','nflNfcStatus'].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent='Couldn\u2019t load standings right now \u2014 reload to try again.';});
      renderBracket();
    });
  }

  /* ---------------- NHL ---------------- */
  var nhlBoard=makeBoard({league:'nhl',prefix:'nhl',favs:(window.__dnTeams?window.__dnTeams.favs('nhl'):{}),gamesId:'nhlGames',statusId:'nhlLiveStatus',upcomingMax:48,showDateUnderTime:true,
    emptyMsg:{yesterday:'No NHL games yesterday.',today:'No NHL games today — tap Upcoming for the next games.',upcoming:'No upcoming NHL games found right now.'}});
  var nhlLoading=false;
  function loadNhlGames(){
    if(nhlLoading)return;nhlLoading=true;
    var tk=todayKey();
    var keys=[keyPlus(tk,-1),tk,keyPlus(tk,1),keyPlus(tk,2),keyPlus(tk,3)];
    var ps=keys.map(function(k){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates='+k.replace(/-/g,'')).catch(function(){return null;});});
    Promise.all(ps).then(function(sbs){
      nhlLoading=false;
      var byId={},order=[];
      sbs.forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){var g=norm(ev,'nhl');if(!g||!g.id)return;if(!byId[g.id])order.push(g.id);byId[g.id]=g;});});
      var all=order.map(function(id){return byId[id];});
      /* All NHL teams stay in — the board sort pins any picked favorites first; picks no longer filter the list. */
      var errEl=document.getElementById('nhlLiveErr');
      if(!all.length){if(errEl)errEl.hidden=false;var st=document.getElementById('nhlLiveStatus');return;}
      if(errEl)errEl.hidden=true;
      nhlBoard.fill(all);
      var stamp=document.getElementById('nhlLiveStamp');
      if(stamp)stamp.textContent='Live data: ESPN · All NHL teams · Your favorites first · Times in Eastern · Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    }).catch(function(){nhlLoading=false;var e=document.getElementById('nhlLiveErr');if(e)e.hidden=false;});
  }
  function renderNhlConf(entries){
    entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sa.playoffSeed||{}).value)||99)-(parseFloat((sb.playoffSeed||{}).value)||99)||(parseFloat((sb.points||{}).value)||0)-(parseFloat((sa.points||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0);});
    var h='<table class="stable"><thead><tr><th>Team</th><th></th><th>W</th><th>L</th><th>OTL</th><th>PTS</th></tr></thead><tbody>';
    entries.forEach(function(e,i){
      var m=statMap(e),t=e.team||{};
      var seed=sv(m,'playoffSeed')||String(i+1);
      if(t.id)nhlBoard.recMap[String(t.id)]=sv(m,'wins')+'-'+sv(m,'losses')+'-'+sv(m,'otLosses');
      var hl='';
      var stTxt=sv(m,'wins')+'-'+sv(m,'losses')+'-'+sv(m,'otLosses')+' \u00b7 '+sv(m,'points')+' pts';
      h+='<tr data-team-id="'+esc(String(t.id||''))+'" data-league="nhl" data-team-name="'+esc(t.name||t.shortDisplayName||'')+'" data-stats="'+esc(stTxt)+'"'+hl+'><td class="rank">'+esc(seed)+'</td><td class="team">'+logoImg('nhl',t.abbreviation,'s')+esc(t.name||t.shortDisplayName||'')+'</td><td>'+esc(sv(m,'wins'))+'</td><td>'+esc(sv(m,'losses'))+'</td><td>'+esc(sv(m,'otLosses'))+'</td><td>'+esc(sv(m,'points'))+'</td></tr>';
    });
    return h+'</tbody></table>';
  }
  function nhlStandingsFallback(){
    ['nhlEastStatus','nhlWestStatus'].forEach(function(id){var el=document.getElementById(id);if(el)el.innerHTML='Standings unavailable right now — see the <a href="https://www.nhl.com/standings" target="_blank" rel="noopener" style="color:#9fc0ff;text-decoration:underline">NHL.com standings</a>.';});
  }
  function loadNhlStandings(){
    fetchJSON('https://site.api.espn.com/apis/v2/sports/hockey/nhl/standings').then(function(d){
      var found={east:false,west:false};
      (d.children||[]).forEach(function(ch){
        var entries=(ch.standings&&ch.standings.entries)||[];
        if(!entries.length)return;
        var isWest=(ch.name||'').indexOf('Western')>-1;
        var box=document.getElementById(isWest?'nhlStandingsWest':'nhlStandingsEast');
        var st=document.getElementById(isWest?'nhlWestStatus':'nhlEastStatus');
        if(box){box.innerHTML=renderNhlConf(entries);found[isWest?'west':'east']=true;}
      });
      if(!found.east||!found.west)nhlStandingsFallback();
      nhlBoard.renderDay();
    }).catch(nhlStandingsFallback);
  }

  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */

  /* ---------------- Syracuse featured college teams ----------------
     Derek correction (Dec 16, 2026): no college-sports listings and
     no other college teams. One featured Syracuse panel containing
     only Syracuse football and Syracuse men's basketball (ESPN team
     id 183 in both). Internal ncaaf/ncaam keys remain only so the
     shared tap-stats/win-chance helpers hit the right ESPN summary
     endpoints; they are not shown as leagues. */
  var SYR_ID='183';
  var SYR_CFG=[
    {key:'ncaaf',sport:'Football',path:'football/college-football',group:'1',featuredId:'syrFootballFeatured',scheduleId:'syrFootballSchedule',statusId:'syrFootballStatus',stampId:'syrFootballStamp',recordId:'syrFootballRecord'},
    {key:'ncaam',sport:'Basketball',path:'basketball/mens-college-basketball',group:'2',featuredId:'syrBasketballFeatured',scheduleId:'syrBasketballSchedule',statusId:'syrBasketballStatus',stampId:'syrBasketballStamp',recordId:'syrBasketballRecord'}
  ];
  var syrLoading={},syrLive={};
  function isSyracuseGame(g){return !!g&&g.teams&&g.teams.some(function(t){return String(t.id)===SYR_ID;});}
  function filterSyracuseGames(list){return (list||[]).filter(isSyracuseGame);}
  function syrSides(g){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    return{away:away,home:home};
  }
  function pickSyracuseFeatured(list){
    var games=filterSyracuseGames(list).slice().sort(function(a,b){return new Date(a.date)-new Date(b.date);});
    if(!games.length)return null;
    var tk=todayKey();
    return games.filter(function(g){return g.state==='in';})[0]
      ||games.filter(function(g){return etKey(g.date)===tk;})[0]
      ||games.filter(function(g){return g.state==='pre'&&new Date(g.date)>=Date.now()-3*3600000;})[0]
      ||games.filter(function(g){return g.state==='post';}).slice(-1)[0]
      ||games[games.length-1];
  }
  function syrRecord(games){
    var w=0,l=0;
    games.forEach(function(g){
      if(g.state!=='post')return;
      var me=g.teams.filter(function(t){return String(t.id)===SYR_ID;})[0];
      if(!me)return;
      if(me.winner)w++;else l++;
    });
    return (w||l)?(w+'–'+l):'—';
  }
  function syrTeamCell(t){
    return '<div class="ateam">'+logoImg('ncaa',t.id,'g',t.abbr)
      +(t.abbr?'<span class="abbr">'+esc(t.abbr)+(String(t.id)===SYR_ID?' <span class="star" aria-label="Syracuse">★</span>':'')+'</span>':'')
      +'<span class="an">'+esc(t.name)+'</span></div>';
  }
  function syrSideVal(t,g){
    if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="aside score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</div>';
    return '<div class="aside">'+esc(t.record||'')+'</div>';
  }
  function syrFeaturedLabel(g){
    if(g.state==='in')return '● Live now';
    if(etKey(g.date)===todayKey())return g.state==='post'?'Today · Final':'Today';
    return g.state==='pre'?'Next game':'Latest result';
  }
  function syrGameCard(cfg,g){
    var sides=syrSides(g),away=sides.away,home=sides.home;
    var status;
    if(g.state==='in')status='<span class="live">● LIVE</span> · '+esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');
    else if(g.state==='post')status='Final · '+esc(dateStr(g.date));
    else status=esc(timeStr(g.date))+' · '+esc(dateStr(g.date));
    var inner='<div class="ag-top"><span>'+status+'</span><span class="ag-lg">Syracuse '+esc(cfg.sport)+'</span></div>'
      +'<div class="ag-main"><div class="ag-side">'+syrTeamCell(away)+syrSideVal(away,g)+'</div>'
      +'<div class="acenter"><div class="at ag-vs">vs</div>'+(window.__dnFx?window.__dnFx.winLine(g,away,home):'')+'</div>'
      +'<div class="ag-side">'+syrTeamCell(home)+syrSideVal(home,g)+'</div></div>';
    var fx=window.__dnFx?' class="agame agame-fx syr-featured-game" style="'+window.__dnFx.grad(away,home)+'"':' class="agame syr-featured-game"';
    return '<p class="syr-featured-tag">'+esc(syrFeaturedLabel(g))+'</p><div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="'+esc(cfg.key)+'" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-link="'+esc(g.link||'')+'" aria-label="'+esc((away.full||away.name)+' at '+(home.full||home.name))+'. Tap for stats">'+inner+'</div>';
  }
  function syrScheduleRow(cfg,g){
    var sides=syrSides(g),away=sides.away,home=sides.home;
    var me=String(away.id)===SYR_ID?away:home;
    var opp=me===away?home:away;
    var when=(g.state==='post'?'Final · ':'')+dateStr(g.date)+(g.state==='pre'?' · '+timeStr(g.date):'');
    var right='';
    if(g.state==='in')right='<span class="live">● LIVE</span> '+esc(me.score||'')+'–'+esc(opp.score||'');
    else if(g.state==='post')right='<b>'+(me.winner?'W':'L')+'</b> '+esc(me.score||'')+'–'+esc(opp.score||'');
    else right=(window.__dnFx?window.__dnFx.winLine(g,away,home):'');
    var fx=window.__dnFx?' class="agame agame-fx syr-sched-row" style="'+window.__dnFx.grad(away,home)+'"':' class="agame syr-sched-row"';
    return '<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="'+esc(cfg.key)+'" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-link="'+esc(g.link||'')+'" aria-label="Syracuse versus '+esc(opp.full||opp.name)+'. Tap for stats">'
      +'<span class="syr-sched-when">'+esc(when)+'</span>'
      +'<span class="syr-sched-opp">'+logoImg('ncaa',opp.id,'s',opp.abbr)+'<span>'+(me.homeAway==='home'?'vs ':'@ ')+esc(opp.name)+'</span></span>'
      +'<span class="syr-sched-right">'+right+'</span></div>';
  }
  function renderSyracuse(cfg,games){
    games=filterSyracuseGames(games).slice().sort(function(a,b){return new Date(a.date)-new Date(b.date);});
    var featured=pickSyracuseFeatured(games);
    var fBox=document.getElementById(cfg.featuredId),box=document.getElementById(cfg.scheduleId);
    var st=document.getElementById(cfg.statusId),rec=document.getElementById(cfg.recordId);
    if(rec)rec.textContent=syrRecord(games);
    if(fBox)fBox.innerHTML=featured?syrGameCard(cfg,featured):'';
    var rest=games.filter(function(g){return !featured||g.id!==featured.id;});
    var results=rest.filter(function(g){return g.state==='post';}).slice(-4).reverse();
    var upcoming=rest.filter(function(g){return g.state==='pre';}).slice(0,6);
    var html='';
    if(results.length)html+='<h3 class="syr-sched-h">Results</h3>'+results.map(function(g){return syrScheduleRow(cfg,g);}).join('');
    if(upcoming.length)html+='<h3 class="syr-sched-h">Upcoming</h3>'+upcoming.map(function(g){return syrScheduleRow(cfg,g);}).join('');
    if(box)box.innerHTML=html;
    if(st){
      if(!games.length)st.textContent='No Syracuse '+cfg.sport.toLowerCase()+' games found right now.';
      else if(!upcoming.length&&featured&&featured.state==='post')st.textContent='Season complete · No upcoming game scheduled.';
      else st.textContent='';
    }
    syrLive[cfg.key]=games.some(function(g){return g.state==='in';});
    document.querySelectorAll('[data-league-dot="syracuse"]').forEach(function(d){d.classList.toggle('on',!!(syrLive.ncaaf||syrLive.ncaam));});
  }
  function loadSyracuseTeam(cfg){
    if(syrLoading[cfg.key])return;syrLoading[cfg.key]=true;
    var tk=todayKey(),range=keyPlus(tk,-1).replace(/-/g,'')+'-'+keyPlus(tk,2).replace(/-/g,'');
    var ps=[
      fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+cfg.path+'/teams/'+SYR_ID+'/schedule').catch(function(){return null;}),
      fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+cfg.path+'/scoreboard?dates='+range+'&groups='+cfg.group+'&limit=200').catch(function(){return null;})
    ];
    Promise.all(ps).then(function(res){
      syrLoading[cfg.key]=false;
      var byId={},order=[];
      function add(g){if(!isSyracuseGame(g)||!g.id)return;if(!byId[g.id])order.push(g.id);byId[g.id]=g;}
      /* Schedule first for the full Syracuse slate; scoreboard then
         overwrites today/live games with fresher data. Every event is
         filtered to Syracuse team id 183 before it can render. */
      res.forEach(function(d){((d&&d.events)||[]).forEach(function(ev){add(norm(ev,cfg.key));});});
      var games=order.map(function(id){return byId[id];});
      renderSyracuse(cfg,games);
      var stamp=document.getElementById(cfg.stampId);
      if(stamp)stamp.textContent='Live data: ESPN · Syracuse only · Times in Eastern · Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    }).catch(function(){
      syrLoading[cfg.key]=false;
      var st=document.getElementById(cfg.statusId);
      if(st)st.textContent='Couldn’t load Syracuse '+cfg.sport.toLowerCase()+' right now — reload to try again.';
    });
  }
  function loadAllSyracuse(){SYR_CFG.forEach(loadSyracuseTeam);}
  window.__dnSyracuseTest={isSyracuseGame:isSyracuseGame,filterGames:filterSyracuseGames,pickFeatured:pickSyracuseFeatured};

  var __nflStarted=false,__nflWatch=null;
  function __startnfl(){if(__nflStarted)return;__nflStarted=true;if(__nflWatch){clearInterval(__nflWatch);__nflWatch=null;}loadNflGames();loadNflStandings();loadNflDivisions();loadFpi();loadNhlGames();loadNhlStandings();loadAllSyracuse();}
  function __chknfl(){var v=document.getElementById('view-sports');if(v&&v.classList.contains('pg-on'))__startnfl();}
  __nflWatch=setInterval(__chknfl,2500);__chknfl();
  if(window.requestIdleCallback)requestIdleCallback(__startnfl,{timeout:1500});else setTimeout(__startnfl,1500);
  setInterval(loadNflGames,60000);
  setInterval(loadNhlGames,60000);
  setInterval(loadAllSyracuse,60000);
})();

;

/* Bet Simulator — every upcoming NBA / NFL / NHL game from the live
   ESPN scoreboards. Moneylines: DraftKings lines carried in the ESPN
   scoreboard feed itself (competitions[].odds[].moneyline) — a
   different source from Polymarket. (The old Kalshi feed showed dashes
   here because the repo's kalshi.json snapshot goes stale: the site
   discards data older than 30 minutes, so every % came back null.
   The moneyline feed is Polymarket now.)
   Player props: SIMULATED lines built from verified live ESPN season
   stats — each game's ESPN summary "leaders" (the team's top player in
   each category, with his season average / total). The sim line is the
   .5 line nearest the player's per-game average. Labeled SIM — this is
   a simulation from live data, not a guarantee, and not a sportsbook
   prop line. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKeyPlus(n){var base=dayFmt.format(new Date());var q=base.split('-');var d=new Date(Date.UTC(+q[0],+q[1]-1,+q[2]+n));function z(x){return (x<10?'0':'')+x;}return d.getUTCFullYear()+z(d.getUTCMonth()+1)+z(d.getUTCDate());}
  function dnNormName(s){return String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim();}
  function dnBlockedForGame(g,id,name){if(!g)return false;if(id&&g.blockedIds&&g.blockedIds[String(id)])return true;if(name&&g.blockedNames&&g.blockedNames[dnNormName(name)])return true;return false;}
  function etDay(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function todayStr(){return dayFmt.format(new Date());}
  /* Current NBA/NHL season END year for the ESPN core API (the
     2026-27 season is year 2027): from July on it is next year. */
  function seasonEndYear(){var q=todayStr().split('-');var y=+q[0],m=+q[1];return m>=7?y+1:y;}
  /* Bet Simulator UI off (Derek, Nov 22, 2026): the betting UI is
     replaced by a Player Props cheat sheet. While this is on, the
     slip-building code never runs and nothing is saved to
     localStorage — the model data loaders below still feed the
     cheat sheet. */
  window.__BETSIM_OFF=true;
  var LEAGUES=[
    {key:'nba',label:'🏀 NBA',path:'basketball/nba',days:[0,1,2],cap:14,avgMode:'perGame',cats:[['Points','Pts'],['Rebounds','Reb'],['Assists','Ast']]},
    {key:'nfl',label:'🏈 NFL',path:'football/nfl',days:[0,1,2,3,4,5,6],cap:16,avgMode:'total',cats:[['Passing Yards','Pass Yds'],['Rushing Yards','Rush Yds'],['Receiving Yards','Rec Yds']]},
    {key:'nhl',label:'🏒 NHL',path:'hockey/nhl',days:[0,1,2],cap:14,avgMode:'total',cats:[['Goals','Goals'],['Assists','Assists'],['Points','Points']]}
  ];
  function teamGP(rec){
    if(!rec)return 0;
    var nums=String(rec).split(/[^0-9]+/).filter(function(x){return x!=='';}).map(function(x){return parseInt(x,10);});
    if(!nums.length)return 0;
    return nums.reduce(function(a,b){return a+b;},0);
  }
  function normGame(ev,lg){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    if(st.state!=='pre')return null;
    var teams=(comp.competitors||[]).map(function(c){
      var tm=c.team||{};
      var rec=(c.records&&c.records[0]&&c.records[0].summary)||'';
      return{id:String(tm.id||''),abbr:tm.abbreviation||'',name:tm.shortDisplayName||tm.displayName||'',homeAway:c.homeAway||'',gp:teamGP(rec)};
    });
    if(teams.length<2)return null;
    var away=teams.filter(function(x){return x.homeAway==='away';})[0]||teams[0];
    var home=teams.filter(function(x){return x.homeAway==='home';})[0]||teams[1];
    var ml=null;(comp.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    return{id:String(ev.id||''),date:ev.date||comp.date||'',away:away,home:home,ml:ml,props:[]};
  }
  function simLine(avg){
    var l=Math.round(avg*2)/2;
    if(l%1===0)l-=0.5;
    if(l<0.5)l=0.5;
    return l;
  }
  function propsFromSummary(d,lg,g){
    var out=[],all=[],tdByName={};
    var byId={};byId[g.away.id]=g.away;byId[g.home.id]=g.home;
    /* ---- In/out FIRST (Nov 16 fix) --------------------------------
       The game's own ESPN injury / inactive report is read BEFORE
       any leader is turned into a prop or a TD leg. Anyone listed
       Out, Doubtful, Inactive, on injured reserve or suspended is
       blocked by BOTH athlete id and name, and an athlete whose
       own status says the same is blocked too. This is what let a
       touchdown leg through for a player who was not even active:
       the TD pool was built from season leaders, and a hurt star
       can still lead his team in TDs. Blocked players now never
       reach props, allProps or tdPlayers — so no parlay slip and
       no Cheat Sheet line can use them. */
    var blockedIds={},blockedNames={},inj={};
    var BLOCK_RE=/\bout\b|doubtful|inactive|injured reserve|suspended|did not play|not active/i;
    (d.injuries||[]).forEach(function(gr){
      var tid=String((gr.team&&gr.team.id)||'');
      var names=[];
      (gr.injuries||[]).forEach(function(x){
        var st=String(x.status||((x.type||{}).name)||'');
        var at=x.athlete||{};
        var nm=at.displayName||at.shortName||'';
        if(st&&/out|doubtful|inactive/i.test(st)&&nm)names.push(nm+(st?' ('+st+')':''));
        if(!BLOCK_RE.test(st))return;
        if(at.id)blockedIds[String(at.id)]=1;
        if(at.displayName)blockedNames[dnNormName(at.displayName)]=1;
        if(at.shortName)blockedNames[dnNormName(at.shortName)]=1;
      });
      if(tid)inj[tid]=names;
    });
    g.injuriesByTeam=inj;
    g.blockedIds=blockedIds;
    g.blockedNames=blockedNames;
    function isBlocked(ld,nm){
      var at=(ld&&ld.athlete)||{};
      if(at.id&&blockedIds[String(at.id)])return true;
      if(nm&&blockedNames[dnNormName(nm)])return true;
      var own='';
      try{own=String((at.status&&at.status.type&&(at.status.type.name||at.status.type.shortName))||at.status||ld.status||'');}catch(e){}
      return BLOCK_RE.test(own);
    }
    (d.leaders||[]).forEach(function(L){
      var tm=byId[String((L.team&&L.team.id)||'')];
      if(!tm)return;
      var taken=0,seen={};
      lg.cats.forEach(function(cat){
        (L.leaders||[]).forEach(function(c){
          if(c.displayName!==cat[0])return;
          var ld=(c.leaders||[])[0];if(!ld||!ld.athlete)return;
          var nm=ld.athlete.displayName||ld.athlete.shortName||'';
          var v=parseFloat(ld.value);
          if(!nm||isNaN(v))return;
          if(isBlocked(ld,nm)){
            /* Record a blocked TD scorer (NFL, Nov 22, 2026) so a
               backup on the same team/spot can be flagged as the
               next man up. */
            if(lg.key==='nfl'&&(cat[1]==='Rush Yds'||cat[1]==='Rec Yds')&&tm.gp>0){
              var mmB=String(ld.displayValue||'').match(/(\d+)\s*TD\b/);
              if(mmB){var tdB=parseInt(mmB[1],10);if(tdB>0){(g.blockedTd=g.blockedTd||{})[tm.id+'|'+(cat[1]==='Rush Yds'?'RB':'WR')]={name:nm,td:tdB,pos:(cat[1]==='Rush Yds'?'RB':'WR')};}}
            }
            return;
          }
          var avg=(lg.avgMode==='perGame')?v:(tm.gp>0?v/tm.gp:null);
          if(avg==null||avg<=0)return;
          var rec={name:nm,id:String(ld.athlete.id||''),label:cat[1],line:simLine(avg),avg:Math.round(avg*10)/10,teamId:tm.id};
          if(!all.some(function(a){return a.name===nm&&a.label===cat[1];}))all.push(rec);
          if(lg.key==='nfl'&&(cat[1]==='Rush Yds'||cat[1]==='Rec Yds')&&tm.gp>0){
            var mm=String(ld.displayValue||'').match(/(\d+)\s*TD\b/);
            if(mm){
              var td=parseInt(mm[1],10);
              if(td>0){
                var cur=tdByName[nm];
                if(cur){cur.td+=td;}
                else tdByName[nm]={name:nm,id:rec.id,td:td,gp:tm.gp,game:g,pos:(cat[1]==='Rush Yds'?'RB':'WR'),teamId:tm.id};
              }
            }
          }
          if(taken>=2)return;
          if(seen[nm+cat[1]])return;seen[nm+cat[1]]=1;
          out.push(rec);
          taken++;
        });
      });
    });
    /* Flag backup TD legs (Nov 22, 2026): a TD scorer whose team
       has a blocked TD scorer at the same spot is the next man up.
       (The roster lookup in enrichTdBackups finds backups who are
       not in the leaders at all.) */
    if(g.blockedTd){
      Object.keys(tdByName).forEach(function(k){
        var tp=tdByName[k];
        var b=g.blockedTd[tp.teamId+'|'+tp.pos];
        if(b&&b.name!==tp.name){tp.backup=true;tp.backupNote='starting '+tp.pos+' out \u2014 backup gets goal-line work';}
      });
    }
    g.allProps=all;
    g.tdPlayers=Object.keys(tdByName).map(function(k){return tdByName[k];});
    return out.slice(0,4);
  }
  function loadLeague(lg){
    var urls=lg.days.map(function(n){return 'https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard?dates='+etKeyPlus(n);});
    if(lg.key==='nfl')urls.unshift('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard');
    return Promise.all(urls.map(function(u){return fetchJSON(u).catch(function(){return null;});})).then(function(sbs){
      var byId={},order=[];
      sbs.forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){var g=normGame(ev,lg);if(!g||!g.id||byId[g.id])return;byId[g.id]=g;order.push(g.id);});});
      var games=order.map(function(id){return byId[id];}).sort(function(a,b){return new Date(a.date)-new Date(b.date);}).slice(0,lg.cap);
      return Promise.all(games.map(function(g){
        return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/summary?event='+g.id).then(function(d){g.props=propsFromSummary(d,lg,g);return g;}).catch(function(){g.props=[];g.allProps=[];g.tdPlayers=[];return g;});
      })).then(function(){return games;});
    });
  }
  function fmtWhen(iso){
    var d=new Date(iso);if(isNaN(d))return'';
    return d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'})+' · '+d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
  }
  function implied(mlStr){
    var n=parseInt(mlStr,10);if(isNaN(n)||n===0)return null;
    return n<0?((-n)/((-n)+100))*100:(100/(n+100))*100;
  }
  function fmtML(mlStr){
    var n=parseInt(mlStr,10);if(isNaN(n))return esc(mlStr);
    return (n>0?'+':'−')+Math.abs(n);
  }
  /* ---- Parlays of the Day ----
     Legs come ONLY from the games loaded above for the Bet Simulator:
     (1) the favorite moneyline of a game, with its probability taken
     from the DraftKings line in the ESPN feed (the two implied %s
     normalised so they sum to 100%), and (2) a SIM prop Over, with its
     probability taken from the player's ACTUAL game-by-game hit rate
     for the line (Nov 22, 2026 — season blended 55/45 with last-5),
     not a distribution around the average. No leg is added if
     its line / average could not be verified. A parlay's hit % is the
     product of its legs' probabilities. Simulation only. */
  var BOOKS=[
    {name:'DraftKings',url:'https://sportsbook.draftkings.com/'},
    {name:'FanDuel',url:'https://sportsbook.fanduel.com/'},
    {name:'Polymarket',url:'https://polymarket.com/'},
    {name:'Caesars',url:'https://www.caesars.com/sportsbook-and-casino'}
  ];
  function erf(x){var s=x<0?-1:1;x=Math.abs(x);var t=1/(1+0.3275911*x);var y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);return s*y;}
  function normCdf(z){return 0.5*(1+erf(z/Math.SQRT2));}
  function propProb(avg,line){
    var sd;
    if(avg>20)sd=avg*0.38;else if(avg>5)sd=avg*0.42;else sd=Math.max(0.55,avg*0.65);
    var p=1-normCdf((line-avg)/sd);
    if(p<0.30)p=0.30;if(p>0.78)p=0.78;
    return p;
  }
  /* ---- Detailed model (Nov 13 rework) -------------------------------
     Legs are no longer priced off season averages alone:
     - Team form: each team's last 5 completed games (win %, average
       margin), its home / away win split, and rest days since its last
       game — all from the live ESPN team schedule.
     - Injuries: players listed Out / Doubtful in the game's own ESPN
       summary count against their team.
     - Player form: for NBA / NHL props, the player's last 5 game logs
       (live ESPN gamelog) are blended 55/45 with the season average,
       and the spread comes from those 5 games when available.
     - Moneyline model % = the book's de-vigged % adjusted by form,
       home/away, rest and injuries. EDGE = model % minus the book's
       de-vigged % (for props, minus the standard -110 price of 52.4%).
       Only legs with real edge headline the Edge Parlay — no more
       6-leg all-chalk slips that pay +330 and still lose. Model
       estimates only — not a guarantee. */
  var formCache={};
  function teamForm(lg,teamId){
    var key=lg.key+'-'+teamId;
    if(formCache[key])return formCache[key];
    var p=fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/teams/'+teamId+'/schedule').then(function(d){
      var evs=((d&&d.events)||[]).filter(function(e){var c=(e.competitions||[])[0];var st=c&&c.status&&c.status.type;return st&&st.completed;});
      evs.sort(function(a,b){return new Date(b.date)-new Date(a.date);});
      function line(e){var c=(e.competitions||[])[0];var mine=null,opp=null,ha='';(c.competitors||[]).forEach(function(x){if(String(x.team.id)===String(teamId)){mine=x;ha=x.homeAway;}else opp=x;});if(!mine||!opp||!mine.score||!opp.score)return null;var ms=parseFloat(mine.score.value),os=parseFloat(opp.score.value);if(isNaN(ms)||isNaN(os))return null;return{won:ms>os,margin:ms-os,ha:ha,date:e.date};}
      var last=[],all=[];
      evs.forEach(function(e){var L=line(e);if(L)all.push(L);});
      last=all.slice(0,5);
      function pct(arr){if(!arr.length)return null;return arr.filter(function(x){return x.won;}).length/arr.length;}
      var hw=all.filter(function(x){return x.ha==='home';}),aw=all.filter(function(x){return x.ha==='away';});
      return{n:last.length,winPct:pct(last),margin:last.length?last.reduce(function(a,x){return a+x.margin;},0)/last.length:0,homePct:pct(hw),awayPct:pct(aw),restDays:all.length?Math.max(0,Math.round((Date.now()-new Date(all[0].date).getTime())/86400000)):null};
    }).catch(function(){return null;});
    formCache[key]=p;return p;
  }
  var GLMAP={nba:{'Pts':'PTS','Reb':'REB','Ast':'AST','3PM':'3PT'},nhl:{'Goals':'G','Assists':'A','Points':'PTS','SOG':'S'}};
  function gamelogRecent(lg,athleteId,label){
    var glm=GLMAP[lg.key]||{};var gl=glm[label];if(!gl||!athleteId)return Promise.resolve(null);
    return dnGamelog(lg,athleteId).then(function(d){
      var labels=(d&&d.labels)||[];var idx=labels.indexOf(gl);if(idx<0)return null;
      var st0=((d.seasonTypes||[])[0])||{};var cat=((st0.categories||[])[0])||{};
      var evs=cat.events||[];var vals=[];
      for(var i=0;i<evs.length&&vals.length<5;i++){var raw=evs[i].stats&&evs[i].stats[idx];if(raw==null)continue;var v=parseFloat(String(raw).split('-')[0]);if(!isNaN(v))vals.push(v);}
      if(vals.length<3)return null;
      var avg=vals.reduce(function(a,b){return a+b;},0)/vals.length;
      var sd=Math.sqrt(vals.reduce(function(a,b){return a+(b-avg)*(b-avg);},0)/vals.length);
      return{avg:Math.round(avg*10)/10,sd:sd,n:vals.length};
    }).catch(function(){return null;});
  }
  /* ---- Streak Lotto — 100% hit rate over the last 6 games -----------
     One extra slip per sport where EVERY leg hit in ALL 6 of the
     player's last 6 games, checked from the live ESPN gamelog
     (current regular season, most recent 6 games by date).
     THE LINE IS THE PLAYER'S 6-GAME MINIMUM — not the SIM line near
     his season average. For each player + stat, the streak line is
     the HIGHEST line he actually hit in all 6 games, i.e. the
     minimum value across those 6 games, shown as "N+":
       last-6 threes   2, 1, 3, 2, 1, 2  ->  "1+ 3-Pointers in 6/6"
       last-6 rebounds 7, 5, 6, 4, 8, 5  ->  "4+ Rebounds in 6/6"
     Testing only the average-based line missed all of these (a
     rebounder averaging 6 needed 6+ every night). Low lines are
     tested too — 1+ threes, 4+ rebounds, etc. — and the highest
     line that still hit 6/6 is the one used. A minimum of 0 (or
     below the per-stat floor in STREAK_META) is NOT a streak:
     "0+ goals" would be true of everyone. Legs are ranked by how
     meaningful the line is — its size relative to the player's
     last-6 average (streakScore), then its model edge — so a
     20+ points streak outranks a 1+ three, and each leg shows its
     line and its actual last-6 values. Same minimum method for
     NFL yards / TDs and NHL goals / assists / points / shots.
     A 6/6 streak is past form, NOT a guarantee — the slip is
     labeled that way, and its hit % is still the model's per-leg
     chances multiplied, never 100%. "No streak" should now be
     rare: it only happens when no player in today's games clears
     even the low floor in all 6 of his last 6 games. */
  var streakCache={};
  var STREAK_STATS={
    nba:{'Pts':{labels:['PTS'],names:['points']},'Reb':{labels:['REB'],names:['rebounds','totalRebounds']},'Ast':{labels:['AST'],names:['assists']},'3PM':{labels:['3PT'],names:['threePointFieldGoalsMade']}},
    nhl:{'Goals':{labels:['G'],names:['goals']},'Assists':{labels:['A'],names:['assists']},'Points':{labels:['PTS'],names:['points']},'SOG':{labels:['S'],names:['shots','shotsOnGoal']}},
    nfl:{'Pass Yds':{names:['passingYards']},'Rush Yds':{names:['rushingYards']},'Rec Yds':{names:['receivingYards']},'TD':{names:['rushingTouchdowns','receivingTouchdowns'],sum:true}}
  };
  function gamelogLast6(lg,athleteId){
    var key=lg.key+'-s6-'+athleteId;
    if(streakCache[key])return streakCache[key];
    var pr=dnGamelog(lg,athleteId).then(function(d){
      if(!d)return null;
      var sts=d.seasonTypes||[],st=null;
      for(var i=0;i<sts.length;i++){if(/regular/i.test(sts[i].displayName||'')){st=sts[i];break;}}
      if(!st)st=sts[0];
      if(!st)return null;
      var evMap=d.events||{},seen={},evs=[];
      (st.categories||[]).forEach(function(cat){(cat.events||[]).forEach(function(e){var id=String(e.eventId||'');if(!id||seen[id])return;seen[id]=1;evs.push(e);});});
      evs.sort(function(a,b){var da=(evMap[String(a.eventId)]||{}).gameDate||'',db=(evMap[String(b.eventId)]||{}).gameDate||'';return db<da?-1:(db>da?1:0);});
      if(evs.length<6)return null;
      var last6=evs.slice(0,1),labels=d.labels||[],names=d.names||[];
      function parseVal(raw){if(raw==null)return null;var v=parseFloat(String(raw).replace(/,/g,'').split('-')[0]);return isNaN(v)?null:v;}
      function series(def){
        if(def.sum){
          var idxs=(def.names||[]).map(function(nm){return names.indexOf(nm);}).filter(function(x){return x>=0;});
          if(!idxs.length)return null;
          return last6.map(function(e){var t=0;idxs.forEach(function(ix){var v=parseVal(e.stats&&e.stats[ix]);if(v!=null)t+=v;});return t;});
        }
        var ix=-1,ci;
        var nc=def.names||[];for(ci=0;ci<nc.length;ci++){ix=names.indexOf(nc[ci]);if(ix>=0)break;ix=-1;}
        if(ix<0){var lc=def.labels||[];for(ci=0;ci<lc.length;ci++){ix=labels.indexOf(lc[ci]);if(ix>=0)break;ix=-1;}}
        if(ix<0)return null;
        var out=[];
        for(var k=0;k<last6.length;k++){var v=parseVal(last6[k].stats&&last6[k].stats[ix]);if(v==null)return null;out.push(v);}
        return out;
      }
      var defs=STREAK_STATS[lg.key]||{},res={};
      Object.keys(defs).forEach(function(k){var sv=series(defs[k]);if(sv&&sv.length===6)res[k]=sv;});
      return Object.keys(res).length?res:null;
    }).catch(function(){return null;});
    streakCache[key]=pr;return pr;
  }
  /* Per-stat display label + lowest meaningful "N+" floor. The
     floor stops trivial streaks (0+ anything, 1+ shot) from
     counting, while still letting real low lines through:
     1+ threes and 4+ rebounds are the examples that must show. */
  var STREAK_META={
    nba:{'Pts':{label:'Points',floor:5},'Reb':{label:'Rebounds',floor:3},'Ast':{label:'Assists',floor:2},'3PM':{label:'3-Pointers',floor:1}},
    nhl:{'Goals':{label:'Goals',floor:1},'Assists':{label:'Assists',floor:1},'Points':{label:'Points',floor:1},'SOG':{label:'Shots on Goal',floor:2}},
    nfl:{'Pass Yds':{label:'Pass Yds',floor:100,yards:true},'Rush Yds':{label:'Rush Yds',floor:20,yards:true},'Rec Yds':{label:'Rec Yds',floor:20,yards:true},'TD':{label:'TDs',floor:1}}
  };
  function enrichStreaks(lg,games){
    if(!STREAK_STATS[lg.key]||!STREAK_META[lg.key])return Promise.resolve();
    /* One entry per PLAYER (not per stat): one gamelog fetch gives
       every stat for that player, so every stat is tested against
       its own 6-game minimum from the same last-6 series. */
    var players={},order=[];
    function addPlayer(g,id,name,statKey,avg){
      if(!id||!name)return;
      if(dnBlockedForGame(g,id,name))return;
      var pid=String(id);
      if(!players[pid]){players[pid]={g:g,id:pid,name:name,avgs:{}};order.push(players[pid]);}
      if(statKey&&avg!=null&&!isNaN(avg)&&players[pid].avgs[statKey]==null)players[pid].avgs[statKey]=avg;
    }
    games.forEach(function(g){
      (g.allProps||[]).forEach(function(pr){
        if(lg.key==='nba'&&(pr.label==='Pts'||pr.label==='Reb'||pr.label==='Ast'))addPlayer(g,pr.id,pr.name,pr.label,pr.avg);
        if(lg.key==='nfl'&&(pr.label==='Pass Yds'||pr.label==='Rush Yds'||pr.label==='Rec Yds'))addPlayer(g,pr.id,pr.name,pr.label,pr.avg);
        if(lg.key==='nhl'&&(pr.label==='Goals'||pr.label==='Assists'||pr.label==='Points'))addPlayer(g,pr.id,pr.name,pr.label,pr.avg);
      });
      if(lg.key==='nba')(g.threeProps||[]).forEach(function(sp){addPlayer(g,sp.id,sp.name,'3PM',sp.avg);});
      if(lg.key==='nhl')(g.sogProps||[]).forEach(function(sp){addPlayer(g,sp.id,sp.name,'SOG',sp.avg);});
      if(lg.key==='nfl')(g.tdPlayers||[]).forEach(function(tp){addPlayer(g,tp.id,tp.name,'TD',tp.gp?tp.td/tp.gp:null);});
    });
    return Promise.all(order.slice(0,40).map(function(pl){
      return gamelogLast6(lg,pl.id).then(function(res){
        if(!res)return;
        /* Streak legs are priced off the ACTUAL hit rate for the
           streak line (Nov 22, 2026), capped at the season hit
           rate + 5 points — a 6/6 streak must not push a leg far
           above its season rate. The full series comes from the
           same cached gamelog fetch; if it cannot be read, the
           old estimate is the fallback. */
        return dnGamelog(lg,pl.id).catch(function(){return null;}).then(function(gd){
        Object.keys(STREAK_META[lg.key]).forEach(function(statKey){
          var vals=res[statKey];if(!vals||vals.length<6)return;
          vals=vals.slice(0,1);
          var meta=STREAK_META[lg.key][statKey];
          /* Highest line hit in ALL 6 = the 6-game minimum. For
             counting stats / yards the "N+" line is floor(min):
             min 1 three -> "1+", min 4 rebounds -> "4+",
             min 185 pass yards -> "185+". */
          var minVal=Math.min.apply(null,vals);
          var threshold=Math.floor(minVal);
          if(!(threshold>=meta.floor))return;
          var probLine=threshold-0.5;
          var avg6=vals.reduce(function(a,b){return a+b;},0)/6;
          var sd6=Math.sqrt(vals.reduce(function(a,b){return a+(b-avg6)*(b-avg6);},0)/6);
          var avgSeason=(pl.avgs[statKey]!=null?pl.avgs[statKey]:null);
          var effAvg=(avgSeason!=null?avgSeason:avg6);
          var prob,hr=null;
          if(gd){
            var def=(STREAK_STATS[lg.key]||{})[statKey];
            var full=dnSeriesFromGamelog(gd,def,20);
            var hrs=dnHitRates(full,probLine);
            if(hrs)hr=hrs;
          }
          if(hr){prob=Math.min(hr.blended,hr.season+0.05);}
          else if(statKey==='TD'){var rate=Math.max(effAvg||0,avg6||0);prob=1-Math.exp(-rate);if(prob<0.15)prob=0.15;if(prob>0.70)prob=0.70;}
          else prob=modelPropProb({avg:effAvg,line:probLine,l5:{avg:avg6,sd:sd6}}).prob;
          if(prob<0.15)prob=0.15;if(prob>0.85)prob=0.85;
          /* Meaningfulness: how big the streak line is next to what
             the player actually averaged over those 6 games. A line
             at 90% of his last-6 average is a real streak; a line at
             20% of it is not, even though both hit 6/6. */
          var streakScore=avg6>0?(threshold/avg6):0;
          var text=pl.name+' '+threshold+'+ '+meta.label;
          (pl.g.streakLegs=pl.g.streakLegs||[]).push({kind:'Prop',name:pl.name,prob:prob,text:text,sub:pl.g.away.abbr+' at '+pl.g.home.abbr+' \u00b7 \ud83d\udd25 hit in 6/6 last games \u00b7 '+threshold+'+ in every game \u00b7 last 6: '+vals.join(', '),avg:effAvg,line:probLine,streakLine:threshold,streakMin:minVal,streakScore:streakScore,edge:prob-0.524,key:'streak-'+pl.g.id+'-'+pl.id+'-'+statKey,gameId:pl.g.id,streak:true,stat:statKey});
        });
        });
      });
    })).then(function(){});
  }
  function buildStreakParlay(lg,games){
    var legs=[];
    games.forEach(function(g){(g.streakLegs||[]).forEach(function(l){legs.push(l);});});
    /* Rank by meaningfulness first (streakScore = streak line /
       last-6 average), then by model edge, then by hit chance —
       NOT by hit chance alone, which would just float the lowest,
       easiest lines to the top. */
    legs.sort(function(a,b){
      var sa=(a.streakScore!=null?a.streakScore:0),sb=(b.streakScore!=null?b.streakScore:0);
      if(sb!==sa)return sb-sa;
      var ea=(a.edge!=null?a.edge:0),eb=(b.edge!=null?b.edge:0);
      if(eb!==ea)return eb-ea;
      return b.prob-a.prob;
    });
    /* One leg per player — his most meaningful streak stat. */
    var seen={},deduped=[];
    legs.forEach(function(l){if(!l.name||seen[l.name])return;seen[l.name]=1;deduped.push(l);});
    legs=deduped;
    if(!legs.length)return{parlay:null,found:0};
    /* One leg per game (Nov 22, 2026) — never two legs from the
       same game on one slip. */
    var picked=[],seenGame={};
    legs.forEach(function(l){
      if(picked.length>=5)return;
      if(l.gameId&&seenGame[l.gameId])return;
      if(l.gameId)seenGame[l.gameId]=1;
      picked.push(l);
    });
    if(!picked.length)return{parlay:null,found:0};
    if(picked.length===1)return{parlay:null,found:1,one:picked[0]};
    var hit=picked.reduce(function(a,l){return a*l.prob;},1);
    return{parlay:{title:'Streak Lotto',legs:picked,hit:hit,streak:true},found:legs.length};
  }
  /* ---- Honest hit rates (Nov 22, 2026) ---------------------------
     The old model turned a player's average into a probability with
     a normal-distribution estimate, and it overshot: a player
     averaging 0.8 pts/game was priced at 81% to get a point, when
     his real rate is closer to 65%. Now every pre-game prop/TD leg
     is priced off the player's ACTUAL game-by-game hit rate — the
     fraction of games in which he cleared the line — blended
     55% last-5 / 45% season, the same blend the model already uses
     for averages. One cached gamelog fetch per athlete feeds the
     last-5 stats, the streak series and the hit rate, so nothing
     is fetched twice. */
  var dnGamelogCache={};
  function dnGamelog(lg,athleteId){
    var key=lg.key+'-gl-'+athleteId;
    if(dnGamelogCache[key])return dnGamelogCache[key];
    var parts=lg.path.split('/');
    var pr=fetchJSON('https://site.api.espn.com/apis/common/v3/sports/'+parts[0]+'/'+parts[1]+'/athletes/'+athleteId+'/gamelog').then(function(d){return d||null;}).catch(function(){return null;});
    dnGamelogCache[key]=pr;return pr;
  }
  function dnParseVal(raw){if(raw==null)return null;var v=parseFloat(String(raw).replace(/,/g,'').split('-')[0]);return isNaN(v)?null:v;}
  /* Per-game series (most recent first, up to maxN) for one stat,
     from a cached gamelog JSON. def is a STREAK_STATS-style
     definition ({names, labels, sum}). */
  function dnSeriesFromGamelog(d,def,maxN){
    if(!d||!def)return null;
    var sts=d.seasonTypes||[],st=null;
    for(var i=0;i<sts.length;i++){if(/regular/i.test(sts[i].displayName||'')){st=sts[i];break;}}
    if(!st)st=sts[0];
    if(!st)return null;
    var evMap=d.events||{},seen={},evs=[];
    (st.categories||[]).forEach(function(cat){(cat.events||[]).forEach(function(e){var id=String(e.eventId||'');if(!id||seen[id])return;seen[id]=1;evs.push(e);});});
    evs.sort(function(a,b){var da=(evMap[String(a.eventId)]||{}).gameDate||'',db=(evMap[String(b.eventId)]||{}).gameDate||'';return db<da?-1:(db>da?1:0);});
    var labels=d.labels||[],names=d.names||[];
    var out=[];
    if(def.sum){
      var idxs=(def.names||[]).map(function(nm){return names.indexOf(nm);}).filter(function(x){return x>=0;});
      if(!idxs.length)return null;
      for(var k=0;k<evs.length&&out.length<(maxN||20);k++){var t=0,ok=false;idxs.forEach(function(ix){var v=dnParseVal(evs[k].stats&&evs[k].stats[ix]);if(v!=null){t+=v;ok=true;}});if(ok)out.push(t);}
      return out.length?out:null;
    }
    var ix=-1,ci;
    var nc=def.names||[];for(ci=0;ci<nc.length;ci++){ix=names.indexOf(nc[ci]);if(ix>=0)break;ix=-1;}
    if(ix<0){var lc=def.labels||[];for(ci=0;ci<lc.length;ci++){ix=labels.indexOf(lc[ci]);if(ix>=0)break;ix=-1;}}
    if(ix<0)return null;
    for(var k2=0;k2<evs.length&&out.length<(maxN||20);k2++){var v2=dnParseVal(evs[k2].stats&&evs[k2].stats[ix]);if(v2!=null)out.push(v2);}
    return out.length?out:null;
  }
  /* Blended hit rate for a line: 55% last-5 / 45% season. Returns
     {blended, season, l5, n} or null when fewer than 5 games. A
     "hit" is a game with value strictly over the line (Over 0.5 =
     at least 1). */
  function dnHitRates(series,line){
    if(!series||series.length<5)return null;
    function frac(arr){var c=0;arr.forEach(function(v){if(v>line)c++;});return c/arr.length;}
    var season=frac(series),l5=frac(series.slice(0,5));
    return{blended:0.55*l5+0.45*season,season:season,l5:l5,n:series.length};
  }
  function dnHitRate(series,line){var r=dnHitRates(series,line);return r?r.blended:null;}
  /* Hit rate for one prop: fetch the athlete's gamelog (cached),
     take the series for his stat, and price the line off it. */
  function dnPropHitRate(lg,athleteId,label,line){
    var def=(STREAK_STATS[lg.key]||{})[label];
    if(!def||!athleteId||line==null)return Promise.resolve(null);
    return dnGamelog(lg,athleteId).then(function(d){
      if(!d)return null;
      return dnHitRate(dnSeriesFromGamelog(d,def,20),line);
    }).catch(function(){return null;});
  }
  function dnAttachHitRate(lg,pr,line){
    var target=pr._t||pr;
    return dnPropHitRate(lg,pr.id,pr.label,line).then(function(hr){if(hr!=null)target.hitRate=hr;}).catch(function(){});
  }
  function modelPropProb(pr){
    var line=(pr.line!=null?pr.line:0.5);
    var effAvg=pr.avg,sd=null,usedL5=false;
    var baseSd;if(pr.avg>20)baseSd=pr.avg*0.38;else if(pr.avg>5)baseSd=pr.avg*0.42;else baseSd=Math.max(0.55,pr.avg*0.65);
    if(pr.l5&&pr.l5.avg!=null){effAvg=0.55*pr.l5.avg+0.45*pr.avg;usedL5=true;if(pr.l5.sd>0)sd=Math.max(baseSd*0.5,Math.min(baseSd*1.1,pr.l5.sd));}
    if(sd==null)sd=baseSd;
    var p;
    /* Honest probability (Nov 22, 2026): when the player's actual
       game-by-game hit rate for this line is known (pr.hitRate,
       attached by the enrichment step), use it. The
       normal-distribution estimate around the average overshoots
       and is only a fallback when no hit rate was computed. */
    if(pr.hitRate!=null&&!isNaN(pr.hitRate)){p=pr.hitRate;}
    else{p=1-normCdf((line-effAvg)/sd);}
    if(p<0.22)p=0.22;if(p>0.85)p=0.85;
    return{prob:p,effAvg:Math.round(effAvg*10)/10,usedL5:usedL5,hitRate:(pr.hitRate!=null)};
  }
  function mlModel(g,side){
    var pa=implied(g.ml.away),ph=implied(g.ml.home);if(pa==null||ph==null)return null;
    var norm=pa+ph;var devig=(side==='away'?pa:ph)/norm;
    var mine=side==='away'?g.away:g.home,opp=side==='away'?g.home:g.away;
    var mf=side==='away'?g.formAway:g.formHome,of=side==='away'?g.formHome:g.formAway;
    var adj=0,why=[];
    if(mf&&of&&mf.winPct!=null&&of.winPct!=null){var fd=(mf.winPct-of.winPct)*0.10;adj+=fd;if(Math.abs(fd)>=0.015)why.push('last-5 form '+Math.round(mf.winPct*100)+'% vs '+Math.round(of.winPct*100)+'%');}
    if(mf&&of){var md=Math.max(-0.03,Math.min(0.03,(mf.margin-of.margin)*0.004));adj+=md;}
    if(mf&&of){var split=(side==='home'?mf.homePct:mf.awayPct),osplit=(side==='home'?of.awayPct:of.homePct);if(split!=null&&osplit!=null){var sd2=(split-osplit)*0.05;adj+=sd2;if(Math.abs(sd2)>=0.015)why.push((side==='home'?'home':'away')+' split '+Math.round(split*100)+'% vs '+Math.round(osplit*100)+'%');}}
    if(mf&&of&&mf.restDays!=null&&of.restDays!=null){if(mf.restDays<=1&&of.restDays>=2){adj-=0.02;why.push('back-to-back');}else if(mf.restDays>=3&&of.restDays<=1){adj+=0.015;why.push('rest edge '+mf.restDays+'d vs '+of.restDays+'d');}}
    var myOut=((g.injuriesByTeam||{})[mine.id]||[]).length,oppOut=((g.injuriesByTeam||{})[opp.id]||[]).length;
    if(myOut||oppOut){var ia=Math.max(-0.045,Math.min(0.045,(oppOut-myOut)*0.015));adj+=ia;if(oppOut)why.push(opp.abbr+' missing '+oppOut+' (out/doubtful)');if(myOut)why.push(mine.abbr+' missing '+myOut+' (out/doubtful)');}
    var prob=Math.max(0.05,Math.min(0.95,devig+adj));
    return{prob:prob,devig:devig,edge:prob-devig,why:why};
  }
  function enrichModel(lg,games){
    var jobs=[];
    games.forEach(function(g){
      jobs.push(teamForm(lg,g.away.id).then(function(f){g.formAway=f;}));
      jobs.push(teamForm(lg,g.home.id).then(function(f){g.formHome=f;}));
    });
    if(lg.key==='nba'||lg.key==='nhl'){
      var seen={},cands=[];
      games.forEach(function(g){
        (g.allProps||[]).forEach(function(pr){var k=pr.id+'-'+pr.label;if(pr.id&&!seen[k]){seen[k]=1;cands.push(pr);}});
        (g.threeProps||[]).forEach(function(sp){var k2=sp.id+'-3PM';if(sp.id&&!seen[k2]){seen[k2]=1;cands.push({id:sp.id,label:'3PM',_t:sp});}});
        (g.sogProps||[]).forEach(function(sp){var k3=sp.id+'-SOG';if(sp.id&&!seen[k3]){seen[k3]=1;cands.push({id:sp.id,label:'SOG',_t:sp});}});
      });
      cands.slice(0,18).forEach(function(pr){
        jobs.push(gamelogRecent(lg,pr.id,pr.label).then(function(l5){if(l5){if(pr._t)pr._t.l5=l5;else pr.l5=l5;}}));
        /* Honest hit rate for this prop's line (Nov 22, 2026) — the
           model's probability comes from the player's real
           game-by-game record, not the average. */
        var hrLine=(pr._t?simLine(pr._t.avg):pr.line);
        if(hrLine!=null)jobs.push(dnAttachHitRate(lg,pr,hrLine));
      });
    }
    return Promise.all(jobs).catch(function(){});
  }
  function buildLegPool(lg,games){
    var pool=[];
    games.forEach(function(g){
      if(g.ml){
        ['away','home'].forEach(function(side){
          var mm=mlModel(g,side);if(!mm)return;
          var tm=side==='away'?g.away:g.home,opp=side==='away'?g.home:g.away,mlStr=side==='away'?g.ml.away:g.ml.home;
          var kalPct=null;
          try{if(window.__kalshiPct)kalPct=window.__kalshiPct(lg.key,{abbr:tm.abbr,name:tm.name,full:tm.name,id:tm.id},{abbr:opp.abbr,name:opp.name,full:opp.name,id:opp.id});}catch(e){}
          pool.push({kind:'ML',prob:mm.prob,edge:mm.edge,text:tm.name+' ML '+fmtML(mlStr),sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 '+fmtWhen(g.date),key:'ml-'+g.id+'-'+side,dkDec:mlDec(mlStr),kalDec:pctDec(kalPct),gameId:g.id,side:side});
        });
      }
      var props=(g.allProps&&g.allProps.length)?g.allProps:(g.props||[]);
      var seenPr={};
      props.forEach(function(pr,i){
        var kk=pr.name+'-'+pr.label;if(seenPr[kk])return;seenPr[kk]=1;
        if(dnBlockedForGame(g,pr.id,pr.name))return;
        var mp=modelPropProb(pr);
        pool.push({kind:'Prop',prob:mp.prob,edge:mp.prob-0.524,text:pr.name+' Over '+pr.line+' '+pr.label,sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 '+(mp.usedL5?('last-5 avg '+(pr.l5?pr.l5.avg:'')+' \u00b7 blended '+mp.effAvg+'/gm'):('season avg '+pr.avg+'/gm')),avg:pr.avg,line:pr.line,key:'prop-'+g.id+'-'+i+'-'+pr.name+'-'+pr.label,gameId:g.id,name:pr.name,stat:pr.label});
      });
    });
    var seen={},out=[];
    pool.forEach(function(l){if(seen[l.key])return;seen[l.key]=1;out.push(l);});
    out.sort(function(a,b){return (b.edge-a.edge)||(b.prob-a.prob);});
    return out;
  }
  function fillLegs(legs,pool,target){
    var used={};legs.forEach(function(l){used[l.key]=1;});
    for(var i=0;i<pool.length&&legs.length<target;i++){if(!used[pool[i].key]){legs.push(pool[i]);used[pool[i].key]=1;}}
    return legs.slice(0,1);
  }
  function sig(legs){return legs.map(function(l){return l.key;}).sort().join('|');}
  function fmtOdds(dec){if(!dec||dec<=1)return'';return dec>=2?('+'+Math.round((dec-1)*100)):('−'+Math.round(100/(dec-1)));}
  function mlDec(mlStr){var n=parseInt(mlStr,10);if(isNaN(n)||n===0)return null;return n>0?1+n/100:1+100/(-n);}
  function pctDec(pct){if(pct==null||isNaN(pct)||pct<=0||pct>=100)return null;return 100/pct;}
  /* $10 payout + best book. A best book is marked ONLY when every leg
     has a verified price from two books (DraftKings via ESPN and
     Polymarket) — then the two real combined payouts are compared. SIM
     prop legs have no verified book price anywhere, so parlays with
     props get a SIM-estimated payout and no best-book claim. */
  function parlayPayout(p){
    var allMl=p.legs.every(function(l){return l.kind==='ML';});
    if(!allMl){
      var dec=1;p.legs.forEach(function(l){dec*=(l.kind==='ML'&&l.dkDec)?l.dkDec:(1/l.prob);});
      return{amount:10*dec,best:null,note:'SIM estimate — DraftKings price where a leg has one, SIM chances for prop legs. No book price is verified for SIM props, so no best book is claimed.'};
    }
    var dk=1,kal=1,kalOk=true;
    p.legs.forEach(function(l){if(!l.dkDec){kalOk=false;return;}dk*=l.dkDec;if(l.kalDec)kal*=l.kalDec;else kalOk=false;});
    if(kalOk){
      var dkPay=10*dk,kalPay=10*kal;
      return{amount:Math.max(dkPay,kalPay),best:dkPay>=kalPay?'DraftKings':'Polymarket',note:'Best of the verified prices — DraftKings $10 \u2192 $'+dkPay.toFixed(2)+' \u00b7 Polymarket $10 \u2192 $'+kalPay.toFixed(2)+'.'};
    }
    return{amount:10*dk,best:null,note:'Priced from the verified DraftKings moneylines (via ESPN). A Polymarket price could not be verified for every leg, so no best book is claimed.'};
  }
  function dedupeSort(legs){
    var seen={},out=[];
    legs.forEach(function(l){if(!l.name||seen[l.name])return;seen[l.name]=1;out.push(l);});
    out.sort(function(a,b){return b.prob-a.prob;});
    return out;
  }
  function specialFrom(pool,title){
    if(!pool||pool.length<4)return null;
    /* One leg per game (Nov 22, 2026) — never two legs from the
       same game on one slip. */
    var legs=[],seenGame={};
    for(var i=0;i<pool.length&&legs.length<6;i++){
      var l=pool[i];
      if(l.gameId&&seenGame[l.gameId])continue;
      if(l.gameId)seenGame[l.gameId]=1;
      legs.push(l);
    }
    if(legs.length<4)return null;
    var hit=legs.reduce(function(a,l){return a*l.prob;},1);
    return{title:title,legs:legs,hit:hit};
  }
  function rebPool(games){
    var legs=[];
    games.forEach(function(g){(g.allProps||[]).forEach(function(pr){
      if(pr.label!=='Reb')return;
      if(dnBlockedForGame(g,pr.id,pr.name))return;
      legs.push({kind:'Prop',name:pr.name,prob:modelPropProb(pr).prob,text:pr.name+' Over '+pr.line+' Reb',sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 avg '+pr.avg+' reb/gm',avg:pr.avg,line:pr.line,key:'reb-'+g.id+'-'+pr.name,gameId:g.id,stat:'Reb'});
    });});
    return dedupeSort(legs);
  }
  function goalsPool(games){
    var legs=[];
    games.forEach(function(g){(g.allProps||[]).forEach(function(pr){
      if(pr.label!=='Goals')return;
      if(dnBlockedForGame(g,pr.id,pr.name))return;
      legs.push({kind:'Prop',name:pr.name,prob:modelPropProb({avg:pr.avg,line:0.5,l5:pr.l5,hitRate:(pr.line===0.5?pr.hitRate:null)}).prob,text:pr.name+' Over 0.5 Goals',sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 avg '+pr.avg+' goals/gm',avg:pr.avg,line:0.5,key:'goal-'+g.id+'-'+pr.name,gameId:g.id,stat:'Goals'});
    });});
    return dedupeSort(legs);
  }
  /* TD hit rates (Nov 22, 2026): a TD leg is priced off the
     player's ACTUAL fraction of games with a touchdown (season
     blended 55/45 with last-5), not 1-exp(-rate). The Poisson
     estimate is only a fallback when no gamelog could be read. */
  function enrichTdHitRates(lg,games){
    if(lg.key!=='nfl')return Promise.resolve();
    var tps=[];
    games.forEach(function(g){(g.tdPlayers||[]).forEach(function(tp){tps.push(tp);});});
    return Promise.all(tps.slice(0,24).map(function(tp){
      return dnPropHitRate(lg,tp.id,'TD',0.5).then(function(hr){if(hr!=null)tp.hitRate=hr;}).catch(function(){});
    })).then(function(){});
  }
  /* Next-man-up TD backups (Nov 22, 2026): when a team's TD leader
     is Out/Doubtful, the backup who inherits the goal-line work is
     found from the team roster (RBs for a rushing leader, WR/TEs
     for a receiving leader) and added as a TD leg, flagged as the
     backup. The backup is preferred over a similar healthy starter
     when the parlay is picked (see rankTdLegs). */
  var dnRosterCache={};
  function dnTeamBackup(lg,g,teamId,pos,starter){
    var key='nfl-roster-'+teamId;
    var rp=dnRosterCache[key];
    if(!rp){
      rp=fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/'+teamId+'/roster').catch(function(){return null;});
      dnRosterCache[key]=rp;
    }
    return rp.then(function(roster){
      if(!roster)return;
      var wantPos=(pos==='RB'?['RB']:['WR','TE']);
      var cands=[];
      (roster.athletes||[]).forEach(function(gr){
        if(gr.position!=='offense')return;
        (gr.items||[]).forEach(function(a){
          var pp=(a.position||{}).abbreviation||'';
          if(wantPos.indexOf(pp)<0)return;
          var id=String(a.id||''),nm=a.displayName||'';
          if(!id||!nm||nm===starter.name)return;
          if(dnBlockedForGame(g,id,nm))return;
          cands.push({id:id,name:nm});
        });
      });
      return Promise.all(cands.slice(0,8).map(function(c){
        return dnGamelog(lg,c.id).then(function(d){
          if(!d)return null;
          var series=dnSeriesFromGamelog(d,{names:['rushingTouchdowns','receivingTouchdowns'],sum:true},20);
          if(!series||series.length<3)return null;
          var td=series.reduce(function(a,b){return a+b;},0);
          if(td<=0)return null;
          return{id:c.id,name:c.name,td:td,gp:series.length,hitRate:dnHitRate(series,0.5)};
        }).catch(function(){return null;});
      })).then(function(res){
        var best=null;
        res.forEach(function(r){
          if(!r)return;
          if(!best||r.td>best.td||(r.td===best.td&&(r.hitRate||0)>(best.hitRate||0)))best=r;
        });
        if(!best)return;
        var exists=(g.tdPlayers||[]).some(function(tp){return tp.name===best.name;});
        if(exists)return;
        (g.tdPlayers=g.tdPlayers||[]).push({name:best.name,id:best.id,td:best.td,gp:best.gp,game:g,pos:pos,teamId:teamId,backup:true,backupNote:'starting '+pos+' out \u2014 backup gets goal-line work',hitRate:best.hitRate});
      });
    }).catch(function(){});
  }
  function enrichTdBackups(lg,games){
    if(lg.key!=='nfl')return Promise.resolve();
    var jobs=[];
    games.forEach(function(g){
      var blocked=g.blockedTd||{};
      Object.keys(blocked).forEach(function(key){
        var b=blocked[key];
        var parts=key.split('|');
        jobs.push(dnTeamBackup(lg,g,parts[0],parts[1],b));
      });
    });
    return Promise.all(jobs).catch(function(){});
  }
  /* Rank TD legs: a backup is preferred over a healthy starter on
     another team when their chances are close (within 5 points) —
     the backup inherits the goal-line work. Otherwise the higher
     probability wins. */
  function rankTdLegs(legs){
    return legs.slice().sort(function(a,b){
      var pa=a.prob||0,pb=b.prob||0,ba=!!a.backup,bb=!!b.backup;
      if(ba!==bb&&Math.abs(pa-pb)<0.05)return ba?-1:1;
      if(pb!==pa)return pb-pa;
      return (bb?1:0)-(ba?1:0);
    });
  }
  function tdPool(games){
    var legs=[];
    games.forEach(function(g){(g.tdPlayers||[]).forEach(function(tp){
      if(dnBlockedForGame(g,tp.id,tp.name))return;
      if(!tp.gp||tp.td<=0)return;
      var rate=tp.td/tp.gp;
      var prob;
      if(tp.hitRate!=null&&!isNaN(tp.hitRate)){prob=tp.hitRate;}
      else{prob=1-Math.exp(-rate);}
      if(prob<0.15)prob=0.15;if(prob>0.85)prob=0.85;
      legs.push({kind:'Prop',name:tp.name,prob:prob,text:tp.name+' — Anytime TD',sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 '+tp.td+' TD in '+tp.gp+' games this season'+(tp.backup?' \u00b7 starting '+tp.pos+' out \u2014 backup gets goal-line work':''),avg:Math.round(rate*100)/100,key:'td-'+g.id+'-'+tp.name,gameId:g.id,stat:'TD',backup:!!tp.backup});
    });});
    return dedupeSort(legs);
  }
  function sogPool(games){
    var legs=[];
    games.forEach(function(g){(g.sogProps||[]).forEach(function(sp){
      if(dnBlockedForGame(g,sp.id,sp.name))return;
      var line=simLine(sp.avg);
      legs.push({kind:'Prop',name:sp.name,prob:modelPropProb({avg:sp.avg,line:line,l5:sp.l5,hitRate:sp.hitRate}).prob,text:sp.name+' Over '+line+' Shots on Goal',sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 avg '+sp.avg+' shots/gm',avg:sp.avg,line:line,key:'sog-'+g.id+'-'+sp.name,gameId:g.id,stat:'SOG'});
    });});
    return dedupeSort(legs);
  }
  function threePool(games){
    var legs=[];
    games.forEach(function(g){(g.threeProps||[]).forEach(function(sp){
      if(dnBlockedForGame(g,sp.id,sp.name))return;
      var line=simLine(sp.avg);
      legs.push({kind:'Prop',name:sp.name,prob:modelPropProb({avg:sp.avg,line:line,l5:sp.l5,hitRate:sp.hitRate}).prob,text:sp.name+' Over '+line+' 3-Pointers',sub:g.away.abbr+' at '+g.home.abbr+' \u00b7 avg '+sp.avg+' 3PM/gm',avg:sp.avg,line:line,key:'3pm-'+g.id+'-'+sp.name,gameId:g.id,stat:'3PM'});
    });});
    return dedupeSort(legs);
  }
  /* Verified per-player averages that the summary leaders do not
     carry — ESPN core season stats (CORS-open like the rest of ESPN):
     NBA avg 3-pointers made, NHL avg shots (= shots on goal). */
  function coreStatAvg(sportPath,league,athleteId,statName){
    function attempt(yr){
      return fetchJSON('https://sports.core.api.espn.com/v2/sports/'+sportPath+'/leagues/'+league+'/seasons/'+yr+'/types/2/athletes/'+athleteId+'/statistics').then(function(d){
        var cats=((d&&d.splits&&d.splits.categories)||[]);
        for(var i=0;i<cats.length;i++){var stats=cats[i].stats||[];for(var j=0;j<stats.length;j++){if(stats[j].name===statName){var v=parseFloat(stats[j].value);if(!isNaN(v)&&v>0)return v;}}}
        return null;
      }).catch(function(){return null;});
    }
    var yr=seasonEndYear();
    return attempt(yr).then(function(v){return v!=null?v:attempt(yr-1);});
  }
  function enrichSpecials(lg,gamesToday){
    if(lg.key==='nba'){
      var seen={},list=[];
      gamesToday.forEach(function(g){(g.allProps||[]).forEach(function(pr){if(pr.label==='Pts'&&pr.id&&!seen[pr.id]){seen[pr.id]=1;list.push({g:g,pr:pr});}});});
      return Promise.all(list.slice(0,20).map(function(it){return coreStatAvg('basketball','nba',it.pr.id,'avgThreePointFieldGoalsMade').then(function(avg){if(avg!=null){(it.g.threeProps=it.g.threeProps||[]).push({name:it.pr.name,id:it.pr.id,avg:Math.round(avg*10)/10,teamId:it.pr.teamId});}});})).then(function(){});
    }
    if(lg.key==='nhl'){
      var seen2={},list2=[];
      gamesToday.forEach(function(g){(g.allProps||[]).forEach(function(pr){if(pr.id&&!seen2[pr.id+'-'+g.id]){seen2[pr.id+'-'+g.id]=1;list2.push({g:g,pr:pr});}});});
      return Promise.all(list2.slice(0,16).map(function(it){return coreStatAvg('hockey','nhl',it.pr.id,'avgShots').then(function(avg){if(avg!=null){(it.g.sogProps=it.g.sogProps||[]).push({name:it.pr.name,id:it.pr.id,avg:Math.round(avg*10)/10,teamId:it.pr.teamId});}});})).then(function(){});
    }
    return Promise.resolve();
  }
  function legDec(l){return (l.kind==='ML'&&l.dkDec)?l.dkDec:(1/l.prob);}
  /* Extreme Lotto — one longshot per sport with a REAL chance:
     6-8 legs from the same verified model pool, each leg roughly
     50-70% on its own, chosen for value (book price vs model %) so
     the combined payout honestly reaches 100x-400x while the
     combined hit chance stays around 1-3%. If no combination can
     honestly do that today, no slip is built — never forced. */
  function buildExtremeLotto(pool){
    var cand=pool.filter(function(l){return l.prob>=0.48&&l.prob<=0.72;});
    if(cand.length<6)return null;
    function val(l){return legDec(l)*l.prob;}
    var orders=[
      cand.slice().sort(function(a,b){return (val(b)-val(a))||(b.prob-a.prob);}),
      cand.slice().sort(function(a,b){return ((b.edge||0)-(a.edge||0))||(val(b)-val(a));}),
      cand.slice().sort(function(a,b){return b.prob-a.prob;})
    ];
    function attempt(sorted){
      var legs=[],usedName={},perGame={};
      for(var i=0;i<sorted.length&&legs.length<8;i++){
        var l=sorted[i];
        if(l.name&&usedName[l.name])continue;
        if(l.gameId&&(perGame[l.gameId]||0)>=1)continue;
        legs.push(l);if(l.name)usedName[l.name]=1;if(l.gameId)perGame[l.gameId]=(perGame[l.gameId]||0)+1;
        if(legs.length>=6){
          var hit=legs.reduce(function(a,x){return a*x.prob;},1);
          var mult=parlayPayout({legs:legs}).amount/10;
          if(hit>=0.007&&hit<=0.035&&mult>=100&&mult<=420)return{title:'Extreme Lotto',legs:legs.slice(),hit:hit,extreme:true};
          if(mult>420||hit<0.007){legs.pop();if(l.name)delete usedName[l.name];if(l.gameId)perGame[l.gameId]--;}
        }
      }
      return null;
    }
    for(var o=0;o<orders.length;o++){var r=attempt(orders[o]);if(r)return r;}
    return null;
  }
  /* NFL Touchdown Slip (Nov 22, 2026) — exactly 4 legs, each a
     plus-money TD scorer at roughly 30–45% TD probability (about
     +120 to +230). No heavy-chalk scorers at ~70%. One leg per
     game; backups preferred over a similar healthy starter. If
     fewer than 4 qualify in the band, no slip is built — never
     forced with chalk. */
  function buildTdParlay(games){
    var legs=rankTdLegs(tdPool(games).filter(function(l){return l.prob>=0.30&&l.prob<=0.45;}));
    var perGame={},picked=[];
    legs.forEach(function(l){
      if(picked.length>=4)return;
      if(perGame[l.gameId])return;
      perGame[l.gameId]=1;picked.push(l);
    });
    if(picked.length<4)return null;
    var hit=picked.reduce(function(a,l){return a*l.prob;},1);
    return{title:'Touchdown Slip',legs:picked,hit:hit};
  }
  /* NFL Lotto Bet of the Day (Nov 22, 2026) — a COMPLETE full-slate
     lotto: one touchdown scorer from EVERY game on the slate, each
     a plus-money scorer at roughly 30–45% TD probability. The NFL
     only plays once a week, so this is the big weekly lottery
     ticket. Not capped at 4 legs — it takes one scorer per game.
     A game with no qualifying plus-money scorer is skipped rather
     than forced with chalk. The combined hit % is honestly very
     low and the $10 payout is huge. */
  function buildNflLotto(games){
    var legs=rankTdLegs(tdPool(games).filter(function(l){return l.prob>=0.30&&l.prob<=0.45;}));
    var perGame={},picked=[];
    legs.forEach(function(l){
      if(perGame[l.gameId])return;
      perGame[l.gameId]=1;picked.push(l);
    });
    if(picked.length<4)return null;
    var hit=picked.reduce(function(a,l){return a*l.prob;},1);
    return{title:'Lotto Bet of the Day',legs:picked,hit:hit,lotto:true,slate:true};
  }
  function buildParlays(lg,games){
    var pool=buildLegPool(lg,games);
    if(pool.length<2)return[];
    function prod(ls){return ls.reduce(function(a,l){return a*l.prob;},1);}
    var out=[];
    /* Edge Parlay (Nov 22, 2026) — exactly 2 legs, the two strongest
       by model % / edge, one per game. Only legs whose model % beats
       the book's price by 2+ points. No edge, no parlay — never
       padded with chalk. */
    var edgeLegs=pool.filter(function(l){return l.edge>=0.02&&l.prob>=0.50;});
    var picked=[],gameCount={};
    edgeLegs.forEach(function(l){
      if(picked.length>=2)return;
      if(gameCount[l.gameId])return;
      picked.push(l);gameCount[l.gameId]=1;
    });
    if(picked.length===2&&prod(picked)>=0.10)out.push({title:'Edge Parlay',legs:picked,hit:prod(picked),edge:true});
    /* Lotto Bet of the Day — NFL: a COMPLETE full-slate lotto, one
       touchdown scorer from every game (Nov 22, 2026; see
       buildNflLotto). Other sports: plus-money underdogs + live
       longshot props, 4-5 legs, big payout, honest low hit %. One
       leg per game on every slip. */
    if(lg.key==='nfl'){
      var nflLotto=buildNflLotto(games);
      if(nflLotto)out.push(nflLotto);
    }else{
      var dogs=pool.filter(function(l){return l.kind==='ML'&&l.dkDec&&l.dkDec>=2.0;}).sort(function(a,b){return b.prob-a.prob;});
      var longProps=pool.filter(function(l){return l.kind==='Prop'&&l.prob>=0.26&&l.prob<=0.50;});
      var lotto=[],di=0,pi2=0,seenK={},seenGame={};
      while(lotto.length<5&&(di<dogs.length||pi2<longProps.length)){
        if(di<dogs.length){var d1=dogs[di++];if(!seenK[d1.key]&&!(d1.gameId&&seenGame[d1.gameId])){seenK[d1.key]=1;if(d1.gameId)seenGame[d1.gameId]=1;lotto.push(d1);}}
        if(lotto.length<5&&pi2<longProps.length){var p1=longProps[pi2++];if(!seenK[p1.key]&&!(p1.gameId&&seenGame[p1.gameId])){seenK[p1.key]=1;if(p1.gameId)seenGame[p1.gameId]=1;lotto.push(p1);}}
      }
      if(lotto.length>=4)out.push({title:'Lotto Bet of the Day',legs:lotto,hit:prod(lotto),lotto:true});
    }
    var extreme=buildExtremeLotto(pool);
    if(extreme)out.push(extreme);
    return out;
  }
  /* ---- Live slip progress + final outcome (Nov 21, 2026) -----------
     Lines are FROZEN as placed — the model % and payout on a card
     never change after the slip is built. Progress is read from the
     live ESPN scoreboard (and, for prop legs, the game's box score):
     a leg is HIT only when its condition is actually met, MISS only
     when the game is final and it was not met, otherwise pending.
     Nothing is guessed — a leg that cannot be verified stays
     pending and the slip shows progress only. */
  var dnLiveSlips={};
  var dnSbCache={},dnBoxCache={};
  function dnScoreboard(lg,yyyymmdd){
    var key=lg.key+'-'+yyyymmdd,now=Date.now();
    var c=dnSbCache[key];
    if(c&&now-c.at<120000)return c.p;
    var p=fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard?dates='+yyyymmdd).then(function(sb){
      var m={};
      ((sb&&sb.events)||[]).forEach(function(ev){
        var comp=(ev.competitions||[])[0];if(!comp)return;
        var st=(comp.status&&comp.status.type)||{};
        var teams={};
        (comp.competitors||[]).forEach(function(cc){teams[cc.homeAway]={abbr:(cc.team||{}).abbreviation||'',score:(cc.score&&cc.score.value!=null)?parseFloat(cc.score.value):null};});
        m[String(ev.id)]={state:st.state||'',completed:!!st.completed,clock:(comp.status&&comp.status.displayClock)||'',period:(comp.status&&comp.status.period)||0,away:teams.away||{},home:teams.home||{}};
      });
      return m;
    }).catch(function(){return {};});
    dnSbCache[key]={p:p,at:now};return p;
  }
  function dnBoxscore(lg,gameId){
    var key=lg.key+'-'+gameId,now=Date.now();
    var c=dnBoxCache[key];
    if(c&&now-c.at<120000)return c.p;
    var p=fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/summary?event='+gameId).then(function(d){return d&&d.boxscore?d.boxscore:null;}).catch(function(){return null;});
    dnBoxCache[key]={p:p,at:now};return p;
  }
  /* Stat label (as stored on a leg) -> candidate ESPN boxscore names.
     Several candidates per stat because ESPN's names differ by sport
     and by summary layout; the first match wins. */
  var DN_STATMAP={Pts:['PTS','Points'],Reb:['REB','Rebounds'],Ast:['AST','Assists'],'3PM':['3PT','3PM'],Goals:['G','Goals'],Assists:['A','Assists'],Points:['PTS','Points'],SOG:['SOG','S','Shots'],'Pass Yds':['passingYards','Pass Yds'],'Rush Yds':['rushingYards','Rush Yds'],'Rec Yds':['receivingYards','Rec Yds']};
  function dnBoxStat(lg,box,playerName,stat){
    if(!box||!playerName||!stat)return null;
    var norm=dnNormName(playerName);
    var found=[];
    (box.players||[]).forEach(function(pl){
      (pl.statistics||[]).forEach(function(sg){
        (sg.athletes||[]).forEach(function(a){
          var nm=((a.athlete||{}).displayName||(a.athlete||{}).shortName)||'';
          if(dnNormName(nm)===norm)found.push({names:sg.names||[],stats:a.stats});
        });
      });
    });
    if(!found.length)return null;
    if(stat==='TD'){
      var t=0,ok=false;
      found.forEach(function(en){
        ['rushingTouchdowns','receivingTouchdowns'].forEach(function(k){
          var ix=en.names.indexOf(k);
          if(ix>=0&&en.stats&&en.stats[ix]!=null){t+=parseFloat(en.stats[ix])||0;ok=true;}
        });
      });
      return ok?t:null;
    }
    var keys=DN_STATMAP[stat];
    if(!keys)return null;
    for(var j=0;j<found.length;j++){
      for(var k=0;k<keys.length;k++){
        var ix=found[j].names.indexOf(keys[k]);
        if(ix>=0&&found[j].stats&&found[j].stats[ix]!=null){var v=parseFloat(found[j].stats[ix]);return isNaN(v)?null:v;}
      }
    }
    return null;
  }
  function dnLegGameId(l){
    if(l.gameId)return String(l.gameId);
    var m=String(l.key||'').match(/^[a-z0-9]+-(\d+)-/);
    return m?m[1]:null;
  }
  function dnLegSide(l){
    if(l.side)return l.side;
    var m=String(l.key||'').match(/-(away|home)$/);
    return m?m[1]:null;
  }
  function dnLegState(lg,l,sbMap){
    var gid=dnLegGameId(l);
    var g=gid?sbMap[gid]:null;
    if(!g)return Promise.resolve({st:'unknown',note:'No live score yet',val:null});
    if(l.kind==='ML'){
      var side=dnLegSide(l);
      if(!side)return Promise.resolve({st:'unknown',note:'',val:null});
      var mine=side==='away'?g.away:g.home,opp=side==='away'?g.home:g.away;
      var sc=(mine.abbr||'')+' '+(mine.score==null?'—':mine.score)+' – '+(opp.abbr||'')+' '+(opp.score==null?'—':opp.score);
      if(g.completed){
        if(mine.score==null||opp.score==null)return Promise.resolve({st:'unknown',note:sc,val:null});
        if(mine.score===opp.score)return Promise.resolve({st:'miss',note:sc+' (tie)',val:null});
        return Promise.resolve({st:mine.score>opp.score?'hit':'miss',note:sc,val:null});
      }
      if(g.state==='in')return Promise.resolve({st:'live',note:sc+(g.clock?' · '+g.clock:''),val:null});
      return Promise.resolve({st:'pending',note:'Starts later today',val:null});
    }
    var stat=l.stat||null;
    if(!stat)return Promise.resolve({st:'unknown',note:'',val:null});
    if(g.completed||g.state==='in'){
      return dnBoxscore(lg,gid).then(function(box){
        var val=dnBoxStat(lg,box,l.name,stat);
        if(val==null)return {st:'unknown',note:g.completed?'Final — stat not verified':'Live — stat not verified yet',val:null};
        var need=(l.streak&&l.streakLine!=null)?l.streakLine:l.line;
        var hit=(l.streak&&l.streakLine!=null)?(val>=need):(val>l.line);
        var note=l.name+' '+val+' (needs '+(l.streak?'≥ '+need:'over '+l.line)+')';
        if(g.completed)return {st:hit?'hit':'miss',note:note,val:val};
        return {st:hit?'hit':'live',note:note,val:val};
      });
    }
    return Promise.resolve({st:'pending',note:'Starts later today',val:null});
  }
  function dnSlipProgress(rec,sbByLg){
    var lg=rec.league,slip=rec.slip;
    return Promise.all(slip.legs.map(function(l){return dnLegState(lg,l,sbByLg[lg.key]||{});})).then(function(states){
      var hit=0,miss=0,live=0,pending=0;
      states.forEach(function(s){if(s.st==='hit')hit++;else if(s.st==='miss')miss++;else if(s.st==='live')live++;else pending++;});
      var total=slip.legs.length;
      var outcome=(miss>0)?'lost':(hit===total?'won':'pending');
      return{states:states,hit:hit,miss:miss,live:live,pending:pending,total:total,outcome:outcome,pct:total?Math.round(hit/total*100):0};
    });
  }
  function dnRenderSlipProgress(card,out,slip){
    var el=card.querySelector('[data-pl-progress]');
    if(!el)return;
    var head='';
    if(out.outcome==='won'){var pay=parlayPayout(slip);head='<div class="pl-outcome won">✓ WON — $10 → $'+pay.amount.toFixed(2)+'</div>';}
    else if(out.outcome==='lost'){head='<div class="pl-outcome lost">✗ LOST</div>';}
    else{head='<div class="pl-progbar"><i style="width:'+out.pct+'%"></i></div><div class="pl-progtxt">Progress: '+out.hit+' of '+out.total+' legs hit ('+out.pct+'%)</div>';}
    el.innerHTML=head;
    card.querySelectorAll('.pl-legstate').forEach(function(n){n.remove();});
    var rows=card.querySelectorAll('.parlay-leg');
    out.states.forEach(function(s,i){
      var row=rows[i];if(!row)return;
      var badge=s.st==='hit'?'<span class="pl-badge hit">✓ HIT</span>':s.st==='miss'?'<span class="pl-badge miss">✗ MISS</span>':s.st==='live'?'<span class="pl-badge live">● LIVE</span>':'<span class="pl-badge pend">… PENDING</span>';
      var dv=document.createElement('div');
      dv.className='pl-legstate';
      dv.innerHTML=badge+'<span>'+esc(s.note||'')+'</span>';
      row.parentNode.insertBefore(dv,row.nextSibling);
    });
  }
  function dnUpdateParlayProgress(){
    var cards=document.querySelectorAll('#parlayList .parlay-card[data-pl-key]');
    if(!cards.length)return;
    var tk=etKeyPlus(0);
    Promise.all(LEAGUES.map(function(lg){return dnScoreboard(lg,tk);})).then(function(maps){
      var sbByLg={};LEAGUES.forEach(function(lg,i){sbByLg[lg.key]=maps[i]||{};});
      cards.forEach(function(card){
        var rec=dnLiveSlips[card.getAttribute('data-pl-key')];
        if(!rec)return;
        dnSlipProgress(rec,sbByLg).then(function(out){dnRenderSlipProgress(card,out,rec.slip);});
      });
    });
  }
  var dnProgTimer=null;
  function dnStartProgTimer(){
    if(dnProgTimer)return;
    dnProgTimer=setInterval(function(){
      if(document.querySelector('#parlayList .parlay-card[data-pl-key]'))dnUpdateParlayProgress();
    },5*60*1000);
  }
  function dnWireCarousels(listEl){
    if(!listEl)return;
    listEl.querySelectorAll('.parlay-carousel').forEach(function(car){
      var track=car.querySelector('.parlay-track');if(!track)return;
      var dots=car.querySelectorAll('.parlay-dot');
      function setActive(){
        var best=0,bd=1e9;
        for(var i=0;i<track.children.length;i++){var dd=Math.abs(track.children[i].offsetLeft-track.scrollLeft);if(dd<bd){bd=dd;best=i;}}
        dots.forEach(function(d,i){d.classList.toggle('is-active',i===best);});
      }
      track.addEventListener('scroll',function(){setActive();},{passive:true});
      dots.forEach(function(d,i){d.addEventListener('click',function(){var c=track.children[i];if(c)track.scrollTo({left:c.offsetLeft,behavior:'smooth'});});});
      setActive();
    });
  }
  /* ---- Yesterday's Winners (Nov 21, 2026) -------------------------
     Per-visitor only: when the simulator builds its pre-game slips
     each day, they are saved to localStorage (legs + odds + date).
     On a later visit, the previous day's saved slips are checked
     against the final scores (ESPN scoreboard + box scores) and the
     ones that fully hit are featured. If nothing was saved or
     nothing won, a quiet one-line state is shown — never a guessed
     result. */
  var DN_SLIPS_KEY='dnBetSimSlips';
  function dnLoadSavedSlips(){try{var v=JSON.parse(localStorage.getItem(DN_SLIPS_KEY)||'{}');return (v&&typeof v==='object')?v:{};}catch(e){return {};}}
  function dnSaveLeagueSlips(lg,parlays){
    if(window.__BETSIM_OFF)return;
    if(!parlays||!parlays.length)return;
    try{
      var all=dnLoadSavedSlips(),tk=todayStr();
      var day=all[tk]||(all[tk]={});
      if(day[lg.key]&&day[lg.key].length)return;
      day[lg.key]=parlays.map(function(p){
        return{title:p.title,edge:!!p.edge,lotto:!!p.lotto,streak:!!p.streak,extreme:!!p.extreme,hit:p.hit,payout:parlayPayout(p).amount,legs:p.legs.map(function(l){return{text:l.text,kind:l.kind,key:l.key,gameId:l.gameId||dnLegGameId(l),name:l.name||null,line:(l.line!=null?l.line:null),stat:l.stat||null,streak:!!l.streak,streakLine:(l.streakLine!=null?l.streakLine:null),prob:l.prob};})};
      });
      var dates=Object.keys(all).sort();
      while(dates.length>3){delete all[dates.shift()];}
      localStorage.setItem(DN_SLIPS_KEY,JSON.stringify(all));
    }catch(e){}
  }
  function dnRenderWinners(){
    if(window.__BETSIM_OFF)return;
    var st=document.getElementById('winnersStatus'),list=document.getElementById('winnersList'),ttl=document.getElementById('winnersTitle');
    if(!st||!list)return;
    function quiet(){st.textContent='No winning parlays to feature yet — check back tomorrow.';list.innerHTML='';}
    var all=dnLoadSavedSlips();
    var dates=Object.keys(all).sort();
    var tk=todayStr(),prev=null;
    for(var i=dates.length-1;i>=0;i--){if(dates[i]<tk){prev=dates[i];break;}}
    if(!prev||!all[prev]){quiet();return;}
    var slips=[];
    Object.keys(all[prev]).forEach(function(lgKey){(all[prev][lgKey]||[]).forEach(function(s){s._lg=lgKey;slips.push(s);});});
    if(!slips.length){quiet();return;}
    var yest=etKeyPlus(-1);yest=yest.slice(0,4)+'-'+yest.slice(4,6)+'-'+yest.slice(6,8);
    if(ttl)ttl.textContent=(prev===yest)?'🏆 Yesterday’s Winners':'🏆 Winning Parlays — '+prev;
    st.textContent='Checking yesterday’s slips against the final scores…';
    var ymd=prev.replace(/-/g,'');
    var lgByKey={};LEAGUES.forEach(function(lg){lgByKey[lg.key]=lg;});
    var lgKeys=[];slips.forEach(function(s){if(lgKeys.indexOf(s._lg)<0)lgKeys.push(s._lg);});
    Promise.all(lgKeys.map(function(k){return dnScoreboard(lgByKey[k],ymd);})).then(function(maps){
      var sbByLg={};lgKeys.forEach(function(k,i){sbByLg[k]=maps[i]||{};});
      return Promise.all(slips.map(function(s){
        var lg=lgByKey[s._lg];if(!lg)return Promise.resolve(null);
        return Promise.all(s.legs.map(function(l){return dnLegState(lg,l,sbByLg[s._lg]||{});})).then(function(states){
          var allHit=states.length>0&&states.every(function(x){return x.st==='hit';});
          return allHit?s:null;
        });
      }));
    }).then(function(winners){
      winners=winners.filter(Boolean);
      if(!winners.length){quiet();return;}
      st.textContent='These are the simulator’s picks from '+prev+' that won — what a $10 bet would have returned.';
      list.innerHTML=winners.map(function(s){
        var legsHtml=s.legs.map(function(l){return '<div class="parlay-leg"><span><b>'+esc(l.text)+'</b></span><span class="p-prob">✓</span></div>';}).join('');
        return '<div class="parlay-card"><div class="parlay-head"><span class="parlay-title">'+esc(s.title||'Parlay')+'</span><span class="parlay-count">'+s.legs.length+' legs</span></div>'+legsHtml+'<div class="parlay-hit"><div class="hit-pay">$10 → $'+s.payout.toFixed(2)+'</div><div class="hit-lab">Won on '+esc(prev)+' · simulation only</div></div></div>';
      }).join('');
    }).catch(function(){quiet();});
  }

  function renderParlays(res){
    if(window.__BETSIM_OFF)return Promise.resolve();
    var list=document.getElementById('parlayList'),pst=document.getElementById('parlayStatus');
    if(!list)return Promise.resolve();
    var tk=todayStr();
    var todays=LEAGUES.map(function(lg,li){
      return (res[li]||[]).filter(function(g){return etDay(g.date)===tk;});
    });
    var jobs=[];
    LEAGUES.forEach(function(lg,li){jobs.push(enrichSpecials(lg,todays[li]).then(function(){return enrichStreaks(lg,todays[li]);}).catch(function(){}));jobs.push(enrichModel(lg,todays[li]).catch(function(){}));if(lg.key==='nfl'){jobs.push(enrichTdBackups(lg,todays[li]).then(function(){return enrichTdHitRates(lg,todays[li]);}).catch(function(){}));}});
    var kalJob=(window.__kalshiLoad?window.__kalshiLoad().catch(function(){}):Promise.resolve());
    return Promise.all(jobs.concat([kalJob])).then(function(){
    var h='',any=false;
    LEAGUES.forEach(function(lg,li){
      var games=res[li]||[];
      var gamesToday=todays[li];
      h+='<p class="brk-conf">'+lg.label+' — Parlays of the Day</p>';
      if(!gamesToday.length){
        h+='<p class="astatus">No '+esc(lg.label.replace(/^[^ ]+ /,''))+' games today — no parlays today. Parlays only use today&rsquo;s games, so every parlay settles today.</p>';
        return;
      }
      var parlays=buildParlays(lg,gamesToday);
      var notes='';
      var streakRes=buildStreakParlay(lg,gamesToday);
      if(streakRes.parlay)parlays.push(streakRes.parlay);
      else if(streakRes.found===1&&streakRes.one)notes+='<p class="astatus">\ud83d\udd25 Streak Lotto: only one 6/6 streak today \u2014 '+esc(streakRes.one.text)+' hit this line in all 6 of his last 6 games, but one leg is not a lotto, so no slip was built.</p>';
      else notes+='<p class="astatus">\ud83d\udd25 Streak Lotto: no player in today\u2019s '+esc(lg.label.replace(/^[^ ]+ /,''))+' games has a 6/6 streak even at the lowest line from their last 6 games (their 6-game minimum \u2014 e.g. 1+ threes or 4+ rebounds) \u2014 no streak lotto today. It only runs on a real 6/6 streak.</p>';
      function addSpecial(pool,title,miss){
        var sp=specialFrom(pool,title);
        if(sp)parlays.push(sp);else notes+='<p class="astatus">'+esc(miss)+'</p>';
      }
      if(lg.key==='nfl'){
        var tdPar=buildTdParlay(gamesToday);
        if(tdPar)parlays.push(tdPar);
        else notes+='<p class="astatus">NFL Touchdown slip: not enough verified plus-money legs today — no touchdown parlay shown.</p>';
      }
      if(lg.key==='nhl'){
        addSpecial(sogPool(gamesToday),'Shots on Goal','NHL Shots on Goal slip: not enough verified legs today — no shots parlay shown.');
        addSpecial(goalsPool(gamesToday),'Goals','NHL Goals slip: not enough verified legs today — no goals parlay shown.');
      }
      if(lg.key==='nba'){
        addSpecial(rebPool(gamesToday),'Rebounds','NBA Rebounds slip: not enough verified legs today — no rebounds parlay shown.');
        addSpecial(threePool(gamesToday),'3-Pointers','NBA 3-Pointers slip: not enough verified legs today — no 3-pointers parlay shown.');
      }
      var hadExtreme=parlays.some(function(p){return p.extreme;});
      /* Cap (Nov 21, 2026): max 4 pre-game bets per sport per day
         (was 2), shown in a swipeable carousel. Keep the strongest
         — ranked by model hit %, Edge Parlay winning a tie, then
         a Streak slip — and drop the rest instead of stacking
         5-6 slips a day per sport. */
      parlays.sort(function(a,b){if(b.hit!==a.hit)return b.hit-a.hit;var ea=(a.edge?1:0)+(a.streak?0.5:0),eb=(b.edge?1:0)+(b.streak?0.5:0);return eb-ea;});
      /* The full-slate NFL lotto is the weekly ticket — it is never
         dropped by the cap, even though its hit % sorts last. */
      var slatePar=parlays.filter(function(p){return p.slate;});
      var restPar=parlays.filter(function(p){return !p.slate;});
      if(restPar.length>4){var droppedN=restPar.length-4;restPar=restPar.slice(0,4);notes+='<p class="astatus">Max 4 pre-game bets per sport per day — the 4 strongest by model hit % / edge are above; '+droppedN+' other '+esc(lg.label.replace(/^[^ ]+ /,''))+' slip'+(droppedN===1?'':'s')+' the model built today '+(droppedN===1?'was':'were')+' dropped.</p>';}
      parlays=restPar.concat(slatePar);
      /* Save today's slips for the "Yesterday's Winners" feature
         (Nov 21, 2026): first non-empty set per league per day wins,
         so the morning's slips are the ones checked tomorrow. */
      dnSaveLeagueSlips(lg,parlays);
      if(!parlays.length){h+='<p class="astatus">No real edge found in today&rsquo;s games for this sport — no parlay forced. The Edge Parlay only runs when the model beats the book&rsquo;s price.</p>'+notes;return;}
      any=true;
      var cardsStart=h.length;
      parlays.forEach(function(p,pi){
        dnLiveSlips[lg.key+'-'+pi]={league:lg,slip:p};
        var hitPct=p.hit*100;
        var hitTxt=hitPct>=10?hitPct.toFixed(1):hitPct.toFixed(2);
        var pay=parlayPayout(p);
        var leagueName=lg.label.replace(/^[^ ]+ /,'');
        var betTitle=p.streak?'Streak Lotto (hit in 6/6 last games)':(p.extreme?'Extreme Lotto':(p.lotto?'Lotto Bet of the Day':(p.edge?'Edge Parlay':(p.title||'Parlay'))));
        var titleTxt=p.streak?('\ud83d\udd25 '+esc(lg.label.replace(/^[^ ]+ /,''))+' Streak Lotto \u2014 6/6 Last 6 Games'):(p.extreme?('\ud83d\ude80 '+esc(lg.label.replace(/^[^ ]+ /,''))+' Extreme Lotto \u2014 Longshot With a Real Chance'):(p.lotto?('🎰 '+esc(lg.label.replace(/^[^ ]+ /,''))+' Lotto Bet of the Day'):(esc(lg.label.replace(/^[^ ]+ /,''))+' '+(p.edge?'Edge Parlay':'Parlay '+(pi+1)+' — '+esc(p.title)))));
        h+='<div class="parlay-card" data-pl-key="'+lg.key+'-'+pi+'"><div class="parlay-head"><span class="parlay-title">'+titleTxt+'</span><span class="parlay-count">'+p.legs.length+' legs</span></div>';
        p.legs.forEach(function(l){
          h+='<div class="parlay-leg"><span><b>'+esc(l.text)+'</b>'+(l.kind==='Prop'?' <span class="sim">SIM</span>':'')+(l.streak?' <span class="sim" style="color:#ffb347">6/6 STREAK</span>':'')+((l.edge!=null&&l.edge>=0.02)?' <span class="sim" style="color:#7ee2a8">+'+Math.round(l.edge*100)+'% EDGE</span>':'')+'<span class="p-sub">'+esc(l.sub)+'</span></span><span class="p-prob">'+Math.round(l.prob*100)+'%</span></div>';
        });
        h+='<div class="parlay-hit"><div class="hit-pct">'+esc(hitTxt)+'% chance to hit</div><div class="parlay-bar"><i style="width:'+Math.max(2,Math.min(100,hitPct)).toFixed(1)+'%"></i></div>';
        h+='<div class="hit-pay">$10 \u2192 $'+pay.amount.toFixed(2)+(pay.amount>10?' ('+fmtOdds(pay.amount/10)+')':'')+'</div><div class="hit-lab">'+esc(pay.note)+'</div>';
        if(pay.best)h+='<span class="hit-best">\u2605 Best payout: '+esc(pay.best)+'</span>';
        h+='</div>';
        h+='<div class="parlay-progress" data-pl-progress>Checking live scores\u2026</div>';
        h+='</div>';
      });
      var cardsHtml=h.slice(cardsStart);
      h=h.slice(0,cardsStart);
      if(parlays.length>1){h+='<div class="parlay-carousel"><div class="parlay-track">'+cardsHtml+'</div><div class="parlay-dots">'+parlays.map(function(_,di){return '<button type="button" class="parlay-dot'+(di===0?' is-active':'')+'" data-pl-dot="'+di+'" aria-label="Slip '+(di+1)+' of '+parlays.length+'"></button>';}).join('')+'</div></div>';}
      else{h+=cardsHtml;}
      h+=notes;
    });
    list.innerHTML=h;
    if(pst)pst.textContent=any?'':'No parlays could be built from verified legs in today\u2019s games right now.';
    var stamp=document.getElementById('parlayStamp');
    if(stamp)stamp.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    /* Live progress (Nov 21, 2026): wire the swipe carousels, then
       check each slip against the live scoreboard; re-check every
       5 minutes while the panel is open. */
    dnWireCarousels(list);dnUpdateParlayProgress();dnStartProgTimer();
    });
  }
  var loading=false;
  function render(){
    if(window.__BETSIM_OFF)return;
    if(loading)return;loading=true;
    var st=document.getElementById('betSimStatus'),box=document.getElementById('betSimGames');
    
    Promise.all(LEAGUES.map(loadLeague)).then(function(res){
      loading=false;
      var anyGames=false,h='';
      LEAGUES.forEach(function(lg,li){
        var games=res[li]||[];
        if(!games.length)return;
        anyGames=true;
        h+='<p class="brk-conf">'+lg.label+'</p>';
        games.forEach(function(g){
          h+='<div class="bsim-game2">';
          h+='<div class="bsim-top"><span class="bsim-teams">'+esc(g.away.name)+' at '+esc(g.home.name)+'</span><span class="bsim-when">'+esc(fmtWhen(g.date))+'</span></div>';
          if(g.ml){
            var pa=implied(g.ml.away),ph=implied(g.ml.home);
            h+='<div class="bsim-mlrow"><span class="bsim-chip">'+esc(g.away.abbr)+' ML <b>'+fmtML(g.ml.away)+'</b></span><span class="bsim-chip">'+esc(g.home.abbr)+' ML <b>'+fmtML(g.ml.home)+'</b></span>';
            if(pa!=null&&ph!=null){
              var norm=pa+ph,favIsAway=(pa/norm)>=(ph/norm);
              var fav=favIsAway?g.away:g.home,fp=Math.round((favIsAway?pa:ph)/norm*100);
              h+='<span class="bsim-chip fav">Sim lean: '+esc(fav.name)+' '+fp+'%</span>';
            }
            h+='</div>';
          }
          if(g.props&&g.props.length){
            h+='<div class="bsim-props2">'+g.props.map(function(pr){return '<p class="bsim-prop"><b>'+esc(pr.name)+'</b> — '+esc(pr.label)+' <b>'+esc(String(pr.line))+'</b> <span class="sim">SIM</span> <span class="avg">avg '+esc(String(pr.avg))+'/gm</span></p>';}).join('')+'</div>';
          }
          h+='</div>';
        });
      });
      if(!anyGames){
        
        if(box)box.innerHTML='';
        var pl0=document.getElementById('parlayList');if(pl0)pl0.innerHTML='';
        var ps0=document.getElementById('parlayStatus');if(ps0)ps0.textContent='No parlays today \u2014 no active games could be loaded.';
        return;
      }
      if(box)box.innerHTML=h;
      try{var rp=renderParlays(res);if(rp&&rp.catch)rp.catch(function(){var ps1=document.getElementById('parlayStatus');if(ps1)ps1.textContent='Parlays could not be built from verified legs right now.';});}catch(e){var ps1=document.getElementById('parlayStatus');if(ps1)ps1.textContent='Parlays could not be built from verified legs right now.';}
      /* Yesterday's Winners (Nov 21, 2026): check the previous day's
         saved slips against the final scores and feature the ones
         that won. Runs independently of today's slips. */
      dnRenderWinners();
      
      var stamp=document.getElementById('betSimStamp');
      if(stamp)stamp.innerHTML='Games &amp; moneylines: ESPN / DraftKings &middot; Props: simulated lines (SIM) from live ESPN season averages &middot; Updated '+esc(new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}));
    }).catch(function(){
      loading=false;
      var pst2=document.getElementById('parlayStatus');if(pst2)pst2.textContent='Parlays could not load right now \u2014 reopen the panel to try again.';
      var st2=document.getElementById('betSimStatus');
      if(st2)st2.textContent='The simulation could not load right now — reopen the panel to try again.';
    });
  }
  document.querySelectorAll('#view-sports [data-sport="betsim"]').forEach(function(b){b.addEventListener('click',function(){render();});});
  var cheatBtn=document.getElementById('cheatToggle'),cheatBox=document.getElementById('betSimGames');
  if(cheatBtn&&cheatBox)cheatBtn.addEventListener('click',function(){var open=cheatBox.hidden;cheatBox.hidden=!open;cheatBtn.setAttribute('aria-expanded',open?'true':'false');cheatBtn.textContent=open?'Hide the full odds list ▴':'Show the full odds list ▾';});
  var parlayListEl=document.getElementById('parlayList');
  if(parlayListEl)parlayListEl.addEventListener('click',function(ev){
    function fbCopy(txt2){try{var ta=document.createElement('textarea');ta.value=txt2;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,ta.value.length);document.execCommand('copy');document.body.removeChild(ta);}catch(e){}}
    var tl=ev.target&&ev.target.closest?ev.target.closest('a.playbook-btn'):null;
    if(tl){ev.preventDefault();var ptxt=tl.getAttribute('data-copy')||'';if(navigator.clipboard&&navigator.clipboard.writeText&&window.isSecureContext){navigator.clipboard.writeText(ptxt).catch(function(){fbCopy(ptxt);});}else fbCopy(ptxt);var w=window.open(tl.href,'_blank','noopener');if(!w)location.href=tl.href;return;}
    var btn=ev.target&&ev.target.closest?ev.target.closest('.copy-legs-btn'):null;
    if(!btn)return;
    var txt=btn.getAttribute('data-copy')||'';
    function done(){var o=btn.textContent;btn.textContent='\u2713 Copied legs';setTimeout(function(){btn.textContent=o;},1600);}
    if(navigator.clipboard&&navigator.clipboard.writeText&&window.isSecureContext){navigator.clipboard.writeText(txt).then(done).catch(function(){fbCopy(txt);done();});}
    else{fbCopy(txt);done();}
  });
  /* ---- Player Props cheat sheet (Nov 22, 2026) --------------------
     Betting UI is off — this is the replacement: a cheat sheet only.
     Top player props by model hit % (player, prop line, model %).
     No slips, no parlay building, no Copy/Playbook buttons, no
     WON/LOST tracking, no localStorage writes. Uses the same model
     data loaders as the old simulator (loadLeague + enrichModel +
     modelPropProb), so injured/blocked players are still excluded. */
  /* Shared props data (Nov 22, 2026): one load of all leagues,
     reused by the per-sport cheat sheets and the team-sheet props
     view — no duplicate fetches. */
  var dnSpecialsDone={},dnTdBackupsDone={};
  var dnPropsCache=null;
  function dnLoadPropsData(){
    if(dnPropsCache)return dnPropsCache;
    dnPropsCache=Promise.all(LEAGUES.map(loadLeague)).then(function(res){
      var jobs=[];
      LEAGUES.forEach(function(lg,li){
        if(lg.key==='nba'||lg.key==='nhl'){
          jobs.push(enrichModel(lg,res[li]||[]));
          /* 3PM (NBA) / SOG (NHL) specials: the per-sport props
             dropdowns filter by stat line, so the specials load up
             front here instead of lazily on the team sheet — same
             loader the team sheet uses, run once per league
             (dnSpecialsDone) so it never duplicates. */
          if(!dnSpecialsDone[lg.key]){dnSpecialsDone[lg.key]=1;jobs.push(enrichSpecials(lg,res[li]||[]).catch(function(){}));}
        }
      });
      return Promise.all(jobs).then(function(){return res;});
    }).catch(function(e){dnPropsCache=null;throw e;});
    return dnPropsCache;
  }
  /* Stat filter display names: the model labels are terse
     (Pts, Reb, Ast, SOG, TD) — the filter shows full words. */
  var dnStatDisplay={'Pts':'Points','Reb':'Rebounds','Ast':'Assists','3PM':'3-Pointers','SOG':'Shots on Goal','TD':'Anytime TD','Pass Yds':'Pass Yds','Rush Yds':'Rush Yds','Rec Yds':'Rec Yds','Goals':'Goals','Assists':'Assists','Points':'Points'};
  /* Per-sport props state, keyed by league: the full sorted prop
     list for the league plus the element ids for its dropdown. */
  var dnSportPropsData={};
  function dnPropsTeamAbbr(games,teamId){
    var abbr=null;
    (games||[]).forEach(function(g){
      if(String(g.home.id)===String(teamId))abbr=g.home.abbr;
      if(String(g.away.id)===String(teamId))abbr=g.away.abbr;
    });
    return abbr||('Team '+teamId);
  }
  /* Full sorted prop list for one league (no slice): yardage/stat
     props from allProps, 3PM (NBA) / SOG (NHL) specials, and Anytime
     TD (NFL, from tdPlayers). Same model probabilities as the
     team-sheet view — nothing re-priced here. Sorted by model %
     desc, deduped by player+label. */
  function dnCollectPropsRows(lg,games){
    var seen={},rows=[];
    function add(pr,prob,game){
      if(!pr||!pr.name)return;
      var k=pr.name+'-'+pr.label;if(seen[k])return;seen[k]=1;
      rows.push({pr:pr,prob:prob,game:game});
    }
    (games||[]).forEach(function(g){
      (g.allProps||[]).forEach(function(pr){add(pr,modelPropProb(pr).prob,g);});
      (g.threeProps||[]).forEach(function(sp){
        var line3=simLine(sp.avg);
        add({name:sp.name,id:sp.id,label:'3PM',line:line3,avg:sp.avg,teamId:sp.teamId},modelPropProb({avg:sp.avg,line:line3,l5:sp.l5,hitRate:sp.hitRate}).prob,g);
      });
      (g.sogProps||[]).forEach(function(sp){
        var lineS=simLine(sp.avg);
        add({name:sp.name,id:sp.id,label:'SOG',line:lineS,avg:sp.avg,teamId:sp.teamId},modelPropProb({avg:sp.avg,line:lineS,l5:sp.l5,hitRate:sp.hitRate}).prob,g);
      });
      (g.tdPlayers||[]).forEach(function(tp){
        if(!tp.gp||tp.td<=0)return;
        var rate=tp.td/tp.gp;
        var prob=tp.hitRate!=null?tp.hitRate:(1-Math.exp(-rate));
        prob=Math.max(0.15,Math.min(0.85,prob));
        add({name:tp.name,id:tp.id,label:'TD',td:tp.td,gp:tp.gp,teamId:tp.teamId,backup:!!tp.backup,backupNote:tp.backupNote||''},prob,g);
      });
    });
    rows.sort(function(a,b){return b.prob-a.prob;});
    return rows;
  }
  /* Top-8 rows after the current team/stat filters. Pure: same
     rows in, filtered top-8 out. */
  function dnFilterPropsRows(rows,teamId,statLabel){
    return (rows||[]).filter(function(r){
      if(teamId&&String(r.pr.teamId)!==String(teamId))return false;
      if(statLabel&&r.pr.label!==statLabel)return false;
      return true;
    }).slice(0,8);
  }
  /* One prop row — same format as the old cheat sheet (player,
     prop line, matchup + date + season avg, model % only). TD rows
     read "Anytime TD" with the season TD count instead of a line. */
  function dnPropsRowHtml(r){
    var pr=r.pr,g=r.game;
    var lineHtml,subHtml;
    if(pr.label==='TD'){
      lineHtml='Anytime TD';
      subHtml=esc(g.away.abbr)+' at '+esc(g.home.abbr)+' · '+esc(fmtWhen(g.date))+' · '+esc(String(pr.td))+' TDs in '+esc(String(pr.gp))+' games';
    }else{
      lineHtml='Over '+esc(String(pr.line))+' '+esc(pr.label);
      subHtml=esc(g.away.abbr)+' at '+esc(g.home.abbr)+' · '+esc(fmtWhen(g.date))+' · season avg '+esc(String(pr.avg))+'/gm';
    }
    return '<div class="parlay-leg"><span><b>'+esc(pr.name)+'</b> — '+lineHtml+'<span class="p-sub">'+subHtml+'</span></span><span class="p-prob">'+Math.round(r.prob*100)+'%</span></div>';
  }
  /* Re-render one league's dropdown list from its stored rows and
     the current filter selections. */
  function dnRenderSportPropsList(lgKey){
    var st=dnSportPropsData[lgKey];if(!st)return;
    var box=document.getElementById(st.boxId),stEl=document.getElementById(st.stId);
    if(!box)return;
    var teamSel=document.getElementById(st.teamSelId),statSel=document.getElementById(st.statSelId);
    var team=teamSel?teamSel.value:'',stat=statSel?statSel.value:'';
    var rows=dnFilterPropsRows(st.rows,team,stat);
    if(!rows.length){
      box.innerHTML='';
      if(stEl)stEl.textContent='No props for that team/stat right now.';
      return;
    }
    var h='<p class="brk-conf">'+st.lg.label+'</p>';
    rows.forEach(function(r){h+=dnPropsRowHtml(r);});
    box.innerHTML=h;
    if(stEl)stEl.textContent='Top props by model hit % — today’s games only.';
  }
  /* Build the team + stat filter options from the actual loaded
     props — only teams/stats that have props appear, so a selection
     never leads to a dead end unless the data genuinely has none. */
  function dnBuildPropsFilters(lgKey){
    var st=dnSportPropsData[lgKey];if(!st)return;
    var teamSel=document.getElementById(st.teamSelId),statSel=document.getElementById(st.statSelId);
    if(teamSel){
      var teams={};
      st.rows.forEach(function(r){var tid=String(r.pr.teamId);if(!teams[tid])teams[tid]=dnPropsTeamAbbr(st.games,tid);});
      var opts=Object.keys(teams).map(function(tid){return{tid:tid,abbr:teams[tid]};}).sort(function(a,b){return a.abbr.localeCompare(b.abbr);});
      teamSel.innerHTML='<option value="">All teams</option>'+opts.map(function(o){return '<option value="'+esc(o.tid)+'">'+esc(o.abbr)+'</option>';}).join('');
      if(!teamSel.dataset.wired){teamSel.dataset.wired='1';teamSel.addEventListener('change',function(){dnRenderSportPropsList(lgKey);});}
    }
    if(statSel){
      var stats={};
      st.rows.forEach(function(r){stats[r.pr.label]=1;});
      var sopts=Object.keys(stats).sort();
      statSel.innerHTML='<option value="">All stats</option>'+sopts.map(function(s){return '<option value="'+esc(s)+'">'+esc(dnStatDisplay[s]||s)+'</option>';}).join('');
      if(!statSel.dataset.wired){statSel.dataset.wired='1';statSel.addEventListener('change',function(){dnRenderSportPropsList(lgKey);});}
    }
  }
  function renderSportProps(lgKey,boxId,stId){return; /* Player Props removed (Derek, Dec 16, 2026) — more stat-like, less gambling. Code dormant. */
    var box=document.getElementById(boxId),st=document.getElementById(stId);
    if(!box)return;
    if(lgKey==='mlb'){return;}
    dnLoadPropsData().then(function(res){
      var lg=null,li=-1;
      LEAGUES.forEach(function(x,i){if(x.key===lgKey){lg=x;li=i;}});
      if(!lg||li<0){return;}
      var games=res[li]||[];
      var rows=dnCollectPropsRows(lg,games);
      dnSportPropsData[lgKey]={lg:lg,games:games,rows:rows,boxId:boxId,stId:stId,teamSelId:lgKey+'PropsTeam',statSelId:lgKey+'PropsStat'};
      var cnt=document.getElementById(lgKey+'PropsCount');
      if(cnt)cnt.textContent=rows.length?rows.length+' props':'';
      dnBuildPropsFilters(lgKey);
      dnRenderSportPropsList(lgKey);
    }).catch(function(){});
  }
  /* Props dropdown toggles (per-sport, collapsed by default). */
  ['mlb','nba','nfl','nhl'].forEach(function(k){
    var btn=document.getElementById(k+'PropsToggle'),body=document.getElementById(k+'PropsBody');
    if(!btn||!body)return;
    btn.addEventListener('click',function(){
      var open=body.hidden;
      body.hidden=!open;
      btn.setAttribute('aria-expanded',open?'true':'false');
    });
  });
  renderSportProps('nba','nbaPropsList','nbaPropsStatus');
  renderSportProps('nfl','nflPropsList','nflPropsStatus');
  renderSportProps('nhl','nhlPropsList','nhlPropsStatus');
  renderSportProps('mlb','mlbPropsList','mlbPropsStatus');
  /* Team-sheet props (Nov 22, 2026): the next game's model props
     for one team, exposed on window because the team sheet lives
     in a separate script block. 3PM/SOG specials are already loaded
     by dnLoadPropsData for the per-sport dropdowns (dnSpecialsDone);
     TD backups (NFL) are still enriched lazily, once per league,
     only when a team's props are actually opened. */
  window.__dnTeamProps=function(lgKey,teamId){
    return dnLoadPropsData().then(function(res){
      var lg=null,li=-1;
      LEAGUES.forEach(function(x,i){if(x.key===lgKey){lg=x;li=i;}});
      if(!lg||li<0)return{league:null};
      var games=res[li]||[];
      var g=null;
      games.forEach(function(gg){if(String(gg.away.id)===String(teamId)||String(gg.home.id)===String(teamId)){if(!g||new Date(gg.date)<new Date(g.date))g=gg;}});
      if(!g)return{league:lg,game:null};
      var extra=[];
      if((lg.key==='nba'||lg.key==='nhl')&&!dnSpecialsDone[lg.key]){dnSpecialsDone[lg.key]=1;extra.push(enrichSpecials(lg,games).catch(function(){}));}
      if(lg.key==='nfl'&&g.blockedTd&&!dnTdBackupsDone[lg.key]){dnTdBackupsDone[lg.key]=1;extra.push(enrichTdBackups(lg,games).catch(function(){}));}
      return Promise.all(extra).then(function(){return dnTeamPropsRows(lg,g,teamId);});
    });
  };
  function dnTeamPropsRows(lg,g,teamId){
    var rows=[];
    (g.allProps||[]).forEach(function(pr){
      if(String(pr.teamId)!==String(teamId))return;
      if(dnBlockedForGame(g,pr.id,pr.name))return;
      rows.push({kind:'prop',name:pr.name,label:pr.label,line:pr.line,avg:pr.avg,prob:modelPropProb(pr).prob});
    });
    (g.threeProps||[]).forEach(function(sp){
      if(String(sp.teamId)!==String(teamId))return;
      if(dnBlockedForGame(g,sp.id,sp.name))return;
      var line3=simLine(sp.avg);
      rows.push({kind:'prop',name:sp.name,label:'3PM',line:line3,avg:sp.avg,prob:modelPropProb({avg:sp.avg,line:line3,l5:sp.l5,hitRate:sp.hitRate}).prob});
    });
    (g.sogProps||[]).forEach(function(sp){
      if(String(sp.teamId)!==String(teamId))return;
      if(dnBlockedForGame(g,sp.id,sp.name))return;
      var lineS=simLine(sp.avg);
      rows.push({kind:'prop',name:sp.name,label:'SOG',line:lineS,avg:sp.avg,prob:modelPropProb({avg:sp.avg,line:lineS,l5:sp.l5,hitRate:sp.hitRate}).prob});
    });
    (g.tdPlayers||[]).forEach(function(tp){
      if(String(tp.teamId)!==String(teamId))return;
      if(dnBlockedForGame(g,tp.id,tp.name))return;
      if(!tp.gp||tp.td<=0)return;
      var rate=tp.td/tp.gp;
      var prob=tp.hitRate!=null?tp.hitRate:(1-Math.exp(-rate));
      prob=Math.max(0.15,Math.min(0.85,prob));
      rows.push({kind:'td',name:tp.name,label:'TD',td:tp.td,gp:tp.gp,prob:prob,backup:!!tp.backup,backupNote:tp.backupNote||''});
    });
    rows.sort(function(a,b){return b.prob-a.prob;});
    var vs=(String(g.away.id)===String(teamId))?'at '+g.home.abbr:'vs '+g.away.abbr;
    return{league:lg,game:g,rows:rows.slice(0,12),vs:vs,when:fmtWhen(g.date)};
  }
  /* Team-sheet season stats fallback (Nov 22, 2026): when the
     model has no props for a team, show roster players' season
     averages from their game logs — never a guessed %. */
  window.__dnTeamSeasonStats=function(lgKey,teamId,path){
    var lg=null;
    LEAGUES.forEach(function(x){if(x.key===lgKey)lg=x;});
    var defs=lg?STREAK_STATS[lg.key]:null;
    if(!lg||!defs||!path)return Promise.resolve({rows:[],league:lg});
    var fakeLg={key:lg.key,path:path};
    return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+path+'/teams/'+encodeURIComponent(teamId)+'/roster').then(function(roster){
      var cands=[];
      (roster.athletes||[]).forEach(function(gr){
        if(lg.key==='nfl'&&gr.position!=='offense')return;
        (gr.items||[]).forEach(function(a){
          if(!a.id||!a.displayName)return;
          cands.push({id:String(a.id),name:a.displayName});
        });
      });
      cands=cands.slice(0,10);
      return Promise.all(cands.map(function(c){
        return dnGamelog(fakeLg,c.id).then(function(d){
          if(!d)return null;
          var stats=[];
          Object.keys(defs).forEach(function(k){
            var series=dnSeriesFromGamelog(d,defs[k],20);
            if(!series||series.length<3)return;
            var avg=series.reduce(function(a,b){return a+b;},0)/series.length;
            if(avg>0)stats.push({label:k,avg:Math.round(avg*10)/10});
          });
          if(!stats.length)return null;
          return{name:c.name,stats:stats};
        }).catch(function(){return null;});
      })).then(function(res){
        return{rows:res.filter(function(r){return !!r;}),league:lg};
      });
    }).catch(function(){return{rows:[],league:lg};});
  };
})();

;

/* Live Parlay — Bet Simulator only. ONE live bet per sport.
   REAL-ODDS MODEL (rebuilt Nov 16 at Derek's request — no more
   simple pace math): the old model divided the current stat by
   the share of the game played, so 1 goal in the 1st period
   "projected" to 3 goals over 3 periods. That is gone.
   How a leg is priced now:
   - Base rate: the player's REAL per-game rate for the stat —
     his season average blended 60/40 with his last-5 average,
     both from his live ESPN game log.
   - Distribution: what he still needs is priced off the actual
     scoring distribution for the time LEFT — Poisson for
     counting stats (goals, assists, points, rebounds, 3s, shots),
     a normal curve (game-log spread scaled by time left) for
     yards and NBA points. Expected remaining production =
     base rate x share of regulation left, adjusted for how much
     he is actually playing tonight (minutes / ice time vs his
     usual) and for game state (score). The stat he already has
     only lowers what he still needs — it never inflates the rate.
     So a 0.3-goals-a-game player who scored early is still
     unlikely to score again, and the model says so.
   - A line counts as a qualifier only when that real probability
     is at least 55%; the highest such line is used, and the slip
     shows the honest multiplied chance. No verified base rate,
     no leg. When NO line in a live sport clears 55%, the closest
     lines still show (Derek, Nov 16: "show the closest legs
     anyway") — the lowest line for each player/stat, which is
     the one nearest the bar, flagged belowBar and rendered in a
     separate "Closest — under 55%" card with the real chances
     and no payout / tail buttons. A 15% floor keeps hopeless
     lines out; under that there is nothing honest to show.
   - Active only: anyone Out / Doubtful / Inactive in the game's
     ESPN injury report, and anyone marked did-not-play or
     inactive in the box score, is never used.
   The section stays hidden when no game is live. While a game
   is live it shows the qualifying Live Parlay, or — when nothing
   qualifies — the closest legs under the bar, or a plain
   "no live legs to price yet" note when nothing can be priced. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKeyPlus(n){var base=dayFmt.format(new Date());var q=base.split('-');var d=new Date(Date.UTC(+q[0],+q[1]-1,+q[2]+n));function z(x){return (x<10?'0':'')+x;}return d.getUTCFullYear()+z(d.getUTCMonth()+1)+z(d.getUTCDate());}
  function erf(x){var s=x<0?-1:1;x=Math.abs(x);var t=1/(1+0.3275911*x);var y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);return s*y;}
  function normCdf(z){return 0.5*(1+erf(z/Math.SQRT2));}
  function fmtOdds(dec){if(!dec||dec<=1)return'';return dec>=2?('+'+Math.round((dec-1)*100)):('\u2212'+Math.round(100/(dec-1)));}
  function poisAtLeast(lam,k){if(k<=0)return 1;if(!(lam>0))return 0;var term=Math.exp(-lam),sum=term;for(var i=1;i<k;i++){term*=lam/i;sum+=term;if(term<1e-12&&i>lam)break;}var p=1-sum;return p<0?0:(p>1?1:p);}
  var LEAGUES=[
    {key:'nba',label:'\uD83C\uDFC0 NBA',path:'basketball/nba',reg:4,plen:12,ot:5,total:48,plabel:'Q'},
    {key:'nfl',label:'\uD83C\uDFC8 NFL',path:'football/nfl',reg:4,plen:15,ot:10,total:60,plabel:'Q'},
    {key:'nhl',label:'\uD83C\uDFD2 NHL',path:'hockey/nhl',reg:3,plen:20,ot:5,total:60,plabel:'P'}
  ];
  /* dist: 'pois' = Poisson on the count still needed;
     'norm' = normal curve on the amount still needed.
     gl: how to find the stat in the ESPN game log (names first,
     then labels) for the player's real base rate. */
  var STATS={
    nba:[
      {k:'pts',line:'Points',unit:'points',min:6,bucket:1,maxSteps:8,dist:'norm',gl:{labels:['PTS'],names:['points']}},
      {k:'reb',line:'Rebounds',unit:'rebounds',min:4,bucket:1,maxSteps:4,dist:'pois',gl:{labels:['REB'],names:['totalRebounds','rebounds']}},
      {k:'ast',line:'Assists',unit:'assists',min:3,bucket:1,maxSteps:4,dist:'pois',gl:{labels:['AST'],names:['assists']}},
      {k:'tpm',line:'3-Pointers',unit:'3-pointers',min:2,bucket:1,maxSteps:2,dist:'pois',gl:{labels:['3PT'],names:['threePointFieldGoalsMade']}}
    ],
    nfl:[
      {k:'passYds',line:'Passing Yards',unit:'passing yards',min:80,bucket:10,maxSteps:6,dist:'norm',gl:{labels:[],names:['passingYards']}},
      {k:'rushYds',line:'Rushing Yards',unit:'rushing yards',min:30,bucket:10,maxSteps:4,dist:'norm',gl:{labels:[],names:['rushingYards']}},
      {k:'recYds',line:'Receiving Yards',unit:'receiving yards',min:30,bucket:10,maxSteps:4,dist:'norm',gl:{labels:[],names:['receivingYards']}}
    ],
    nhl:[
      {k:'ptsH',line:'Points',unit:'points',min:2,bucket:1,maxSteps:2,dist:'pois',gl:{labels:['PTS'],names:['points']}},
      {k:'g',line:'Goals',unit:'goals',min:1,bucket:1,maxSteps:1,dist:'pois',gl:{labels:['G'],names:['goals']}},
      {k:'a',line:'Assists',unit:'assists',min:1,bucket:1,maxSteps:2,dist:'pois',gl:{labels:['A'],names:['assists']}},
      {k:'sog',line:'Shots on Goal',unit:'shots on goal',min:3,bucket:1,maxSteps:3,dist:'pois',gl:{labels:['SOG','S'],names:['shotsOnGoal','shots']}}
    ]
  };
  function clockMinLeft(dc){if(!dc)return null;var p=String(dc).split(':');if(p.length!==2)return null;var m=parseFloat(p[0]),s=parseFloat(p[1]);if(isNaN(m)||isNaN(s))return null;return m+s/60;}
  function gameClock(lg,st){
    var period=parseInt(st&&st.period,10)||0;
    var detail=String((st&&st.type&&(st.type.detail||st.type.shortDetail))||'');
    var left=clockMinLeft(st&&st.displayClock);
    var elapsed;
    if(/halftime/i.test(detail))elapsed=lg.total/2;
    else if(!period)elapsed=lg.total*0.5;
    else if(period<=lg.reg){var rem=(left==null?lg.plen/2:left);elapsed=(period-1)*lg.plen+(lg.plen-rem);}
    else{var rem2=(left==null?lg.ot/2:left);elapsed=lg.total+(period-lg.reg-1)*lg.ot+(lg.ot-rem2);}
    if(elapsed<0)elapsed=0;if(elapsed>lg.total+20)elapsed=lg.total+20;
    var remain=Math.max(0,lg.total-elapsed);
    var plab=period?(period<=lg.reg?(lg.plabel+period):('OT'+(period-lg.reg))):'';
    var clock=plab+((st&&st.displayClock)?(' \u00b7 '+st.displayClock+' left'):'');
    return{elapsed:elapsed,remain:remain,frac:elapsed/lg.total,clock:clock,detail:detail};
  }
  function numVal(raw,madeOnly){if(raw==null)return null;var s=String(raw).replace(/,/g,'');if(madeOnly&&s.indexOf('-')>-1)s=s.split('-')[0];if(s.indexOf('/')>-1)s=s.split('/')[0];var v=parseFloat(s);return isNaN(v)?null:v;}
  function minPlayed(raw){if(raw==null)return null;var s=String(raw);if(s.indexOf(':')>-1){var p=s.split(':');var v=parseFloat(p[0])+(parseFloat(p[1]||0)/60);return isNaN(v)?null:v;}var v2=parseFloat(s);return isNaN(v2)?null:v2;}
  function normName(s){return String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim();}
  var BLOCK_RE=/\bout\b|doubtful|inactive|injured reserve|suspended|did not play|not active/i;
  function parseBox(d,lg){
    /* In/out for THIS game: the summary's injury report. Anyone
       Out / Doubtful / Inactive there is blocked even if the box
       score still lists him. */
    var blockedIds={},blockedNames={};
    (d.injuries||[]).forEach(function(gr){(gr.injuries||[]).forEach(function(x){
      var st=String(x.status||((x.type||{}).name)||'');
      if(!BLOCK_RE.test(st))return;
      var at=x.athlete||{};
      if(at.id)blockedIds[String(at.id)]=1;
      if(at.displayName)blockedNames[normName(at.displayName)]=1;
      if(at.shortName)blockedNames[normName(at.shortName)]=1;
    });});
    var out=[],byAth={};
    var groups=(((d||{}).boxscore||{}).players)||[];
    function recFor(at,teamAbbr){
      var id=String((at&&at.id)||'');var nm=(at&&(at.displayName||at.shortName))||'';
      if(!nm)return null;
      if(id&&blockedIds[id])return null;
      if(blockedNames[normName(nm)])return null;
      var key=id||nm;
      if(!byAth[key]){var r={name:nm,id:id,team:teamAbbr||'',stats:{}};byAth[key]=r;out.push(r);}
      return byAth[key];
    }
    groups.forEach(function(tg){
      var tAbbr=(tg.team&&tg.team.abbreviation)||'';
      (tg.statistics||[]).forEach(function(sg){
        var labels=sg.labels||[];var gname=String(sg.name||'').toLowerCase();
        function idxOf(names){for(var i=0;i<names.length;i++){var ix=labels.indexOf(names[i]);if(ix>-1)return ix;}return -1;}
        (sg.athletes||[]).forEach(function(ae){
          if(ae.didNotPlay)return;
          if(ae.active===false)return;
          var stats=ae.stats||[];if(!stats.length)return;
          var r=recFor(ae.athlete,tAbbr);if(!r)return;
          function put(k,ix,made){if(ix<0)return;var v=numVal(stats[ix],made);if(v!=null)r.stats[k]=v;}
          if(lg.key==='nba'){
            put('pts',idxOf(['PTS']),false);put('reb',idxOf(['REB']),false);put('ast',idxOf(['AST']),false);put('tpm',idxOf(['3PT']),true);
            var mi=minPlayed(stats[idxOf(['MIN'])]);if(mi!=null)r.stats.min=mi;
          }else if(lg.key==='nhl'){
            put('g',idxOf(['G']),false);put('a',idxOf(['A']),false);put('ptsH',idxOf(['PTS']),false);put('sog',idxOf(['SOG','S']),false);
            var toi=minPlayed(stats[idxOf(['TOI'])]);if(toi!=null)r.stats.min=toi;
          }else if(lg.key==='nfl'){
            if(gname.indexOf('passing')>-1)put('passYds',idxOf(['YDS']),false);
            else if(gname.indexOf('rushing')>-1)put('rushYds',idxOf(['YDS']),false);
            else if(gname.indexOf('receiving')>-1)put('recYds',idxOf(['YDS']),false);
          }
        });
      });
    });
    return out;
  }
  /* ---- Real base rates from the player's ESPN game log -------
     Season mean blended 60/40 with the last-5 mean, plus the
     game-log spread and his usual minutes (NBA MIN / NHL TOI).
     No game log (fewer than 3 games) = no base rate = no leg. */
  var baseCache={};
  function baseRates(lg,athleteId){
    var key=lg.key+'-base-'+athleteId;
    if(baseCache[key])return baseCache[key];
    var parts=lg.path.split('/');
    var pr=fetchJSON('https://site.api.espn.com/apis/common/v3/sports/'+parts[0]+'/'+parts[1]+'/athletes/'+athleteId+'/gamelog').then(function(d){
      if(!d)return null;
      var sts=d.seasonTypes||[],st=null;
      for(var i=0;i<sts.length;i++){if(/regular/i.test(sts[i].displayName||'')){st=sts[i];break;}}
      if(!st)st=sts[0];
      if(!st)return null;
      var evMap=d.events||{},seen={},evs=[];
      (st.categories||[]).forEach(function(cat){(cat.events||[]).forEach(function(e){var id=String(e.eventId||'');if(!id||seen[id])return;seen[id]=1;evs.push(e);});});
      evs.sort(function(a,b){var da=(evMap[String(a.eventId)]||{}).gameDate||'',db=(evMap[String(b.eventId)]||{}).gameDate||'';return db<da?-1:(db>da?1:0);});
      if(evs.length<3)return null;
      var labels=d.labels||[],names=d.names||[];
      function series(def){
        var ix=-1,ci;
        var nc=def.names||[];for(ci=0;ci<nc.length;ci++){ix=names.indexOf(nc[ci]);if(ix>=0)break;ix=-1;}
        if(ix<0){var lc=def.labels||[];for(ci=0;ci<lc.length;ci++){ix=labels.indexOf(lc[ci]);if(ix>=0)break;ix=-1;}}
        if(ix<0)return null;
        var out=[];
        for(var k=0;k<evs.length&&out.length<25;k++){var raw=evs[k].stats&&evs[k].stats[ix];if(raw==null)continue;var v=parseFloat(String(raw).replace(/,/g,'').split('-')[0]);if(isNaN(v))continue;out.push(v);}
        return out.length>=3?out:null;
      }
      function avg(a){return a.reduce(function(x,y){return x+y;},0)/a.length;}
      var minIx=labels.indexOf(lg.key==='nhl'?'TOI':'MIN'),minAvg=null;
      if(minIx>=0){var mv=[];for(var k2=0;k2<evs.length&&mv.length<25;k2++){var raw2=evs[k2].stats&&evs[k2].stats[minIx];if(raw2==null)continue;var vv=minPlayed(raw2);if(vv!=null)mv.push(vv);}if(mv.length>=3)minAvg=avg(mv);}
      var res={minAvg:minAvg},found=false;
      (STATS[lg.key]||[]).forEach(function(cfg){
        var vals=series(cfg.gl);if(!vals)return;
        var season=avg(vals),r5=avg(vals.slice(0,5));
        var mu=0.6*season+0.4*r5;
        var sd=Math.sqrt(vals.reduce(function(a,b){return a+(b-season)*(b-season);},0)/vals.length);
        res[cfg.k]={mu:mu,sd:sd,n:vals.length,season:season,r5:r5};found=true;
      });
      return found?res:null;
    }).catch(function(){return null;});
    baseCache[key]=pr;return pr;
  }
  function isCandidate(lg,p,clk){
    var ok=false;
    (STATS[lg.key]||[]).forEach(function(cfg){var cur=p.stats[cfg.k];if(cur!=null&&cur>=cfg.min)ok=true;});
    if(!ok)return false;
    if(lg.key==='nba'&&p.stats.min!=null&&(p.stats.min<6||p.stats.min<clk.elapsed*0.32))return false;
    if(lg.key==='nhl'&&p.stats.min!=null&&(p.stats.min<4||p.stats.min<clk.elapsed*0.22))return false;
    return true;
  }
  /* ---- Price the legs off the real distribution ---------------
     Expected REMAINING production = base rate x share of
     regulation left x playing-time adjustment x game-state
     adjustment. The chance of a line = the distribution's chance
     he produces at least what he still needs in that time. */
  function buildLegs(lg,game,players,baseMap,clk){
    var legs=[];
    if(clk.frac<0.12||clk.frac>0.93||clk.remain<6)return legs;
    var remainFrac=clk.remain/lg.total;
    function fmtRate(v){return v>=20?String(Math.round(v)):(String(Math.round(v*10)/10).replace(/\.0$/,''));}
    players.forEach(function(p){
      var base=p.id?baseMap[p.id]:null;
      if(!base)return;
      var diff=(p.team===game.away)?(game.aScore-game.hScore):(game.hScore-game.aScore);
      (STATS[lg.key]||[]).forEach(function(cfg){
        var cur=p.stats[cfg.k];if(cur==null||cur<cfg.min)return;
        if(lg.key==='nba'&&p.stats.min!=null&&(p.stats.min<6||p.stats.min<clk.elapsed*0.32))return;
        if(lg.key==='nhl'&&p.stats.min!=null&&(p.stats.min<4||p.stats.min<clk.elapsed*0.22))return;
        var b=base[cfg.k];if(!b||!(b.mu>0))return;
        var shareAdj=1,shareTxt='';
        if(base.minAvg&&base.minAvg>0&&p.stats.min!=null&&clk.elapsed>0){
          var projMin=p.stats.min/clk.elapsed*lg.total;
          shareAdj=Math.max(0.65,Math.min(1.35,projMin/base.minAvg));
          if(shareAdj>=1.12)shareTxt='playing more than usual tonight';
          else if(shareAdj<=0.88)shareTxt='playing less than usual tonight';
        }
        var gsAdj=1,gsTxt='';
        if(lg.key==='nhl'&&clk.remain<=20&&diff<0&&(cfg.k==='g'||cfg.k==='sog'||cfg.k==='ptsH'||cfg.k==='a')){gsAdj=1.10;gsTxt='team trailing late — more push expected';}
        else if(lg.key==='nba'&&clk.remain<=12&&diff<=-15){gsAdj=0.90;gsTxt='blowout — garbage-time risk';}
        else if(lg.key==='nfl'&&clk.elapsed>=30&&diff<=-9&&(cfg.k==='passYds'||cfg.k==='recYds')){gsAdj=1.08;gsTxt='team trailing — more passing expected';}
        else if(lg.key==='nfl'&&clk.elapsed>=30&&diff<=-9&&cfg.k==='rushYds'){gsAdj=0.92;gsTxt='team trailing — less rushing expected';}
        else if(lg.key==='nfl'&&clk.elapsed>=30&&diff>=9&&cfg.k==='rushYds'){gsAdj=1.08;gsTxt='team leading — more rushing expected';}
        var muRem=b.mu*remainFrac*shareAdj*gsAdj;
        var sdRem=null;
        if(cfg.dist==='norm'){sdRem=Math.max((b.sd||b.mu*0.4)*Math.sqrt(remainFrac)*shareAdj,cfg.bucket*0.8);}
        var best=null;
        for(var step=1;step<=cfg.maxSteps;step++){
          var sugg=Math.ceil((cur+step*cfg.bucket)/cfg.bucket)*cfg.bucket;
          var need=sugg-cur;
          var prob;
          if(cfg.dist==='pois')prob=poisAtLeast(muRem,need);
          else prob=1-normCdf((need-0.5-muRem)/sdRem);
          if(prob>=0.55)best={sugg:sugg,need:need,prob:prob};
          else break;
        }
        var fb=null;
        if(!best){
          /* Closest-leg fallback: the lowest line (step 1) is the
             one nearest the 55% bar. Price it honestly; keep it
             only if it is at least a 15% shot, and flag it so it
             never renders as a qualifier. */
          var suggF=Math.ceil((cur+cfg.bucket)/cfg.bucket)*cfg.bucket;
          var needF=suggF-cur,probF;
          if(cfg.dist==='pois')probF=poisAtLeast(muRem,needF);
          else probF=1-normCdf((needF-0.5-muRem)/sdRem);
          if(probF>=0.15&&probF<0.55)fb={sugg:suggF,need:needF,prob:probF};
          if(!fb)return;
        }
        var use=best||fb;
        var prob2=Math.min(0.93,Math.round(use.prob*100)/100);
        var why='Real rate '+fmtRate(b.mu)+' '+cfg.unit+'/gm (season '+fmtRate(b.season)+', last 5 '+fmtRate(b.r5)+') \u00b7 needs '+use.need+' more with '+Math.round(clk.remain)+' min left';
        if(shareTxt)why+=' \u00b7 '+shareTxt;
        if(gsTxt)why+=' \u00b7 '+gsTxt;
        legs.push({name:p.name,text:p.name+' '+use.sugg+'+ '+cfg.line,prob:prob2,belowBar:!best,curTxt:'Has '+cur+' '+cfg.unit+' now',why:why,clock:clk.clock,gameId:game.id,gameTxt:game.away+' at '+game.home,key:'live-'+game.id+'-'+p.name+'-'+cfg.k});
      });
    });
    return legs;
  }
  function loadLiveLeague(lg){
    var urls=['https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard?dates='+etKeyPlus(0),'https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard?dates='+etKeyPlus(-1)];
    if(lg.key==='nfl')urls.push('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/scoreboard');
    return Promise.all(urls.map(function(u){return fetchJSON(u).catch(function(){return null;});})).then(function(sbs){
      var byId={},live=[];
      function scoreOf(c){var s=c&&c.score;if(s==null)return 0;var v=(typeof s==='object')?(s.value!=null?s.value:s.displayValue):s;var n=parseFloat(v);return isNaN(n)?0:n;}
      sbs.forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){
        var comp=(ev.competitions||[])[0];if(!comp)return;
        var st=comp.status||{};var type=st.type||{};
        if(type.state!=='in')return;
        var id=String(ev.id||'');if(!id||byId[id])return;byId[id]=1;
        var away=(comp.competitors||[]).filter(function(c){return c.homeAway==='away';})[0];
        var home=(comp.competitors||[]).filter(function(c){return c.homeAway==='home';})[0];
        var aAbbr=away&&away.team?(away.team.abbreviation||away.team.shortDisplayName||''):'';
        var hAbbr=home&&home.team?(home.team.abbreviation||home.team.shortDisplayName||''):'';
        live.push({id:id,away:aAbbr,home:hAbbr,aScore:scoreOf(away),hScore:scoreOf(home),clk:gameClock(lg,st)});
      });});
      return Promise.all(live.map(function(g){
        return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+lg.path+'/summary?event='+g.id).then(function(d){
          var players=parseBox(d,lg);
          var ids=[],seenId={};
          players.forEach(function(p){if(p.id&&isCandidate(lg,p,g.clk)&&!seenId[p.id]){seenId[p.id]=1;ids.push(p.id);}});
          return Promise.all(ids.slice(0,24).map(function(id){return baseRates(lg,id).then(function(b){return{id:id,base:b};});})).then(function(list){
            var baseMap={};list.forEach(function(x){if(x.base)baseMap[x.id]=x.base;});
            return buildLegs(lg,g,players,baseMap,g.clk);
          });
        }).catch(function(){return[];});
      })).then(function(perGame){var all=[];perGame.forEach(function(ls){all=all.concat(ls||[]);});return{legs:all,liveGames:live.length};});
    });
  }
  function pickLegs(pool,cap){
    var sorted=pool.slice().sort(function(a,b){return b.prob-a.prob;});
    var picked=[],usedName={},perGame={};
    sorted.forEach(function(l){
      if(picked.length>=cap)return;
      if(usedName[l.name])return;
      if((perGame[l.gameId]||0)>=2)return;
      usedName[l.name]=1;perGame[l.gameId]=(perGame[l.gameId]||0)+1;picked.push(l);
    });
    return picked;
  }
  function buildLiveParlay(legs){
    var picked=pickLegs(legs.filter(function(l){return !l.belowBar;}),4);
    if(!picked.length)return null;
    var hit=picked.reduce(function(a,l){return a*l.prob;},1);
    return{legs:picked,hit:hit};
  }
  /* Closest legs: used only when no leg in the sport clears 55%.
     Same real-odds pricing, same in/out filtering — just under
     the bar, and labeled that way. Top 3 nearest the bar. */
  function buildClosestLegs(legs){
    var picked=pickLegs(legs.filter(function(l){return l.belowBar;}),3);
    if(!picked.length)return null;
    var hit=picked.reduce(function(a,l){return a*l.prob;},1);
    return{legs:picked,hit:hit};
  }
  var lastByLeague={},lastLiveGames={};
  function applyPick(){
    var sec=document.getElementById('liveParlaySection');if(!sec)return;
    var panel=document.getElementById('sport-betsim');
    var pick=panel?panel.getAttribute('data-pick')||'':'';
    var anyVisible=false;
    LEAGUES.forEach(function(lg){
      var blk=sec.querySelector('[data-liveleague="'+lg.key+'"]');
      if(blk){var hasCard=!!(blk.querySelector('.parlay-card')||blk.querySelector('.live-none-note'));var show=hasCard&&(!pick||pick===lg.key);blk.style.display=show?'':'none';if(show)anyVisible=true;}
    });
    sec.hidden=!anyVisible;
  }
  function draw(){
    var list=document.getElementById('liveParlayList');if(!list)return;
    var h='';
    LEAGUES.forEach(function(lg){
      var legs=lastByLeague[lg.key]||[];
      var p=buildLiveParlay(legs);
      var cp=p?null:buildClosestLegs(legs);
      h+='<div data-liveleague="'+lg.key+'">';
      if(cp){
        h+='<p class="brk-conf">'+lg.label+' \u2014 Closest Live Legs</p>';
        var cHitPct=cp.hit*100;var cHitTxt=cHitPct>=10?cHitPct.toFixed(1):cHitPct.toFixed(2);
        var cLeague=lg.label.replace(/^[^ ]+ /,'');
        h+='<div class="parlay-card"><div class="parlay-head"><span class="parlay-title">\uD83D\uDD34 '+esc(cLeague)+' Live \u2014 Closest Legs</span><span class="parlay-count">UNDER 55%</span></div>';
        h+='<p class="astatus" style="color:#fff;margin:8px 0 4px">Nothing clears the 55% bar right now \u2014 these are the closest legs, at their real chances. Shown for tracking, not a suggested bet.</p>';
        cp.legs.forEach(function(l){
          h+='<div class="parlay-leg"><span><b>'+esc(l.text)+'</b> <span class="sim">UNDER 55%</span><span class="p-sub">'+esc(l.curTxt)+' \u00b7 '+esc(l.gameTxt)+(l.clock?' \u00b7 '+esc(l.clock):'')+'</span></span><span class="p-prob">'+Math.round(l.prob*100)+'%</span></div>';
        });
        h+='<div class="parlay-hit"><div class="hit-pct">'+esc(cHitTxt)+'% if all '+cp.legs.length+' hit together</div><div class="hit-lab">Closest legs only \u2014 every leg here is under the 55% bar, so there is no Live Parlay for this sport right now. Real-odds model, legs multiplied together. Not a guarantee.</div><div class="parlay-bar"><i style="width:'+Math.max(2,Math.min(100,cHitPct)).toFixed(1)+'%"></i></div></div>';
        h+='</div>';
      }
      else if(!p&&(lastLiveGames[lg.key]||0)>0){
        h+='<p class="live-none-note astatus" style="color:#fff">'+lg.label+' is live, but there are no live legs to price yet \u2014 no player has a verified base rate and a stat line in a live game so far.</p>';
      }
      if(p){
        h+='<p class="brk-conf">'+lg.label+' \u2014 Live Parlay</p>';
        var hitPct=p.hit*100;var hitTxt=hitPct>=10?hitPct.toFixed(1):hitPct.toFixed(2);
        var dec=1;p.legs.forEach(function(l){dec*=(1/l.prob);});var amount=10*dec;
        var leagueName=lg.label.replace(/^[^ ]+ /,'');
        h+='<div class="parlay-card"><div class="parlay-head"><span class="parlay-title">\uD83D\uDD34 '+esc(leagueName)+' Live Parlay \u2014 Real Odds</span><span class="parlay-count">'+p.legs.length+' legs \u00b7 LIVE</span></div>';
        p.legs.forEach(function(l){
          h+='<div class="parlay-leg"><span><b>'+esc(l.text)+'</b> <span class="sim">LIVE</span><span class="p-sub">'+esc(l.curTxt)+' \u00b7 '+esc(l.gameTxt)+(l.clock?' \u00b7 '+esc(l.clock):'')+'</span></span><span class="p-prob">'+Math.round(l.prob*100)+'%</span></div>';
        });
        h+='<div class="parlay-hit"><div class="hit-pct">'+esc(hitTxt)+'% chance to hit</div><div class="parlay-bar"><i style="width:'+Math.max(2,Math.min(100,hitPct)).toFixed(1)+'%"></i></div>';
        h+='<div class="hit-pay">$10 \u2192 $'+amount.toFixed(2)+(amount>10?' ('+fmtOdds(dec)+')':'')+'</div></div>';
        h+='</div>';
      }
      h+='</div>';
    });
    list.innerHTML=h;
    var stamp=document.getElementById('liveParlayStamp');
    if(stamp)stamp.textContent='Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+' \u00b7 Refreshes every minute while games are live';
    applyPick();
  }
  var liveLoading=false;
  function renderLive(){
    if(window.__BETSIM_OFF)return;
    if(liveLoading)return;liveLoading=true;
    Promise.all(LEAGUES.map(loadLiveLeague)).then(function(res){
      liveLoading=false;lastByLeague={};
      LEAGUES.forEach(function(lg,li){var r=res[li]||{};lastByLeague[lg.key]=r.legs||[];lastLiveGames[lg.key]=r.liveGames||0;});
      draw();
    }).catch(function(){liveLoading=false;});
  }
  var liveListEl=document.getElementById('liveParlayList');
  if(liveListEl)liveListEl.addEventListener('click',function(ev){
    function fbCopy(t2){try{var ta=document.createElement('textarea');ta.value=t2;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,ta.value.length);document.execCommand('copy');document.body.removeChild(ta);}catch(e){}}
    var tl=ev.target&&ev.target.closest?ev.target.closest('a.playbook-btn'):null;
    if(tl){ev.preventDefault();var ptxt=tl.getAttribute('data-copy')||'';if(navigator.clipboard&&navigator.clipboard.writeText&&window.isSecureContext){navigator.clipboard.writeText(ptxt).catch(function(){fbCopy(ptxt);});}else fbCopy(ptxt);var w=window.open(tl.href,'_blank','noopener');if(!w)location.href=tl.href;return;}
    var btn=ev.target&&ev.target.closest?ev.target.closest('.copy-legs-btn'):null;
    if(!btn)return;
    var txt=btn.getAttribute('data-copy')||'';
    function done(){var o=btn.textContent;btn.textContent='\u2713 Copied legs';setTimeout(function(){btn.textContent=o;},1600);}
    if(navigator.clipboard&&navigator.clipboard.writeText&&window.isSecureContext){navigator.clipboard.writeText(txt).then(done).catch(function(){fbCopy(txt);done();});}
    else{fbCopy(txt);done();}
  });
  var panelEl=document.getElementById('sport-betsim');
  if(panelEl&&window.MutationObserver)new window.MutationObserver(function(){applyPick();}).observe(panelEl,{attributes:true,attributeFilter:['data-pick']});
  document.querySelectorAll('#view-sports [data-sport="betsim"]').forEach(function(b){b.addEventListener('click',function(){renderLive();});});
  setInterval(renderLive,60000);
  renderLive();
})();

;

/* Storm stories - National Weather Service (points -> forecast + Hazardous Weather Outlook) */
(function(){
  var __sLoc=(window.__dnLoc?window.__dnLoc.get():{lat:43.1713,lon:-76.1250,label:'Cicero, NY'});
  var VERDICT='No major storms in the National Weather Service outlook for '+__sLoc.label+' right now \u2014 check alerts above for any watches or warnings.';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u,acc){return fetch(u,{headers:{'Accept':acc||'application/geo+json'}}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});}
  /* BIG storms only — a routine rainy / breezy / lightly snowy forecast
     period is NOT a story. A story needs a significant-storm signal:
     heavy snow, a winter storm, lake effect, blizzard / ice, heavy rain
     or flooding, high / damaging wind, or a severe storm. */
  /* Every real storm signal is a story (Derek, Dec 7, 2026): any active
     NWS alert for the point — advisory, watch, or warning — plus any
     hazardous weather named in the NWS outlook. It does not need to be
     a blizzard or tornado: 45 mph gusts people should prepare for
     count. Only a genuinely quiet NWS picture shows the empty line. */
  var sevRank={'Extreme':0,'Severe':1,'Moderate':2,'Minor':3,'Unknown':4};
  function alertWhen(p){
    var end=p.ends||p.expires;
    if(!end)return 'NWS alert \u00b7 active now';
    var d=new Date(end);
    if(isNaN(d))return 'NWS alert \u00b7 active now';
    return 'NWS alert \u00b7 until '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+' '+d.toLocaleDateString('en-US',{weekday:'short'});
  }
  function alertBody(p){
    var desc=clean(p.description||'');
    var what='';
    var m=desc.match(/\*\s*WHAT\.\.\.([^*]+)/i);
    if(m)what=clean(m[1]);
    var imp=desc.match(/\*\s*IMPACTS\.\.\.([^*]+)/i);
    var body=what||shortBody(p.headline||desc);
    if(imp&&body.indexOf(clean(imp[1]).slice(0,24))<0)body+=' '+clean(imp[1]);
    var ins=clean(p.instruction||'');
    if(ins)body+=' '+ins;
    return shortBody(body);
  }
  function clean(t){return String(t||'').replace(/\s+/g,' ').trim();}
  function shortBody(t){t=clean(t);var parts=t.match(/[^.!?]+[.!?]+/g)||[t];var s=parts.slice(0,2).join(' ').trim()||t;if(s.length>340)s=s.slice(0,337).replace(/\s+\S*$/,'')+'…';return s;}
  function parseHWO(text){
    if(!text)return null;
    var segs=String(text).split('$$'),seg=null,i;
    for(i=0;i<segs.length;i++){if(/Onondaga|NYZ018|central New York/i.test(segs[i])){seg=segs[i];break;}}
    if(!seg)seg=segs[0]||'';
    function between(a,b){var s=seg.indexOf(a);if(s<0)return'';s+=a.length;var e=b?seg.indexOf(b,s):-1;if(e<0)e=seg.length;var t=clean(seg.slice(s,e)).replace(/^\.+/,'');t=t.replace(/^[^.]+\.\s*/,'');return t;}
    var dayOne=between('.DAY ONE','.DAYS TWO');
    var days27=between('.DAYS TWO THROUGH SEVEN','.SPOTTER');
    if(!dayOne&&!days27)return null;
    var dayOneQuiet=/no hazardous weather is expected/i.test(dayOne);
    var daysQuiet=/not expected|probability for widespread hazardous weather is low/i.test(days27);
    if(dayOneQuiet&&daysQuiet)return null;
    var body=dayOneQuiet?'':dayOne;
    if(days27&&!daysQuiet)body=(body?body+' ':'')+days27;
    if(!body)return null;
    /* Any non-quiet outlook text is a story: NWS only writes a Day One
       hazard section when hazardous weather is actually expected. */
    return{title:'Storm weather in the outlook for '+__sLoc.label,when:'NWS Hazardous Weather Outlook',body:shortBody(body)};
  }
  /* Severe-weather article cards (Derek, Dec 9, 2026 — replaces Storm
     Stories, modeled on Apple Weather's advisory article card): each
     active NWS alert becomes a news-style card — severity badge, a
     headline built from the alert's own numbers (gusts, snow totals),
     source + end time, tap for the full WHAT/IMPACTS/prep detail, and
     a matched local-coverage article link when one exists. The widget
     only appears when there is an alert or a hazardous outlook —
     quiet weather, no card. Derek's Dec 7 rule still holds: every
     active alert counts, advisories included. */
  function badgeFor(p){
    var ev=String((p&&p.event)||'');
    if(/warning/i.test(ev))return['warn','Warning'];
    if(/watch/i.test(ev))return['watch','Watch'];
    if(/advisory|statement/i.test(ev))return['adv','Advisory'];
    return['adv','Alert'];
  }
  function headlineFor(p){
    var ev=String((p&&p.event)||'Weather alert');
    var desc=clean((p&&p.description)||'');
    var m;
    if((m=desc.match(/gusts?\s+(?:up\s+to|to|of)?\s*(\d{2,3})\s*mph/i)))return ev+': gusts to '+m[1]+' mph expected';
    if((m=desc.match(/(\d+)\s+to\s+(\d+)\s+inches?\s+of\s+snow/i)))return ev+': '+m[1]+' to '+m[2]+' inches of snow expected';
    if((m=desc.match(/up\s+to\s+(\d+)\s+inches?\s+of\s+snow/i)))return ev+': up to '+m[1]+' inches of snow expected';
    if((m=desc.match(/snow\s+accumulations?\s+of\s+([^.,]+)/i)))return ev+': snow accumulations of '+clean(m[1]).toLowerCase()+' expected';
    if((m=desc.match(/ice\s+accumulations?\s+of\s+([^.,]+)/i)))return ev+': ice accumulations of '+clean(m[1]).toLowerCase()+' expected';
    if((m=desc.match(/wind\s+chills?\s+(?:as\s+low\s+as\s+)?(-?\d+)\s*(?:degrees|below)/i)))return ev+': wind chills as low as '+m[1]+'° expected';
    if((m=desc.match(/heat\s+index\s+values?\s+up\s+to\s+(\d+)/i)))return ev+': heat index up to '+m[1]+'° expected';
    if((m=desc.match(/rainfall\s+amounts?\s+of\s+([^.,]+)/i)))return ev+': rainfall of '+clean(m[1]).toLowerCase()+' expected';
    var what=desc.match(/\*\s*WHAT\.\.\.([^*]+)/i);
    if(what){var w=clean(what[1]).replace(/\.+$/,'');if(w.length>90)w=w.slice(0,87).replace(/\s+\S*$/,'')+'…';return ev+': '+w.charAt(0).toLowerCase()+w.slice(1);}
    return ev+' for '+__sLoc.label;
  }
  function hazardWords(p){
    var ev=String((p&&p.event)||'').toLowerCase();
    if(/wind/.test(ev))return['wind','gust'];
    if(/snow|blizzard|winter/.test(ev))return['snow','blizzard','winter storm','lake effect'];
    if(/ice|freezing/.test(ev))return['ice','freezing rain'];
    if(/flood/.test(ev))return['flood','flooding'];
    if(/thunder|tornado/.test(ev))return['storm','thunderstorm','tornado'];
    if(/heat/.test(ev))return['heat'];
    if(/cold|freeze|frost/.test(ev))return['cold','freeze','frost'];
    if(/rain/.test(ev))return['rain'];
    return['storm','weather'];
  }
  function localCoverage(p){
    var items=(window.__dnLocalItems||[]);
    var words=hazardWords(p);
    for(var i=0;i<items.length;i++){
      var t=String(items[i].title||'').toLowerCase();
      for(var j=0;j<words.length;j++){if(t.indexOf(words[j])>-1)return items[i];}
    }
    return null;
  }
  function alertCard(p,office){
    var b=badgeFor(p);
    var cov=localCoverage(p);
    var h='<article class="storm-card"><span class="sev-badge '+b[0]+'">'+b[1]+'</span>';
    h+='<h4 class="sev-head">'+esc(headlineFor(p))+'</h4>';
    h+='<p class="sev-meta">National Weather Service · '+esc(alertWhen(p).replace(/^NWS alert · /,''))+'</p>';
    h+='<button type="button" class="sev-toggle" aria-expanded="false">What to expect ▾</button>';
    h+='<div class="sev-detail" hidden><p>'+esc(alertBody(p))+'</p>';
    if(office)h+='<a class="sev-src" href="https://www.weather.gov/'+esc(office.toLowerCase())+'/" target="_blank" rel="noopener">Full alert at weather.gov →</a>';
    h+='</div>';
    if(cov)h+='<a class="sev-cov" href="'+esc(cov.link)+'" target="_blank" rel="noopener"><b>Local coverage:</b> '+esc(cov.title)+' — '+esc(cov.source||'Local news')+'</a>';
    h+='</article>';
    return h;
  }
  function outlookCard(hs){
    var h='<article class="storm-card"><span class="sev-badge outlook">Coming up</span>';
    h+='<h4 class="sev-head">'+esc(hs.title)+'</h4>';
    h+='<p class="sev-meta">National Weather Service · Hazardous Weather Outlook</p>';
    h+='<p>'+esc(hs.body)+'</p></article>';
    return h;
  }
  function render(cards){
    var wrap=document.getElementById('wxSevereWrap');
    var box=document.getElementById('wxSevereCards');
    var loc=document.getElementById('wxSevereLoc');
    if(loc)loc.textContent=__sLoc.label;
    if(!cards.length){if(wrap)wrap.hidden=true;return;}
    if(box)box.innerHTML=cards.join('');
    if(wrap)wrap.hidden=false;
    if(box)box.querySelectorAll('.sev-toggle').forEach(function(btn){
      btn.addEventListener('click',function(){
        var d=btn.nextElementSibling;if(!d)return;
        var open=d.hidden;d.hidden=!open;
        btn.setAttribute('aria-expanded',open?'true':'false');
        btn.textContent=open?'Hide details ▴':'What to expect ▾';
      });
    });
  }
  function loadStormStories(){
    var office='';
    fetchJSON('https://api.weather.gov/points/'+__sLoc.lat+','+__sLoc.lon).then(function(pt){
      var props=(pt&&pt.properties)||{};
      office=props.gridId||'';
      var srcEl=document.getElementById('wxStormSrc');
      if(srcEl&&office)srcEl.innerHTML='Live storm alerts &amp; outlook: <a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a> ('+esc(office)+' office) for '+esc(__sLoc.label)+'';
      var hP=office?fetchJSON('https://api.weather.gov/products/types/HWO/locations/'+office,'application/ld+json').then(function(list){var g=(list&&list['@graph'])||[];if(!g.length||!g[0].id)return null;return fetchJSON('https://api.weather.gov/products/'+g[0].id,'application/ld+json');}).catch(function(){return null;}):Promise.resolve(null);
      var aP=fetchJSON('https://api.weather.gov/alerts/active?point='+__sLoc.lat+','+__sLoc.lon).catch(function(){return null;});
      var lP=fetch('news.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(d){window.__dnLocalItems=((d&&d.sections&&d.sections.local)||[]);return null;}).catch(function(){return null;});
    return Promise.all([hP,aP,lP]);
    }).then(function(res){
      var hwo=res[0],alerts=res[1],stories=[];
      /* Every active NWS alert is a story — warnings first, then
         watches, then advisories (Derek, Dec 7, 2026: if it's a storm,
         it's a storm, and people should be able to prepare). */
      var feats=((alerts&&alerts.features)||[]).slice();
      feats.sort(function(a,b){
        var pa=(a&&a.properties)||{},pb=(b&&b.properties)||{};
        var ra=sevRank[pa.severity]!=null?sevRank[pa.severity]:4;
        var rb=sevRank[pb.severity]!=null?sevRank[pb.severity]:4;
        return ra-rb;
      });
      feats.forEach(function(f){
        var p=(f&&f.properties)||{};
        if(!p.event)return;
        stories.push(alertCard(p,office));
      });
      window.__dnHWOText=(hwo&&hwo.productText)||'';var hs=parseHWO(hwo&&hwo.productText);if(hs)stories.push(outlookCard(hs));
      render(stories.slice(0,4));
    }).catch(function(){
      /* Supplementary widget: on failure it stays hidden — the alerts
         banner and Home takeover fetch independently. */
      render([]);
    });
  }
  loadStormStories();
})();


;

/* Home sports widget — RELEVANCE-FILTERED (ESPN)
   Only games that are live, today/tonight, a final from yesterday, or coming
   up in the next few days for in-season followed teams are shown. A
   team/sport with nothing in that window is hidden completely — no next
   game months away, no stale final. Windows: 4 days for MLB/NBA,
   7 days for the NFL (weekly schedule). In November: no Yankees. NHL is
   not featured on Home — Hockey lives in the Sports tab only. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKey(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function todayKey(){return dayFmt.format(new Date());}
  function keyPlus(key,n){var d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
  function ydayKey(){return keyPlus(todayKey(),-1);}
  function daysAway(key){var tk=todayKey();if(!key||!tk)return 999;return Math.round((Date.parse(key+'T12:00:00Z')-Date.parse(tk+'T12:00:00Z'))/86400000);}
  function timeStr(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  function dateStr(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',year:'numeric'});}
  var NBA_SLUG={'1':'atl','2':'bos','3':'no','4':'chi','5':'cle','6':'dal','7':'den','8':'det','9':'gs','10':'hou','11':'ind','12':'lac','13':'lal','14':'mia','15':'mil','16':'min','17':'bkn','18':'ny','19':'orl','20':'phi','21':'phx','22':'por','23':'sac','24':'sa','25':'okc','26':'utah','27':'wsh','28':'tor','29':'mem','30':'cha'};
  function logo(league,slug,abbr){
    if(!slug)return '<span class="tlogo-fb g">'+esc(abbr||'?')+'</span>';
    var u='https://a.espncdn.com/i/teamlogos/'+league+'/500/'+slug+'.png';
    return '<img src="'+u+'" data-abbr="'+esc((abbr||'').toLowerCase())+'" data-league="'+league+'" data-size="g" alt="'+esc(abbr||'')+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
  }
  function norm(ev,league){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    var teams=(comp.competitors||[]).map(function(c){
      var t=c.team||{};var s=c.score,sv=null;
      if(s!=null)sv=(typeof s==='object')?(s.displayValue||(s.value!=null?String(Math.round(s.value)):'')):String(s);
      var rec='';if(c.records&&c.records.length)rec=c.records[0].summary||'';
      var slug=league==='nba'?(NBA_SLUG[String(t.id||'')]||(t.abbreviation||'').toLowerCase()):(t.abbreviation||'').toLowerCase();
      return{id:String(t.id||''),abbr:t.abbreviation||'',name:t.shortDisplayName||t.name||'',slug:slug,score:sv,homeAway:c.homeAway||'',record:rec};
    });
    var link='';(ev.links||[]).forEach(function(l){if(!link&&l.href&&l.href.indexOf('https://www.espn.com/'+league+'/game/')===0)link=l.href;});
    return{id:String(ev.id||''),date:ev.date||comp.date||'',state:st.state||'',detail:st.detail||st.shortDetail||'',displayClock:(comp.status&&comp.status.displayClock)||'',teams:teams,link:link};
  }
  function teamCell(t,league){return '<div class="t">'+logo(league,t.slug,t.abbr)+'<span class="n">'+esc(t.name)+'</span></div>';}
  function sideVal(t,g){
    if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="side score">'+esc(t.score)+'</div>';
    return '<div class="side">'+esc(t.record||'')+'</div>';
  }
  function row(g,league){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    var center='',sub='';
    if(g.state==='in'){center='<span class="live-pill">LIVE</span>';sub=esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');}
    else if(g.state==='post'){center='Final';sub=esc(dateStr(g.date));}
    else{center=esc(timeStr(g.date));sub=esc(dateStr(g.date));}
    var inner=teamCell(away,league)+sideVal(away,g)+'<div class="ctr"><div class="at">'+center+'</div>'+(sub?'<div class="as">'+sub+'</div>':'')+'</div>'+sideVal(home,g)+teamCell(home,league);
    if(g.link)return '<a class="hwg" href="'+esc(g.link)+'" target="_blank" rel="noopener">'+inner+'</a>';
    return '<div class="hwg">'+inner+'</div>';
  }
  /* The relevance filter: live, today, yesterday's final, or starting
     within windowDays. Anything else (months away, stale) is dropped.
     Home widget only: at most ONE game per followed team. A game between
     two followed teams (e.g. Lakers vs Suns) is shown once and counts
     for both teams — it is never shown twice, and neither team gets a
     second game from that section. */
  function relevant(all,windowDays,cap,favIds){
    var tk=todayKey();
    function favIn(g){
      if(!favIds)return [];
      return g.teams.filter(function(t){return favIds[t.id];}).map(function(t){return t.id;});
    }
    function byDate(a,b){
      /* Head-to-head games between two followed teams first (they cover
         two teams with one row), then earliest first. */
      var d=favIn(b).length-favIn(a).length;
      return d||(new Date(a.date)-new Date(b.date));
    }
    var live=all.filter(function(g){return g.state==='in';}).sort(byDate);
    var today=all.filter(function(g){return g.state!=='in'&&etKey(g.date)===tk;}).sort(byDate);
    var upcoming=all.filter(function(g){var da=daysAway(etKey(g.date));return g.state==='pre'&&da>=1&&da<=windowDays;}).sort(byDate);
    /* A final counts while it is under 24 hours old, judged from when
       the game ENDED — ESPN reports the start time, so the end is the
       start plus a typical game length (~3h). A late-night final (e.g.
       Suns, ended ~11 PM) stays up all the next day instead of
       vanishing at midnight, and it outranks a game days away. */
    function recentFinal(g){
      if(g.state!=='post')return false;
      var start=new Date(g.date).getTime();if(isNaN(start))return false;
      var age=Date.now()-(start+3*3600000);
      return age>=-3600000&&age<24*3600000;
    }
    var recent=all.filter(recentFinal).sort(byDate);
    var pick=[],seen={},covered={};
    [live,today,recent,upcoming].forEach(function(list){list.forEach(function(g){
      if(pick.length>=cap||!g.id||seen[g.id])return;
      var fav=favIn(g);
      /* Skip if any followed team in this game already has its one game. */
      if(fav.some(function(id){return covered[id];}))return;
      seen[g.id]=1;pick.push(g);
      fav.forEach(function(id){covered[id]=1;});
    });});
    return pick;
  }
  var SECTIONS={yankees:'homeSecYankees',nba:'homeSecNba',nfl:'homeSecNfl'};
  var BOXES={yankees:'homeYankees',nba:'homeNbaGames',nfl:'homeNflGames'};
  var pending=0,anyShown=false,anyError=false,allLoading=false;
  function updateEmpty(){
    var e=document.getElementById('homeSportsEmpty');if(!e)return;
    if(pending>0||anyShown){e.hidden=true;return;}
    e.hidden=false;
    e.textContent=anyError?'Couldn’t check games right now.':'No games coming up for your teams.';
  }
  function finish(key,picks,league,failed){
    pending--;
    var sec=document.getElementById(SECTIONS[key]);
    if(failed){anyError=true;if(sec)sec.hidden=true;}
    else if(picks&&picks.length){
      anyShown=true;if(sec)sec.hidden=false;
      var box=document.getElementById(BOXES[key]);
      if(box)box.innerHTML=picks.map(function(g){return row(g,league);}).join('');
    }
    else if(sec)sec.hidden=true;
    updateEmpty();
  }
  function collect(res,league,favIds){
    var byId={},order=[];
    (res||[]).forEach(function(d){((d&&d.events)||[]).forEach(function(ev){
      var g=norm(ev,league);if(!g||!g.id)return;
      if(favIds&&!g.teams.some(function(t){return favIds[t.id];}))return;
      if(!byId[g.id])order.push(g.id);byId[g.id]=g;
    });});
    return order.map(function(id){return byId[id];});
  }
  var MLB_IDS=(window.__dnTeams?window.__dnTeams.favs('mlb'):{'10':1});
  function loadYankees(){
    var ids=Object.keys(MLB_IDS);if(!ids.length){finish('yankees',[],'mlb',false);return;}
    Promise.all(ids.map(function(id){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/teams/'+id+'/schedule').catch(function(){return null;});})).then(function(res){
      if(res.every(function(d){return !d;})){finish('yankees',null,'mlb',true);return;}
      finish('yankees',relevant(collect(res,'mlb',MLB_IDS),4,ids.length,MLB_IDS),'mlb',false);
    }).catch(function(){finish('yankees',null,'mlb',true);});
  }
  var NBA_IDS=(window.__dnTeams?window.__dnTeams.favs('nba'):{'13':1,'21':1});
  function loadNba(){
    var ps=Object.keys(NBA_IDS).map(function(id){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/'+id+'/schedule').catch(function(){return null;});});
    ps.push(
      fetchJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+todayKey().replace(/-/g,'')).catch(function(){return null;}),
      fetchJSON('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+ydayKey().replace(/-/g,'')).catch(function(){return null;}));
    Promise.all(ps).then(function(res){
      if(res.every(function(d){return !d;})){finish('nba',null,'nba',true);return;}
      finish('nba',relevant(collect(res,'nba',NBA_IDS),4,Math.max(1,Object.keys(NBA_IDS).length),NBA_IDS),'nba',false);
    }).catch(function(){finish('nba',null,'nba',true);});
  }
  var NFL_IDS=(window.__dnTeams?window.__dnTeams.favs('nfl'):{'30':1,'17':1,'18':1,'21':1});
  function loadNfl(){
    var ps=Object.keys(NFL_IDS).map(function(id){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/'+id+'/schedule').catch(function(){return null;});});
    ps.push(fetchJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard').catch(function(){return null;}));
    Promise.all(ps).then(function(res){
      if(res.every(function(d){return !d;})){finish('nfl',null,'nfl',true);return;}
      finish('nfl',relevant(collect(res,'nfl',NFL_IDS),7,Math.max(1,Object.keys(NFL_IDS).length),NFL_IDS),'nfl',false);
    }).catch(function(){finish('nfl',null,'nfl',true);});
  }
  function loadAll(){
    if(allLoading)return;allLoading=true;
    pending=3;anyShown=false;anyError=false;updateEmpty();
    var done=function(){allLoading=false;};
    loadYankees();loadNba();loadNfl();
    setTimeout(done,15000);
  }
  loadAll();
  setInterval(loadAll,60000);
})();

;

/* Sports TODAY widget — Sports tab ONLY (Home widget rules unchanged).
   Today (Eastern) plus any final that ended less than 24 hours ago,
   favorite teams only: Yankees (in season),
   Lakers, Suns, Jaguars, Patriots, Saints, Eagles.
   A live game becomes a live scoreboard row — score, period/quarter and
   clock, LIVE badge — refreshing every 60 seconds. A Suns game today is
   featured first and bigger. Nothing today = a brief no-games line,
   never a game from months away. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKey(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function todayKey(){return dayFmt.format(new Date());}
  function timeStr(iso){var d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  var FAVS=(window.__dnTeams?{mlb:window.__dnTeams.favs('mlb'),nba:window.__dnTeams.favs('nba'),nfl:window.__dnTeams.favs('nfl'),nhl:window.__dnTeams.favs('nhl'),ncaaf:{'183':1},ncaam:{'183':1}}:{mlb:{'10':1},nba:{'13':1,'21':1},nfl:{'30':1,'17':1,'18':1,'21':1},nhl:{},ncaaf:{'183':1},ncaam:{'183':1}});
  var LG={mlb:'⚾ MLB',nba:'🏀 NBA',nfl:'🏈 NFL',nhl:'🏒 NHL',ncaaf:'🍊 Syracuse Football',ncaam:'🍊 Syracuse Basketball'};
  var LGSHORT={mlb:'MLB',nba:'NBA',nfl:'NFL',nhl:'NHL',ncaaf:'Syracuse Football',ncaam:'Syracuse Basketball'};
  function logo(league,abbr,id){
    var college=(league==='ncaaf'||league==='ncaam');
    var s=college?String(id||''):(abbr||'').toLowerCase();if(!s)return '<span class="tlogo-fb g">?</span>';
    var lg=college?'ncaa':league;
    return '<img src="https://a.espncdn.com/i/teamlogos/'+lg+'/500/'+s+'.png" data-abbr="'+esc(abbr||s)+'" data-league="'+lg+'" data-size="g" alt="'+esc(abbr)+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
  }
  function norm(ev,league){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    var teams=(comp.competitors||[]).map(function(c){
      var t=c.team||{};var s=c.score,sv=null;
      if(s!=null)sv=(typeof s==='object')?(s.displayValue||(s.value!=null?String(Math.round(s.value)):'')):String(s);
      var rec='';if(c.records&&c.records.length)rec=c.records[0].summary||'';
      return{id:String(t.id||''),abbr:t.abbreviation||'',name:t.shortDisplayName||t.name||'',score:sv,winner:!!c.winner,homeAway:c.homeAway||'',record:rec,color:t.color||''};
    });
    var linkPath={ncaaf:'college-football',ncaam:'mens-college-basketball'}[league]||league;
    var link='';(ev.links||[]).forEach(function(l){if(!link&&l.href&&l.href.indexOf('https://www.espn.com/'+linkPath+'/game/')===0)link=l.href;});
    var ml=null;(comp.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    return{id:String(ev.id||''),league:league,date:ev.date||comp.date||'',state:st.state||'',detail:st.detail||st.shortDetail||'',displayClock:(comp.status&&comp.status.displayClock)||'',period:(comp.status&&comp.status.period)||0,teams:teams,link:link,ml:ml};
  }
  function teamCell(t,league,opp,g){var fav=g&&FAVS[g.league]&&FAVS[g.league][t.id];return '<div class="ateam">'+logo(league,t.abbr,t.id)+(t.abbr?'<span class="abbr">'+esc(t.abbr)+(fav?' <span class="star" aria-label="favorite">★</span>':'')+'</span>':'')+'<span class="an">'+esc(t.name)+'</span></div>';}
  function sideVal(t,g){
    if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="aside score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</div>';
    return '<div class="aside">'+esc(t.record||'')+'</div>';
  }
  function row(g,featured){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    var center='',sub='';
    if(g.state==='in'){center='<span class="live">● LIVE</span>';sub=esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');}
    else if(g.state==='post'){center='Final';sub=esc(LG[g.league]||'');}
    else{center=esc(timeStr(g.date));sub=esc(LG[g.league]||'');}
    var status=g.state==='in'?center+(sub?' · '+sub:''):center;
    var inner='<div class="ag-top"><span>'+status+'</span><span class="ag-lg">'+esc(String(g.league||'').toUpperCase())+'</span></div>'
      +'<div class="ag-main"><div class="ag-side">'+teamCell(away,g.league,home,g)+sideVal(away,g)+'</div>'
      +'<div class="acenter"><div class="at ag-vs">vs</div>'+(window.__dnFx?window.__dnFx.winLine(g,away,home):'')+'</div>'
      +'<div class="ag-side">'+teamCell(home,g.league,away,g)+sideVal(home,g)+'</div></div>';
    var html;
    var fx=window.__dnFx?' class="agame agame-fx" style="'+window.__dnFx.grad(away,home)+'"':' class="agame"';
    html='<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="'+esc(g.league)+'" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-date="'+esc(g.date||'')+'" data-link="'+esc(g.link||'')+'" aria-label="Tap for stats">'+inner+'</div>';
    if(featured){var ft=g.teams.filter(function(t){return FAVS[g.league]&&FAVS[g.league][t.id];})[0]||{};return '<div class="stoday-featured"><p class="stoday-tag">⭐ Featured — '+esc(ft.name||'Your team')+' '+(g.state==='post'?'final':'today')+'</p>'+html+'</div>';}
    return html;
  }
  function isSuns(g){return g.league==='nba'&&g.teams.some(function(t){return t.id==='21';});}
  function ydayKey(){var t=new Date();t.setDate(t.getDate()-1);return dayFmt.format(t);}
  /* A final stays listed while it is under 24 hours old, judged from
     when the game ENDED: ESPN reports the start time, so the end is
     estimated as start + a typical game length for the league. A game
     that ended around 11 PM therefore stays visible all the next day. */
  var DUR_H={nba:2.5,nfl:3.25,mlb:3,nhl:2.5,ncaaf:3.25,ncaam:2.25};
  function recentFinal(g){
    if(g.state!=='post')return false;
    var start=new Date(g.date).getTime();if(isNaN(start))return false;
    var age=Date.now()-(start+(DUR_H[g.league]||3)*3600000);
    return age>=-3600000&&age<24*3600000;
  }

  /* Beta layout (Dec 20, 2026): everyone else's games today as small
     gradient rows grouped by league + start window, behind More. */
  function slateRow(g){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    function line(t){
      var sc=(g.state!=='pre'&&t.score!=null&&t.score!=='')?'<span class="sp-row-score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</span>':'';
      return '<div class="sp-row-team">'+logo(g.league,t.abbr,t.id)+'<span class="sp-row-name">'+esc(t.name||t.abbr)+'</span>'+(t.record?'<span class="sp-row-rec">'+esc(t.record)+'</span>':'')+sc+'</div>';
    }
    var when;
    if(g.state==='in')when='<span class="sp-row-live">● LIVE</span><span>'+esc(g.detail||'')+(g.displayClock?' '+esc(g.displayClock):'')+'</span>';
    else if(g.state==='post')when='<span>Final</span>';
    else{var ts=timeStr(g.date);var parts=ts.split(' ');when='<span>'+esc(parts[0]||'')+'</span><span>'+esc(parts[1]||'')+'</span>';}
    var fx=window.__dnFx?' class="agame agame-fx sp-row" style="'+window.__dnFx.grad(away,home)+'"':' class="agame sp-row"';
    return '<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="'+esc(g.league)+'" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-date="'+esc(g.date||'')+'" data-link="'+esc(g.link||'')+'" aria-label="'+esc((away.name||away.abbr)+' at '+(home.name||home.abbr))+'. Tap for stats"><div class="sp-row-when">'+when+'</div><div class="sp-row-teams">'+line(away)+line(home)+'</div><span class="sp-row-chev" aria-hidden="true">›</span></div>';
  }
  function renderSlate(slate){
    var box=document.getElementById('sportsSlateGames');if(!box)return;
    var hint=document.getElementById('sportsSlateHint');
    if(hint)hint.textContent=new Date().toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'})+' · everyone else';
    if(!slate.length){box.innerHTML='<p class="astatus">No other games today.</p>';return;}
    var groups={},order=[];
    slate.forEach(function(g){
      var key=g.league+'|'+(g.state==='in'?'live':timeStr(g.date));
      if(!groups[key]){groups[key]={league:g.league,label:g.state==='in'?'LIVE NOW':timeStr(g.date),games:[],first:new Date(g.date).getTime()||0};order.push(key);}
      groups[key].games.push(g);
    });
    order.sort(function(a,b){var ga=groups[a],gb=groups[b];if(ga.label==='LIVE NOW')return -1;if(gb.label==='LIVE NOW')return 1;return ga.first-gb.first;});
    box.innerHTML=order.map(function(k){
      var gr=groups[k];
      gr.games.sort(function(a,b){return new Date(a.date)-new Date(b.date);});
      return '<p class="sp-winhead">'+esc(LG[gr.league]||gr.league.toUpperCase())+' · '+esc(gr.label)+'</p><div class="sp-rows">'+gr.games.map(slateRow).join('')+'</div>';
    }).join('');
  }
  /* Favorite teams with no game today/recent final: off-today pair. */
  var OFFCOLORS={BUF:'00338d',SYR:'d44500',PHI:'06424d',LAL:'552583',PHX:'29127a',JAX:'006778',NE:'002244',NO:'101820',NYY:'132448',MIA:'008e97',NYG:'0b2265',NYJ:'125740'};
  function renderOffToday(all){
    var box=document.getElementById('sportsOffToday');if(!box)return;
    var playing={};all.forEach(function(g){g.teams.forEach(function(t){playing[g.league+':'+t.id]=1;});});
    var off=[];
    [['nfl','NFL'],['nba','NBA']].forEach(function(pair){
      var lg=pair[0];var teams=(window.__dnTeams&&window.__dnTeams.TEAMS[lg])||[];
      Object.keys(FAVS[lg]||{}).forEach(function(id){
        if(playing[lg+':'+id])return;
        var tm=teams.filter(function(x){return x[0]===id;})[0];if(!tm)return;
        off.push({lg:lg,id:id,abbr:tm[1],name:tm[2].replace(/^.*\s(?=\S+$)/,'')||tm[2],full:tm[2]});
      });
    });
    if(!playing['ncaaf:183']&&!playing['ncaam:183'])off.push({lg:'syr',id:'183',abbr:'SYR',name:'Syracuse',full:'Syracuse'});
    box.innerHTML=off.slice(0,6).map(function(t){
      var col=OFFCOLORS[t.abbr]||'14532d';
      var style=window.__dnFx?window.__dnFx.grad({color:col},{color:'141817'}):'';
      var logoHtml=t.lg==='syr'?logo('ncaam','SYR','183'):logo(t.lg,t.abbr,t.id);
      return '<button type="button" class="sp-offcard" style="'+style+'" data-team-open data-team-id="'+esc(t.id)+'" data-league="'+esc(t.lg)+'" data-team-name="'+esc(t.full)+'" data-stats="Off today">'+logoHtml+'<span class="sp-off-txt"><b>'+esc(t.name)+' <span class="star">★</span></b><span>Off today · tap for next games</span></span></button>';
    }).join('');
  }
  var loading=false;
  function loadToday(){
    if(loading)return;loading=true;
    var tk=todayKey(),dp=tk.replace(/-/g,''),yp=ydayKey().replace(/-/g,'');
    var dEl=document.getElementById('sportsTodayDate');
    if(dEl)dEl.textContent=new Date().toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'});
    var urls=[
      ['nba','https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+dp],
      ['nba','https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+yp],
      ['nfl','https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'],
      ['nfl','https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates='+yp],
      ['mlb','https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard?dates='+dp],
      ['mlb','https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard?dates='+yp],
      ['nhl','https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates='+dp],
      ['nhl','https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates='+yp],
      ['ncaaf','https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates='+dp+'&groups=1&limit=100'],
      ['ncaaf','https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates='+yp+'&groups=1&limit=100'],
      ['ncaam','https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates='+dp+'&groups=2&limit=100'],
      ['ncaam','https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates='+yp+'&groups=2&limit=100']
    ];
    Object.keys(FAVS.ncaaf||{}).forEach(function(id){urls.push(['ncaaf','https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/'+id+'/schedule']);});
    Object.keys(FAVS.ncaam||{}).forEach(function(id){urls.push(['ncaam','https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/teams/'+id+'/schedule']);});
    Promise.all(urls.map(function(p){return fetchJSON(p[1]).then(function(d){return{league:p[0],d:d};}).catch(function(){return{league:p[0],d:null};});})).then(function(res){
      loading=false;
      var st=document.getElementById('sportsTodayStatus'),fBox=document.getElementById('sportsTodayFeatured'),box=document.getElementById('sportsTodayGames');
      if(!box)return;
      if(res.every(function(r){return !r.d;})){return;}
      var seen={},all=[],counts={},seenC={},seenS={},slate=[];
      res.forEach(function(r){((r.d&&r.d.events)||[]).forEach(function(ev){
        var g=norm(ev,r.league);if(!g||!g.id)return;
        var isToday=etKey(g.date)===tk;
        if(isToday){var college=(r.league==='ncaaf'||r.league==='ncaam');var syrGame=g.teams.some(function(t){return t.id==='183';});if(!college||syrGame){var ck=r.league+':'+g.id;if(!seenC[ck]){seenC[ck]=1;var cc=counts[r.league]=counts[r.league]||{today:0,live:0};cc.today++;if(g.state==='in')cc.live++;if(college){var sc=counts.syracuse=counts.syracuse||{today:0,live:0};sc.today++;if(g.state==='in')sc.live++;}}}}
        var fav=FAVS[g.league];
        var isFav=!!(fav&&g.teams.some(function(t){return fav[t.id];}));
        if(isToday&&!isFav&&r.league!=='ncaaf'&&r.league!=='ncaam'){var sk=g.league+':'+g.id;if(!seenS[sk]){seenS[sk]=1;slate.push(g);}}
        if(!isToday&&!recentFinal(g))return; /* today, or a final under 24h old */
        if(!isFav)return;
        var k=g.league+':'+g.id;if(seen[k])return;seen[k]=1;all.push(g);
      });});
      window.__dnTodayCounts=counts;
      if(window.__dnUpdatePickerCounts)window.__dnUpdatePickerCounts();
      function rank(g){
        if(g.state==='in')return 0;
        if(etKey(g.date)===tk)return 1;
        return 2; /* recent final from last night */
      }
      all.sort(function(a,b){
        var ra=rank(a),rb=rank(b);if(ra!==rb)return ra-rb;
        return new Date(a.date)-new Date(b.date);
      });
      var suns=all.filter(function(g){return isSuns(g)&&etKey(g.date)===tk;})[0]||all.filter(isSuns)[0]||all[0]||null;
      var rest=all.filter(function(g){return g!==suns;});
      if(fBox)fBox.innerHTML=suns?row(suns,true):'';
      box.innerHTML=rest.map(function(g){return row(g,false);}).join('');
      renderSlate(slate);renderOffToday(all);
      if(st)st.textContent=all.length?'':'No games today.';
    }).catch(function(){loading=false;var st=document.getElementById('sportsTodayStatus');});
  }
  /* Picker live badges: fill each sport row's right-hand badge from
     the Today fetch's per-league counts (no extra requests). */
  function updatePickerCounts(){
    var c=window.__dnTodayCounts||{};
    document.querySelectorAll('[data-league-dot]').forEach(function(el){var v=c[el.getAttribute('data-league-dot')];el.classList.toggle('on',!!(v&&v.live>0));});
    document.querySelectorAll('#sportsHome [data-live]').forEach(function(el){
      var v=c[el.getAttribute('data-live')];
      if(!v||!v.today){el.textContent='';el.classList.remove('is-live');return;}
      if(v.live>0){el.textContent='● '+v.live+' LIVE';el.classList.add('is-live');}
      else{el.textContent=v.today+' today';el.classList.remove('is-live');}
    });
  }
  window.__dnUpdatePickerCounts=updatePickerCounts;
  /* Header emoji flashes through the sports instead of one static icon. */
  (function(){var em=['\u26BE','\uD83C\uDFC0','\uD83C\uDFC8','\uD83C\uDFD2','\uD83D\uDC4A','\uD83E\uDD4A'],i=0,el=document.getElementById('todaySportEmoji');if(!el)return;setInterval(function(){i=(i+1)%em.length;el.textContent=em[i];},2000);})();
  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */
  var __todayStarted=false,__todayWatch=null;
  function __starttoday(){if(__todayStarted)return;__todayStarted=true;if(__todayWatch){clearInterval(__todayWatch);__todayWatch=null;}loadToday();}
  function __chktoday(){var v=document.getElementById('view-sports');if(v&&v.classList.contains('pg-on'))__starttoday();}
  __todayWatch=setInterval(__chktoday,2500);__chktoday();
  if(window.requestIdleCallback)requestIdleCallback(__starttoday,{timeout:1500});else setTimeout(__starttoday,1500);
  setInterval(loadToday,60000);
})();

;

/* Christmas Radio: homemade player for the iHeart Christmas stream
   (station 4596, direct AAC feed) \u2014 no iHeart embed. Derek
   (Dec 23, 2026) wants it playing automatically every open for the
   holidays, like before. Maximize true autoplay: the <audio> tag
   carries autoplay+muted+playsinline (muted autoplay is allowed),
   then we unmute immediately and keep retrying unmute/play on
   load, pageshow, visibility return, and short timers. First
   interaction is only the last-resort fallback. Stopping via the
   pill/toggle lasts only this session \u2014 next open autoplays
   again (no remembered-off). iOS may still refuse audible
   autoplay without a tap; nothing can force that. */
(function(){
  var a=document.getElementById('xmasRadioAudio');
  if(!a)return; /* floating pill is the only radio control */
  var now=new Date(),mo=now.getMonth(),dy=now.getDate();
  var holiday=(mo===10&&dy>=20)||(mo===11&&dy<=26); /* Nov 20 \u2013 Dec 26 */
  try{localStorage.removeItem('dn-xmas-music');}catch(e){} /* old remembered-off no longer blocks autoplay */
  var want=false,timer=null,armed=false,stopped=false,tries=0;
  if(!holiday){try{a.pause();a.removeAttribute('autoplay');}catch(e){}} /* muted tag autoplay is holiday-only */
  var pill=null;
  if(holiday){
    pill=document.createElement('button');
    pill.type='button'; pill.className='xmas-music-pill'; pill.id='xmasMusicPill';
    document.body.appendChild(pill);
    pill.addEventListener('click',function(){want?stop():start(false);});
  }
  function setBtn(){
    if(pill){pill.innerHTML='\uD83C\uDF84 '+(want?'Christmas Radio \u23F8':'Christmas Radio \u25B6');pill.setAttribute('aria-pressed',want?'true':'false');pill.setAttribute('aria-label',want?'Stop Christmas music':'Play Christmas music');pill.classList.toggle('on',want);}
  }
  function disarm(){
    if(!armed)return; armed=false;
    ['pointerdown','touchstart','keydown'].forEach(function(t){document.removeEventListener(t,kick,true);});
  }
  function arm(){
    if(armed||stopped||!holiday)return; armed=true;
    ['pointerdown','touchstart','keydown'].forEach(function(t){document.addEventListener(t,kick,true);});
  }
  function kick(e){
    if(e&&e.target&&e.target.closest&&(e.target.closest('#xmasMusicPill')))return;
    disarm(); stopped=false; unmute(); if(a.paused)start(true);
  }
  function unmute(){
    try{a.muted=false;a.volume=1;}catch(e){}
    if(!a.paused&&!a.muted){disarm(); }
  }
  function fail(auto){
    if(stopped)return;
    /* Audible play refused: fall back to muted autoplay, then keep
       trying to unmute; arm first-interaction as last resort. */
    try{a.muted=true;}catch(e){}
    var pr=a.play();
    if(pr&&pr.then)pr.then(function(){want=true;setBtn();unmute();arm();}).catch(function(){want=false;setBtn();arm();});
    else{want=true;setBtn();arm();}
  }
  a.addEventListener('playing',function(){if(timer){clearTimeout(timer);timer=null;} want=true; setBtn(); unmute(); if(a.muted)arm();});
  a.addEventListener('error',function(){if(!stopped&&holiday&&tries<3){tries++;setTimeout(function(){start(true);},2000);}});
  function start(auto){
    if(stopped)return;
    want=true; setBtn(); 
    try{a.muted=false;a.volume=1;}catch(e){}
    if(timer)clearTimeout(timer);
    timer=setTimeout(function(){if(want&&!stopped&&a.paused)fail(auto);},8000);
    var pr=a.play(); if(pr&&pr.catch)pr.catch(function(){fail(auto);});
  }
  function stop(){
    want=false; stopped=true; disarm(); if(timer){clearTimeout(timer);timer=null;}
    try{a.pause();}catch(e){} setBtn(); 
  }
  setBtn();
  if(holiday){
    start(true); /* autoplay attempt on open */
    [300,1000,2500,5000].forEach(function(ms){setTimeout(function(){if(stopped)return; if(a.paused)start(true); else unmute();},ms);});
    window.addEventListener('pageshow',function(){if(!stopped){if(a.paused)start(true);else unmute();}});
    document.addEventListener('visibilitychange',function(){if(!document.hidden&&!stopped){if(a.paused)start(true);else unmute();}});
    window.addEventListener('focus',function(){if(!stopped&&!a.paused)unmute();});
  }
})();

;

/* Christmas Eve Pool Championship bracket (Derek, Dec 10, 2026) */
(function(){
  var KEY='dn-pool26-v2'; /* new bracket Dec 24, 2026 — old picks cleared */
  var SEEDS={Sam:1,Andrew:8,Savannah:4,Derek:5,Dad:2,Nikki:7,Noah:3,Mom:6};
  var AVATARS={Noah:'avatars/noah.jpg',Andrew:'avatars/andrew.jpg',Derek:'avatars/derek.jpg'};
  function avHtml(name){
    if(AVATARS[name])return '<img class="pb-av" src="'+AVATARS[name]+'" alt="" loading="lazy">';
    return '<span class="pb-av pb-av-gen" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.2-3.6 4.2-5 8-5s6.8 1.4 8 5z"/></svg></span>';
  }
  var QF=[['Sam','Andrew'],['Savannah','Derek'],['Dad','Nikki'],['Noah','Mom']];
  var RESULTS={qf:['Sam','Savannah','Dad','Mom'],sf:['Sam','Dad'],f:'Dad'}; /* live results Dec 24, 2026: Sam beat Andrew, Savannah beat Derek, Dad beat Nikki, Mom beat Noah (Noah sunk 8 ball early), Sam beat Savannah in semifinal (Savannah scratched cue ball on 8-ball shot), Dad beat Mom in semifinal; Final: Sam pocketed the cue ball, Dad wins championship, Sam out */
  function qfWinner(i){return RESULTS.qf[i]||st.qf[i];}
  function sfWinner(i){return RESULTS.sf[i]||st.sf[i];}
  function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&v.qf&&v.sf)return v;}catch(e){}return {qf:[null,null,null,null],sf:[null,null],f:null};}
  function save(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
  var st=load();
  function unlocked(){ /* semis/final unlock Dec 24, 2026 ET (Derek Dec 15) */
    try{var p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return p>='2026-12-24';}
    catch(e){var n=new Date();return n>=new Date(2026,11,24);}
  }
  function sfPlayers(i){return [qfWinner(i*2),qfWinner(i*2+1)];}
  function fPlayers(){return [sfWinner(0),sfWinner(1)];}
  function prune(){
    for(var i=0;i<2;i++){var p=sfPlayers(i);if(st.sf[i]&&p.indexOf(st.sf[i])<0)st.sf[i]=null;if(RESULTS.sf[i])st.sf[i]=RESULTS.sf[i];}
    var fp=fPlayers();if(st.f&&fp.indexOf(st.f)<0)st.f=null;if(RESULTS.f)st.f=RESULTS.f;
  }
  function pBtn(name,winner,round,idx){
    if(!name)return '<button type="button" class="pb-p pb-tbd" disabled>TBD</button>';
    var locked=(round==='qf'&&RESULTS.qf[idx])||(round==='sf'&&RESULTS.sf[idx])||(round==='f'&&RESULTS.f);
    var cls='pb-p'+(winner===name?' pb-win':(winner?' pb-out':''))+(locked?' pb-result':'');
    return '<button type="button" class="'+cls+'" data-round="'+round+'" data-idx="'+idx+'" data-name="'+name+'"'+(locked?' aria-disabled="true" title="Final result"':'')+'>'+avHtml(name)+'<span class="pb-seed">'+SEEDS[name]+'</span>'+name+(locked&&winner===name?' \u2713':'')+'</button>';
  }
  function match(players,winner,round,idx){
    return '<div class="pb-match">'+pBtn(players[0],winner,round,idx)+'<span class="pb-vs">vs</span>'+pBtn(players[1],winner,round,idx)+'</div>';
  }
  function render(){
    prune();
    var el=document.getElementById('pbRounds');if(!el)return;
    var h='<div class="pb-round"><p class="pb-rname">Quarterfinals</p>';
    for(var i=0;i<4;i++)h+=match(QF[i],qfWinner(i),'qf',i);
    h+='</div>';
    h+='<div class="pb-round"><p class="pb-rname">Semifinals</p>';
    for(var j=0;j<2;j++)h+=match(sfPlayers(j),sfWinner(j),'sf',j);
    h+='</div>';
    h+='<div class="pb-round"><p class="pb-rname">Final</p>'+match(fPlayers(),st.f,'f',0)+'</div>';
    el.innerHTML=h;
    var champ=document.getElementById('pbChamp');
    if(champ){if(st.f){champ.textContent='🏆 Champion: '+st.f;champ.hidden=false;}else champ.hidden=true;}
    el.querySelectorAll('.pb-p[data-name]').forEach(function(b){
      b.addEventListener('click',function(){
        var r=b.getAttribute('data-round'),i=+b.getAttribute('data-idx'),n=b.getAttribute('data-name');
        if(r==='qf'&&RESULTS.qf[i])return; /* live result locked */
        if(r==='sf'&&RESULTS.sf[i])return; /* live result locked */
        if(r==='f'&&RESULTS.f)return; /* live result locked */
        if(r==='qf')st.qf[i]=(st.qf[i]===n?null:n);
        else if(r==='sf')st.sf[i]=(st.sf[i]===n?null:n);
        else st.f=(st.f===n?null:n);
        save(st);render();
      });
    });
  }
  var rs=document.getElementById('pbReset');
  if(rs)rs.addEventListener('click',function(){st={qf:[null,null,null,null],sf:[null,null],f:null};save(st);render();});
  render();
})();

/* Your Countdown — visitor's own date, saved per phone (Dec 10, 2026) */
(function(){
  var KEY='dn-yourcount';
  function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||'null');return (v&&v.name&&v.date)?v:null;}catch(e){return null;}}
  function save(v){try{if(v)localStorage.setItem(KEY,JSON.stringify(v));else localStorage.removeItem(KEY);}catch(e){}}
  function daysUntil(v){
    var now=new Date();now.setHours(0,0,0,0);
    var parts=String(v.date).split('-');if(parts.length!==3)return null;
    var target=new Date(+parts[0],+parts[1]-1,+parts[2]);if(isNaN(target))return null;
    if(v.yearly){target=new Date(now.getFullYear(),+parts[1]-1,+parts[2]);if(target<now)target=new Date(now.getFullYear()+1,+parts[1]-1,+parts[2]);}
    return Math.round((target-now)/86400000);
  }
  function fmt(v){
    var parts=String(v.date).split('-');
    var d=new Date(+parts[0],+parts[1]-1,+parts[2]);
    if(v.yearly){var now=new Date();now.setHours(0,0,0,0);d=new Date(now.getFullYear(),+parts[1]-1,+parts[2]);if(d<now)d=new Date(now.getFullYear()+1,+parts[1]-1,+parts[2]);}
    return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  }
  function bannerVisible(){
    var x=document.getElementById('homeChristmasWidget'),t=document.getElementById('homeThanksgivingWidget');
    function vis(el){return !!el&&el.style.display!=='none';}
    return vis(x)||vis(t);
  }
  function render(){
    var show=document.getElementById('ycShow'),form=document.getElementById('ycForm');
    var addBtn=document.getElementById('ycAddBtn'),title=document.getElementById('ycTitle'),sec=document.getElementById('ycSection');
    if(!show||!form)return;
    var v=load();
    if(!v&&!form.hidden)return; /* form open: the 1s tick must not close it */
    if(!v){show.hidden=true;form.hidden=true;if(title)title.hidden=true;if(sec)sec.classList.add('yc-collapsed');
      if(sec)sec.style.display='';if(addBtn)addBtn.hidden=false;
      return;}
    if(sec)sec.style.display='';
    var n=daysUntil(v);if(n===null){show.hidden=true;form.hidden=true;if(addBtn)addBtn.hidden=false;if(title)title.hidden=true;if(sec)sec.classList.add('yc-collapsed');return;}
    if(addBtn)addBtn.hidden=true;if(title)title.hidden=true;if(sec)sec.classList.remove('yc-collapsed');
    var big=document.getElementById('ycBig'),sub=document.getElementById('ycSub');
    if(n===0){big.textContent='Today! 🎉';sub.textContent=v.name+' is today — '+fmt(v);}
    else if(n>0){big.textContent=n+(n===1?' day':' days');sub.textContent='until '+v.name+' · '+fmt(v);}
    else{big.textContent=Math.abs(n)+(Math.abs(n)===1?' day ago':' days ago');sub.textContent=v.name+' was '+fmt(v);}
    show.hidden=false;form.hidden=true;
  }
  var form=document.getElementById('ycForm');
  if(form)form.addEventListener('submit',function(e){
    e.preventDefault();
    var name=(document.getElementById('ycName').value||'').trim();
    var date=document.getElementById('ycDate').value;
    if(!name||!date)return;
    save({name:name,date:date,yearly:document.getElementById('ycYearly').checked});
    render();
  });
  var addBtn=document.getElementById('ycAddBtn');
  if(addBtn)addBtn.addEventListener('click',function(){
    addBtn.hidden=true;
    var t=document.getElementById('ycTitle');if(t)t.hidden=false;
    var sec=document.getElementById('ycSection');if(sec)sec.classList.remove('yc-collapsed');
    document.getElementById('ycForm').hidden=false;
  });
  var ed=document.getElementById('ycEdit');
  if(ed)ed.addEventListener('click',function(){
    var v=load();
    if(v){document.getElementById('ycName').value=v.name;document.getElementById('ycDate').value=v.date;document.getElementById('ycYearly').checked=!!v.yearly;}
    document.getElementById('ycShow').hidden=true;document.getElementById('ycForm').hidden=false;
    var t=document.getElementById('ycTitle');if(t)t.hidden=false;
  });
  var rm=document.getElementById('ycRemove');
  if(rm)rm.addEventListener('click',function(){save(null);render();});
  function openForm(){
    var sec=document.getElementById('ycSection');if(sec){sec.style.display='';sec.classList.remove('yc-collapsed');}
    var ab=document.getElementById('ycAddBtn');if(ab)ab.hidden=true;
    var t=document.getElementById('ycTitle');if(t)t.hidden=false;
    var sh=document.getElementById('ycShow');if(sh)sh.hidden=true;
    document.getElementById('ycForm').hidden=false;
    if(sec)sec.scrollIntoView({behavior:'smooth',block:'center'});
    var nm=document.getElementById('ycName');if(nm)nm.focus({preventScroll:true});
  }
  var px=document.getElementById('ycPlusXmas');if(px)px.addEventListener('click',openForm);
  var pt=document.getElementById('ycPlusTg');if(pt)pt.addEventListener('click',openForm);
  window.dnYcRender=render;
  render();
})();

/* White Christmas — ONE combined widget (Derek, Dec 8, 2026):
   Percent + "White Christmas odds" + visitor's selected city.
   Location (Dec 22, 2026 fix): ALWAYS the visitor's weather
   location via __dnLoc (typed city/ZIP, GPS, or IP-approx; manual
   wins, Cicero only as fallback) — never hardcoded Cicero, even
   though this widget lives outside the Weather tab. Location
   changes reload the page; a storage listener also re-runs it.
   Realistic model (Dec 19, 2026): 1+ inch ON THE GROUND Christmas
   morning, hourly snowpack Dec 19 to Christmas noon (Dec 21):
   warm-front rain melts the old pack, post-frontal Eve-night /
   Christmas-morning snow (incl. lake effect) counts nearly full. */
(function(){
  var P=document.getElementById('xWhiteCombined');
  if(!P)return;
  var note=P.parentNode?P.parentNode.querySelector('.xp-wc-note'):null;
  var now=new Date();
  if(now>new Date(2026,11,25,23,59,59)){
    P.textContent='Merry Christmas! \uD83C\uDF84';P.classList.add('xp-wc-msg');
    return;
  }
  var seq=0;
  function loc(){
    try{var l=window.__dnLoc&&window.__dnLoc.get();
      if(l&&isFinite(l.lat)&&isFinite(l.lon))return l;}catch(e){}
    return{lat:43.1713,lon:-76.1250,label:'Cicero, NY'};
  }
  function show(v,l){
    var t=(v==null?'\u2014':Math.round(v)+'%');
    P.textContent=t;
    if(note)note.textContent='White Christmas odds'+(l&&l.label?' \u00B7 '+l.label:'');
    /* Pinned article is about the Syracuse area: only tie its live
       odds to this widget when the visitor is actually near Cicero,
       so an Orlando visitor never sees Orlando odds on that story. */
    if(l&&Math.abs(l.lat-43.1713)<0.75&&Math.abs(l.lon+76.1250)<0.95){
      document.querySelectorAll('.dn-article-odds').forEach(function(a){a.textContent=t;});
    }
  }
  function load(){
    var my=++seq,l=loc();
    show(null,l);
    fetch('https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(l.lat)+'&longitude='+encodeURIComponent(l.lon)+'&hourly=temperature_2m,snowfall,rain,precipitation_probability,weather_code,wind_gusts_10m&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=16')
    .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
    .then(function(d){
      if(my!==seq)return;
      var hh=d&&d.hourly;
      if(!hh||!hh.time){show(null,l);return;}
      var pack=0,seen=false;
      for(var i=0;i<hh.time.length;i++){
        var iso=hh.time[i];
        if(iso<'2026-12-19'||iso>'2026-12-25T12:00')continue;
        seen=true;
        var temp=hh.temperature_2m?hh.temperature_2m[i]:null;
        var rain=hh.rain?(hh.rain[i]||0):0;
        var melt=temp==null?0.01:temp>=55?0.06:temp>=45?0.04:temp>=40?0.025:temp>=35?0.012:temp>=33?0.006:0;
        pack*=Math.max(0,1-melt-Math.min(0.08,rain*2));
        var prob=hh.precipitation_probability&&hh.precipitation_probability[i]!=null?hh.precipitation_probability[i]/100:0.7;
        var stick=temp==null?0.8:temp<=32?0.95:temp<=34?0.85:temp<=36?0.65:0.45;
        var add=(hh.snowfall?(hh.snowfall[i]||0):0)*stick*(0.7+0.3*prob);
        var code=hh.weather_code?hh.weather_code[i]:null;
        var gust=hh.wind_gusts_10m?(hh.wind_gusts_10m[i]||0):0;
        if((code===85||code===86)&&temp!=null&&temp<=34&&gust>=40)add*=1.2;
        pack+=add;
      }
      if(!seen){show(null,l);return;}
      /* Ground inches -> odds. Zero pack (e.g. Orlando) is ~1%,
         not a Cicero-flavored floor. */
      var pts=[[0,1],[0.25,10],[0.5,22],[0.75,34],[1,48],[1.5,66],[2,78],[3,88]];
      var pct=88;
      for(var k=1;k<pts.length;k++){
        if(pack<=pts[k][0]){var a=pts[k-1],b=pts[k];pct=a[1]+(b[1]-a[1])*(pack-a[0])/(b[0]-a[0]);break;}
      }
      show(Math.max(1,Math.min(90,pct)),l);
    }).catch(function(){if(my===seq)show(null,l);});
  }
  window.dnWhiteChristmasRefresh=load;
  window.addEventListener('storage',function(e){if(e.key==='dn-location-v1')load();});
  load();
})();


/* Polar Post (Derek, Dec 8, 2026): a new Santa story every day through
   Christmas Day — what Santa is doing at the North Pole today. Visitors
   can page back through earlier December days; future days stay
   sealed until their date arrives. */
(function(){
  var storyEl=document.getElementById('ppStory'),dateEl=document.getElementById('ppDate'),labelEl=document.getElementById('ppDayLabel'),prev=document.getElementById('ppPrev'),next=document.getElementById('ppNext');
  if(!storyEl)return;
  var STORIES=["December 1 \u2014 The workshop doors swing open! Santa hangs the big countdown wreath, the elves clock in with cocoa, and the first toy of the season rolls off the line: a little red sled, polished twice.", "December 2 \u2014 Reindeer training begins on the frozen lake. Dasher wins the first sprint, and Blitzen discovers he can drift around corners. Santa pretends not to be impressed. He is very impressed.", "December 3 \u2014 Letter day! Sacks of mail arrive from every corner of the world. Santa reads each one himself, and the Nice List gets its first gold stars of the season.", "December 4 \u2014 The toy painters unveil this year's colors. Mrs. Claus insists on extra glitter. Santa agrees, as he does every year, and the workshop sparkles like fresh snow.", "December 5 \u2014 Santa checks the sleigh runners and oils every hinge. The head elf reports the bells are tuned to a perfect jingle. Practice flight at dusk goes flawlessly.", "December 6 \u2014 St. Nicholas Day! Santa leaves a few early treats in shoes by the workshop door for the elves, an old tradition he refuses to skip. Hot cider for everyone.", "December 7 \u2014 The wrapping department opens. Ribbons, bows, and exactly one elf tangled in tinsel before lunch. Santa untangles him personally and declares it a record-fast rescue.", "December 8 \u2014 Santa reviews the Nice List by lamplight, checking it twice. A few names move up after a strong week of kindness. The list is looking wonderful this year.", "December 9 \u2014 Cookie testing day at the North Pole bakery. Santa samples the gingerbread batch and awards it five stars. The reindeer get carrot cake, their favorite.", "December 10 \u2014 The elves finish the first mountain of toys. Santa climbs to the top for the annual photo. Somewhere in the middle, someone is still wrapping.", "December 11 \u2014 Route planning begins. Santa spreads the great world map across the table and traces Christmas Eve's path in red pencil, humming carols the whole time.", "December 12 \u2014 The reindeer get their winter checkups. All healthy, all strong. Rudolph's nose is polished until it shines like a lantern.", "December 13 \u2014 Santa practices his chimney landings on the workshop roof. Three perfect touchdowns in a row. The elves hold up scorecards: 10, 10, 10.", "December 14 \u2014 Toy trains, dolls, and board games roll through quality control. Every toy gets a bounce test, a hug test, and Santa's personal nod of approval.", "December 15 \u2014 The North Pole choir rehearses carols in the great hall. Santa sings bass, slightly off-key, completely unbothered. The elves love it anyway.", "December 16 \u2014 Santa writes back to a few very special letters \u2014 the ones asking for gifts for other people. Those always get read first.", "December 17 \u2014 The sleigh gets its final coat of red paint. It gleams. Santa circles it twice, nods once, and says the words everyone waits for: 'She's ready.'", "December 18 \u2014 Weather watch begins. Santa studies the Christmas Eve forecast with the polar meteorologists. Snow over the rooftops would be just perfect.", "December 19 \u2014 The elves load the first practice sack. It weighs exactly one giggle more than last year. Santa lifts it with one hand to show off. A little.", "December 20 \u2014 Santa takes a quiet walk under the northern lights to think about every child on the list. The aurora puts on its best show of the season.", "December 21 \u2014 The longest night of the year \u2014 perfect for a final rehearsal flight. The sleigh traces a glowing loop over the pole while the elves cheer from the snow.", "December 22 \u2014 Last letters arrive by reindeer post. Santa reads the final stack by the fire, cocoa in hand, and adds the last names to the route.", "December 23 \u2014 The great loading begins! Toys are packed by neighborhood and time zone, every sack labeled, every ribbon checked. The workshop hums until midnight.", "December 24 \u2014 Christmas Eve. Santa suits up, hugs Mrs. Claus, and steps into the sleigh as the reindeer stamp the snow. 'Now, Dasher! Now, Dancer!' \u2014 and away they fly.", "December 25 \u2014 Merry Christmas! The sleigh glides home under a pink dawn sky, every gift delivered. Santa hangs up his hat, kicks off his boots, and smiles the biggest smile of the year. That\u2019s the final Polar Post of the season \u2014 thank you for following along, and see you next December!"];
  var now=new Date(),isDec=now.getMonth()===11,today=isDec?now.getDate():0;
  var lastDay=25,cur=isDec?Math.min(today,lastDay):1;
  function fmtDate(d){return new Date(now.getFullYear(),11,d).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});}
  function polarLoading(){
    try{var parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date()),mo=0,da=0,hr=0;
      parts.forEach(function(x){if(x.type==='month')mo=+x.value;if(x.type==='day')da=+x.value;if(x.type==='hour')hr=+x.value;});
      return mo===12&&da===25&&hr<6;}catch(e){return false;}
  }
  function render(){
    if(polarLoading()){
      storyEl.textContent='Loading.. Come back after Santa arrives at the North Pole';
      if(dateEl)dateEl.textContent='Christmas Day';
      if(labelEl)labelEl.textContent='December 25 of 25';
      if(prev)prev.disabled=true;
      if(next)next.disabled=true;
      return;
    }
    if(!isDec){
      storyEl.textContent='The Polar Post opens December 1 — Santa\u2019s daily December updates will appear right here.';
      if(dateEl)dateEl.textContent='';
      if(labelEl)labelEl.textContent='Opens Dec 1';
      if(prev)prev.disabled=true;
      if(next)next.disabled=true;
      return;
    }
    storyEl.textContent=STORIES[cur-1];
    if(dateEl)dateEl.textContent=fmtDate(cur);
    if(labelEl)labelEl.textContent='December '+cur+' of 25';
    if(prev)prev.disabled=cur<=1;
    if(next)next.disabled=cur>=Math.min(today,lastDay);
  }
  if(prev)prev.addEventListener('click',function(){if(cur>1){cur--;render();}});
  if(next)next.addEventListener('click',function(){if(cur<Math.min(today,lastDay)){cur++;render();}});
  render();setInterval(render,30000);
})();

/* Advent calendar (Nov 27, 2026): 25 tiles, one per day of December.
   Tiles up to today open on tap to reveal a short festive line;
   future days are dimmed and locked. Before Dec 1 every tile is
   locked. Opened tiles are remembered per visitor in localStorage. */
(function(){
  var g=document.getElementById('adventGrid');if(!g)return;
  var LINES=["Jingle bells!","Cocoa time","Deck the halls","Snowflakes!","Candy canes","Trim the tree","Cookies!","Stockings hung","Sleigh bells","Merry and bright","Frosty!","Chestnuts","Silent night","All is calm","Presents!","Reindeer games","North Pole!","Fa la la!","Mistletoe","Twinkle lights","Santa's coming!","Almost there!","Eve eve!","Tonight!","Merry Christmas!"];
  var opened={};
  try{opened=JSON.parse(localStorage.getItem('dn-advent-opened')||'{}')||{};}catch(e){opened={};}
  var now=new Date(),dec=now.getMonth()===11,today=dec?now.getDate():0;
  for(var d=1;d<=25;d++){
    var b=document.createElement('button');b.type='button';b.className='adv-tile';
    if(d<=today){
      b.classList.add('openable');
      if(opened[d]){b.classList.add('opened');b.innerHTML='<span class="adv-day">'+d+'</span><span class="adv-line">'+LINES[d-1]+'</span>';}
      else{b.textContent=d;}
    }else{b.classList.add('locked');b.disabled=true;b.textContent=d;}
    (function(day,btn){
      btn.addEventListener('click',function(){
        if(btn.classList.contains('opened'))return;
        btn.classList.add('opened');
        btn.innerHTML='<span class="adv-day">'+day+'</span><span class="adv-line">'+LINES[day-1]+'</span>';
        opened[day]=1;try{localStorage.setItem('dn-advent-opened',JSON.stringify(opened));}catch(e){}
      });
    })(d,b);
    g.appendChild(b);
  }
})();

;


/* Home News widget (Derek, Dec 8, 2026): breaking + local + top
   headlines filtered onto Home. Same sources and freshness rules as
   the News tab: breaking.json for breaking, CNY Central/LocalSYR for
   local, Google News top stories for the rest. Auto-refreshes. */
(function(){
  var listEl=document.getElementById('homeNewsList'),brEl=document.getElementById('homeNewsBreaking'),updEl=document.getElementById('homeNewsUpdated');
  if(!listEl)return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  window.__dnDecodeEnt=function(t){if(!t)return t;var ta=document.createElement('textarea');ta.innerHTML=t;return ta.value;};
  function decodeEnt(t){return window.__dnDecodeEnt(t);}
  function ago(iso){var d=new Date(iso);if(isNaN(d))return'';var m=Math.max(1,Math.round((Date.now()-d.getTime())/60000));if(m<60)return m+'m ago';var h=Math.round(m/60);if(h<24)return h+'h ago';return Math.round(h/24)+'d ago';}
  function fresh(iso,maxAge){var t=new Date(iso).getTime();if(!t||isNaN(t))return false;var a=Date.now()-t;return a>=-3600000&&a<=(maxAge||7*24*3600*1000);}
  function splitTitle(t){var i=String(t||'').lastIndexOf(' - ');if(i>12)return{title:t.slice(0,i),source:t.slice(i+3)};return{title:String(t||''),source:'Google News'};}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  /* One-at-a-time feed queue: the CORS proxy throttles bursts of
     parallel requests, which was starving the Local feed. */
  window.__dnQueueFetch=window.__dnQueueFetch||(function(){
    var chains=[Promise.resolve(),Promise.resolve()],turn=0;
    function timed(url){
      var ac=('AbortController' in window)?new AbortController():null;
      var to=ac?setTimeout(function(){ac.abort();},6000):null;
      return fetch(url,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);return r;},function(e){if(to)clearTimeout(to);throw e;});
    }
    return function(url){
      var i=turn++%2;
      var p=chains[i].then(function(){return timed(url);});
      chains[i]=p.then(function(){return new Promise(function(r){setTimeout(r,60);});},function(){return new Promise(function(r){setTimeout(r,60);});});
      return p;
    };
  })();
  function rss(feed){
    var C=window.__dnRssCache||(window.__dnRssCache={});
    var hit=C[feed];
    if(hit&&Date.now()-hit.at<3*60*1000)return Promise.resolve(hit.items);
    return window.__dnQueueFetch('https://api.allorigins.win/raw?url='+encodeURIComponent(feed)).then(function(r){
      if(!r.ok)throw new Error(r.status);
      return r.text();
    }).then(function(xml){
      var doc=new DOMParser().parseFromString(xml,'text/xml');
      var nodes=doc.querySelectorAll('item');
      if(!nodes.length)throw new Error('empty');
      var out=[];
      nodes.forEach(function(n){
        function tx(sel){var e=n.querySelector(sel);return e?window.__dnDecodeEnt(e.textContent):'';}
        out.push({title:tx('title'),link:tx('link'),pubDate:tx('pubDate')});
      });
      C[feed]={at:Date.now(),items:out};
      return out;
    }).catch(function(){
      return window.__dnQueueFetch('https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(feed)).then(function(r){
        if(!r.ok)throw new Error(r.status);
        return r.text();
      }).then(function(xml){
        var doc=new DOMParser().parseFromString(xml,'text/xml');
        var nodes=doc.querySelectorAll('item');
        if(!nodes.length)throw new Error('empty');
        var out=[];
        nodes.forEach(function(n){
          function tx(sel){var e=n.querySelector(sel);return e?window.__dnDecodeEnt(e.textContent):'';}
          out.push({title:tx('title'),link:tx('link'),pubDate:tx('pubDate')});
        });
        C[feed]={at:Date.now(),items:out};
        return out;
      });
    }).catch(function(){
      return fetchJSON('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(feed)+'&t='+Date.now()).then(function(d){if(!d||d.status!=='ok')throw new Error('rss');return d.items||[];});
    });
  }
  function pick(items,keep,cap,srcLabel,maxAge){
    var all=(items||[]).slice().sort(function(a,b){return (new Date(b.pubDate).getTime()||0)-(new Date(a.pubDate).getTime()||0);});
    var seen={},out=[];
    all.forEach(function(it){
      if(out.length>=cap)return;
      var sp=splitTitle(it.title);
      if(!sp.title||seen[sp.title]||!it.link)return;
      if(!fresh(it.pubDate,maxAge))return;
      if(keep&&!keep(sp,it))return;
      seen[sp.title]=1;
      out.push({title:window.__dnDecodeEnt(sp.title),source:srcLabel||sp.source,when:ago(it.pubDate),ts:new Date(it.pubDate).getTime()||0,link:it.link});
    });
    return out;
  }
  var LOCAL_OK=/localsyr|local syr|wsyr|news\s?channel 9|cny\s?central|wstm|wtvh/i;
  function localKeep(sp,it){var src=String(sp.source||''),link=String((it&&it.link)||'');if(/localsyr\.com|cnycentral\.com/i.test(link))return true;return LOCAL_OK.test(src);}
  function row(a){return '<a class="hn-row" href="'+esc(a.link)+'" target="_blank" rel="noopener"><span class="hn-t">'+esc(a.title)+'</span><span class="hn-m">'+esc(a.source)+(a.when?' \u00b7 '+esc(a.when):'')+'</span></a>';}
  function loadBreaking(){
    return fetchJSON('breaking.json?t='+Date.now()).then(function(d){
      if(!brEl)return;
      if(d&&d.active&&d.item&&d.item.title){
        brEl.hidden=false;
        brEl.innerHTML='<div class="hn-breaking"><span class="hn-t">🚨 '+esc(d.item.title)+'</span><span class="hn-m">'+esc(d.item.source||'Breaking news')+'</span></div>';
      }else{brEl.hidden=true;brEl.innerHTML='';}
    }).catch(function(){if(brEl){brEl.hidden=true;brEl.innerHTML='';}});
  }
  function load(){
    loadBreaking();
    function localFeed(){
      /* Local follows the Weather location (Dec 14, 2026), same
         rule as the News Local chip. */
      var p=null;try{p=(window.__dnLoc&&window.__dnLoc.place)?window.__dnLoc.place():null;}catch(e){}
      var qs,keep=localKeep;
      if(p&&!p.cny){
        qs=['"'+p.city+'" '+p.state+' news when:3d',p.city+' '+p.state+' local news when:3d'];
        keep=function(sp,it){var src=String(sp.source||''),link=String((it&&it.link)||'');return !/facebook|instagram|tiktok|youtube|twitter|x\.com/i.test(src+' '+link);};
      }else{
        qs=['Syracuse news site:localsyr.com when:3d','Syracuse news site:cnycentral.com when:3d','Central New York news when:3d'];
      }
      return Promise.all(qs.map(function(q){return rss('https://news.google.com/rss/search?q='+encodeURIComponent(q)+'&hl=en-US&gl=US&ceid=US:en').catch(function(){return[];});})).then(function(lists){
        var all=[];lists.forEach(function(items){(items||[]).forEach(function(it){all.push(it);});});
        var f=pick(all,keep,4,null,72*3600*1000);
        return f.length?f:pick(all,keep,4,null,7*24*3600*1000);
      });
    }
    var localP=null;
    /* Direct publisher feeds for Home (Dec 15, 2026 fix): local helper —
       the News tab's directCollect is in another IIFE scope, and calling
       it here threw a ReferenceError that killed News + countdown init. */
    function directHome(feeds,cap,maxAge){
      return Promise.all(feeds.map(function(f){
        var ac=('AbortController' in window)?new AbortController():null;
        var to=ac?setTimeout(function(){ac.abort();},10000):null;
        return fetch(f[0],{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){
          if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.text();
        }).then(function(xml){
          var doc=new DOMParser().parseFromString(xml,'text/xml');
          var out=[];
          doc.querySelectorAll('item').forEach(function(n){
            function tx(sel){var e=n.querySelector(sel);return e?window.__dnDecodeEnt(e.textContent):'';}
            out.push({title:tx('title')+' - '+f[1],link:tx('link'),pubDate:tx('pubDate')});
          });
          return out;
        }).catch(function(){if(to)clearTimeout(to);return [];});
      })).then(function(lists){
        var all=[];lists.forEach(function(x){(x||[]).forEach(function(it){all.push(it);});});
        return pick(all,null,cap,null,maxAge);
      }).catch(function(){return [];});
    }
    var TOP_OK_H=/associated press|ap news|reuters|cnn|cbs news|nbc news|abc news|fox news|new york times|washington post|politico|bloomberg|wall street journal|npr|bbc|the hill|axios|usa today|cnbc|the guardian|time magazine|newsweek|huffpost|vox|the atlantic|forbes|business insider|weather channel|accuweather|syracuse\.com|localsyr|cny central|(abc|cbs|nbc|fox)\s?\d|kark|wsyr|wstm|wtvh/i;
    function dnBudgetH(promise,ms,fallback){return Promise.race([Promise.resolve(promise).catch(function(){return fallback;}),new Promise(function(res){setTimeout(function(){res(fallback);},ms);})]);}
    function topFeed(){
      var topP=rss('https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en').catch(function(){return[];});
      var srchP=rss('https://news.google.com/rss/search?q='+encodeURIComponent('breaking news when:12h')+'&hl=en-US&gl=US&ceid=US:en').catch(function(){return[];});
      var directP=directHome([
      ['https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml','New York Times'],
      ['https://moxie.foxnews.com/google-publisher/latest.xml','Fox News']
    ],20,36*3600*1000).catch(function(){return [];});
    return Promise.all([dnBudgetH(topP,5000,[]),dnBudgetH(srchP,5000,[]),directP]).then(function(res){
        var main=pick(res[0],null,6,null,36*3600*1000);
        var fill=pick(res[1],function(sp){return TOP_OK_H.test(String(sp.source||''));},6,null,12*3600*1000).filter(function(a){
          return a.title.length>=30&&!/^(breaking news|live updates?)$/i.test(a.title.trim());
        });
        var seen={},out=[];
        function add(list){list.forEach(function(a){
          var k=a.title.toLowerCase();
          if(seen[k])return;
          seen[k]=1;out.push(a);
        });}
        add(main);add(fill);add(res[2]||[]);
        if(out.length<4)add(pick(res[0],null,6,null,72*3600*1000));
        out.sort(function(a,b){return b.ts-a.ts;});
        return out.slice(0,1);
      });
    }
    var topP=topFeed();
    localP=localFeed();
    var st={local:null,top:null},done=false,stampTs=null;
    /* Server-first (Dec 9, 2026): paint from news.json (rebuilt
       every 5 min by the GitHub Action, same-origin) so headlines
       show instantly even when the CORS proxies throttle this
       phone; the live fetch below replaces them when it lands. */
    (function(){
      var ac=('AbortController' in window)?new AbortController():null;
      var to=ac?setTimeout(function(){ac.abort();},4000):null;
      fetch('news.json?t='+Date.now(),{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
        if(!d||!d.sections)return;
        var upd=Date.parse(d.updated_at||'');
        if(isNaN(upd)||Date.now()-upd>72*60*60*1000)return;
        function mapSrv(list){
          return (list||[]).map(function(it){
            if(!it||!it.title||!it.link)return null;
            var ts=Date.parse(it.published||'');
            if(isNaN(ts))return null;
            return {title:it.title,link:it.link,ts:ts,source:it.source||''};
          }).filter(Boolean).sort(function(a,b){return b.ts-a.ts;});
        }
        var sl=mapSrv(d.sections.local),stp=mapSrv(d.sections.topnews);
        if(sl.length&&!st.local)st.local=sl.slice(0,4);
        if(stp.length&&!st.top)st.top=stp.slice(0,4);
        if(st.local||st.top){stampTs=upd;renderHome();}
      }).catch(function(){});
    })();
    function renderHome(){
      var html='';
      if(st.local&&st.local.length)html+='<div class="hn-sec">Local</div>'+st.local.map(row).join('');
      if(st.top&&st.top.length)html+='<div class="hn-sec">Top Stories</div>'+st.top.slice(0,(st.local&&st.local.length)?4:6).map(row).join('');
      if(html){done=true;listEl.innerHTML=html;if(updEl)updEl.textContent='Updated '+new Date(stampTs||Date.now()).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';}
    }
    localP.then(function(r){if(r&&r.length){st.local=r;stampTs=Date.now();renderHome();}}).catch(function(){});
    topP.then(function(r){if(r&&r.length){st.top=r;stampTs=Date.now();renderHome();}}).catch(function(){});
    setTimeout(function(){
      if(done)return;
      renderHome();
      if(!done){
        listEl.innerHTML='<p class="hn-status">Headlines couldn\u2019t load right now.</p><button class="hn-retry" id="hnRetry" type="button">Retry</button>';
        var rb=document.getElementById('hnRetry');
        if(rb)rb.addEventListener('click',function(){listEl.innerHTML='<p class="hn-status">Loading headlines\u2026</p>';load();});
      }
    },12000);
  }
  try{load();}catch(e){}
  setInterval(function(){try{load();}catch(e){}},5*60*1000);
})();

/* News tab — ONE Apple News-style feed (Derek, Nov 17): a single
   feed card with section chips (Top Stories / Weather / Local /
   Nationwide / Global / Sports) instead of separate widgets.
   Tapping a chip swaps the list below it. The active section
   auto-refreshes every 4 minutes; other sections fetch on
   selection and re-fetch if their cache is older than 4 minutes.
   Same sources, whitelists and freshness rules as the old grid:
   breaking stays on top, nationwide + global are NO bias (AP /
   Reuters / wires only, partisan quote pieces filtered out),
   local is LocalSYR / CNY Central only, sports is ESPN, and
   nothing older than 7 days (or undated / future-dated) ever
   shows. On failure a section shows an honest line instead of
   invented content. Plus the live Polymarket 2028 outlook. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var FILLER=[/how to watch/i,/where to watch/i,/live stream/i,/streaming guide/i,/what channel/i,/start time/i,/tv channel/i,/odds:/i,/best bets/i,/betting/i,/fantasy/i,/draftkings/i,/fanduel/i,/horoscope/i,/astrology/i,/zodiac/i,/\bquiz\b/i,/recipe/i,/\bdeals?\b/i,/% off/i,/gift guide/i,/shopping/i,/celebrity/i,/kardashian/i,/the bachelor/i,/spoilers/i,/power rankings/i,/ranked:/i,/every .* ranked/i,/look:/i];
  var BAD=[/murder/i,/shooting/i,/shot (dead|and)/i,/stabbing/i,/\bkilled\b/i,/\bkilling\b/i,/massacre/i,/hostage/i,/bombing/i,/terrorist/i,/suicide/i,/overdose/i,/\brape\b/i,/child abuse/i,/deadly (crash|fire)/i,/\bfatal\b/i,/death toll/i,/war crimes/i,/executed/i,/ Amber Alert/i];
  function okStory(title,desc){
    var t=String(title||'')+' '+String(desc||'');
    for(var i=0;i<FILLER.length;i++)if(FILLER[i].test(t))return false;
    for(var j=0;j<BAD.length;j++)if(BAD[j].test(t))return false;
    return true;
  }
  function ago(iso){
    var d=new Date(iso);if(isNaN(d))return'';
    var mins=Math.max(1,Math.round((Date.now()-d.getTime())/60000));
    if(mins<60)return mins+'m ago';
    var hrs=Math.round(mins/60);if(hrs<24)return hrs+'h ago';
    return Math.round(hrs/24)+'d ago';
  }
  /* Freshness guard: Google News RSS returns stories by relevance,
     not just recency, so a months-old piece (e.g. an August NYS Fair
     forecast) can surface as a featured story in November. Nothing
     older than 7 days — and nothing undated or future-dated — is
     ever shown in any News tab section. */
  var NEWS_MAX_AGE_MS=7*24*60*60*1000;
  function isFresh(iso,maxAge){
    var ts=new Date(iso).getTime();
    if(!ts||isNaN(ts))return false;
    var age=Date.now()-ts;
    return age>=-60*60*1000&&age<=(maxAge||NEWS_MAX_AGE_MS);
  }
  function firstOk(ps){
    return new Promise(function(res,rej){
      var left=ps.length,done=false;
      if(!left){rej(new Error('empty'));return;}
      ps.forEach(function(pr){Promise.resolve(pr).then(function(v){if(!done){done=true;res(v);}},function(){if(--left===0&&!done)rej(new Error('all failed'));});});
    });
  }
  /* Dec 15, 2026 definitive: direct feeds must never wait on
     dead Google proxies. Any proxy/Google promise gets a hard
     budget; on timeout it contributes nothing and direct/server
     items render. */
  function dnBudget(promise,ms,fallback){
    return Promise.race([Promise.resolve(promise).catch(function(){return fallback;}),
      new Promise(function(res){setTimeout(function(){res(fallback);},ms);})]);
  }
  function rssFeed(feed){
    /* Fetch the RSS XML itself through a CORS proxy and parse it —
       rss2json's search feeds are rate-limited by Google and its
       top-stories copy runs about a day stale (checked Dec 8, 2026).
       rss2json stays as the fallback. Results are cached 3 minutes
       (shared with the Home widget) so parallel sections don't
       hammer the proxy into throttling. */
    var C=window.__dnRssCache||(window.__dnRssCache={});
    var hit=C[feed];
    if(hit&&Date.now()-hit.at<3*60*1000)return Promise.resolve(hit.items);
    function viaXml(){
      var qf=window.__dnQueueFetch||function(u){return fetch(u);};
      function parseXml(xml){
        var doc=new DOMParser().parseFromString(xml,'text/xml');
        var nodes=doc.querySelectorAll('item');
        if(!nodes.length)throw new Error('empty');
        var out=[];
        nodes.forEach(function(n){
          function tx(sel){var e=n.querySelector(sel);return e?window.__dnDecodeEnt(e.textContent):'';}
          var desc=tx('description');
          var m=desc.match(/<img[^>]+src="([^"]+)"/i);
          out.push({title:tx('title'),link:tx('link'),pubDate:tx('pubDate'),description:desc,thumbnail:m?m[1]:''});
        });
        return out;
      }
      function grab(proxy){
        return qf(proxy).then(function(r){
          if(!r.ok)throw new Error(r.status);
          return r.text();
        }).then(parseXml);
      }
      /* Dec 15, 2026: race the proxies in parallel, first success
         wins. The old sequential allorigins -> codetabs -> retry
         chain burned 12s+ per feed in the 2-lane queue (allorigins
         hanging to its 6s abort), so a 4-feed section blew the
         25s fetch race and the live result was discarded — News
         froze at the server copy while Sports (direct ESPN, no
         proxy) stayed fresh. */ 
      /* Dec 15, 2026 (2nd fix): allorigins 500 / codetabs 521 /
         rss2json hours-stale verified live; r.jina.ai added as a
         racer (CORS-echoing reader proxy, markdown output parsed
         below). It rate/abuse-blocks domains at times, so it is
         one racer among several, never the only path. Direct
         publisher feeds (below) are the primary live source. */
      function grabJina(){
        return qf('https://r.jina.ai/'+feed).then(function(r){
          if(!r.ok)throw new Error(r.status);
          return r.text();
        }).then(function(md){
          var out=[],re=/### \[([^\]]+)\]\((https?:\/\/[^)\s]+)\)([\s\S]*?)(?=\n### |\s*$)/g,m;
          while((m=re.exec(md))!==null){
            var dm=m[3].match(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),? \d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}(?::\d{2})?[^\n]*/);
            out.push({title:m[1],link:m[2],pubDate:dm?dm[0]:'',description:m[3].slice(0,300),thumbnail:''});
          }
          if(!out.length)throw new Error('empty');
          return out;
        });
      }
      return firstOk([
        grabJina(),
        grab('https://api.allorigins.win/raw?url='+encodeURIComponent(feed)),
        grab('https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(feed))
      ]);
    }
    function viaJson(){
      return fetchJSON('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(feed)+'&t='+Date.now()).then(function(d){
        if(!d||d.status!=='ok')throw new Error('rss');
        return d.items||[];
      });
    }
    return viaXml().catch(viaJson).then(function(items){
      C[feed]={at:Date.now(),items:items};
      return items;
    });
  }
  function rssItems(query){
    return rssFeed('https://news.google.com/rss/search?q='+encodeURIComponent(query)+'&hl=en-US&gl=US&ceid=US:en');
  }
  /* News sources (Derek, Dec 4, 2026): regular articles come ONLY
     from ESPN and CNY Central. Top News is Google News' top
     stories. Breaking news (breaking.json, above) may come from
     any verified source and only appears when something is
     actually breaking. CNY Central publishes no public RSS feed
     (checked Dec 4: no feed link on cnycentral.com), so its
     articles are pulled through Google News search restricted to
     cnycentral.com and filtered to CNY Central/WSTM/WTVH items
     only — links still open the real CNY Central articles. */
  var CNY_OK=/cny\s?central|\bwstm\b|\bwtvh\b/i;
  function cnyKeep(sp,it){
    var src=String(sp.source||''),link=String((it&&it.link)||'');
    if(/cnycentral\.com/i.test(link))return true;
    return CNY_OK.test(src);
  }
  function collectItems(items,keep,cap,srcLabel,maxAge){
    var all=(items||[]).slice().sort(function(a,b){return (new Date(b.pubDate).getTime()||0)-(new Date(a.pubDate).getTime()||0);});
    var seen={},out=[];
    all.forEach(function(it){
      if(out.length>=cap)return;
      var sp=splitTitle(it.title);
      if(!sp.title||seen[sp.title])return;
      if(!isFresh(it.pubDate,maxAge))return;
      if(!okStory(sp.title,it.description))return;
      if(keep&&!keep(sp,it))return;
      if(!it.link)return;
      seen[sp.title]=1;
      out.push({title:window.__dnDecodeEnt(sp.title),source:srcLabel||sp.source,when:ago(it.pubDate),ts:new Date(it.pubDate).getTime()||0,link:it.link,thumb:thumbOf(it)});
    });
    return out;
  }
  var TOP_OK=/associated press|ap news|reuters|cnn|cbs news|nbc news|abc news|fox news|new york times|washington post|politico|bloomberg|wall street journal|npr|bbc|the hill|axios|usa today|cnbc|the guardian|time magazine|newsweek|huffpost|vox|the atlantic|forbes|business insider|weather channel|accuweather|syracuse\.com|localsyr|cny central|(abc|cbs|nbc|fox)\s?\d|kark|wsyr|wstm|wtvh/i;
  /* Direct publisher RSS (Dec 15, 2026): NYT + Fox feeds send
     Access-Control-Allow-Origin: * (verified live with Origin
     header), so the phone fetches them with NO proxy — same
     reason Sports (direct ESPN) never froze. Titles get the
     source appended so splitTitle/collectItems work unchanged. */
  function directFeed(url,label){
    var C=window.__dnRssCache||(window.__dnRssCache={});
    var hit=C[url];
    if(hit&&Date.now()-hit.at<2*60*1000)return Promise.resolve(hit.items);
    var ac=('AbortController' in window)?new AbortController():null;
    var to=ac?setTimeout(function(){ac.abort();},10000):null;
    return fetch(url,{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){
      if(to)clearTimeout(to);
      if(!r.ok)throw new Error(r.status);
      return r.text();
    }).then(function(xml){
      var doc=new DOMParser().parseFromString(xml,'text/xml');
      var nodes=doc.querySelectorAll('item');
      if(!nodes.length)throw new Error('empty');
      var out=[];
      nodes.forEach(function(n){
        function tx(sel){var e=n.querySelector(sel);return e?window.__dnDecodeEnt(e.textContent):'';}
        var thumb='';
        var mc=n.getElementsByTagName('media:content')[0]||n.getElementsByTagName('media:thumbnail')[0];
        if(mc)thumb=mc.getAttribute('url')||'';
        if(!thumb){var enc=n.querySelector('enclosure');if(enc)thumb=enc.getAttribute('url')||'';}
        var desc=tx('description');
        if(!thumb){var im=desc.match(/<img[^>]+src="([^"]+)"/i);if(im)thumb=im[1];}
        out.push({title:tx('title')+' - '+label,link:tx('link'),pubDate:tx('pubDate'),description:desc,thumbnail:thumb});
      });
      C[url]={at:Date.now(),items:out};
      return out;
    },function(e){if(to)clearTimeout(to);throw e;});
  }
  function directCollect(feeds,keep,cap,maxAge){
    return Promise.all(feeds.map(function(f){return directFeed(f[0],f[1]).catch(function(){return null;});})).then(function(lists){
      if(lists.every(function(x){return !x;}))throw new Error('direct');
      var all=[];lists.forEach(function(items){(items||[]).forEach(function(it){all.push(it);});});
      return collectItems(all,keep,cap,null,maxAge);
    });
  }
  function mergeNews(a,b,cap){
    var seen={},out=[];
    (a||[]).concat(b||[]).sort(function(x,y){return (y.ts||0)-(x.ts||0);}).forEach(function(it){
      var k=String(it.title||'').toLowerCase();
      if(seen[k])return;seen[k]=1;out.push(it);
    });
    return out.slice(0,cap||20);
  }
  function fetchTopNews(){
    /* Curated top-stories feed first (its timestamps run old, so a
       36h window), then fresh 12-hour search stories from major
       outlets only — raw search results drag in press releases. */
    var topP=Promise.all([
      rssFeed('https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en').catch(function(){return null;}),
      rssFeed('https://news.google.com/rss/headlines/section/topic/NATION?hl=en-US&gl=US&ceid=US:en').catch(function(){return null;})
    ]).then(function(lists){
      if(lists.every(function(x){return !x;}))return null;
      var all=[];lists.forEach(function(items){(items||[]).forEach(function(it){all.push(it);});});
      return all;
    });
    var srchP=Promise.all([
      rssItems('breaking news when:12h').catch(function(){return null;}),
      rssItems('United States when:12h').catch(function(){return null;})
    ]);
    var directP=directCollect([
      ['https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml','New York Times'],
      ['https://moxie.foxnews.com/google-publisher/latest.xml','Fox News']
    ],null,20,36*3600*1000).catch(function(){return [];});
    return Promise.all([dnBudget(topP,5000,null),dnBudget(srchP,5000,[null,null]),directP]).then(function(res){
      var top=res[0],srch=res[1];
      if(!top&&srch.every(function(x){return !x;})&&!(res[2]&&res[2].length))throw new Error('rss');
      var main=collectItems(top||[],null,20,null,36*3600*1000);
      var extra=[];
      srch.forEach(function(items){(items||[]).forEach(function(it){extra.push(it);});});
      var fill=collectItems(extra,function(sp){return TOP_OK.test(String(sp.source||''));},20,null,12*3600*1000).filter(function(a){
        return a.title.length>=30&&!/^(breaking news|live updates?)$/i.test(a.title.trim());
      });
      var seen={},out=[];
      function add(list){list.forEach(function(a){
        var k=a.title.toLowerCase();
        if(seen[k])return;
        seen[k]=1;out.push(a);
      });}
      add(main);add(fill);
      if(out.length<10){
        /* Widen the curated feed and the allowlisted fill only —
           never raw search results (press-release junk). */
        add(collectItems(top||[],null,20,null,72*3600*1000));
        add(collectItems(extra,function(sp){return TOP_OK.test(String(sp.source||''));},20,null,24*3600*1000).filter(function(a){
          return a.title.length>=30&&!/^(breaking news|live updates?)$/i.test(a.title.trim());
        }));
      }
      out.sort(function(a,b){return b.ts-a.ts;});
      return mergeNews(out,res[2],20);
    });
  }
  function fetchCny(){
    var queries=['site:cnycentral.com','Syracuse site:cnycentral.com'];
    return Promise.all(queries.map(function(q){return rssItems(q).catch(function(){return null;});})).then(function(lists){
      if(lists.every(function(x){return !x;}))throw new Error('rss');
      var all=[];
      lists.forEach(function(items){(items||[]).forEach(function(it){all.push(it);});});
      return collectItems(all,cnyKeep,12,'CNY Central');
    });
  }
  /* Apple News-style sections (Derek, Dec 8, 2026): Top Stories,
     Local, Politics (wires only, no he-said pieces), Entertainment.
     Sports news lives on the Sports tab now. */
  /* Local follows the Weather location (Dec 14, 2026): saved place
     outside CNY -> live Google News headlines for that city/state;
     default or CNY place -> LocalSYR/CNY Central path unchanged.
     Location changes reload the page, so Local re-fetches then. */
  function placeKeep(sp,it){
    var src=String(sp.source||''),link=String((it&&it.link)||'');
    if(/facebook|instagram|tiktok|youtube|twitter|x\.com/i.test(src+' '+link))return false;
    if(/[\u0400-\u04FF]/.test(String(sp.title||'')+' '+src))return false;
    return true;
  }
  function localPlace(){
    try{return (window.__dnLoc&&window.__dnLoc.place)?window.__dnLoc.place():null;}catch(e){return null;}
  }
  /* AAA metro average gas card (Derek, Dec 14, 2026): top of Local.
     GasBuddy blocks cross-origin fetches, so this is AAA's daily
     metro/state average for Regular. AAA sends no CORS headers, so
     the page is read through the r.jina.ai reader proxy (verified
     Dec 14: 200 + CORS + Syracuse table). Follows the Weather/Local
     place: CNY/default -> Syracuse metro; elsewhere the AAA metro
     matching the saved city, else that state's average. Cached per
     calendar day on-device; any failure hides the card — never a
     guessed or stale price. */
  var GAS_STATES={alabama:'AL',alaska:'AK',arizona:'AZ',arkansas:'AR',california:'CA',colorado:'CO',connecticut:'CT',delaware:'DE',florida:'FL',georgia:'GA',hawaii:'HI',idaho:'ID',illinois:'IL',indiana:'IN',iowa:'IA',kansas:'KS',kentucky:'KY',louisiana:'LA',maine:'ME',maryland:'MD',massachusetts:'MA',michigan:'MI',minnesota:'MN',mississippi:'MS',missouri:'MO',montana:'MT',nebraska:'NE',nevada:'NV','new hampshire':'NH','new jersey':'NJ','new mexico':'NM','new york':'NY','north carolina':'NC','north dakota':'ND',ohio:'OH',oklahoma:'OK',oregon:'OR',pennsylvania:'PA','rhode island':'RI','south carolina':'SC','south dakota':'SD',tennessee:'TN',texas:'TX',utah:'UT',vermont:'VT',virginia:'VA',washington:'WA','west virginia':'WV',wisconsin:'WI',wyoming:'WY','district of columbia':'DC'};
  var gasState={key:'',done:false};
  function gasTarget(){
    var p=localPlace();
    if(!p||p.cny)return{st:'NY',city:'Syracuse'};
    var s=String(p.state||'').trim();
    var st=/^[A-Za-z]{2}$/.test(s)?s.toUpperCase():(GAS_STATES[s.toLowerCase()]||'');
    if(!st)return null;
    return{st:st,city:String(p.city||'').trim()};
  }
  function gasParse(txt,city){
    var metros=[],m,re=/^###\s+(.+)$/gm;
    while((m=re.exec(txt))!==null){
      var rest=txt.slice(m.index,m.index+600);
      var pm=rest.match(/Current Avg\.\s*\|\s*\$([0-9]+\.[0-9]+)/);
      if(pm)metros.push({name:m[1].trim(),price:parseFloat(pm[1])});
    }
    var c=String(city||'').toLowerCase();
    for(var i=0;i<metros.length;i++){
      var parts=metros[i].name.toLowerCase().split(/[-/]/);
      for(var j=0;j<parts.length;j++){if(parts[j].trim()===c)return metros[i];}
    }
    var sm=txt.match(/average gas prices[\s\S]{0,400}?Current Avg\.\s*\|\s*\$([0-9]+\.[0-9]+)/i);
    if(sm)return{name:'',price:parseFloat(sm[1])};
    return null;
  }
  function gasShow(t,d){
    var el=document.getElementById('newsGasCard');if(!el)return;
    if(!d||!isFinite(d.price)||d.price<=0){el.href='https://gasprices.aaa.com/?state='+t.st;el.innerHTML='\u26FD Gas prices<span class="ngas-src">AAA</span>';el.hidden=false;return;}
    var place=d.name||t.st;
    el.href='https://gasprices.aaa.com/?state='+t.st;
    el.innerHTML='\u26FD '+esc(place)+' avg $'+d.price.toFixed(2)+'/gal<span class="ngas-src">AAA</span>';
    el.hidden=false;
  }
  function updateGasCard(){
    var el=document.getElementById('newsGasCard');if(!el)return;
    if(active!=='local'){el.hidden=true;return;}
    var t=gasTarget();
    if(!t){el.hidden=true;return;}
    var key=t.st+'|'+t.city.toLowerCase();
    var today=new Date().toDateString();
    if(gasState.key===key&&gasState.done)return;
    gasState={key:key,done:true};
    /* Never hidden-empty (Dec 15): paint server-baked AAA price
       from news.json (or last verified Syracuse fallback) first;
       live fetch below only updates it. */
    var srv=(window.__dnGas&&t.st==='NY')?{price:window.__dnGas.price,name:window.__dnGas.place||'Syracuse'}:null;
    if(srv&&isFinite(srv.price))gasShow(t,srv);
    else if(t.st==='NY'&&t.city==='Syracuse')gasShow(t,{price:3.72,name:'Syracuse'});
    else gasShow(t,null);
    try{
      var c=JSON.parse(localStorage.getItem('dn-gas-v1')||'null');
      if(c&&c.k===key&&c.day===today){gasShow(t,c);return;}
      if(c&&c.k===key&&c.price)gasShow(t,c);
    }catch(e){}
    var ac=('AbortController' in window)?new AbortController():null;
    var to=ac?setTimeout(function(){ac.abort();},15000):null;
    fetch('https://r.jina.ai/https://gasprices.aaa.com/?state='+t.st,ac?{signal:ac.signal}:undefined)
      .then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.text();})
      .then(function(txt){
        var d=gasParse(txt,t.city);
        if(!d)throw new Error('no price');
        try{localStorage.setItem('dn-gas-v1',JSON.stringify({k:key,day:today,price:d.price,name:d.name}));}catch(e){}
        if(active==='local')gasShow(t,d);
      })
      .catch(function(){gasState.done=false;if(active==='local'&&el.hidden)gasShow(t,null);});
  }
  function fetchLocal(){
    var p=localPlace();
    if(p&&!p.cny){
      var q=['"'+p.city+'" '+p.state+' news when:3d',p.city+' '+p.state+' local news when:3d'];
      return rssCollect(q,placeKeep,12,72*3600*1000).then(function(items){
        return items.length?items:rssCollect(q,placeKeep,12,7*24*3600*1000);
      }).catch(function(){
        return rssCollect(q,placeKeep,12,7*24*3600*1000);
      });
    }
    var googleP=rssCollect(LOCAL_Q,localKeep,12,72*3600*1000).catch(function(){
      return rssCollect(LOCAL_Q,localKeep,12,7*24*3600*1000);
    }).catch(function(){return [];});
    /* Direct NY-region feed filtered to CNY places, so Local can
       advance live even when proxies are down (Dec 15, 2026). */
    var directP=directCollect([
      ['https://rss.nytimes.com/services/xml/rss/nyt/NYRegion.xml','New York Times']
    ],function(sp,it){
      return /syracuse|cicero|onondaga|central new york|cny|oswego|auburn|utica|ithaca|binghamton|rochester/i.test(String(sp.title||'')+' '+String((it&&it.description)||''));
    },12,72*3600*1000).catch(function(){return [];});
    return Promise.all([dnBudget(googleP,5000,[]),directP]).then(function(r){
      var out=mergeNews(r[0],r[1],12);
      if(!out.length)throw new Error('rss');
      return out;
    });
  }
  function fetchPolitics(){
    /* Wires-only Google path kept; direct NYT+Fox pair (balanced,
       he-said filter still applied) guarantees live updates when
       every proxy is down — Dec 15, 2026. */
    var directP=directCollect([
      ['https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml','New York Times'],
      ['https://moxie.foxnews.com/google-publisher/politics.xml','Fox News']
    ],function(sp,it){
      var t=String(sp.title||'')+' '+String((it&&it.description)||'');
      for(var i=0;i<HE_SAID.length;i++)if(HE_SAID[i].test(t))return false;
      return true;
    },12,36*3600*1000).catch(function(){return [];});
    var googleP=rssFeed('https://news.google.com/rss/headlines/section/topic/POLITICS?hl=en-US&gl=US&ceid=US:en').then(function(items){return collectItems(items,polKeep,12,null,36*3600*1000);}).catch(function(){return [];});
    return Promise.all([directP,dnBudget(googleP,5000,[])]).then(function(r){
      var out=mergeNews(r[0],r[1],12);
      if(!out.length)throw new Error('rss');
      return out;
    });
  }
  function fetchEntertainment(){
    var directP=directCollect([
      ['https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml','New York Times'],
      ['https://moxie.foxnews.com/google-publisher/entertainment.xml','Fox News']
    ],null,12,72*3600*1000).catch(function(){return [];});
    var googleP=rssFeed('https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-US&gl=US&ceid=US:en').then(function(items){return collectItems(items,null,12,null,72*3600*1000);}).catch(function(){return [];});
    return Promise.all([directP,dnBudget(googleP,5000,[])]).then(function(r){
      var out=mergeNews(r[0],r[1],12);
      if(!out.length)throw new Error('rss');
      return out;
    });
  }
  /* Weather category (Derek, Dec 9, 2026): storm coverage as its own
     News section — national severe-weather stories plus CNY weather
     from local outlets. Server copy comes from news.json (weather
     section); this live path is the background refresh/fallback. */
  var WEATHER_RE=/\b(storm|blizzard|snow|ice|freezing rain|flood|tornado|hurricane|thunderstorm|lightning|hail|wind|gust|heat wave|cold snap|winter weather|nor'easter|lake effect|whiteout|downpour|rainfall|drought|wildfire smoke|air quality)\b/i;
  var WEATHER_Q=['severe weather storm warning United States when:2d','winter storm blizzard snow forecast United States when:2d','Syracuse Central New York weather snow storm when:3d','site:localsyr.com weather when:3d'];
  function weatherKeep(sp,it){
    var src=String(sp.source||''),link=String((it&&it.link)||'');
    if(/facebook|instagram|tiktok|youtube|twitter|x\.com/i.test(src+' '+link))return false;
    if(/[\u0400-\u04FF]/.test(String(sp.title||'')+' '+src))return false;
    if(/\b(romania|ukraine|poltava|kyiv|kiev|moscow|russia|london|britain|europe|canada|toronto|ontario|mexico|india|australia|germany|france|spain|italy|poland|turkey|japan|china|philippines|pakistan|bangladesh|nigeria|kenya|south africa)\b/i.test(String(sp.title||'')))return false;
    return WEATHER_RE.test(String(sp.title||''));
  }
  function fetchWeatherNews(){
    var directP=directCollect([
      ['https://rss.nytimes.com/services/xml/rss/nyt/Climate.xml','New York Times'],
      ['https://moxie.foxnews.com/google-publisher/latest.xml','Fox News']
    ],weatherKeep,12,72*3600*1000).catch(function(){return [];});
    var googleP=rssCollect(WEATHER_Q,weatherKeep,12,72*3600*1000).catch(function(){
      return rssCollect(WEATHER_Q,weatherKeep,12,7*24*3600*1000);
    }).catch(function(){return [];});
    return Promise.all([directP,dnBudget(googleP,5000,[])]).then(function(r){
      var out=mergeNews(r[1],r[0],12);
      if(!out.length)throw new Error('rss');
      return out;
    });
  }
  function splitTitle(t){
    var i=String(t||'').lastIndexOf(' - ');
    if(i>12)return{title:t.slice(0,i),source:t.slice(i+3)};
    return{title:String(t||''),source:'Google News'};
  }
  function thumbOf(it){
    if(!it)return'';
    if(it.thumbnail)return String(it.thumbnail);
    if(it.enclosure&&it.enclosure.link)return String(it.enclosure.link);
    return'';
  }
  /* Politics — NO bias. Whitelist: straight-news wires only (AP,
     Reuters, UPI). CNN, Fox and every other outlet are excluded from
     THIS section by the whitelist (breaking news elsewhere is
     unaffected). Partisan quote pieces are filtered out: any headline
     built around a politician saying / blasting / slamming / vowing
     something is dropped, Ground News-style — straight facts only. */
  var POL_OK=/reuters|associated press|ap news|(^|\s)ap(\s|$)|united press|\bupi\b/i;
  var POL_BLOCK=/cnn|fox|msnbc|newsmax|breitbart|daily wire|huffpost|huffington/i;
  var HE_SAID=[
    /\b(trump|vance|harris|kamala|biden|walz|newsom|desantis|pelosi|schumer|mcconnell|jeffries|ocasio|aoc|musk)\b[^.!?]{0,70}\b(said|says|saying|claims?|claimed|blasts?|blasted|slams?|slammed|attacks?|attacked|rips?|ripped|mocks?|mocked|warns?|warned|vows?|vowed|touts?|touted|defends?|defended|calls out|hits back|fires back|claps back)\b/i,
    /\b(said|says|saying)\b[^.!?]{0,50}\b(trump|vance|harris|kamala|biden|walz)\b/i,
    /\b(opinion|commentary|editorial|analysis:)\b/i
  ];
  function polKeep(sp,it){
    var src=String(sp.source||'');
    if(POL_BLOCK.test(src))return false;
    if(!POL_OK.test(src))return false;
    var t=String(sp.title||'')+' '+String((it&&it.description)||'');
    for(var i=0;i<HE_SAID.length;i++)if(HE_SAID[i].test(t))return false;
    return true;
  }
  /* Local — LocalSYR and CNY Central ONLY. */
  var LOCAL_OK=/localsyr|local syr|wsyr|news\s?channel 9|cny\s?central|wstm|wtvh/i;
  function localKeep(sp,it){
    var src=String(sp.source||''),link=String((it&&it.link)||'');
    if(/localsyr\.com|cnycentral\.com/i.test(link))return true;
    return LOCAL_OK.test(src);
  }
  var NAT_Q=['US news United States site:apnews.com','United States news site:reuters.com','America news site:apnews.com OR site:reuters.com'];
  var GLOB_Q=['world news site:apnews.com','world news site:reuters.com','international news site:apnews.com OR site:reuters.com'];
  var LOCAL_Q=['Syracuse news site:localsyr.com when:3d','Syracuse news site:cnycentral.com when:3d','Central New York news when:3d'];
  function rssCollect(queries,keep,cap,maxAge){
    return rssCollectOnce(queries,keep,cap,maxAge).catch(function(){
      return new Promise(function(res){setTimeout(res,3000);}).then(function(){return rssCollectOnce(queries,keep,cap,maxAge);});
    });
  }
  function rssCollectOnce(queries,keep,cap,maxAge){
    return Promise.all(queries.map(function(q){return rssItems(q).catch(function(){return null;});})).then(function(lists){
      if(lists.every(function(x){return !x;}))throw new Error('rss');
      var all=[];
      lists.forEach(function(items){(items||[]).forEach(function(it){all.push(it);});});
      all.sort(function(a,b){return (new Date(b.pubDate).getTime()||0)-(new Date(a.pubDate).getTime()||0);});
      var seen={},out=[];
      all.forEach(function(it){
        if(out.length>=cap)return;
        var sp=splitTitle(it.title);
        if(!sp.title||seen[sp.title])return;
        if(!isFresh(it.pubDate,maxAge))return;
        if(!okStory(sp.title,it.description))return;
        if(keep&&!keep(sp,it))return;
        if(!it.link)return;
        seen[sp.title]=1;
        out.push({title:window.__dnDecodeEnt(sp.title),source:sp.source,when:ago(it.pubDate),ts:new Date(it.pubDate).getTime()||0,link:it.link,thumb:thumbOf(it)});
      });
      return out;
    });
  }
  /* Weather Stories — exactly 3 up top: 1 nationwide + 1 CNY + 1 more,
     then the rest newest-first, cap 10 (same picks as the old widget). */
  /* Sports: streamlined straight from ESPN league news — top stories
     across NBA / NFL / MLB, newest first. No team filter. */
  function fetchSports(){
    var newsUrls=[
      'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?limit=15',
      'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=15',
      'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/news?limit=10'
    ];
    return Promise.all(newsUrls.map(function(u){return fetchJSON(u).catch(function(){return null;});})).then(function(res){
      if(res.every(function(d){return !d;}))throw new Error('espn');
      var seen={},arts=[];
      res.forEach(function(d){
        ((d&&d.articles)||[]).forEach(function(a){
          var title=a.headline||'';
          if(!title||seen[title])return;
          if(!isFresh(a.published,72*3600*1000))return;
          if(!okStory(title,a.description))return;
          var link=(a.links&&a.links.web&&a.links.web.href)||'';
          if(!link)return;
          seen[title]=1;
          var thumb=(a.images&&a.images[0]&&a.images[0].url)?String(a.images[0].url):'';
          arts.push({title:title,source:'ESPN',when:ago(a.published),ts:new Date(a.published).getTime()||0,link:link,thumb:thumb});
        });
      });
      arts.sort(function(a,b){return b.ts-a.ts;});
      return arts.slice(0,12);
    });
  }
  /* Server-side news feed (Nov 20): news.json is built every 5 min
     by a GitHub Action (Bing News RSS for Reuters/AP + LocalSYR
     RSS directly) so the tab no longer depends on rss2json, which
     serves ~1-day-old cached data. Read it first; fall back to the
     live rss2json fetch when the file is missing or older than
     2 hours. Cached in memory for REFRESH_MS so one refresh cycle
     fetches the file once. */
  /* Manual refresh (Nov 21, 2026): the Refresh button sets
     newsForceBust, which makes this fetch bypass the in-memory cache
     AND the HTTP cache (cache-busting ?t=...). Per-visitor only — it
     does not regenerate the server news.json (that still comes from
     the GitHub Action every 5 min). */
  var newsForceBust=false;
  var newsFileCache=null;
  function fetchNewsFile(){
    var now=Date.now(),force=newsForceBust;newsForceBust=false;
    if(!force&&newsFileCache&&now-newsFileCache.fetchedAt<60000)return Promise.resolve(newsFileCache.sections);
    function grab(u){
      var ac=('AbortController' in window)?new AbortController():null;
      var to=ac?setTimeout(function(){ac.abort();},8000):null;
      return fetch(u,{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});
    }
    return Promise.all([
      grab('news.json?t='+now).catch(function(){return null;}),
      grab('https://raw.githubusercontent.com/dxrivall/dereknews/main/news.json?t='+now).catch(function(){return null;})
    ]).then(function(ds){
      var best=null,bestUpd=0;
      ds.forEach(function(d){
        if(!d||!d.sections)return;
        var upd=Date.parse(d.updated_at||'');
        if(isNaN(upd)||now-upd>72*60*60*1000)return;
        if(upd>bestUpd){bestUpd=upd;best=d;}
      });
      if(!best)throw new Error('bad news.json');
      newsFileCache={sections:best.sections,fetchedAt:now,upd:bestUpd,gas:best.gas||null};if(best.gas)window.__dnGas=best.gas;
      return best.sections;
    });
  }
  var WX_NONUS=/\b(romania|ukraine|poltava|kyiv|kiev|moscow|russia|london|britain|europe|canada|toronto|ontario|mexico|india|australia|germany|france|spain|italy|poland|turkey|japan|china|philippines|pakistan|bangladesh|nigeria|kenya|south africa)\b/i;
  function wxItemOk(a){
    if(!a)return false;
    if(/facebook|instagram|tiktok|youtube|twitter|x\.com/i.test((a.source||'')+' '+(a.link||'')))return false;
    if(/[\u0400-\u04FF]/.test((a.title||'')+' '+(a.source||'')))return false;
    if(WX_NONUS.test(a.title||''))return false;
    return WEATHER_RE.test(a.title||'');
  }
  function newsItems(list,key){
    var items=(list||[]).map(function(it){
      if(!it||!it.title||!it.link)return null;
      var ts=Date.parse(it.published||'');
      if(isNaN(ts))return null;
      return {title:window.__dnDecodeEnt(it.title),source:it.source||'',when:ago(new Date(ts).toISOString()),ts:ts,link:it.link,thumb:it.thumb||''};
    }).filter(Boolean);
    if(key==='weather')items=items.filter(wxItemOk);
    items.sort(function(a,b){return (b.ts||0)-(a.ts||0);});
    return items;
  }
  function newsSection(key,fallback){
    return fetchNewsFile().then(function(s){return newsItems(s[key],key);}).catch(function(){return fallback();});
  }
  var SECTIONS={
    topnews:{label:'Top Stories',note:true,empty:'No top stories right now.',err:'Couldn\u2019t load top stories right now.',load:'Loading top stories\u2026',fetch:function(){return fetchTopNews();}},
    local:{label:'Local News',note:true,empty:'No local stories right now.',err:'Couldn\u2019t load local news right now.',load:'Loading local news\u2026',fetch:function(){return fetchLocal();}},
    politics:{label:'Politics',note:true,empty:'No politics stories right now.',err:'Couldn\u2019t load politics right now.',load:'Loading politics\u2026',fetch:function(){return fetchPolitics();}},
    entertainment:{label:'Entertainment',note:true,empty:'No entertainment stories right now.',err:'Couldn\u2019t load entertainment right now.',load:'Loading entertainment\u2026',fetch:function(){return fetchEntertainment();}},
    weather:{label:'Weather',note:true,empty:'No weather stories right now.',err:'Couldn\u2019t load weather stories right now.',load:'Loading weather stories\u2026',fetch:function(){return fetchWeatherNews();}},
    sports:{label:'Sports',note:true,empty:'No sports stories right now.',err:'Couldn\u2019t load sports stories right now.',load:'Loading sports stories\u2026',fetch:function(){return fetchSports();}}
  };
  var REFRESH_MS=240000;
  var cache={},inFlight={},active='topnews',expanded=false,prefetched=false;
  (function(){var dEl=document.getElementById('anDate');if(dEl)dEl.textContent=new Date().toLocaleDateString('en-US',{month:'long',day:'numeric'});})();
  var listEl=document.getElementById('newsFeedList');
  var statusEl=document.getElementById('newsFeedStatus');
  var titleEl=document.getElementById('newsFeedTitle');
  var noteEl=document.getElementById('newsFeedNote');
  var moreBtn=document.getElementById('newsFeedMore');
  var updEl=document.getElementById('newsFeedUpdated');
  function fmtUpdated(ts){
    return 'Updated '+new Date(ts).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';
  }
  /* Logo-thumb guard (Nov 27, 2026): Bing sometimes serves one generic
     AP logo image for many unrelated stories — a logo is not a story
     photo. A thumb URL on 3+ DISTINCT titles (counted across every
     section cached so far plus the items being rendered, so the same
     logo can't survive in another section's render — it was on 4
     titles in top, 3 in nationwide, 1 in global) or containing
     'logo' is blanked. A real photo shared by 2 stories about the
     same event survives the threshold. */
  function badThumbSet(extra){
    var titles={};
    function scan(items){(items||[]).forEach(function(a){var t=(a&&a.thumb||'').trim().replace(/^http:\/\//i,'https://');if(!t)return;var k=(a.title||'').trim().toLowerCase();(titles[t]=titles[t]||{})[k]=1;});}
    Object.keys(cache).forEach(function(k){if(cache[k]&&cache[k].items)scan(cache[k].items);});
    scan(extra);
    var bad={};
    Object.keys(titles).forEach(function(t){if(Object.keys(titles[t]).length>=3||/logo/i.test(t))bad[t]=1;});
    return bad;
  }
  function dropBadThumbs(items){
    var bad=badThumbSet(items);
    return (items||[]).map(function(a){
      if(!a||!a.thumb)return a;
      var t=(a.thumb||'').trim().replace(/^http:\/\//i,'https://');
      if(!bad[t])return a;
      var b={};for(var k in a)b[k]=a[k];b.thumb='';return b;
    });
  }
  function thumbUrl(a){var t=((a&&a.thumb)||'').trim().replace(/^http:\/\//i,'https://');return (/^https?:\/\//i.test(t)&&!/logo/i.test(t))?t:'';}
  function feedRow(a){
    if(!a.link)return'';
    var t=thumbUrl(a);
    var img=t?'<img src="'+esc(t)+'" alt="" loading="lazy" onerror="this.remove()">':'';
    return '<a class="an-card" href="'+esc(a.link)+'" target="_blank" rel="noopener"><span class="an-card-main"><span class="an-src">'+esc(a.source)+'</span><span class="an-card-t">'+esc(a.title)+'</span><span class="an-when">'+esc(a.when||'')+'</span></span>'+img+'</a>';
  }
  function feedHero(a){
    if(!a||!a.link)return'';
    var t=thumbUrl(a);
    var img=t?'<img src="'+esc(t)+'" alt="" loading="lazy" onerror="this.remove()">':'';
    return '<a class="an-hero" href="'+esc(a.link)+'" target="_blank" rel="noopener">'+img+'<span class="an-hero-body"><span class="an-src">'+esc(a.source)+'</span><span class="an-hero-t">'+esc(a.title)+'</span><span class="an-when">'+esc(a.when||'')+'</span></span></a>';
  }
  /* Thumbnail sweep: drop any feed image that finished loading with
     nothing to show (a failed thumb whose onerror never fired, e.g. a
     cached broken image), so no story ever keeps a blank reserved box. */
  function sweepThumbs(root){
    if(!root)return;
    var imgs=root.querySelectorAll('.an-card img,.an-hero img');
    for(var i=0;i<imgs.length;i++){
      var im=imgs[i];
      if(im.complete&&im.naturalWidth===0){im.remove();}
      else if(!im.complete){im.addEventListener('error',function(){this.remove();});}
    }
  }
  function renderFeed(){
    if(!listEl)return;
    var sec=SECTIONS[active],c=cache[active];
    if(titleEl)titleEl.textContent=sec.label;
    if(noteEl)noteEl.hidden=!sec.note;
    document.querySelectorAll('#newsFeedCard .nchip').forEach(function(ch){
      var on=ch.getAttribute('data-nfeed')===active;
      ch.classList.toggle('is-active',on);
      ch.setAttribute('aria-selected',on?'true':'false');
    });
    if(moreBtn)moreBtn.hidden=true;
    if(!c){
      updateGasCard();
      if(statusEl)statusEl.textContent=sec.load;
      listEl.innerHTML='';
      if(updEl)updEl.textContent='';
      return;
    }
    if(c.error){
      /* Refresh failure must not blank the feed (Nov 22, 2026 fix):
         keep showing the last good stories when we have them. */
      if(!c.items||!c.items.length){
        if(statusEl)statusEl.textContent=sec.err;
        listEl.innerHTML='';
        if(updEl)updEl.textContent=c.fetchedAt?fmtUpdated(c.fetchedAt):'';
        return;
      }
    }
    var items=(c.items||[]).slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);});
    items.forEach(function(a){if(a.ts)a.when=ago(new Date(a.ts).toISOString());});
    var __cap={topnews:12,politics:24,sports:24,local:48,entertainment:48,weather:48}[active]||48;
    var __fresh=items.filter(function(a){return a.ts&&(Date.now()-a.ts)<=__cap*3600000;});
    if(__fresh.length>=3)items=__fresh;
    if(statusEl)statusEl.textContent=items.length?(c.error?'Couldn\u2019t refresh right now \u2014 showing the last stories.':''):sec.empty;
    var vis=expanded?items.length:Math.min(3,items.length);
    var shown=dropBadThumbs(items).slice(0,vis);
    listEl.innerHTML=(shown.length?feedHero(shown[0]):'')+shown.slice(1).map(feedRow).join('');
    var lbEl=document.getElementById('anLocalBanner');
    if(lbEl){lbEl.hidden=active!=='local';var __bp=localPlace();lbEl.innerHTML='Local News <span>| '+esc((__bp&&!__bp.cny)?__bp.label:'Central New York')+'</span>';}
    updateGasCard();
    sweepThumbs(listEl);
    if(moreBtn&&items.length>3){
      moreBtn.hidden=false;
      var mw=moreBtn.querySelector('.nfeed-word');if(mw)mw.textContent=expanded?'Less':'More';
      moreBtn.setAttribute('aria-expanded',expanded?'true':'false');
    }
    if(updEl)updEl.textContent=items.length&&items[0].ts?('Newest story '+new Date(items[0].ts).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'):'';
  }
  function schedulePrefetch(){
    if(prefetched)return;
    prefetched=true;
    /* One-time background prefetch so the News red-dot signature
       (window.__dnNewsSig) has every section's headlines, mirroring
       what the old grid loaded on page load. Staggered a few
       seconds apart; per-tick refreshes never do this. */
    /* Dec 15, 2026: prefetch EVERY chip staggered, not just Local,
       so no section sits frozen at the server copy until tapped. */
    ['local','sports','weather','politics','entertainment'].forEach(function(k,i){
      setTimeout(function(){fetchSection(k);},4000*(i+1));
    });
  }
  function fetchSection(key){
    if(inFlight[key])return inFlight[key];
    /* Server-first (Dec 9, 2026): news.json is rebuilt by the
       GitHub Action every 5 minutes and served same-origin, so it
       renders instantly even when the public CORS proxies are
       throttling this device. The live fetch still runs and swaps
       in fresher stories when it succeeds; a live failure keeps
       the server copy on screen instead of erroring. */
    var serverDone=false;
    /* Non-CNY Local: server news.json local is CNY-only, so don't
       paint it for another place — live place headlines only. */
    var skipServer=false;
    if(key==='local'){var __lp=localPlace();if(__lp&&!__lp.cny)skipServer=true;}
    function serverTry(n){
    if(skipServer)return;
    fetchNewsFile().then(function(sections){
      var items=newsItems(sections[key],key);
      var upd=(newsFileCache&&newsFileCache.upd)||0;
      var srvNewest=items.reduce(function(m,a){return Math.max(m,a.ts||0);},0);
      var curNewest=((cache[key]&&cache[key].items)||[]).reduce(function(m,a){return Math.max(m,a.ts||0);},0);
      if(items.length){
        var __prev=(cache[key]&&cache[key].items)||[];
        var __seen={},__merged=[];
        items.concat(__prev).sort(function(a,b){return (b.ts||0)-(a.ts||0);}).forEach(function(a){
          var kk=String(a.title||'').toLowerCase()+'|'+String(a.link||'');
          if(__seen[kk])return;__seen[kk]=1;__merged.push(a);
        });
        cache[key]={items:__merged.slice(0,20),fetchedAt:(newsFileCache&&newsFileCache.upd)||Date.now(),error:false,server:true};
        serverDone=true;
        if(active===key)renderFeed();
        if(key==='topnews')schedulePrefetch();
      }
    }).catch(function(){if(n<1)setTimeout(function(){serverTry(n+1);},2000);});
    }
    serverTry(0);
    /* Dec 15, 2026: no timeout race discarding a slow-but-good
       live result. Live items merge with whatever is on screen
       (server copy or last good), deduped by title+link, newest
       first. The Updated stamp only advances when the live fetch
       actually brought something at least as new as what was
       showing — a stale proxy copy (rss2json runs hours behind)
       fills in below without faking freshness. */
    var p=Promise.resolve().then(function(){return SECTIONS[key].fetch();}).then(function(items){
      if(items&&items.length){
        var prev=(cache[key]&&cache[key].items)||[];
        var prevNewest=prev.reduce(function(m,a){return Math.max(m,a.ts||0);},0);
        var liveNewest=items.reduce(function(m,a){return Math.max(m,a.ts||0);},0);
        var seen={},merged=[];
        items.concat(prev).sort(function(a,b){return (b.ts||0)-(a.ts||0);}).forEach(function(a){
          var k=String(a.title||'').toLowerCase()+'|'+String(a.link||'');
          if(seen[k])return;seen[k]=1;merged.push(a);
        });
        merged=merged.slice(0,20);
        var stamp=(liveNewest>=prevNewest)?Date.now():((cache[key]&&cache[key].fetchedAt)||Date.now());
        cache[key]={items:merged,fetchedAt:stamp,error:false};
      }else if(!serverDone&&(!cache[key]||!cache[key].items||!cache[key].items.length)){
        cache[key]={items:items||[],fetchedAt:Date.now(),error:false};
      }
      delete inFlight[key];
      if(active===key)renderFeed();
      if(key==='topnews')schedulePrefetch();
    }).catch(function(){
      var prev=cache[key];
      if(prev&&prev.items&&prev.items.length){
        cache[key]={items:prev.items,fetchedAt:prev.fetchedAt,error:!prev.server};
      }else{
        cache[key]={items:null,fetchedAt:Date.now(),error:true};
      }
      delete inFlight[key];
      if(active===key)renderFeed();
      if(key==='topnews')schedulePrefetch();
    });
    inFlight[key]=p;
    return p;
  }
  function selectSection(key){
    if(!SECTIONS[key])return;
    active=key;
    expanded=false;
    var c=cache[key];
    var stale=!c||!c.fetchedAt||(Date.now()-c.fetchedAt>2*60*1000);
    renderFeed();
    if(!c||stale)fetchSection(key);
  }
  if(moreBtn)moreBtn.addEventListener('click',function(){expanded=!expanded;renderFeed();});
  /* Refresh button (Nov 21, 2026): clear the in-memory cache, bust the
     HTTP cache, and re-render the active section immediately. The
     4-minute auto-refresh keeps running unchanged. */
  var refreshBtn=document.getElementById('newsFeedRefresh');
  if(refreshBtn)refreshBtn.addEventListener('click',function(){
    if(refreshBtn.disabled)return;
    /* Refresh fix (Nov 22, 2026): the old handler wiped the whole
       in-memory cache BEFORE the fetch, so any failure (stale
       news.json + a flaky rss2json fallback) blanked the feed with
       an error — and when the file had not changed, the identical
       re-render looked like nothing happened. Now the old stories
       stay on screen while the file re-fetches; only the shared
       file cache is busted, and a failure keeps the last good
       stories (see renderFeed). The spinning glyph, the
       Refreshing status, and the Updated line make it visible. */
    newsFileCache=null;inFlight={};newsForceBust=true;window.__dnRssCache={};
    refreshBtn.disabled=true;refreshBtn.classList.add('spin');refreshBtn.setAttribute('aria-label','Refreshing…');
    if(statusEl)statusEl.textContent='Refreshing…';
    fetchSection(active).then(function(){refreshBtn.disabled=false;refreshBtn.classList.remove('spin');refreshBtn.setAttribute('aria-label','Refresh feed');});
  });
  document.querySelectorAll('#newsFeedCard .nchip').forEach(function(ch){
    ch.addEventListener('click',function(){selectSection(ch.getAttribute('data-nfeed'));});
  });
  /* News red dot: signature from the CACHED sections — first 3
     titles each of local, nationwide, global. */
  window.__dnNewsSig=function(){
    var order=['topnews','espn','cny'],out=[];
    order.forEach(function(k){
      var c=cache[k];
      if(c&&c.items)c.items.slice(0,3).forEach(function(a){if(a&&a.title)out.push(a.title);});
    });
    return out.length?out.join('|'):'';
  };
  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */
  var __newsStarted=false,__newsWatch=null;
  function __startnews(){if(__newsStarted)return;var __nv=document.getElementById('view-news');if(!__nv||__nv.hidden)return;__newsStarted=true;if(__newsWatch){clearInterval(__newsWatch);__newsWatch=null;}selectSection(active);}
  function __chknews(){var v=document.getElementById('view-news');if(v&&v.classList.contains('pg-on'))__startnews();}
  __newsWatch=setInterval(__chknews,2500);__chknews();
  if(window.requestIdleCallback)requestIdleCallback(__startnews,{timeout:1500});else setTimeout(__startnews,1500);
  /* Auto-refresh: every 4 minutes, the ACTIVE section — plus one
     background section in rotation, so a section you haven't tapped
     (like Local) still stays fresh instead of freezing at page load. */
  /* Dec 15, 2026: every chip live-refreshes every cycle (staggered
     15s apart so the proxy queue isn't burst), not one background
     section per cycle — that rotation left chips up to 24 minutes
     behind even when live fetching worked. */
  /* iPhone Safari suspends timers in background; refresh on
     return if the active chip is >2 min stale (Dec 15, 2026). */
  function refreshIfStale(){
    if(document.hidden)return;
    var c=cache[active];
    if(!c||!c.fetchedAt||Date.now()-c.fetchedAt>2*60*1000)fetchSection(active);
  }
  document.addEventListener('visibilitychange',refreshIfStale);
  window.addEventListener('focus',refreshIfStale);
  window.addEventListener('pageshow',refreshIfStale);
  setInterval(function(){
    var order=['topnews','local','sports','weather','politics','entertainment'];
    order.sort(function(a,b){return (a===active?-1:0)-(b===active?-1:0);});
    order.forEach(function(k,i){setTimeout(function(){fetchSection(k);},15000*i);});
  },REFRESH_MS);
  /* Sports + Weather tab news (Derek, Nov 18): the News feed's
     Weather and Sports chips were removed — those stories now live
     on their own tabs. Same fetchers and rows as the feed, their own
     small loader each, refreshed on the same 4-minute cadence. */
  function fillTabNews(listId,statusId,updId,fetchFn,emptyMsg,errMsg){
    var list=document.getElementById(listId),st=document.getElementById(statusId),up=document.getElementById(updId);
    if(!list)return;
    
    fetchFn().then(function(items){
      if(!items||!items.length){if(st)st.textContent=emptyMsg;list.innerHTML='';if(up)up.textContent='';return;}
      
      list.innerHTML=dropBadThumbs(items).slice(0,10).map(feedRow).join('');
      sweepThumbs(list);
      if(up)up.textContent=fmtUpdated(Date.now());
    }).catch(function(){
      if(st)st.textContent=errMsg;list.innerHTML='';if(up)up.textContent='';
    });
  }
  /* Election countdown (Derek, Dec 9, 2026): the 2028 polls/odds
     are hidden on purpose — no one should lean their opinion
     because their opponent is up or down. Just the dates, so
     people make their own call. Main countdown: Tue Nov 7, 2028
     (first Tuesday after the first Monday). Also listed: NY
     General Election Tue Nov 2, 2027. */
  (function(){
    var dEl=document.getElementById('ecdDays'),hEl=document.getElementById('ecdHrs'),
        mEl=document.getElementById('ecdMin'),sEl=document.getElementById('ecdSec'),
        nyEl=document.getElementById('ecdNy27');
    if(!dEl)return;
    var target=new Date('2028-11-07T00:00:00-05:00').getTime();
    var ny27=new Date('2027-11-02T00:00:00-05:00').getTime();
    function pad(n){return (n<10?'0':'')+n;}
  /* Full screen map (Dec 24, 2026, Derek): CSS overlay so it works in
     the iPhone home-screen app too (no element Fullscreen API there).
     Pinch/double-tap zoom + drag unlocked while full screen. */
  function setMapFull(mapBox,on){
    if(!mapBox)return;
    /* Portal to <body>: pager-track transform/will-change makes it the
       containing block for fixed descendants, so inset:0 was sizing to
       the page (header visible, map clipped) instead of the viewport. */
    if(on&&!mapBox._dnHome){mapBox._dnHome=document.createComment('st-map-home');mapBox.parentNode.insertBefore(mapBox._dnHome,mapBox);document.body.appendChild(mapBox);}
    mapBox.classList.toggle('st-full',on);
    document.body.classList.toggle('st-full-lock',on);
    if(!on&&mapBox._dnHome){mapBox._dnHome.parentNode.insertBefore(mapBox,mapBox._dnHome);mapBox._dnHome.remove();mapBox._dnHome=null;}
    var btn=mapBox.querySelector('.st-full-btn');
    if(btn){btn.textContent=on?'\u2715 Exit':'\u26F6 Full screen';btn.setAttribute('aria-label',on?'Exit full screen Santa map':'Full screen Santa map');}
    var maps=(window.__dnSantaMaps||[]).filter(function(m){return m.wrap&&mapBox.contains(m.wrap);});
    maps.forEach(function(m){try{if(on){m.map.dragging.enable();m.map.scrollWheelZoom.enable();}else{m.map.dragging.disable();m.map.scrollWheelZoom.disable();}}catch(e){}});
    /* One invalidate after the portal resize settles. The old rAF+80ms+
       400ms triple-invalidate re-laid tiles mid-zoom = visible jitter. */
    requestAnimationFrame(function(){maps.forEach(function(m){try{var c=m.map.getContainer();m._w=c.clientWidth;m._h=c.clientHeight;m.map.invalidateSize({pan:false});}catch(e){}});});
  }
  /* Delegated: Track Santa page clone is built after this runs. */
  document.addEventListener('click',function(e){var btn=e.target.closest&&e.target.closest('.st-full-btn');if(!btn)return;var mapBox=btn.closest('.st-map');setMapFull(mapBox,!(mapBox&&mapBox.classList.contains('st-full')));});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('.st-map.st-full').forEach(function(mb){setMapFull(mb,false);});});
  function compact(n){if(n>=1e9)return (n/1e9).toFixed(2)+'B';if(n>=1e6)return (n/1e6).toFixed(1)+'M';if(n>=1e3)return Math.round(n/1e3)+'K';return String(Math.round(n));}
  function setBar(cls,text){document.querySelectorAll(cls).forEach(function(el){if(el.textContent!==text)el.textContent=text;});}
  function tick(){
      var now=Date.now();
      var diff=Math.max(0,target-now);
      var d=Math.floor(diff/86400000);
      var h=Math.floor(diff%86400000/3600000);
      var m=Math.floor(diff%3600000/60000);
      var sec=Math.floor(diff%60000/1000);
      dEl.textContent=d;hEl.textContent=pad(h);mEl.textContent=pad(m);sEl.textContent=pad(sec);
      if(nyEl){
        var nd=Math.ceil((ny27-now)/86400000);
        nyEl.textContent=nd>0?('in '+nd+' days'):'today';
      }
    }
    tick();
    setInterval(tick,1000);
  })();
})();


;

/* 60-minute precipitation outlook — Home widget + Weather tab.
   Live Open-Meteo minutely_15 nowcast for Cicero, NY. Says what is
   expected in the next 60 minutes (type, intensity, start/stop) from
   the live data only; if the data cannot load it shows a dash. */
(function(){
  var home=document.getElementById('homePrecip60'),wx=document.getElementById('wxPrecip60');
  if(!home&&!wx)return;
  function setHome(t){if(home)home.textContent=t;}
  function setWxText(t){if(wx)wx.textContent=t;}
  function setWxChart(h){if(wx)wx.innerHTML=h;}
  var __pLoc=(window.__dnLoc?window.__dnLoc.get():{lat:43.1713,lon:-76.1250,live:false});
  function etNowStr(){
    try{
      var parts=new Intl.DateTimeFormat('en-US',{timeZone:(__pLoc.live?undefined:'America/New_York'),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
      var m={};parts.forEach(function(p){m[p.type]=p.value;});
      return m.year+'-'+m.month+'-'+m.day+'T'+m.hour+':'+m.minute;
    }catch(e){return '';}
  }
  var url='https://api.open-meteo.com/v1/forecast?latitude='+__pLoc.lat+'&longitude='+__pLoc.lon+'&minutely_15=precipitation,rain,snowfall,weather_code&timezone='+(__pLoc.live?'auto':'America%2FNew_York')+'&forecast_days=2';
  fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
    var m15=(d&&d.minutely_15)||null;
    if(!m15||!m15.time||!m15.precipitation)throw new Error('nodata');
    var now=etNowStr(),start=-1,i;
    for(i=0;i<m15.time.length;i++){if(m15.time[i]<=now)start=i;else break;}
    if(start<0)start=0;
    var idx=[];
    for(i=0;i<4;i++){if(start+i<m15.time.length)idx.push(start+i);}
    if(!idx.length)throw new Error('nodata');
    function amt(x){var v=m15.precipitation[x];return v==null?0:v;}
    function kind(x){
      var r=m15.rain?m15.rain[x]||0:0,s=m15.snowfall?m15.snowfall[x]||0:0;
      if(s>0&&r>0)return 'Rain & snow';
      if(s>0)return 'Snow';
      if(r>0)return 'Rain';
      var c=m15.weather_code?m15.weather_code[x]:0;
      if((c>=71&&c<=77)||c===85||c===86)return 'Snow';
      if((c>=51&&c<=67)||(c>=80&&c<=82)||c>=95)return 'Rain';
      return 'Precipitation';
    }
    function intens(x){
      var rate=amt(x)*4;
      if(rate<0.5)return 'very light';
      if(rate<2.5)return 'light';
      if(rate<7.6)return 'moderate';
      return 'heavy';
    }
    /* Apple-style precip bar chart (Weather tab only): one thin bar per
       15-min bucket (the live minutely_15 resolution — the feed has no
       10-min buckets), height = precip rate in mm/h scaled to the
       7.6 mm/h "heavy" line. Home keeps the text line. */
    function wxPrecipChartHtml(msg){
      /* Apple Weather style 60-min precip (Derek, Dec 28): smooth
         filled curve, one point per minute interpolated between
         the live 15-min nowcast buckets. */
      var rates=idx.map(function(x){return amt(x)*4;});
      while(rates.length<5)rates.push(rates[rates.length-1]||0);
      var W=600,H=110,base=104,pts=[];
      for(var m=0;m<=60;m++){
        var seg=Math.min(3,Math.floor(m/15)),f=(m-seg*15)/15;
        var rate=rates[seg]*(1-f)+rates[seg+1]*f;
        var y=base-Math.max(rate>0?7:2,Math.min(96,rate/7.6*96));
        pts.push([m/60*W,y]);
      }
      var d='M'+pts[0][0].toFixed(1)+' '+pts[0][1].toFixed(1);
      for(var i=1;i<pts.length;i++){
        var p0=pts[i-1],p1=pts[i],mx=(p0[0]+p1[0])/2;
        d+=' Q'+p0[0].toFixed(1)+' '+p0[1].toFixed(1)+' '+mx.toFixed(1)+' '+((p0[1]+p1[1])/2).toFixed(1);
      }
      d+=' L'+W+' '+pts[60][1].toFixed(1);
      var gid='wxPrecipGrad'+Math.floor(Math.random()*1e9);
      var svg='<svg class="wx-precip-svg" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="Minute by minute precipitation for the next 60 minutes">'
        +'<defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc" stop-opacity=".95"/><stop offset="1" stop-color="#0284c7" stop-opacity=".25"/></linearGradient></defs>'
        +'<line x1="0" y1="'+base+'" x2="'+W+'" y2="'+base+'" stroke="rgba(255,255,255,.35)" stroke-width="1"/>'
        +'<path d="'+d+' L'+W+' '+base+' L0 '+base+' Z" fill="url(#'+gid+')"/>'
        +'<path d="'+d+'" fill="none" stroke="#bae6fd" stroke-width="3" stroke-linecap="round"/></svg>';
      return svg+'<div class="wx-precip-scale"><span>Now</span><span>+15</span><span>+30</span><span>+45</span><span>+60 min</span></div><div class="wx-precip-cap">'+msg+'</div>';
    }
    function setOutlook(t){var o=document.getElementById('wxOutlookText');if(o)o.textContent=t;}
    var wet=idx.map(function(x){return amt(x)>0;});
    if(!wet.some(function(w){return w;})){setHome('No precipitation expected in the next hour');setWxChart('<div class="wx-precip-cap">No precipitation expected in the next hour</div>');setOutlook('No precipitation expected in the next several hours.');var bi=document.getElementById('wxOtIntensity');if(bi)bi.hidden=true;if(window.__dnShowRadar)window.__dnShowRadar();return;}
    var biWet=document.getElementById('wxOtIntensity');if(biWet)biWet.hidden=false;
    var firstWet=wet.indexOf(true);
    var label=kind(idx[firstWet]),inten=intens(idx[firstWet]),msg;
    if(wet[0]){
      var stopAt=-1;
      for(i=1;i<wet.length;i++){if(!wet[i]){stopAt=i;break;}}
      msg=label+' now ('+inten+')'+(stopAt>0?' — stopping in about '+(stopAt*15)+' min':' — continuing through the next hour');
    }else{
      msg=label+' starting in about '+(firstWet*15)+' min ('+inten+')';
    }
    setHome('Next 60 min: '+msg);setWxChart(wxPrecipChartHtml(msg));
    var oTxt=label+' likely for the next several hours.';
    if(inten==='heavy')oTxt+=' Locally heavy '+(label==='Snow'?'snowfall':'rainfall')+' possible.';
    else if(inten==='moderate')oTxt+=' Steady at times.';
    setOutlook(oTxt);
  }).catch(function(){setHome('Next 60 min: —');setWxText('Next 60 min: —');});
})();

;

/* Emergency Home takeover - SEVERE NWS alerts only (visitor location point).
   Fires ONLY when api.weather.gov returns an active alert whose event
   exactly matches the severe list below. Watches, advisories, statements
   and routine storms (including a ~1 inch nor'easter with no alert) do
   NOT fire it. Once the visitor X's out, that alert is remembered in
   sessionStorage and is not shown again in this browsing session. */
(function(){
  var SEVERE = {
    'winter storm warning':1,'blizzard warning':1,'ice storm warning':1,
    'lake effect snow warning':1,'high wind warning':1,'flash flood warning':1,
    'severe thunderstorm warning':1,'tornado warning':1
  };
  var MEANING = {
    'winter storm warning':'A winter storm with heavy snow, sleet or ice is happening or about to happen, with dangerous travel conditions.',
    'blizzard warning':'Blizzard conditions - heavy/blowing snow with strong winds and near-zero visibility - are happening or about to happen.',
    'ice storm warning':'Damaging ice is happening or about to happen. Roads and power lines are at serious risk.',
    'lake effect snow warning':'Heavy lake effect snow is happening or about to happen, with rapid changes in visibility and road conditions.',
    'high wind warning':'Damaging high winds are happening or about to happen, strong enough to bring down trees and power lines.',
    'flash flood warning':'A flash flood is happening or about to happen. Flooding can develop very quickly.',
    'severe thunderstorm warning':'A severe thunderstorm with damaging winds and/or large hail is happening or moving into the area.',
    'tornado warning':'A tornado has been spotted or indicated by radar. Take shelter immediately.'
  };
  var FALLBACK_DO = 'Stay indoors and off the roads if you can. Keep a phone charged, follow the National Weather Service for updates, and call 911 in an emergency.';
  var overlay=document.getElementById('severeOverlay');
  var bodyEl=document.getElementById('severeBody');
  var titleEl=document.getElementById('severeTitle');
  if(!overlay||!bodyEl||!titleEl) return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fmtT(iso){if(!iso)return'';var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});}
  function dismissed(){try{return JSON.parse(sessionStorage.getItem('dn-severe-dismissed')||'[]');}catch(e){return[];}}
  function keyFor(f){var p=f.properties||{};return String(f.id||((p.event||'')+'|'+(p.onset||p.effective||'')+'|'+(p.expires||p.ends||'')));}
  var PREP = {
    'winter storm warning':'Stay off the roads if you can. Charge phones, keep flashlights and blankets handy, check on neighbors, and have food and water for a day in case the power goes out.',
    'blizzard warning':'Stay indoors and off the roads — travel can be impossible. Charge phones, keep flashlights and blankets handy, and check on neighbors when it is safe.',
    'ice storm warning':'Stay off roads and sidewalks if you can — ice brings down trees and power lines. Charge phones, keep flashlights handy, never touch a downed line, and be ready for power outages.',
    'lake effect snow warning':'Be ready for conditions to change fast — heavy bands can drop visibility to near zero. Slow down or stay off the roads, charge phones, and keep an eye on the latest alerts.',
    'high wind warning':'Bring in or secure anything outside that can blow away, stay away from windows during the strongest gusts, never touch downed power lines, and be ready for power outages.',
    'flash flood warning':'Never drive or walk through flooded roads — turn around. Move to higher ground if water is rising, and keep phones charged for alerts.',
    'severe thunderstorm warning':'Go indoors and stay away from windows until the storm passes. Bring in or secure loose outdoor items, charge phones, and be ready for power outages.',
    'tornado warning':'Take shelter now in the lowest level of a sturdy building, in a small interior room away from windows. Protect your head, keep a phone charged for updates, and do not go outside or drive through the storm.'
  };
  /* "What this storm is expected to bring": sentences pulled from the
     live NWS headline/description that state amounts or hazards (snow,
     inches, wind/gusts, ice, rain, flooding). Nothing is invented — if
     the alert states no amounts, the headline itself is shown. */
  function cleanSent(s){
    s=String(s||'').replace(/\s+/g,' ').trim();
    s=s.replace(/^\.*\s*/,'').replace(/^(WHAT|WHERE|WHEN|IMPACTS?|ADDITIONAL DETAILS|PRECAUTIONARY\/PREPAREDNESS ACTIONS)\b\s*\.*\s*/i,'');
    return s;
  }
  function extractBring(p){
    var text=((p.headline||'')+' '+(p.description||'')).replace(/\*/g,' ');
    var raw=text.match(/[^.!?]+[.!?]+/g)||[];
    var keys=/(snow|inch|accumulation|wind|gust|ice|icing|rain|flood|hail|tornado|visibilit|blizzard|power outage|storm total|feet|water)/i;
    var out=[],seen={};
    raw.forEach(function(s){
      if(out.length>=4)return;
      var c=cleanSent(s);
      if(c.length<12||c.length>260)return;
      if(!keys.test(c))return;
      var k=c.toLowerCase();
      if(seen[k])return;seen[k]=1;
      out.push(c);
    });
    return out;
  }
  function bringHtml(p){
    var items=extractBring(p);
    if(!items.length){
      var fb=cleanSent(p.headline||'');
      if(fb)return '<p>'+esc(fb)+'</p>';
      return '<p>The National Weather Service alert does not list specific amounts — see the full alert on weather.gov.</p>';
    }
    return '<ul class="sev-list">'+items.map(function(t){return '<li>'+esc(t)+'</li>';}).join('')+'</ul>';
  }
  var shownKeys=[];
  function close(){
    overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true');
    document.body.classList.remove('severe-locked');
    try{var d=dismissed();shownKeys.forEach(function(k){if(d.indexOf(k)<0)d.push(k);});sessionStorage.setItem('dn-severe-dismissed',JSON.stringify(d));}catch(e){}
  }
  document.getElementById('severeClose').addEventListener('click',close);
  /* TEST MODE — only when the URL has ?test=tornado. Shows a clearly
     labeled TEST tornado warning so the takeover can be previewed. It
     never appears on a normal visit and is never a live NWS alert. */
  var isTestTornado=false;
  try{isTestTornado=(window.__dnTest==='tornado')||(new URLSearchParams(location.search).get('test')==='tornado');}catch(e){isTestTornado=(window.__dnTest==='tornado');}
  function showTestTornado(){
    if(overlay.classList.contains('open'))return;
    shownKeys=['TEST-TORNADO-WARNING'];
    var kick=overlay.querySelector('.sev-kicker');
    if(kick)kick.textContent='🧪 TEST — NOT A REAL ALERT — TEST';
    titleEl.textContent='TEST Tornado Warning — Cicero, NY';
    var tStart=new Date(),tEnd=new Date(Date.now()+60*60000),thtml='';
    thtml+='<p class="sev-when">'+esc(fmtT(tStart.toISOString()))+' → '+esc(fmtT(tEnd.toISOString()))+'</p>';
    thtml+='<p><strong>TEST: A radar-indicated tornado warning is in effect for Cicero, NY. This is only a test of the emergency pop-up.</strong></p>';
    thtml+='<h3>What it means</h3>';
    thtml+='<p>'+esc(MEANING['tornado warning'])+'</p>';
    thtml+='<h3>What this storm is expected to bring</h3>';
    thtml+='<ul class="sev-list"><li>Hail up to 0.5 inch</li><li>Damaging winds up to 60 mph</li><li>A radar-indicated tornado — a tornado may form or already be occurring</li></ul>';
    thtml+='<h3>How to prepare</h3>';
    thtml+='<p class="sev-do">Take shelter indoors now — go to the lowest level of a sturdy building, in a small interior room (basement, bathroom, or closet) away from windows. Protect your head, keep your phone charged for updates, and do not go outside or try to drive through the storm.</p>';
    thtml+='<p>Area: Cicero, NY · Source: TEST — not a live National Weather Service alert</p>';
    thtml+='<button class="severe-close2" id="severeClose2" type="button">Close warning &times;</button>';
    bodyEl.innerHTML=thtml;
    var tb2=document.getElementById('severeClose2');if(tb2)tb2.addEventListener('click',close);
    overlay.classList.add('open');overlay.setAttribute('aria-hidden','false');
    document.body.classList.add('severe-locked');
    var tx=document.getElementById('severeClose');if(tx)tx.focus();
  }
  window.__dnShowTest=showTestTornado;
  if(isTestTornado){showTestTornado();return;}
  fetch('https://api.weather.gov/alerts/active?point='+(window.__dnLocPoint||'43.1713,-76.1250'),{headers:{'Accept':'application/geo+json'}})
    .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
    .then(function(d){
      var feats=((d&&d.features)||[]).filter(function(f){
        var ev=String((f.properties&&f.properties.event)||'').trim().toLowerCase();
        return !!SEVERE[ev];
      });
      var seen=dismissed();
      feats=feats.filter(function(f){return seen.indexOf(keyFor(f))<0;});
      if(!feats.length) return; /* No severe alert - show nothing. */
      shownKeys=feats.map(keyFor);
      var first=feats[0].properties||{};
      titleEl.textContent=first.event||'Severe Weather Warning';
      var html='';
      feats.forEach(function(f){
        var p=f.properties||{};
        var evKey=String(p.event||'').trim().toLowerCase();
        html+='<h3>'+esc(p.event||'Severe Weather Warning')+' - '+(window.__dnLoc?window.__dnLoc.get().label:'Cicero, NY')+'</h3>';
        var start=fmtT(p.effective||p.onset), end=fmtT(p.expires||p.ends);
        if(start||end) html+='<p class="sev-when">'+(start?esc(start):'')+((start&&end)?' &rarr; ':'Until ')+esc(end)+'</p>';
        html+='<p class="brk-active">\uD83D\uDFE2 Still active — this National Weather Service alert is in effect'+(end?(' until '+esc(end)):'')+' · Source: National Weather Service</p>';
        if(p.headline) html+='<p><strong>'+esc(p.headline)+'</strong></p>';
        html+='<h3>What it means</h3>';
        html+='<p>'+esc(MEANING[evKey]||'A severe weather alert is in effect for your area.')+'</p>';
        html+='<h3>What this storm is expected to bring</h3>';
        html+=bringHtml(p);
        html+='<h3>How to prepare</h3>';
        html+='<p class="sev-do">'+esc(p.instruction||PREP[evKey]||FALLBACK_DO)+'</p>';
        if(p.areaDesc) html+='<p>Area: '+esc(p.areaDesc)+' &middot; Source: National Weather Service</p>';
      });
      html+='<button class="severe-close2" id="severeClose2" type="button">Close warning &times;</button>';
      bodyEl.innerHTML=html;
      var b2=document.getElementById('severeClose2'); if(b2) b2.addEventListener('click',close);
      overlay.classList.add('open');overlay.setAttribute('aria-hidden','false');
      document.body.classList.add('severe-locked');
      var x=document.getElementById('severeClose'); if(x) x.focus();
    }).catch(function(){ /* Alerts unavailable - show nothing, never a false warning. */ });
})();

;

/* Location controls + My Teams picker + favorite-row refresh.
   Runs last; weather/sports loaders above already read the saved
   location and teams (localStorage) when the page loaded. */
(function(){
  var L=(window.__dnLoc?window.__dnLoc.get():{label:'Cicero, NY',live:false});
  function setTxt(id,txt){var e=document.getElementById(id);if(e)e.textContent=txt;}
  function setHidden(id,hide){var e=document.getElementById(id);if(e)e.hidden=!!hide;}
  setTxt('wxLocLabel',L.label); setTxt('homeLocLabel',L.label);
  /* Back to Cicero only appears when the visitor actually set another
     place (manual city/ZIP or geolocation) — never by default in Cicero,
     and not when their saved place IS Cicero. */
  var nearCicero=Math.abs((+L.lat||0)-43.1713)<0.08&&Math.abs((+L.lon||0)+76.1250)<0.08;
  var isOtherPlace=!!(L.live&&!(nearCicero&&/cicero/i.test(L.label||'')));
  setHidden('wxUseLoc',false); setHidden('wxUseCicero',!isOtherPlace);
  setHidden('homeUseLoc',false); setHidden('homeUseCicero',!isOtherPlace);
  var radar=document.getElementById('wxRadar');
  if(radar&&isFinite(L.lat)&&isFinite(L.lon)){var radarUrl='https://embed.windy.com/embed2.html?lat='+L.lat+'&lon='+L.lon+'&zoom=7&level=surface&overlay=radar&product=ecmwf';if(radar.getAttribute('src')!==radarUrl)radar.src=radarUrl;}
  function status(msg){setTxt('wxLocStatus',msg);setTxt('homeLocStatus',msg);}
  if(L.live)status(L.approx?('Using approximate location for '+L.label+'. Type a city or ZIP for exact.'):'Showing your location — saved on this device only.');
  var ALLOW_HELP='Location is blocked. Check Settings → Safari → Location, then try again — or type your city and state or ZIP below and tap Set.';
  /* Dec 20, 2026: iOS home-screen (standalone) apps can return instant
     PERMISSION_DENIED with no prompt even when Safari settings allow
     location (verified on device: Safari tab granted, standalone test
     app denied in 6ms, never prompted). On denial, fall back to an
     approximate IP-based location — only on this tap, labeled
     approximate, never presented as GPS. */
  function ipFallback(){
    status('Finding your approximate location…');
    function grab(url){return new Promise(function(res,rej){var done=false;var t=setTimeout(function(){if(!done){done=true;rej(new Error('timeout'));}},8000);fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){if(!done){done=true;clearTimeout(t);res(d);}}).catch(function(e){if(!done){done=true;clearTimeout(t);rej(e);}});});}
    function apply(d){
      var lat=+d.latitude,lon=+d.longitude;
      if(d.success===false||d.error||!isFinite(lat)||!isFinite(lon)||!d.city)throw new Error('no location');
      var label=d.city+(d.region_code?', '+d.region_code:'');
      window.__dnLoc.save({lat:+lat.toFixed(4),lon:+lon.toFixed(4),label:label,approx:true});
      status('Using approximate location for '+label+'. Type a city or ZIP for exact.');
      setTimeout(function(){location.reload();},1400);
    }
    grab('https://ipwho.is/').then(apply).catch(function(){
      grab('https://ipapi.co/json/').then(apply).catch(function(){status(ALLOW_HELP);});
    });
  }
  function useLoc(){
    if(!navigator.geolocation){status('This browser can’t share location. '+ALLOW_HELP);return;}
    if(window.isSecureContext===false){status('Location needs the secure Derek News address (https). Open https://dxrivall.github.io/dereknews/ and try again, or type your city and state below.');return;}
    status('Finding your location…');
    var tried=0;
    function attempt(){
      tried++;
      navigator.geolocation.getCurrentPosition(function(pos){
        var lat=+pos.coords.latitude.toFixed(4), lon=+pos.coords.longitude.toFixed(4);
        function done(label){window.__dnLoc.save({lat:lat,lon:lon,label:label});location.reload();}
        fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+lat+'&longitude='+lon+'&localityLanguage=en')
          .then(function(r){return r.json();})
          .then(function(d){
            var city=(d.city||d.locality||'').replace(/^Town of /,'');
            var code=(d.principalSubdivisionCode||'').split('-').pop();
            var label=city?(city+(code?', '+code:'')):(d.principalSubdivision||'Your location');
            done(label||'Your location');
          }).catch(function(){done('Your location');});
      },function(err){
        var code=err&&err.code;
        if(code===1){ipFallback();return;}
        if(tried<2){status('Still finding your location…');attempt();return;}
        if(code===3)status('Location timed out — move near a window or outdoors and tap Use my location again, or type your city and state or ZIP below and tap Set.');
        else status('Your phone couldn’t determine its location right now. Check Location Services is on, then tap Use my location again — or type your city and state or ZIP below and tap Set.');
      },{timeout:tried<2?10000:20000,maximumAge:tried<2?600000:0,enableHighAccuracy:tried>=2});
    }
    attempt();
  }
  /* Manual fallback — no browser permission needed. Open-Meteo's
     geocoder matches place names only: "Pulaski NY" returns nothing,
     so the state is parsed off and matched against admin1 instead
     (verified Dec 20, 2026: Pulaski/Scottsville/Hastings/Mexico NY). */
  var US_STATES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',DC:'District of Columbia'};
  function parsePlace(q){
    q=String(q||'').trim().replace(/\s+/g,' ');
    if(/^\d{5}(-\d{4})?$/.test(q))return{zip:q.slice(0,5)};
    var m=q.match(/^(.+?)[,\s]+([A-Za-z]{2})$/);
    if(m&&US_STATES[m[2].toUpperCase()])return{city:m[1].replace(/,$/,''),state:US_STATES[m[2].toUpperCase()]};
    var names=Object.keys(US_STATES).map(function(k){return US_STATES[k];}).sort(function(a,b){return b.length-a.length;});
    for(var i=0;i<names.length;i++){
      var re=new RegExp('^(.+?)[,\\s]+'+names[i].replace(/ /g,'\\s+')+'$','i');
      var mm=q.match(re);if(mm)return{city:mm[1].replace(/,$/,''),state:names[i]};
    }
    return{city:q.replace(/,$/,''),state:null};
  }
  function setManual(q){
    q=String(q||'').trim();
    if(!q){status('Type a city and state or a ZIP first, then tap Set.');return;}
    var p=parsePlace(q);
    status('Finding “'+q+'”…');
    var name=p.zip||p.city;
    fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=10&language=en&format=json&countryCode=US')
      .then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.json();})
      .then(function(d){
        var results=(d&&d.results)||[];
        var hit=null;
        if(p.zip)hit=results.filter(function(r){return (r.postcodes||[]).indexOf(p.zip)>-1;})[0]||results[0]||null;
        else if(p.state)hit=results.filter(function(r){return (r.admin1||'').toLowerCase()===p.state.toLowerCase();})[0]||null;
        else hit=results[0]||null;
        if(!hit||!isFinite(hit.latitude)||!isFinite(hit.longitude)){
          var seen={};var states=[];
          results.forEach(function(r){if(r.admin1&&!seen[r.admin1]){seen[r.admin1]=1;states.push(r.admin1);}});
          status(states.length&&!p.zip
            ?'Found '+name+' in '+states.slice(0,4).join(', ')+(states.length>4?'…':'')+' — add your state, then tap Set.'
            :'Couldn’t find “'+q+'” — try city and state together, or the ZIP code.');
          return;
        }
        var label=hit.name+(hit.admin1?', '+hit.admin1:'');
        try{sessionStorage.setItem('dn-manual-loc','1');}catch(e){}
        window.__dnLoc.save({lat:+hit.latitude.toFixed(4),lon:+hit.longitude.toFixed(4),label:label});
        location.reload();
      })
      .catch(function(){status('Location search couldn’t reach the lookup service — check your connection and tap Set again, or try the ZIP code.');});
  }
  [['wxLocGo','wxLocInput'],['homeLocGo','homeLocInput']].forEach(function(pair){
    var b=document.getElementById(pair[0]),inp=document.getElementById(pair[1]);
    if(b&&inp){b.addEventListener('click',function(){setManual(inp.value);});inp.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();setManual(inp.value);}});}
  });
  /* Back to Cicero is a chosen place: save it explicitly so the auto
     current-location fetch does not immediately override it. */
  function useCicero(){try{sessionStorage.setItem('dn-manual-loc','1');}catch(e){}window.__dnLoc.save({lat:43.1713,lon:-76.1250,label:'Cicero, NY'});location.reload();}
  [['wxUseLoc',useLoc],['wxUseCicero',useCicero],['homeUseLoc',useLoc],['homeUseCicero',useCicero]].forEach(function(pair){
    var b=document.getElementById(pair[0]);if(b)b.addEventListener('click',pair[1]);
  });
  /* Favorite weather locations (Derek, Dec 26, 2026) — like favorite
     teams: star the current place, tap a favorite to switch to it,
     x removes it. Saved only on this device. */
  (function favLocs(){
    var KEY='dn-fav-locs-v1';
    function load(){try{var a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(function(f){return f&&isFinite(f.lat)&&isFinite(f.lon)&&f.label;}):[];}catch(e){return[];}}
    function store(a){try{localStorage.setItem(KEY,JSON.stringify(a.slice(0,8)));}catch(e){}}
    function isFav(f){return Math.abs(f.lat-L.lat)<0.05&&Math.abs(f.lon-L.lon)<0.05;}
    function render(){
      var favs=load();
      document.querySelectorAll('.dn-favlocs').forEach(function(box){
        box.innerHTML='';
        var head=document.createElement('div');head.className='dn-favlocs-head';head.textContent='\u2B50 Favorite locations';box.appendChild(head);
        var row=document.createElement('div');row.className='dn-favlocs-row';
        favs.forEach(function(f,i){
          var chip=document.createElement('span');chip.className='dn-favloc-chip'+(isFav(f)?' on':'');
          var go=document.createElement('button');go.type='button';go.className='dn-favloc-go';go.textContent=(isFav(f)?'\u2605 ':'')+f.label;
          go.addEventListener('click',function(){try{sessionStorage.setItem('dn-manual-loc','1');}catch(e){}window.__dnLoc.save({lat:f.lat,lon:f.lon,label:f.label});location.reload();});
          var x=document.createElement('button');x.type='button';x.className='dn-favloc-x';x.textContent='\u00D7';x.setAttribute('aria-label','Remove '+f.label+' from favorites');
          x.addEventListener('click',function(ev){ev.stopPropagation();var a=load();a.splice(i,1);store(a);render();});
          chip.appendChild(go);chip.appendChild(x);row.appendChild(chip);
        });
        var cur=favs.some(isFav);
        var add=document.createElement('button');add.type='button';add.className='dn-favloc-add';
        add.textContent=cur?'\u2605 Favorited':'\u2606 Favorite '+(L.label||'this place');
        add.disabled=cur;
        add.addEventListener('click',function(){var a=load();if(a.length>=8){status('Favorite locations is full (8) — remove one first.');return;}a.push({lat:+L.lat,lon:+L.lon,label:L.label});store(a);render();});
        row.appendChild(add);box.appendChild(row);
      });
    }
    ['homeLocPop','wxLocPop'].forEach(function(id){
      var pop=document.getElementById(id);if(!pop||pop.querySelector('.dn-favlocs'))return;
      var box=document.createElement('div');box.className='dn-favlocs';
      var manual=pop.querySelector('.wx-locmanual');
      if(manual)pop.insertBefore(box,manual);else pop.appendChild(box);
    });
    render();
    /* Location swipe removed Dec 30, 2026 (Derek): change place via the dropdown. */
  })();
  /* ---- My Teams picker ---- */
  var T=window.__dnTeams; if(!T)return;
  var overlay=document.getElementById('teamsPicker'), leaguesEl=document.getElementById('teamsLeagues');
  var openBtn=document.getElementById('setTeamsBtn');
  if(!overlay||!leaguesEl)return;
  /* The picker lived inside the Sports slide, which the pager moves into a
     transformed track inside an overflow:hidden viewport. A position:fixed
     sheet in there is positioned against the track (not the screen) and is
     clipped by the viewport, so tapping Set Teams appeared to do nothing.
     Move the sheet to <body>, where fixed positioning works. */
  if(overlay.parentNode!==document.body)document.body.appendChild(overlay);
  if(!openBtn){var __hero=document.querySelector('#view-sports .hero');if(__hero){openBtn=document.createElement('button');openBtn.type='button';openBtn.className='sette-btn';openBtn.id='setTeamsBtn';openBtn.textContent='\u2699\uFE0F Set Teams';__hero.appendChild(openBtn);}}
  if(!openBtn)return;
  var LGNAMES={mlb:'\u26BE MLB',nba:'\uD83C\uDFC0 NBA',nfl:'\uD83C\uDFC8 NFL',nhl:'\uD83C\uDFD2 NHL'};
  var draft=null;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function renderPicker(){
    leaguesEl.innerHTML=['mlb','nba','nfl','nhl'].map(function(lg){
      var chips=T.TEAMS[lg].map(function(tm){
        var on=draft[lg].indexOf(tm[0])>-1;
        return '<button type="button" class="team-chip" data-lg="'+lg+'" data-id="'+tm[0]+'" aria-pressed="'+(on?'true':'false')+'">'+esc(tm[2])+'</button>';
      }).join('');
      return '<p class="teams-lg">'+LGNAMES[lg]+'</p><div class="teams-chips">'+chips+'</div>';
    }).join('');
    var reset=document.getElementById('teamsReset'); if(reset)reset.hidden=!T.hasSaved();
  }
  leaguesEl.addEventListener('click',function(e){
    var b=e.target; while(b&&b!==leaguesEl&&!(b.classList&&b.classList.contains('team-chip')))b=b.parentNode;
    if(!b||b===leaguesEl)return;
    var lg=b.getAttribute('data-lg'), id=b.getAttribute('data-id'), i=draft[lg].indexOf(id);
    if(i>-1)draft[lg].splice(i,1); else draft[lg].push(id);
    b.setAttribute('aria-pressed',i>-1?'false':'true');
  });
  openBtn.addEventListener('click',function(){
    draft={mlb:T.ids('mlb'),nba:T.ids('nba'),nfl:T.ids('nfl'),nhl:T.ids('nhl')};
    renderPicker(); overlay.hidden=false;
  });
  var cancelBtn=document.getElementById('teamsCancel'); if(cancelBtn)cancelBtn.addEventListener('click',function(){overlay.hidden=true;});
  overlay.addEventListener('click',function(e){if(e.target===overlay)overlay.hidden=true;});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!overlay.hidden)overlay.hidden=true;});
  var saveBtn=document.getElementById('teamsSave'); if(saveBtn)saveBtn.addEventListener('click',function(){if(draft)T.save(draft);location.reload();});
  var resetBtn=document.getElementById('teamsReset');
  if(resetBtn)resetBtn.addEventListener('click',function(){T.clear();location.reload();});
  function secHead(secId,emoji,lg,fallback){
    var sec=document.getElementById(secId); if(!sec)return;
    var h=sec.querySelector('.hw-sec'); if(!h)return;
    /* Home Sports widget: headings are just the sport name — never list the picked teams here. */
    h.textContent=emoji+' '+fallback;
  }
  secHead('homeSecYankees','\u26BE','mlb','Baseball');
  secHead('homeSecNba','\uD83C\uDFC0','nba','Basketball');
  secHead('homeSecNfl','\uD83C\uDFC8','nfl','Football');
})();

;

/* Nov 13 fixes D — Faith Daily Prayer toggle (Home widget only) + Bet sport picker filter.
   The parlays / cheat sheet renderers rebuild #parlayList and
   #betSimGames as flat blocks headed by a .brk-conf league heading;
   this filter shows only the picked league's block in each list and
   re-applies whenever the renderers replace the content. */
(function(){
  var pt=document.getElementById('homePrayerToggle'),pp=document.getElementById('homePrayer');
  if(pt&&pp)pt.addEventListener('click',function(){var open=pp.hidden;pp.hidden=!open;pt.setAttribute('aria-expanded',open?'true':'false');pt.textContent='🙏 Daily Prayer';});
  var panel=document.getElementById('sport-betsim'); if(!panel)return;
  var prompt=document.getElementById('betSportPrompt');
  function leagueOf(txt){txt=String(txt||'').toUpperCase();if(txt.indexOf('NBA')>-1)return 'nba';if(txt.indexOf('NFL')>-1)return 'nfl';if(txt.indexOf('NHL')>-1)return 'nhl';return null;}
  function filterBox(box){
    if(!box)return; var pick=panel.getAttribute('data-pick')||''; var cur=null;
    Array.prototype.forEach.call(box.children,function(el){
      if(el.classList&&el.classList.contains('brk-conf'))cur=leagueOf(el.textContent);
      el.style.display=(!pick||cur===pick)?'':'none';
    });
  }
  function apply(){filterBox(document.getElementById('parlayList'));filterBox(document.getElementById('betSimGames'));}
  panel.addEventListener('click',function(e){
    var b=e.target; while(b&&b!==panel&&!(b.classList&&b.classList.contains('betsport-btn')))b=b.parentNode;
    if(!b||b===panel||!b.getAttribute)return;
    var pick=b.getAttribute('data-betsport'); if(pick==null)return;
    if(pick==='all')pick='';
    else if(pick===(panel.getAttribute('data-pick')||''))pick='';
    panel.setAttribute('data-pick',pick);
    panel.querySelectorAll('.betsport-btn').forEach(function(x){var k=x.getAttribute('data-betsport');x.setAttribute('aria-pressed',(pick===''&&k==='all')||(pick!==''&&k===pick)?'true':'false');});
    if(prompt)prompt.hidden=true;
    apply();
  });
  ['parlayList','betSimGames'].forEach(function(id){
    var box=document.getElementById(id); if(!box)return;
    new MutationObserver(apply).observe(box,{childList:true});
  });
  apply();
})();

;

/* MLB standings (final) — ESPN, with League / Divisions toggle.
   Logos from the ESPN abbreviation slug; a missing logo hides itself. */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  function statMap(e){var m={};(e.stats||[]).forEach(function(s){m[s.name]=s;});return m;}
  function sv(m,k){var s=m[k];return s?(s.displayValue!=null?s.displayValue:''):'';}
  function fmtPct(s){if(!s)return'';var v=s.displayValue||'';if(v.charAt(0)==='0'&&v.charAt(1)==='.')v=v.slice(1);return v;}
  var FAVS=(window.__dnTeams?window.__dnTeams.favs('mlb'):{});
  var CONF={al:null,nl:null},DIVS=null;
  function render(entries,divMode){
    entries.sort(function(a,b){var sa=statMap(a),sb=statMap(b);return (parseFloat((sb.winPercent||{}).value)||0)-(parseFloat((sa.winPercent||{}).value)||0)||(parseFloat((sb.wins||{}).value)||0)-(parseFloat((sa.wins||{}).value)||0)||(parseFloat((sa.losses||{}).value)||0)-(parseFloat((sb.losses||{}).value)||0);});
    var h='<table class="stable"><thead><tr><th>Team</th><th></th><th>W</th><th>L</th><th>PCT</th><th>GB</th></tr></thead><tbody>';
    entries.forEach(function(e,i){
      var m=statMap(e),t=e.team||{};
      var gb=sv(m,'gamesBehind')||'-';if(gb!==''&&parseFloat(gb)===0)gb='-';
      var rank=String(i+1);
      var hl=FAVS[String(t.id||'')]?' class="hl"':'';
      var logo=t.abbreviation?'<img src="https://a.espncdn.com/i/teamlogos/mlb/500/'+esc(String(t.abbreviation).toLowerCase())+'.png" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'';
      var stTxt=sv(m,'wins')+'-'+sv(m,'losses')+' \u00b7 '+fmtPct(m.winPercent)+(gb&&gb!=='-'?' \u00b7 '+gb+' GB':' \u00b7 Leader');
      h+='<tr data-team-id="'+esc(String(t.id||''))+'" data-league="mlb" data-team-name="'+esc(t.name||t.shortDisplayName||'')+'" data-stats="'+esc(stTxt)+'"'+hl+'><td class="rank">'+esc(rank)+'</td><td class="team">'+logo+esc(t.name||t.shortDisplayName||'')+(FAVS[String(t.id||'')]?' <span class="star">\u2605</span>':'')+'</td><td>'+esc(sv(m,'wins'))+'</td><td>'+esc(sv(m,'losses'))+'</td><td>'+esc(fmtPct(m.winPercent))+'</td><td>'+esc(gb)+'</td></tr>';
    });
    return h+'</tbody></table>';
  }
  function drawConf(){[['al','mlbStandingsAL','mlbAlStatus'],['nl','mlbStandingsNL','mlbNlStatus']].forEach(function(c){var es=CONF[c[0]];if(!es)return;var b=document.getElementById(c[1]);var s=document.getElementById(c[2]);if(b){b.innerHTML=render(es);if(s)s.textContent='';}});}
  function drawDivs(){var b=document.getElementById('mlbDivisions');var s=document.getElementById('mlbDivStatus');if(!b||!DIVS)return;b.innerHTML=DIVS.map(function(dv){return '<h3 class="div-h">'+esc(dv.name)+'</h3>'+render(dv.entries,true);}).join('');if(s)s.textContent='';}
  fetchJSON('https://site.api.espn.com/apis/v2/sports/baseball/mlb/standings').then(function(d){(d.children||[]).forEach(function(ch){var es=(ch.standings&&ch.standings.entries)||[];if(!es.length)return;CONF[(ch.name||'').indexOf('American')>-1?'al':'nl']=es;});if(!CONF.al){var s=document.getElementById('mlbAlStatus');if(s)s.textContent='Standings unavailable right now.';}if(!CONF.nl){var s2=document.getElementById('mlbNlStatus');if(s2)s2.textContent='Standings unavailable right now.';}drawConf();}).catch(function(){['mlbAlStatus','mlbNlStatus'].forEach(function(id){var e=document.getElementById(id);if(e)e.textContent='Couldn\u2019t load standings right now \u2014 reload to try again.';});});
  fetchJSON('https://site.api.espn.com/apis/v2/sports/baseball/mlb/standings?level=3').then(function(d){var out=[];(d.children||[]).forEach(function(ch){(ch.children||[]).forEach(function(dv){var es=(dv.standings&&dv.standings.entries)||[];if(es.length)out.push({name:dv.name||'',entries:es});});});if(out.length){DIVS=out;drawDivs();}else{var s=document.getElementById('mlbDivStatus');if(s)s.textContent='Divisions unavailable right now.';}}).catch(function(){var s=document.getElementById('mlbDivStatus');if(s)s.textContent='Couldn\u2019t load divisions right now \u2014 reload to try again.';});
  document.querySelectorAll('[data-std^="mlb:"]').forEach(function(b){b.addEventListener('click',function(){var mode=b.getAttribute('data-std').split(':')[1];document.querySelectorAll('[data-std^="mlb:"]').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');});var cc=document.getElementById('mlbConfCard'),dc=document.getElementById('mlbDivCard');if(cc)cc.hidden=(mode==='div');if(dc)dc.hidden=(mode!=='div');});});
})();

;

/* MLB scoreboard — ALL teams (ESPN league scoreboard), favorites first.
   Added with the all-teams scoreboard update: the Baseball page used to
   have standings only. Yesterday / Today / Upcoming tabs like the other
   sport pages; live games first inside each favorite group; the Yankees
   (or the visitor's My Teams MLB picks) are pinned on top. In the
   off-season every bucket is honestly empty — no invented games. */
(function(){
  var FAVS=(window.__dnTeams?window.__dnTeams.favs('mlb'):{'10':1});
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function fetchJSON(u){var ac=('AbortController' in window)?new AbortController():null;var to=ac?setTimeout(function(){ac.abort();},10000):null;return fetch(u,ac?{signal:ac.signal}:undefined).then(function(r){if(to)clearTimeout(to);if(!r.ok)throw new Error(r.status);return r.json();},function(e){if(to)clearTimeout(to);throw e;});}
  var dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etKey(iso){var d=new Date(iso);return isNaN(d)?'':dayFmt.format(d);}
  function todayKey(){return dayFmt.format(new Date());}
  function keyPlus(baseKey,n){var p=baseKey.split('-');var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+n));function z(x){return (x<10?'0':'')+x;}return d.getUTCFullYear()+'-'+z(d.getUTCMonth()+1)+'-'+z(d.getUTCDate());}
  function timeStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});}
  function dateStr(iso){var d=new Date(iso);if(isNaN(d))return'';return d.toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'});}
  function norm(ev){
    var comp=(ev.competitions||[])[0];if(!comp)return null;
    var st=(comp.status&&comp.status.type)||{};
    var spread='';
    if(comp.odds&&comp.odds.length){spread=comp.odds[0].details||comp.odds[0].summary||'';}
    var ml=null;(comp.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    var teams=(comp.competitors||[]).map(function(c){
      var s=c.score,sv=null;
      if(s!=null){sv=(typeof s==='object')?(s.displayValue||(s.value!=null?String(Math.round(s.value)):'')):String(s);}
      var rec='';if(c.records&&c.records.length)rec=c.records[0].summary||'';
      var t=c.team||{};
      var logo=t.logo||'';if(!logo&&t.logos&&t.logos.length)logo=t.logos[0].href||'';
      return{id:String(t.id||''),abbr:t.abbreviation||'',name:t.shortDisplayName||t.name||'',full:t.displayName||'',logo:logo,score:sv,winner:!!c.winner,homeAway:c.homeAway||'',record:rec,color:t.color||''};
    });
    var link='';(ev.links||[]).forEach(function(l){if(!link&&l.href&&l.href.indexOf('https://www.espn.com/mlb/game/')===0)link=l.href;});
    return{id:String(ev.id||''),date:ev.date||comp.date||'',state:st.state||'',detail:st.detail||st.shortDetail||'',displayClock:(comp.status&&comp.status.displayClock)||'',venue:(comp.venue&&comp.venue.fullName)||'',teams:teams,link:link,spread:spread,ml:ml};
  }
  function logoHtml(t){
    var ab=esc(t.abbr||'MLB');
    if(t.logo)return '<img src="'+esc(t.logo)+'" data-abbr="'+ab+'" data-league="mlb" data-size="g" alt="'+ab+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
    if(t.abbr)return '<img src="https://a.espncdn.com/i/teamlogos/mlb/500/'+esc(String(t.abbr).toLowerCase())+'.png" data-abbr="'+ab+'" data-league="mlb" data-size="g" alt="'+ab+' logo" loading="eager" decoding="async" onerror="window.__logoErr&&__logoErr(this)">';
    return '<span class="tlogo-fb g">MLB</span>';
  }
  function teamCell(t,opp,g){
    var h='<div class="ateam">'+logoHtml(t);
    h+=(t.abbr?'<span class="abbr">'+esc(t.abbr)+(FAVS[t.id]?' <span class="star" aria-label="favorite">★</span>':'')+'</span>':'')+'<span class="an">'+esc(t.name)+'</span>';
    h+='</div>';
    return h;
  }
  function sideVal(t,g){
    if(g.state!=='pre'&&t.score!=null&&t.score!=='')return '<div class="aside score'+((g.state==='post'&&!t.winner)?' lost':'')+'">'+esc(t.score)+'</div>';
    return '<div class="aside">'+esc(t.record||'')+'</div>';
  }
  function gameRow(g,bucket){
    var away=g.teams.filter(function(t){return t.homeAway==='away';})[0]||g.teams[0]||{};
    var home=g.teams.filter(function(t){return t.homeAway==='home';})[0]||g.teams[1]||{};
    var center='',sub='';
    if(g.state==='in'){center='<span class="live">● LIVE</span>';sub=esc(g.detail||'Live')+(g.displayClock?' · '+esc(g.displayClock):'');}
    else if(g.state==='post'){center='Final';sub=esc(dateStr(g.date));}
    else{center=esc(timeStr(g.date));sub=esc(dateStr(g.date));}
    var status=center+(sub?' · '+sub:'');
    var inner='<div class="ag-top"><span>'+status+'</span><span class="ag-lg">'+'MLB'+'</span></div>'+'<div class="ag-main"><div class="ag-side">'+teamCell(away,home,g)+sideVal(away,g)+'</div>'+'<div class="acenter"><div class="at ag-vs">vs</div>'+(window.__dnFx?window.__dnFx.winLine(g,away,home):'')+'</div>'+'<div class="ag-side">'+teamCell(home,away,g)+sideVal(home,g)+'</div></div>';
    var fx=window.__dnFx?' class="agame agame-fx" style="'+window.__dnFx.grad(away,home)+'"':' class="agame"';
    return '<div'+fx+' role="button" tabindex="0" aria-expanded="false" data-game-id="'+esc(g.id)+'" data-league="mlb" data-state="'+esc(g.state)+'" data-away="'+esc(away.abbr)+'" data-home="'+esc(home.abbr)+'" data-link="'+esc(g.link||'')+'" aria-label="'+esc((away.full||away.name)+' at '+(home.full||home.name))+'. Tap for stats">'+inner+'</div>';
  }
  function isFav(g){return g.teams.some(function(t){return !!FAVS[t.id];});}
  function stateRank(g){return g.state==='in'?0:(g.state==='pre'?1:2);}
  function sortGames(list){return list.sort(function(a,b){var d=(isFav(a)?0:1)-(isFav(b)?0:1);if(d)return d;d=stateRank(a)-stateRank(b);if(d)return d;return new Date(a.date)-new Date(b.date);});}
  /* Favorites: only ONE upcoming game per favorite team — the
     earliest one (the list is already favorites-first, by date).
     Extra upcoming games for the same favorite are dropped so they
     don't stack up before the other teams' games load; games with
     no favorite in them are never limited. A game between two
     favorites counts for both teams. */
  function oneUpcomingPerFav(list){
    var seen={};
    return list.filter(function(g){
      var favIds=g.teams.filter(function(t){return !!FAVS[t.id];}).map(function(t){return t.id;});
      if(!favIds.length)return true;
      if(favIds.some(function(id){return seen[id];}))return false;
      favIds.forEach(function(id){seen[id]=1;});
      return true;
    });
  }
  var buckets={yesterday:[],today:[],upcoming:[]};
  var curDay='today';
  var emptyMsg={yesterday:'No MLB games yesterday.',today:'No MLB games today — tap Upcoming for the next games.',upcoming:'No upcoming MLB games found right now.'};
  function renderDay(){
    document.querySelectorAll('#view-sports [data-mlb-day]').forEach(function(b){b.setAttribute('aria-selected',b.getAttribute('data-mlb-day')===curDay?'true':'false');});
    var box=document.getElementById('mlbGames');if(!box)return;
    var st=document.getElementById('mlbLiveStatus');
    var list=buckets[curDay]||[];
    if(list.length)box.innerHTML=list.map(function(g){return gameRow(g,curDay);}).join('');
    else box.innerHTML='<p class="anone">'+emptyMsg[curDay]+'</p>';
    
  }
  document.querySelectorAll('#view-sports [data-mlb-day]').forEach(function(b){b.addEventListener('click',function(){curDay=b.getAttribute('data-mlb-day');renderDay();});});
  var loading=false;
  function loadGames(){
    if(loading)return;loading=true;
    var tk=todayKey();
    var keys=[keyPlus(tk,-1),tk,keyPlus(tk,1),keyPlus(tk,2),keyPlus(tk,3),keyPlus(tk,4),keyPlus(tk,5),keyPlus(tk,6)];
    var ps=keys.map(function(k){return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard?dates='+k.replace(/-/g,'')).catch(function(){return null;});});
    Promise.all(ps).then(function(sbs){
      loading=false;
      var anyOk=sbs.slice(0,keys.length).some(function(sb){return !!sb;});
      var byId={},order=[];
      sbs.slice(0,keys.length).forEach(function(sb){((sb&&sb.events)||[]).forEach(function(ev){var g=norm(ev);if(!g||!g.id)return;if(!byId[g.id])order.push(g.id);byId[g.id]=g;});});
      var errEl=document.getElementById('mlbLiveErr');
      if(!anyOk){if(errEl)errEl.hidden=false;return;}
      if(errEl)errEl.hidden=true;
      var all=order.map(function(id){return byId[id];});
      var yk=keyPlus(tk,-1),upEnd=keyPlus(tk,6);
      buckets.yesterday=sortGames(all.filter(function(g){return etKey(g.date)===yk;}));
      buckets.today=sortGames(all.filter(function(g){return etKey(g.date)===tk;}));
      buckets.upcoming=oneUpcomingPerFav(sortGames(all.filter(function(g){return g.state==='pre'&&etKey(g.date)>tk&&etKey(g.date)<=upEnd;})));
      renderDay();
      var stamp=document.getElementById('mlbLiveStamp');
      if(stamp)stamp.textContent='Live data: ESPN · All MLB teams · Your favorites first · Times in Eastern · Updated '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    }).catch(function(){loading=false;var e=document.getElementById('mlbLiveErr');if(e)e.hidden=false;});
  }
  /* Launch speed (Dec 1, 2026): tab-only loads wait for idle
     or the tab opening, so they don't compete with first
     paint. Opening the tab starts them immediately. */
  var __mlbStarted=false,__mlbWatch=null;
  function __startmlb(){if(__mlbStarted)return;__mlbStarted=true;if(__mlbWatch){clearInterval(__mlbWatch);__mlbWatch=null;}loadGames();}
  function __chkmlb(){var v=document.getElementById('view-sports');if(v&&v.classList.contains('pg-on'))__startmlb();}
  __mlbWatch=setInterval(__chkmlb,2500);__chkmlb();
  if(window.requestIdleCallback)requestIdleCallback(__startmlb,{timeout:1500});else setTimeout(__startmlb,1500);
  setInterval(loadGames,60000);
})();

;

/* ============================================================
   AUTOMATIC BREAKING NEWS + DATE-DRIVEN POP-UPS (Nov 13)
   - The News tab's Breaking News section and the automatic
     full-screen takeover are fed by breaking.json, refreshed
     every 5 minutes by the "Breaking news" GitHub Action
     (FAA NAS Status + any 2 of NPR / BBC / CNN / AP / Reuters
     carrying the same tight major-event pattern; items expire
     in 3 hours, then stay in the section for a 6-hour grace
     period marked EXPIRED \u2014 never as a takeover \u2014 and are
     dropped completely after that). TIERED SEVERITY (v2): severity "massive"
     (nationwide ground stop, national emergency, major
     disaster) fires this full-screen takeover; severity
     "significant" appears ONLY in the Breaking News section
     on the News tab — it never pops up.
   - The manual BREAKING_NEWS_ON takeover above stays as Derek's
     override and is mirrored in the section while it is on.
   - Local severe weather keeps firing from live NWS alerts via
     the severe-weather script — unchanged, and it is never
     stacked under these pop-ups.
   - DATE_POPUPS is the extensible list of date-driven pop-ups:
     add another entry with a when() test the same way.
   ============================================================ */
(function(){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function anyOverlayOpen(){var a=document.getElementById('severeOverlay'),b=document.getElementById('breakingOverlay');return !!((a&&a.classList.contains('open'))||(b&&b.classList.contains('open')));}
  function fmtTime(iso){try{var d=new Date(iso);if(isNaN(d))return '';return d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}catch(e){return '';}}
  /* Still-active status — read live from breaking.json on every load:
     the confirmation time is the feed's own updated_at (the Action
     re-checks every 5 minutes while an item is live) and the sources
     are the item's own source field. Nothing here is hard-coded. */
  function stillActiveHTML(d){
    var it=(d&&d.item)||{};
    var when='';try{var ud=new Date(d&&d.updated_at);if(!isNaN(ud))when=ud.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});}catch(e){}
    var src=esc(it.source||'Verified reports');
    return '<p class="brk-active">\uD83D\uDFE2 Still active — last confirmed '+(when?esc(when)+' ET':'just now')+' · Sources: '+src+'</p>';
  }

  /* Expired grace period: an item that has stopped being active
     stays listed here for 6 more hours, marked Expired \u2014 it is a
     record only and NEVER fires the takeover (maybeTakeover uses
     freshItem only, which expired items fail). The grace window
     comes from breaking.json's grace_until when the feed provides
     it, else from expires_at + 6 hours. After the window the item
     is not rendered at all. */
  function expiredStatusHTML(d){
    var it=(d&&d.item)||{};
    var when=fmtTime(d.expired_at||d.expires_at||d.updated_at);
    var src=esc(it.source||'Verified reports');
    return '<p class="brk-expired-note">Expired \u2014 no longer active'+(when?(' \u00b7 Ended '+esc(when)):'')+' \u00b7 Sources: '+src+'</p>';
  }
  function expiredItem(d){
    if(!d||!d.item||!d.item.id||!d.item.title)return null;
    if(freshItem(d))return null;
    var now=Date.now(),graceEnd=NaN;
    if(d.grace_until)graceEnd=Date.parse(d.grace_until);
    if(isNaN(graceEnd)&&d.expires_at){var ex=Date.parse(d.expires_at);if(!isNaN(ex))graceEnd=ex+6*3600*1000;}
    if(isNaN(graceEnd)&&d.active===false&&d.updated_at){var up2=Date.parse(d.updated_at);if(!isNaN(up2))graceEnd=up2+6*3600*1000;}
    if(isNaN(graceEnd)||now>graceEnd)return null;
    return d.item;
  }

  /* ---------- Breaking News section (News tab) ---------- */
  var secBody=document.getElementById('breakingSectionBody');
  function manualItemHTML(){
    var titleEl=document.getElementById('breakingTitle');
    if(!window.__dnManualBreaking||!titleEl)return '';
    return '<span class="brk-live">Live now</span><p class="brk-title">'+esc(titleEl.textContent)+'</p>'
      +'<p class="brk-fact">All departing flights at U.S. airports are halted under an FAA nationwide ground stop.</p>'
      +'<div class="brk-more" hidden>'
      +'<p class="brk-fact">The FAA issued a nationwide ground stop on Friday afternoon, November 13, 2026, halting all departing flights at U.S. airports. The cause, per Transportation Secretary Sean Duffy, is a communications issue at Air Route Traffic Control Centers. More than 7,800 flights were delayed or cancelled as of 4:45 PM Eastern.</p>'
      +'<p class="brk-fact"><strong>Flying today?</strong> Check with your airline before going to the airport.</p>'
      +'<p class="brk-src">Source: FAA advisory, reported by national outlets · November 13, 2026</p>'
      +'</div>'
      +'<button type="button" class="brk-toggle" aria-expanded="false">Read more \u25be</button>';
  }
  function autoItemHTML(d,expired){
    var it=d.item;
    var sev=it.severity||d.severity||'massive';
    var badge=expired
      ?'<span class="brk-live brk-expired-badge">Expired</span>'
      :((sev==='significant')
      ?'<span class="brk-live" style="background:#2563eb">Developing</span>'
      :'<span class="brk-live">Live now</span>');
    var h=badge+'<p class="brk-title">'+esc(it.title)+'</p>'+(expired?expiredStatusHTML(d):stillActiveHTML(d));
    /* Summary up top (one or two lines); the full read sits behind
       the Read more drop-down. */
    var summary=it.what||it.means||'';
    if(summary)h+='<p class="brk-fact">'+esc(summary)+'</p>';
    var full='';
    if(it.what&&it.means)full+='<p class="brk-fact"><strong>What it means:</strong> '+esc(it.means)+'</p>';
    if(it.do)full+='<p class="brk-fact"><strong>What to do:</strong> '+esc(it.do)+'</p>';
    var src=esc(it.source||'Verified reports');var when=fmtTime(d.first_seen||d.updated_at);
    full+='<p class="brk-src">Source: '+(it.source_url?('<a href="'+esc(it.source_url)+'" target="_blank" rel="noopener">'+src+'</a>'):src)+(when?(' · First reported '+esc(when)):'')+'</p>';
    if(it.means||it.do)h+='<div class="brk-more" hidden>'+full+'</div><button type="button" class="brk-toggle" aria-expanded="false">Read more \u25be</button>';
    else h+=full;
    return expired?('<div class="brk-expired">'+h+'</div>'):h;
  }
  function freshItem(d){
    if(!d||d.active!==true||!d.item||!d.item.id||!d.item.title)return null;
    var now=Date.now();
    if(d.expires_at){var ex=Date.parse(d.expires_at);if(!isNaN(ex)&&ex<now)return null;}
    if(d.updated_at){var up=Date.parse(d.updated_at);if(!isNaN(up)&&now-up>6*3600*1000)return null;}
    return d.item;
  }
  function renderSection(d){
    if(!secBody)return;
    var parts=[];
    var it=freshItem(d);
    if(it&&!(window.__dnManualBreaking&&window.__dnManualBreaking.id===it.id))parts.push(autoItemHTML(d,false));
    var expIt=expiredItem(d);
    if(expIt&&!(window.__dnManualBreaking&&window.__dnManualBreaking.id===expIt.id))parts.push(autoItemHTML(d,true));
    var secEl=document.getElementById('breakingSection');if(secEl)secEl.classList.toggle('is-expired',!!expIt&&!it);
    var man=manualItemHTML();if(man)parts.push(man);
    var secEl2=document.getElementById('breakingSection');
    if(secEl2)secEl2.hidden=!parts.length;
    if(parts.length){secBody.innerHTML=parts.join('<hr style="border:0;border-top:1px solid var(--border);margin:14px 0">');
      secBody.querySelectorAll('.brk-toggle').forEach(function(btn){
        var more=btn.previousElementSibling;
        if(!more||!more.classList.contains('brk-more'))return;
        btn.addEventListener('click',function(){
          var open=more.hidden;
          more.hidden=!open;
          btn.setAttribute('aria-expanded',open?'true':'false');
          btn.textContent=open?'Show less \u25b4':'Read more \u25be';
        });
      });
      return;}
    secBody.innerHTML='';
  }

  /* ---------- Automatic takeover from breaking.json ---------- */
  var autoOverlay=document.getElementById('autoBreakingOverlay');
  function closeAuto(){
    if(!autoOverlay)return;
    autoOverlay.classList.remove('open');autoOverlay.setAttribute('aria-hidden','true');
    if(!anyOverlayOpen())document.body.classList.remove('severe-locked');
  }
  if(autoOverlay){
    var ac=document.getElementById('autoBreakingClose');if(ac)ac.addEventListener('click',closeAuto);
  }
  function maybeTakeover(d){
    /* Expired-grace items never reach the takeover: freshItem is
       null for them (not active, or past expires_at). */
    var it=freshItem(d);if(!it||!autoOverlay)return;
    /* Tiered severity (v2): only "massive" gets the full-screen
       takeover. "significant" items live in the News tab's Breaking
       News section only — no pop-up. A missing severity (pre-v2
       breaking.json) counts as massive, as before. */
    var sev=it.severity||d.severity||'massive';
    if(sev!=='massive')return;
    if(window.__dnManualBreaking&&window.__dnManualBreaking.id===it.id)return; /* manual pop-up already covers it */
    try{if(sessionStorage.getItem('dn-auto-breaking-dismissed')===it.id)return;}catch(e){}
    setTimeout(function(){
      if(anyOverlayOpen()||autoOverlay.classList.contains('open'))return;
      var body=document.getElementById('autoBreakingBody');if(!body)return;
      document.getElementById('autoBreakingTitle').textContent=it.title;
      var h=stillActiveHTML(d);
      if(it.what)h+='<p><strong>What happened:</strong> '+esc(it.what)+'</p>';
      if(it.means)h+='<p><strong>What it means for you:</strong> '+esc(it.means)+'</p>';
      if(it.do)h+='<p class="sev-do"><strong>What to do:</strong> '+esc(it.do)+'</p>';
      var when=fmtTime(d.first_seen||d.updated_at);
      h+='<p class="brk-src" style="color:#5a6b72;font-size:12.5px">Source: '+esc(it.source||'Verified reports')+(when?(' · '+esc(when)):'')+'</p>';
      h+='<button class="severe-close2" id="autoBreakingClose2" type="button">Got it — close</button>';
      body.innerHTML=h;
      var c2=document.getElementById('autoBreakingClose2');if(c2)c2.addEventListener('click',closeAuto);
      var closeBtn=document.getElementById('autoBreakingClose');
      if(closeBtn)closeBtn.onclick=function(){try{sessionStorage.setItem('dn-auto-breaking-dismissed',it.id);}catch(e){}closeAuto();};
      if(c2)c2.addEventListener('click',function(){try{sessionStorage.setItem('dn-auto-breaking-dismissed',it.id);}catch(e){}});
      autoOverlay.classList.add('open');autoOverlay.setAttribute('aria-hidden','false');
      document.body.classList.add('severe-locked');
    },900);
  }
  if(secBody||autoOverlay){
    fetch('breaking.json?ts='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('bad');return r.json();}).then(function(d){renderSection(d);maybeTakeover(d);}).catch(function(){renderSection(null);});
  }

  /* ---------- Date-driven pop-ups (extensible) ---------- */
  function electionDayFor(year){
    var nov1=new Date(year,10,1);
    var firstMonday=1+((1-nov1.getDay())+7)%7; /* date of the first Monday in November */
    return new Date(year,10,firstMonday+1);    /* the Tuesday right after it */
  }
  var DATE_POPUPS=[
    {id:'election-day',
     when:function(d){var e=electionDayFor(d.getFullYear());return d.getFullYear()===e.getFullYear()&&d.getMonth()===e.getMonth()&&d.getDate()===e.getDate();},
     kicker:'\ud83d\uddf3\ufe0f Election Day — Today',
     title:'VOTE! It\u2019s Election Day \ud83d\uddf3\ufe0f',
     body:'<p><strong>Today is Election Day</strong> — polls are open today, and your vote helps decide who represents you and your community.</p>'
       +'<p><strong>Why it matters:</strong> it is not just the top of the ticket. Local and national offices on today&rsquo;s ballot shape schools, roads, taxes, public safety and the services your town uses every day — and local races are often decided by a handful of votes.</p>'
       +'<p class="sev-do"><strong>Before you go:</strong> check your polling place and its hours with your state or county election office, or at <strong>vote.gov</strong>, and bring any ID your state asks for. If you are in line when polls close, stay in line — you can still vote.</p>'}
  ];
  window.__dnDatePopups={electionDayFor:electionDayFor,list:DATE_POPUPS};
  var civicOverlay=document.getElementById('civicOverlay');
  function closeCivic(){if(!civicOverlay)return;civicOverlay.classList.remove('open');civicOverlay.setAttribute('aria-hidden','true');if(!anyOverlayOpen()&&!(autoOverlay&&autoOverlay.classList.contains('open')))document.body.classList.remove('severe-locked');}
  if(civicOverlay){
    var cc=document.getElementById('civicClose');if(cc)cc.addEventListener('click',closeCivic);
    var testVote=false;try{testVote=(window.__dnTest==='vote');}catch(e){}
    var nowD=new Date();
    var hit=null;
    for(var i=0;i<DATE_POPUPS.length;i++){try{if(DATE_POPUPS[i].when(nowD)){hit=DATE_POPUPS[i];break;}}catch(e){}}
    if(!hit&&testVote)hit=DATE_POPUPS[0];
    if(hit){
      var key='dn-civic-dismissed-'+hit.id+'-'+nowD.getFullYear()+'-'+(nowD.getMonth()+1)+'-'+nowD.getDate();
      var seen=false;try{seen=sessionStorage.getItem(key)==='1';}catch(e){}
      if(!seen||testVote){
        setTimeout(function(){
          if(anyOverlayOpen()||(autoOverlay&&autoOverlay.classList.contains('open'))||civicOverlay.classList.contains('open'))return;
          document.getElementById('civicKicker').textContent=hit.kicker;
          document.getElementById('civicTitle').textContent=hit.title;
          var body=document.getElementById('civicBody');
          body.innerHTML=hit.body+'<button class="severe-close2" id="civicClose2" type="button">Got it — close</button>';
          var c2=document.getElementById('civicClose2');if(c2)c2.addEventListener('click',function(){try{sessionStorage.setItem(key,'1');}catch(e){}closeCivic();});
          var cx=document.getElementById('civicClose');if(cx)cx.onclick=function(){try{sessionStorage.setItem(key,'1');}catch(e){}closeCivic();};
          civicOverlay.classList.add('open');civicOverlay.setAttribute('aria-hidden','false');
          document.body.classList.add('severe-locked');
        },1600);
      }
    }
  }
})();

;

/* Red live/new dots — driven by live data, clear on view (Nov 13).
   Sports: ESPN scoreboard state "in" per league. Weather: active NWS
   alerts for the visitor's location. Home: active breaking.json item or
   an NSCSD closing/delay. News: headline signature vs. last seen (stored
   per visitor). Faith: a new day = a new verse. Christmas: final-week /
   Christmas Day milestone, once per day until opened. */
(function(){
  var LS='dn-dots-seen-v1';
  function load(){try{return JSON.parse(localStorage.getItem(LS)||'{}')||{};}catch(e){return{};}}
  function save(s){try{localStorage.setItem(LS,JSON.stringify(s));}catch(e){}}
  var seen=load();
  var nav={home:false,weather:false,news:false,sports:false,faith:false,christmas:false};
  var sport={baseball:false,basketball:false,football:false,hockey:false,ufc:false,boxing:false,syracuse:false};
  var bet={nba:false,nfl:false,nhl:false};
  function activeTab(){var el=document.querySelector('.bottomnav .tab[aria-selected="true"]');return el?el.getAttribute('data-go'):'home';}
  function render(){
    var act=activeTab();
    document.querySelectorAll('[data-navdot]').forEach(function(d){var k=d.getAttribute('data-navdot');d.classList.toggle('on',!!nav[k]&&act!==k);});
    document.querySelectorAll('[data-sportdot]').forEach(function(d){d.classList.toggle('on',!!sport[d.getAttribute('data-sportdot')]);});
    document.querySelectorAll('[data-betdot]').forEach(function(d){d.classList.toggle('on',!!bet[d.getAttribute('data-betdot')]);});
  }
  function markSeen(tab){
    if(tab==='news'){var sig=newsSig();if(sig){seen.newsSig=sig;save(seen);}nav.news=false;}
    if(tab==='faith'){seen.faithDay=dayStr(new Date());save(seen);nav.faith=false;}
    if(tab==='christmas'){seen.xmasDay=dayStr(new Date());save(seen);nav.christmas=false;}
    if(tab==='weather'){nav.weather=false;}
    if(tab==='home'){nav.home=false;}
    render();
  }
  function dayStr(d){return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
  function fj(u){return fetch(u,{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();}).catch(function(){return null;});}
  function anyLive(d,syracuseOnly){
    if(!d||!d.events)return false;
    for(var i=0;i<d.events.length;i++){var ev=d.events[i];var comps=ev.competitions||[];for(var j=0;j<comps.length;j++){var st=comps[j].status&&comps[j].status.type;if(st&&st.state==='in'){if(!syracuseOnly)return true;var cs=comps[j].competitors||[];if(cs.some(function(c){return String((c.team||{}).id||'')==='183';}))return true;}}}
    return false;
  }
  var API='https://site.api.espn.com/apis/site/v2/sports/';
  function checkSports(){
    var jobs=[
      ['basketball',API+'basketball/nba/scoreboard'],
      ['football',API+'football/nfl/scoreboard'],
      ['hockey',API+'hockey/nhl/scoreboard'],
      ['baseball',API+'baseball/mlb/scoreboard'],
      ['ufc',API+'mma/ufc/scoreboard'],
      ['boxing',API+'boxing/scoreboard'],
      ['syracuse',API+'football/college-football/scoreboard?groups=1&limit=100'],
      ['syracuse',API+'basketball/mens-college-basketball/scoreboard?groups=2&limit=100']
    ];
    var done=0;
    jobs.forEach(function(job){
      fj(job[1]).then(function(d){
        sport[job[0]]=job[0]==='syracuse'?(sport.syracuse||anyLive(d,true)):anyLive(d);
        if(job[0]==='basketball')bet.nba=sport.basketball;
        if(job[0]==='football')bet.nfl=sport.football;
        if(job[0]==='hockey')bet.nhl=sport.hockey;
        done++;
        if(done===jobs.length){
          var par=document.getElementById('parlayList');
          nav.sports=!!(sport.baseball||sport.basketball||sport.football||sport.hockey||sport.ufc||sport.boxing||sport.syracuse);
          render();
        }
      });
    });
  }
  function checkWeatherHome(){
    var loc={lat:43.1713,lon:-76.1250};
    try{if(window.__dnLoc){var g=window.__dnLoc.get();if(g&&isFinite(g.lat)&&isFinite(g.lon))loc=g;}}catch(e){}
    fj('https://api.weather.gov/alerts/active?point='+loc.lat+','+loc.lon).then(function(d){
      var on=!!(d&&d.features&&d.features.length);
      if(activeTab()!=='weather')nav.weather=on;
      render();
    });
    fj('breaking.json').then(function(d){
      var on=!!(d&&d.active&&d.item);
      fj('closings.json').then(function(c){
        var closed=!!(c&&c.closings&&c.closings.length);
        if(activeTab()!=='home')nav.home=!!(on||closed||nav.weather);
        render();
      });
    });
  }
  function newsSig(){
    try{if(window.__dnNewsSig){var s=window.__dnNewsSig();if(s)return s;}}catch(e){}
    return '';
  }
  function checkNews(){
    var sig=newsSig();if(!sig)return;
    if(!seen.newsSig){seen.newsSig=sig;save(seen);return;}
    if(activeTab()==='news'){seen.newsSig=sig;save(seen);nav.news=false;}
    else nav.news=(sig!==seen.newsSig);
    render();
  }
  function checkFaithXmas(){
    var now=new Date(),today=dayStr(now);
    if(activeTab()==='faith'){seen.faithDay=today;save(seen);nav.faith=false;}
    else nav.faith=!!(seen.faithDay&&seen.faithDay!==today);
    if(!seen.faithDay){seen.faithDay=today;save(seen);nav.faith=false;}
    var xmas=new Date(now.getFullYear(),11,25);
    if(now>new Date(now.getFullYear(),11,26))xmas=new Date(now.getFullYear()+1,11,25);
    var days=Math.ceil((xmas-now)/864e5);
    var milestone=(days<=7);
    if(activeTab()==='christmas'){seen.xmasDay=today;save(seen);nav.christmas=false;}
    else nav.christmas=!!(milestone&&seen.xmasDay!==today);
    render();
  }
  document.querySelectorAll('.bottomnav .tab').forEach(function(b){b.addEventListener('click',function(){setTimeout(function(){markSeen(b.getAttribute('data-go'));},450);});});
  setInterval(function(){var act=activeTab();if(nav[act])markSeen(act);render();},3000);
  setTimeout(function(){checkSports();checkWeatherHome();checkFaithXmas();},2500);
  setTimeout(checkNews,6000);setTimeout(checkNews,20000);
  setInterval(checkSports,120000);
  setInterval(checkWeatherHome,300000);
  setInterval(checkNews,120000);
  setInterval(checkFaithXmas,60000);
  render();
})();

;

  /* Team detail sheet — tap a standings row to see a team's seasonal
     stats, upcoming games and last-5 form (ESPN team schedule). */
  (function(){
    var sheet=document.getElementById('teamSheet');if(!sheet)return;
    var curTeam={id:null,lg:null};
    var PATH={nba:'basketball/nba',nfl:'football/nfl',nhl:'hockey/nhl',mlb:'baseball/mlb',syr:'basketball/mens-college-basketball'};
    function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
    function fmtDay(iso){try{var d=new Date(iso);return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});}catch(e){return '';}}
    function fmtTime(iso){try{var d=new Date(iso);return d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});}catch(e){return '';}}
    function teamPropRow(r,res){
      var sub=res.vs+' · '+res.when+' · ';
      if(r.kind==='td'){
        sub+='season avg '+(r.td/r.gp).toFixed(1)+' TD/gm · '+r.td+' TD in '+r.gp+' games'+(r.backup&&r.backupNote?' · '+r.backupNote:'');
        return '<div class="parlay-leg"><span><b>'+esc(r.name)+'</b> — Anytime TD<span class="p-sub">'+esc(sub)+'</span></span><span class="p-prob">'+Math.round(r.prob*100)+'%</span></div>';
      }
      sub+='season avg '+r.avg+'/gm';
      return '<div class="parlay-leg"><span><b>'+esc(r.name)+'</b> — Over '+esc(String(r.line))+' '+esc(r.label)+'<span class="p-sub">'+esc(sub)+'</span></span><span class="p-prob">'+Math.round(r.prob*100)+'%</span></div>';
    }
    function close(){sheet.hidden=true;document.body.style.overflow='';}
    sheet.querySelectorAll('[data-team-close]').forEach(function(b){b.addEventListener('click',close);});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!sheet.hidden)close();});
    document.addEventListener('click',function(e){
      var tr=e.target.closest?e.target.closest('[data-team-open],tr[data-team-id]'):null;
      if(!tr)return;
      var id=tr.getAttribute('data-team-id'),lg=tr.getAttribute('data-league');
      if(!id||!lg||!PATH[lg])return;
      document.getElementById('teamSheetName').textContent=tr.getAttribute('data-team-name')||'Team';
      document.getElementById('teamSheetStats').textContent=tr.getAttribute('data-stats')||'';
      document.getElementById('teamSheetUpcoming').innerHTML='<p class="astatus">Loading upcoming games&hellip;</p>';
      document.getElementById('teamSheetForm').innerHTML='<p class="astatus">Loading recent form&hellip;</p>';
      curTeam={id:id,lg:lg};
      var ppBtn=document.getElementById('teamSheetPropsBtn'),ppBox=document.getElementById('teamSheetProps');
      if(ppBtn)ppBtn.setAttribute('aria-expanded','false');
      if(ppBox)ppBox.hidden=true;
      var ppList0=document.getElementById('teamSheetPropsList');if(ppList0){ppList0.innerHTML='';ppList0.dataset.loaded='';}
      var ppSt0=document.getElementById('teamSheetPropsStatus');if(ppSt0)ppSt0.textContent='Loading player props…';
      sheet.hidden=false;document.body.style.overflow='hidden';
      fetch('https://site.api.espn.com/apis/site/v2/sports/'+PATH[lg]+'/teams/'+encodeURIComponent(id)+'/schedule').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
        var evs=(d&&d.events)||[];
        function side(e){var c=(e.competitions||[])[0]||{};var mine=null,opp=null;(c.competitors||[]).forEach(function(x){if(String(x.team.id)===String(id)){mine=x;}else opp=x;});return{mine:mine,opp:opp,comp:c};}
        function oppName(e){var s=side(e);var t=s.opp&&s.opp.team;return t?(t.shortDisplayName||t.displayName||t.name||''):'Opponent';}
        function ha(e){var s=side(e);return s.mine&&s.mine.homeAway==='home'?'vs':'@';}
        var now=Date.now();
        var up=evs.filter(function(e){var c=(e.competitions||[])[0]||{};var st=c.status&&c.status.type;return !(st&&st.completed)&&new Date(e.date).getTime()>=now-3600000;}).sort(function(a,b){return new Date(a.date)-new Date(b.date);}).slice(0,5);
        var done=evs.filter(function(e){var c=(e.competitions||[])[0]||{};var st=c.status&&c.status.type;return st&&st.completed;}).sort(function(a,b){return new Date(b.date)-new Date(a.date);}).slice(0,5);
        var upEl=document.getElementById('teamSheetUpcoming');
        upEl.innerHTML=up.length?up.map(function(e){return '<div class="ts-game"><span>'+esc(fmtDay(e.date))+' · '+esc(fmtTime(e.date))+'</span><span><b>'+esc(ha(e)+' '+oppName(e))+'</b></span></div>';}).join(''):'<p class="astatus">No upcoming games listed right now.</p>';
        var fmEl=document.getElementById('teamSheetForm');
        if(!done.length){fmEl.innerHTML='<p class="astatus">No recent games found.</p>';return;}
        fmEl.innerHTML=done.map(function(e){var s=side(e);var ms=s.mine&&s.mine.score?parseFloat(s.mine.score.value):NaN,os=s.opp&&s.opp.score?parseFloat(s.opp.score.value):NaN;var w=!isNaN(ms)&&!isNaN(os)?(ms>os?'W':'L'):'—';var sc=(!isNaN(ms)&&!isNaN(os))?(' '+ms+'-'+os):'';return '<div class="ts-game"><span>'+esc(fmtDay(e.date))+'</span><span><b>'+esc(w+' '+ha(e)+' '+oppName(e)+sc)+'</b></span></div>';}).join('');
      }).catch(function(){
        document.getElementById('teamSheetUpcoming').innerHTML='<p class="astatus">Couldn\u2019t load upcoming games right now.</p>';
        document.getElementById('teamSheetForm').innerHTML='<p class="astatus">Couldn\u2019t load recent form right now.</p>';
      });
    });
    var propsBtn=document.getElementById('teamSheetPropsBtn');
    if(propsBtn)propsBtn.addEventListener('click',function(){
      var box=document.getElementById('teamSheetProps'),st=document.getElementById('teamSheetPropsStatus'),list=document.getElementById('teamSheetPropsList');
      if(!box)return;
      var open=box.hidden;
      box.hidden=!open;
      propsBtn.setAttribute('aria-expanded',open?'true':'false');
      if(!open||!curTeam.id||!curTeam.lg)return;
      if(list&&list.dataset.loaded===curTeam.lg+'-'+curTeam.id)return;
      
      if(list)list.innerHTML='';
      if(typeof window.__dnTeamProps!=='function'){return;}
      window.__dnTeamProps(curTeam.lg,curTeam.id).then(function(res){
        if(!res||!res.league){return;}
        if(!res.game||!res.rows||!res.rows.length){loadSeasonStats();return;}
        
        if(list)list.innerHTML=res.rows.map(function(r){return teamPropRow(r,res);}).join('');
        if(list)list.dataset.loaded=curTeam.lg+'-'+curTeam.id;
      }).catch(function(){});
      function loadSeasonStats(){
        if(typeof window.__dnTeamSeasonStats!=='function'){return;}
        window.__dnTeamSeasonStats(curTeam.lg,curTeam.id,PATH[curTeam.lg]).then(function(sr){
          if(!sr||!sr.rows||!sr.rows.length){
            if(st)st.textContent=curTeam.lg==='mlb'?'No MLB player props right now — the season starts Feb 19, 2027.':'No player props for the next game.';
            return;
          }
          
          if(list)list.innerHTML=sr.rows.map(function(r){
            return '<div class="parlay-leg"><span><b>'+esc(r.name)+'</b><span class="p-sub">'+esc(r.stats.map(function(x){return x.label+' '+x.avg+'/gm';}).join(' · '))+'</span></span></div>';
          }).join('');
          if(list)list.dataset.loaded=curTeam.lg+'-'+curTeam.id;
        }).catch(function(){});
      }
    });
  })();
  
/* Christmas Spirit Meter — rises as Christmas gets closer; visitor taps add a little extra, saved on their phone. */
(function(){
  var fill=document.getElementById('spiritFill'),pct=document.getElementById('spiritPct'),label=document.getElementById('spiritLabel'),track=document.getElementById('spiritTrack'),santa=document.getElementById('spiritSanta'),btn=document.getElementById('spiritBoost');
  if(!fill||!pct||!label||!track||!santa||!btn)return;
  var boost=0;try{boost=Math.min(15,Math.max(0,parseInt(localStorage.getItem('dn-spirit-boost')||'0',10)||0));}catch(e){}
  function render(){
    var now=new Date(),xmas=new Date(now.getFullYear(),11,25);
    if(now>xmas&&now.toDateString()!==xmas.toDateString())xmas=new Date(now.getFullYear()+1,11,25);
    var days=Math.max(0,Math.ceil((xmas-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/86400000));
    var base=days>=60?18:Math.round(18+(60-days)/60*72);
    var value=Math.min(100,base+boost);
    fill.style.width=value+'%';santa.style.left=value+'%';pct.textContent=value+'%';track.setAttribute('aria-valuenow',String(value));
    label.textContent=value>=100?'FULL SANTA MODE 🎅':value>=85?'Very merry ✨':value>=65?'Feeling festive 🎄':value>=40?'Warming up 🔥':'A little Grinchy 💚';
    btn.textContent=boost>=15?'✨ Spirit maxed':'✨ Add spirit';
  }
  btn.addEventListener('click',function(){if(boost<15){boost++;try{localStorage.setItem('dn-spirit-boost',String(boost));}catch(e){}render();}});
  render();setInterval(render,60000);
})();

/* Derek News own Santa Tracker (Dec 21, 2026): simulated route map,
   visitor-location ETA, gifts counter. Takeoff Dec 24 5:00 AM ET matching Google
   (10:00 UTC); stops +1h after takeoff so stop/Cicero absolute times unchanged; westward with midnight; Cicero ETA 11:55 PM ET
   calibrates the longitude model so every visitor gets ~11:55 PM
   local. Every country covered: 195 country stops (capital/major city, flag) east-to-west in 15-degree longitude bands swept north/south, longitude-timed for ~local midnight; Cicero anchor stop 11:55 PM ET. Live card: current/next stop, arrival times, countdown, flag + fun fact; sleigh ticks smoothly. Honest label: DN simulated route. External Google/NORAD/
   Claus Spotter links below stay as the official trackers. */
(function(){
  var status=document.getElementById('santaStatus');if(!status)return;
  var badge=document.getElementById('santaLiveBadge'),next=document.getElementById('santaNext'),cicero=document.getElementById('santaCicero'),presents=document.getElementById('santaPresents'),cookies=document.getElementById('santaCookies'),fill=document.getElementById('santaRouteFill'),sleigh=document.getElementById('santaSleigh');
  var etaEl=document.getElementById('santaEta'),etaLabel=document.getElementById('santaEtaLabel'),where=document.getElementById('santaMapWhere');
  var liveCard=document.getElementById('santaLiveCard');
  var liveFlag=document.getElementById('santaLiveFlag'),liveTitle=document.getElementById('santaLiveTitle'),liveFact=document.getElementById('santaLiveFact'),liveTimes=document.getElementById('santaLiveTimes');
  var liveKicker=document.getElementById('santaLiveKicker'),liveNext=document.getElementById('santaLiveNext'),liveGifts=document.getElementById('santaLiveGifts'),livePct=document.getElementById('santaLivePct'),liveCountries=document.getElementById('santaLiveCountries');
  /* Mirror into Track Santa page too (Derek, Dec 21, 2026): clone the
     Christmas card into #santaPage, strip ids (no duplicates), remove its
     Track Santa button, and sync it from the same tick every second. */
  var syncPairs=[];
  (function(){try{var card=status.closest('.santa-tracker'),page=document.getElementById('santaPage');if(!card||!page)return;var clone=card.cloneNode(true);clone.classList.add('santa-tracker--page');var btn=clone.querySelector('#santaTrackOpen');if(btn)btn.remove();clone.querySelectorAll('[id]').forEach(function(el){var orig=document.getElementById(el.id);el.removeAttribute('id');if(orig&&!el.closest('.st-leaflet-wrap'))syncPairs.push([orig,el]);});var inner=page.querySelector('.santa-page-inner'),h2=inner&&inner.querySelector('h2');if(h2&&h2.nextSibling)inner.insertBefore(clone,h2.nextSibling);else if(inner)inner.appendChild(clone);}catch(e){}})();
  function syncClone(){syncPairs.forEach(function(pr){var a=pr[0],b=pr[1];if(a.children.length===0)b.textContent=a.textContent;else if(a.id==='santaStops')b.innerHTML=a.innerHTML;['points','d','transform','cx','cy','x','y','aria-valuenow'].forEach(function(at){var v=a.getAttribute(at);if(v!==null)b.setAttribute(at,v);});if(a.style)b.style.cssText=a.style.cssText;if(a.tagName==='INPUT'&&b.value!==a.value)b.value=a.value;});}
  /* [hours after takeoff, name, lat, lon] */
  var stops=[[0,"North Pole",84,-40,"🎅"],[1.095,"Apia, Samoa",-13.83,-171.77,"🇼🇸"],[1.595,"Nuku'alofa, Tonga",-21.14,-175.2,"🇹🇴"],[1.916,"Wellington, New Zealand",-41.29,174.78,"🇳🇿"],[2.059,"Suva, Fiji",-18.14,178.44,"🇫🇯"],[2.202,"Port Vila, Vanuatu",-17.74,168.31,"🇻🇺"],[2.345,"Funafuti, Tuvalu",-8.52,179.2,"🇹🇻"],[2.488,"Yaren, Nauru",-0.55,166.92,"🇳🇷"],[2.63,"Tarawa, Kiribati",1.43,173.0,"🇰🇮"],[2.773,"Majuro, Marshall Islands",7.12,171.27,"🇲🇭"],[3.095,"Palikir, Micronesia",6.92,158.16,"🇫🇲"],[3.595,"Honiara, Solomon Islands",-9.43,159.95,"🇸🇧"],[4.011,"Canberra, Australia",-35.28,149.13,"🇦🇺"],[4.345,"Port Moresby, Papua New Guinea",-9.48,147.15,"🇵🇬"],[4.678,"Tokyo, Japan",35.65,139.74,"🇯🇵"],[4.945,"Pyongyang, North Korea",39.02,125.75,"🇰🇵"],[5.145,"Seoul, South Korea",37.55,126.97,"🇰🇷"],[5.345,"Manila, Philippines",14.59,120.97,"🇵🇭"],[5.545,"Ngerulmud, Palau",7.5,134.58,"🇵🇼"],[5.745,"Dili, Timor-Leste",-8.56,125.57,"🇹🇱"],[5.945,"Jakarta, Indonesia",-6.17,106.8,"🇮🇩"],[6.145,"Bandar Seri Begawan, Brunei",4.89,114.94,"🇧🇳"],[6.345,"Hanoi, Vietnam",21.03,105.85,"🇻🇳"],[6.545,"Beijing, China",39.9,116.4,"🇨🇳"],[6.745,"Ulaanbaatar, Mongolia",47.92,106.88,"🇲🇳"],[6.916,"Dhaka, Bangladesh",23.72,90.42,"🇧🇩"],[7.059,"Naypyidaw, Myanmar (Burma)",19.76,96.17,"🇲🇲"],[7.202,"Vientiane, Laos",17.97,102.63,"🇱🇦"],[7.345,"Bangkok, Thailand",13.75,100.52,"🇹🇭"],[7.488,"Phnom Penh, Cambodia",11.54,104.92,"🇰🇭"],[7.63,"Kuala Lumpur, Malaysia",3.14,101.69,"🇲🇾"],[7.773,"Singapore, Singapore",1.28,103.85,"🇸🇬"],[7.97,"Sri Jayawardenepura Kotte, Sri Lanka",6.89,79.92,"🇱🇰"],[8.22,"Thimphu, Bhutan",27.47,89.65,"🇧🇹"],[8.47,"Kathmandu, Nepal",27.72,85.32,"🇳🇵"],[8.72,"New Delhi, India",28.61,77.21,"🇮🇳"],[8.916,"Astana, Kazakhstan",51.13,71.43,"🇰🇿"],[9.059,"Bishkek, Kyrgyzstan",42.9,74.6,"🇰🇬"],[9.202,"Tashkent, Uzbekistan",41.33,69.3,"🇺🇿"],[9.345,"Dushanbe, Tajikistan",38.58,68.8,"🇹🇯"],[9.488,"Kabul, Afghanistan",34.52,69.2,"🇦🇫"],[9.63,"Islamabad, Pakistan",33.73,73.09,"🇵🇰"],[9.773,"Malé, Maldives",4.18,73.51,"🇲🇻"],[9.883,"Port Louis, Mauritius",-20.16,57.5,"🇲🇺"],[9.96,"Antananarivo, Madagascar",-18.91,47.54,"🇲🇬"],[10.037,"Victoria, Seychelles",-4.62,55.45,"🇸🇨"],[10.114,"Mogadishu, Somalia",2.05,45.32,"🇸🇴"],[10.191,"Muscat, Oman",23.59,58.41,"🇴🇲"],[10.268,"Abu Dhabi, United Arab Emirates",24.45,54.38,"🇦🇪"],[10.345,"Riyadh, Saudi Arabia",24.63,46.72,"🇸🇦"],[10.422,"Doha, Qatar",25.29,51.53,"🇶🇦"],[10.499,"Manama, Bahrain",26.23,50.59,"🇧🇭"],[10.575,"Kuwait City, Kuwait",29.38,47.99,"🇰🇼"],[10.652,"Tehran, Iran",35.67,51.43,"🇮🇷"],[10.729,"Ashgabat, Turkmenistan",37.95,58.38,"🇹🇲"],[10.806,"Baku, Azerbaijan",40.38,49.85,"🇦🇿"],[10.863,"Moscow, Russia",55.76,37.62,"🇷🇺"],[10.898,"Kyiv, Ukraine",50.43,30.52,"🇺🇦"],[10.934,"Tbilisi, Georgia",41.72,44.82,"🇬🇪"],[10.97,"Yerevan, Armenia",40.18,44.5,"🇦🇲"],[11.005,"Ankara, Türkiye",39.93,32.86,"🇹🇷"],[11.041,"Nicosia, Cyprus",35.17,33.37,"🇨🇾"],[11.077,"Beirut, Lebanon",33.88,35.5,"🇱🇧"],[11.113,"Damascus, Syria",33.5,36.3,"🇸🇾"],[11.148,"Baghdad, Iraq",33.35,44.42,"🇮🇶"],[11.184,"Amman, Jordan",31.95,35.93,"🇯🇴"],[11.22,"Ramallah, Palestinian Territories",31.9,35.2,"🇵🇸"],[11.255,"Jerusalem, Israel",31.78,35.22,"🇮🇱"],[11.291,"Cairo, Egypt",30.05,31.25,"🇪🇬"],[11.327,"Khartoum, Sudan",15.6,32.53,"🇸🇩"],[11.363,"Sanaa, Yemen",15.37,44.19,"🇾🇪"],[11.398,"Asmara, Eritrea",15.32,38.93,"🇪🇷"],[11.434,"Djibouti City, Djibouti",11.59,43.15,"🇩🇯"],[11.47,"Addis Ababa, Ethiopia",9.03,38.74,"🇪🇹"],[11.505,"Juba, South Sudan",4.85,31.62,"🇸🇸"],[11.541,"Kampala, Uganda",0.35,32.58,"🇺🇬"],[11.577,"Nairobi, Kenya",-1.28,36.82,"🇰🇪"],[11.613,"Kigali, Rwanda",-1.94,30.06,"🇷🇼"],[11.648,"Dodoma, Tanzania",-6.16,35.75,"🇹🇿"],[11.684,"Moroni, Comoros",-11.7,43.87,"🇰🇲"],[11.72,"Lilongwe, Malawi",-13.96,33.77,"🇲🇼"],[11.755,"Harare, Zimbabwe",-17.83,31.05,"🇿🇼"],[11.791,"Maputo, Mozambique",-25.97,32.58,"🇲🇿"],[11.827,"Mbabane, Eswatini",-26.31,31.13,"🇸🇿"],[11.861,"Maseru, Lesotho",-29.31,27.48,"🇱🇸"],[11.895,"Pretoria, South Africa",-25.75,28.19,"🇿🇦"],[11.928,"Gaborone, Botswana",-24.63,25.92,"🇧🇼"],[11.961,"Windhoek, Namibia",-22.57,17.1,"🇳🇦"],[11.995,"Lusaka, Zambia",-15.39,28.32,"🇿🇲"],[12.028,"Kinshasa, Congo - Kinshasa",-4.32,15.31,"🇨🇩"],[12.061,"Brazzaville, Congo - Brazzaville",-4.26,15.24,"🇨🇬"],[12.095,"Gitega, Burundi",-3.43,29.92,"🇧🇮"],[12.128,"Bangui, Central African Republic",4.39,18.56,"🇨🇫"],[12.161,"Ndjamena, Chad",12.12,15.05,"🇹🇩"],[12.195,"Athens, Greece",37.97,23.72,"🇬🇷"],[12.228,"Tirane, Albania",41.33,19.83,"🇦🇱"],[12.261,"Skopje, North Macedonia",41.99,21.43,"🇲🇰"],[12.295,"Podgorica, Montenegro",42.44,19.26,"🇲🇪"],[12.328,"Sofia, Bulgaria",42.68,23.32,"🇧🇬"],[12.361,"Sarajevo, Bosnia & Herzegovina",43.86,18.41,"🇧🇦"],[12.395,"Bucharest, Romania",44.43,26.1,"🇷🇴"],[12.428,"Belgrade, Serbia",44.82,20.46,"🇷🇸"],[12.461,"Zagreb, Croatia",45.81,15.98,"🇭🇷"],[12.495,"Chișinău, Moldova",47.01,28.86,"🇲🇩"],[12.528,"Budapest, Hungary",47.5,19.08,"🇭🇺"],[12.561,"Bratislava, Slovakia",48.15,17.11,"🇸🇰"],[12.595,"Vienna, Austria",48.22,16.33,"🇦🇹"],[12.628,"Warsaw, Poland",52.25,21.0,"🇵🇱"],[12.661,"Minsk, Belarus",53.9,27.56,"🇧🇾"],[12.695,"Vilnius, Lithuania",54.69,25.28,"🇱🇹"],[12.728,"Riga, Latvia",56.95,24.11,"🇱🇻"],[12.761,"Stockholm, Sweden",59.33,18.07,"🇸🇪"],[12.795,"Tallinn, Estonia",59.44,24.75,"🇪🇪"],[12.828,"Helsinki, Finland",60.17,24.97,"🇫🇮"],[12.862,"Oslo, Norway",59.91,10.75,"🇳🇴"],[12.896,"Copenhagen, Denmark",55.68,12.57,"🇩🇰"],[12.931,"Berlin, Germany",52.5,13.37,"🇩🇪"],[12.965,"Amsterdam, Netherlands",52.37,4.9,"🇳🇱"],[13,"Brussels, Belgium",50.83,4.33,"🇧🇪"],[13.034,"Prague, Czechia",50.08,14.43,"🇨🇿"],[13.069,"Luxembourg City, Luxembourg",49.61,6.13,"🇱🇺"],[13.103,"Paris, France",48.87,2.33,"🇫🇷"],[13.138,"Vaduz, Liechtenstein",47.14,9.52,"🇱🇮"],[13.172,"Bern, Switzerland",46.95,7.45,"🇨🇭"],[13.207,"Ljubljana, Slovenia",46.05,14.51,"🇸🇮"],[13.241,"San Marino, San Marino",43.94,12.45,"🇸🇲"],[13.276,"Monaco, Monaco",43.74,7.42,"🇲🇨"],[13.31,"Andorra la Vella, Andorra",42.51,1.52,"🇦🇩"],[13.345,"Rome, Italy",41.9,12.48,"🇮🇹"],[13.379,"Vatican City, Vatican City",41.9,12.45,"🇻🇦"],[13.414,"Tunis, Tunisia",36.8,10.18,"🇹🇳"],[13.448,"Algiers, Algeria",36.78,3.05,"🇩🇿"],[13.483,"Valletta, Malta",35.9,14.51,"🇲🇹"],[13.517,"Tripoli, Libya",32.9,13.18,"🇱🇾"],[13.552,"Niamey, Niger",13.51,2.11,"🇳🇪"],[13.586,"Abuja, Nigeria",9.06,7.49,"🇳🇬"],[13.621,"Porto-Novo, Benin",6.5,2.62,"🇧🇯"],[13.655,"Lomé, Togo",6.14,1.22,"🇹🇬"],[13.689,"Yaoundé, Cameroon",3.85,11.5,"🇨🇲"],[13.724,"Malabo, Equatorial Guinea",3.75,8.77,"🇬🇶"],[13.758,"Libreville, Gabon",0.42,9.47,"🇬🇦"],[13.793,"São Tomé, São Tomé & Príncipe",0.34,6.73,"🇸🇹"],[13.827,"Luanda, Angola",-8.81,13.23,"🇦🇴"],[13.886,"Accra, Ghana",5.6,-0.19,"🇬🇭"],[13.97,"Monrovia, Liberia",6.3,-10.78,"🇱🇷"],[14.053,"Yamoussoukro, Côte d’Ivoire",6.83,-5.29,"🇨🇮"],[14.136,"Freetown, Sierra Leone",8.48,-13.23,"🇸🇱"],[14.22,"Conakry, Guinea",9.51,-13.71,"🇬🇳"],[14.303,"Ouagadougou, Burkina Faso",12.37,-1.52,"🇧🇫"],[14.386,"Bamako, Mali",12.64,-8.0,"🇲🇱"],[14.47,"Rabat, Morocco",34.02,-6.84,"🇲🇦"],[14.553,"Lisbon, Portugal",38.72,-9.13,"🇵🇹"],[14.636,"Madrid, Spain",40.4,-3.68,"🇪🇸"],[14.72,"London, United Kingdom",51.51,-0.13,"🇬🇧"],[14.803,"Dublin, Ireland",53.35,-6.26,"🇮🇪"],[14.928,"Reykjavík, Iceland",64.15,-21.94,"🇮🇸"],[15.095,"Nouakchott, Mauritania",18.09,-15.98,"🇲🇷"],[15.261,"Praia, Cape Verde",14.92,-23.51,"🇨🇻"],[15.428,"Dakar, Senegal",14.72,-17.47,"🇸🇳"],[15.595,"Banjul, Gambia",13.45,-16.58,"🇬🇲"],[15.761,"Bissau, Guinea-Bissau",11.85,-15.58,"🇬🇼"],[16.916,"Montevideo, Uruguay",-34.9,-56.16,"🇺🇾"],[17.059,"Buenos Aires, Argentina",-34.6,-58.38,"🇦🇷"],[17.202,"Asunción, Paraguay",-25.26,-57.58,"🇵🇾"],[17.345,"Brasília, Brazil",-15.79,-47.88,"🇧🇷"],[17.488,"Paramaribo, Suriname",5.85,-55.2,"🇸🇷"],[17.63,"Georgetown, Guyana",6.8,-58.16,"🇬🇾"],[17.773,"Bridgetown, Barbados",13.1,-59.6,"🇧🇧"],[17.883,"Port-au-Prince, Haiti",18.54,-72.34,"🇭🇹"],[17.96,"Santo Domingo, Dominican Republic",18.49,-69.93,"🇩🇴"],[18.037,"Basseterre, St. Kitts & Nevis",17.3,-62.72,"🇰🇳"],[18.114,"St. John's, Antigua & Barbuda",17.12,-61.85,"🇦🇬"],[18.191,"Roseau, Dominica",15.3,-61.39,"🇩🇲"],[18.268,"Castries, St. Lucia",14.01,-60.99,"🇱🇨"],[18.345,"Kingstown, St. Vincent & Grenadines",13.16,-61.22,"🇻🇨"],[18.422,"St. George's, Grenada",12.06,-61.75,"🇬🇩"],[18.499,"Port of Spain, Trinidad & Tobago",10.65,-61.52,"🇹🇹"],[18.575,"Caracas, Venezuela",10.48,-66.9,"🇻🇪"],[18.652,"Bogotá, Colombia",4.71,-74.07,"🇨🇴"],[18.729,"Sucre, Bolivia",-19.02,-65.26,"🇧🇴"],[18.806,"Santiago, Chile",-33.45,-70.67,"🇨🇱"],[18.877,"Ottawa, Canada",45.42,-75.7,"🇨🇦"],[18.92,"Cicero, NY",43.17,-76.13,"🏠"],[18.987,"Washington DC, United States",38.9,-77.04,"🇺🇸"],[19.044,"Nassau, Bahamas",25.04,-77.35,"🇧🇸"],[19.103,"Havana, Cuba",23.11,-82.37,"🇨🇺"],[19.161,"Kingston, Jamaica",17.99,-76.79,"🇯🇲"],[19.219,"Belmopan, Belize",17.25,-88.77,"🇧🇿"],[19.277,"Tegucigalpa, Honduras",14.07,-87.21,"🇭🇳"],[19.335,"San Salvador, El Salvador",13.69,-89.22,"🇸🇻"],[19.394,"Managua, Nicaragua",12.11,-86.24,"🇳🇮"],[19.451,"San José, Costa Rica",9.93,-84.09,"🇨🇷"],[19.510,"Panama City, Panama",8.98,-79.52,"🇵🇦"],[19.567,"Quito, Ecuador",-0.18,-78.47,"🇪🇨"],[19.626,"Lima, Peru",-12.05,-77.04,"🇵🇪"],[19.901,"Mexico City, Mexico",19.4,-99.15,"🇲🇽"],[20.319,"Guatemala City, Guatemala",14.63,-90.55,"🇬🇹"],[21.158,"Denver, United States",39.74,-104.99,"🇺🇸"],[22.244,"Los Angeles, United States",34.05,-118.24,"🇺🇸"],[23.163,"Anchorage, United States",61.22,-149.9,"🇺🇸"],[23.914,"Honolulu, United States",21.31,-157.86,"🇺🇸"],[25.000,"North Pole",84,-40,"🎅"]];
  var ROUTE_H=25; /* 25h like Google: Dec 24 5 AM ET -> Dec 25 6 AM ET; post-Cicero leg compressed so Cicero stays 11:55 PM ET */
  function fmt(n){return Math.round(n).toLocaleString('en-US');}
  function px(lat,lon){return[((lon+180)/360*720).toFixed(1),((90-lat)/180*360).toFixed(1)];}
  var pathEl=document.getElementById('santaRoutePath'),doneEl=document.getElementById('santaRouteDone'),dot=document.getElementById('santaDot'),stopsEl=document.getElementById('santaStops');
  /* Dense great-circle waypoints between stops (Derek, Dec 21, 2026):
     no big gaps between visited areas — long legs (North Pole->Apia,
     Atlantic crossing, Santiago->Ottawa, Honolulu->North Pole) are
     filled with intermediate points every ~2 degrees so the dotted
     route is continuous, and the path breaks at the date line instead
     of streaking across the whole map. All 195 countries stay. */
  function vec(lat,lon){var la=lat*Math.PI/180,lo=lon*Math.PI/180;return[Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)];}
  function slerp(a,b,f){var va=vec(a[0],a[1]),vb=vec(b[0],b[1]);var dotp=Math.max(-1,Math.min(1,va[0]*vb[0]+va[1]*vb[1]+va[2]*vb[2]));var om=Math.acos(dotp);if(om<1e-6)return a;var so=Math.sin(om),ka=Math.sin((1-f)*om)/so,kb=Math.sin(f*om)/so;var x=ka*va[0]+kb*vb[0],y=ka*va[1]+kb*vb[1],z=ka*va[2]+kb*vb[2];return[Math.asin(Math.max(-1,Math.min(1,z)))*180/Math.PI,Math.atan2(y,x)*180/Math.PI];}
  function dense(list){var out=[];function seg(a,b,depth){var dl=b[1]-a[1];if(dl>180)dl-=360;if(dl<-180)dl+=360;var pxd=Math.hypot(dl*2,(b[0]-a[0])*2);var va=vec(a[0],a[1]),vb=vec(b[0],b[1]);var ang=Math.acos(Math.max(-1,Math.min(1,va[0]*vb[0]+va[1]*vb[1]+va[2]*vb[2])))*180/Math.PI;if(depth<12&&(pxd>8||ang>2)){var m=slerp(a,b,.5);seg(a,m,depth+1);seg(m,b,depth+1);}else out.push(b);}for(var i=1;i<list.length;i++){if(i===1)out.push(list[0]);seg(list[i-1],list[i],0);}return out;}
  function pathD(list){var d='',prev=null;dense(list).forEach(function(pt){var p=px(pt[0],pt[1]);d+=(!prev||Math.abs(pt[1]-prev[1])>180?'M':'L')+p[0]+' '+p[1];prev=pt;});return d;}
  if(pathEl)pathEl.setAttribute('d',pathD(stops.map(function(s){return[s[2],s[3]];})));
  if(stopsEl)stopsEl.innerHTML=stops.slice(1,-1).map(function(s){var p=px(s[2],s[3]);return '<circle class="st-stop" r="1.7" cx="'+p[0]+'" cy="'+p[1]+'"/>';}).join('');
  function posAt(hours){
    if(hours<=0)return[stops[0][2],stops[0][3]];
    for(var i=1;i<stops.length;i++){if(hours<=stops[i][0]){var a=stops[i-1],b=stops[i],f=(hours-a[0])/(b[0]-a[0]);return slerp([a[2],a[3]],[b[2],b[3]],f);}}
    return[stops[stops.length-1][2],stops[stops.length-1][3]];
  }
  function visitor(){try{var l=window.__dnLoc&&window.__dnLoc.get();if(l&&isFinite(l.lat)&&isFinite(l.lon))return l;}catch(e){}return{lat:43.1713,lon:-76.125,label:'Cicero, NY'};}
    /* Google-style live map (Derek, Dec 21, 2026): Leaflet + OpenStreetMap standard tiles (no API key;
     CARTO tiles showed API-key error text on Derek's phone Dec 21), zoom/pan, moving Santa marker, route
     + gold completed line, stop dots with popups, visitor home.
     Follow-Santa toggle; dragging the map turns follow off. If the
     Leaflet/tile CDN is blocked, the SVG map above stays as fallback.
     A second map is built in the Track Santa page clone. */
  var dnMaps=[],followSanta=false,lastLeafletPan=0,lastDoneDraw=0,lastPos=[84,-40],lastVisitor=null,lastLive=false,lastUserMap=0;window.__dnSantaMaps=dnMaps;
  function setFollow(on){followSanta=on;document.querySelectorAll('.st-follow').forEach(function(b){b.classList.toggle('on',on);b.textContent=on?'🎯 Following Santa':'🎯 Follow Santa';});if(on)dnMaps.forEach(function(m){try{m.map.setView(lastPos,Math.max(m.map.getZoom(),lastLive?4:2),{animate:true});}catch(e){}});}
  function routeSegments(){var segs=[],cur=[],prev=null;dense(stops.map(function(s){return[s[2],s[3]];})).forEach(function(pt){if(prev&&Math.abs(pt[1]-prev[1])>180){segs.push(cur);cur=[];}cur.push(pt);prev=pt;});if(cur.length)segs.push(cur);return segs;}
  function initLeaflet(container){
    if(!container||container._dnMap||typeof L==='undefined')return false;
    var wrap=container.closest('.st-leaflet-wrap'),mapBox=container.closest('.st-map');
    /* Hidden container (clone inside hidden Track Santa page): Leaflet
       would size to 0 — wait until visible, init on open instead.
       Check mapBox, not container: the leaflet wrap starts hidden. */
    if(mapBox&&!mapBox.offsetWidth){if(!container._dnWait&&'IntersectionObserver' in window){container._dnWait=1;new IntersectionObserver(function(es,ob){es.forEach(function(en){if(en.isIntersecting){ob.disconnect();container._dnWait=0;initAllLeaflet();}});}).observe(container);}return false;}
    try{
      wrap.hidden=false;
      var map=L.map(container,{worldCopyJump:true,scrollWheelZoom:false,minZoom:1,maxZoom:18,zoomControl:true,attributionControl:true,touchZoom:true,doubleClickZoom:true,preferCanvas:true,zoomAnimation:true,fadeAnimation:false,markerZoomAnimation:true,zoomSnap:0,zoomDelta:.5,wheelPxPerZoomLevel:90});
      map.attributionControl.setPrefix(false);
      var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:4,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',errorTileUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='});
      var loaded=0,errors=0;
      tiles.on('tileload',function(){loaded++;});
      tiles.on('tileerror',function(){errors++;if(errors>=4&&loaded<2){try{map.remove();}catch(e){}wrap.hidden=true;if(mapBox)mapBox.classList.remove('leaflet-on');dnMaps=dnMaps.filter(function(m){return m.map!==map;});window.__dnSantaMaps=dnMaps;}});
      tiles.addTo(map);
      var renderer=L.canvas({padding:.5});
      routeSegments().forEach(function(seg){L.polyline(seg,{renderer:renderer,color:'#8f0f16',weight:2.5,opacity:.55,dashArray:'2 7',lineCap:'round'}).addTo(map);});
      var doneLine=L.polyline([],{renderer:renderer,color:'#f5b301',weight:4,opacity:.95,lineCap:'round'}).addTo(map);
      stops.slice(1,-1).forEach(function(s){L.circleMarker([s[2],s[3]],{renderer:renderer,radius:3,color:'#fff',weight:1,fillColor:'#b42318',fillOpacity:.9}).bindPopup((s[4]?s[4]+' ':'')+s[1]).addTo(map);});
      var home=L.marker([43.17,-76.13],{icon:L.divIcon({className:'st-santa-icon',html:'<div class="st-home-pin">🏠</div>',iconSize:[34,34],iconAnchor:[17,17]}),zIndexOffset:500}).addTo(map);
      var santa=L.marker(lastPos,{icon:L.divIcon({className:'st-santa-icon',html:'<div class="st-santa-pin">🎅</div>',iconSize:[44,44],iconAnchor:[22,22]}),zIndexOffset:1000}).addTo(map);
      map.fitBounds([[-52,-168],[72,192]],{padding:[6,6]});
      map.on('dragstart',function(){if(followSanta)setFollow(false);});
      /* Scroll-intent gate (Derek, Dec 23 2026): a touch that stops
         page scrolling must not pan the map. Dragging stays off until
         a deliberate drag starts >400ms after the last page scroll;
         pinch zoom (2 fingers) always allowed. */
      map.dragging.disable();
      if(!window.__dnLastScroll){window.__dnLastScroll=0;window.addEventListener('scroll',function(){window.__dnLastScroll=Date.now();},{passive:true});}
      function gateDrag(e){var deliberate=(mapBox&&mapBox.classList.contains('st-full'))||Date.now()-window.__dnLastScroll>400;if(e.touches&&e.touches.length>1)deliberate=true;if(deliberate)map.dragging.enable();else map.dragging.disable();}
      container.addEventListener('touchstart',gateDrag,{capture:true,passive:true});
      container.addEventListener('mousedown',gateDrag,true);
      container.addEventListener('touchend',function(e){if(e.touches&&e.touches.length)return;setTimeout(function(){if(!(mapBox&&mapBox.classList.contains('st-full')))map.dragging.disable();},50);},{passive:true});
      /* Follow-pan pause: any real user gesture (pinch/drag/wheel/dbltap)
         stamps lastUserMap; updateLeaflet won't recenter for 3.5s after
         the gesture ends, so follow never fights a zoom. */
      ['touchstart','touchmove','wheel','dblclick','mousedown'].forEach(function(ev){container.addEventListener(ev,function(){lastUserMap=Date.now();},{capture:true,passive:true});});
      map.on('zoomend moveend',function(){if(Date.now()-lastUserMap<1200)lastUserMap=Date.now();});
      var btn=wrap.querySelector('.st-follow');
      if(btn)btn.addEventListener('click',function(){setFollow(!followSanta);});
      container._dnMap=map;
      dnMaps.push({map:map,santa:santa,home:home,doneLine:doneLine,wrap:wrap});
      if(mapBox)mapBox.classList.add('leaflet-on');
      requestAnimationFrame(function(){try{var e=dnMaps.filter(function(m){return m.map===map;})[0];if(e){e._w=container.clientWidth;e._h=container.clientHeight;}map.invalidateSize({pan:false});}catch(e){}});
      if('IntersectionObserver' in window)new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;var e=dnMaps.filter(function(m){return m.map===map;})[0];if(e&&(e._w!==container.clientWidth||e._h!==container.clientHeight)&&container.clientWidth){e._w=container.clientWidth;e._h=container.clientHeight;try{map.invalidateSize({pan:false});}catch(x){}}});}).observe(container);
      return true;
    }catch(e){wrap.hidden=true;if(mapBox)mapBox.classList.remove('leaflet-on');return false;}
  }
  function initAllLeaflet(){
    var ok=initLeaflet(document.getElementById('santaLeaflet'));
    document.querySelectorAll('.santa-tracker--page .st-leaflet').forEach(function(c){ok=initLeaflet(c)||ok;});
    return ok;
  }
  if(!initAllLeaflet()){var leafletTries=0,leafletTimer=setInterval(function(){if(initAllLeaflet()||++leafletTries>20)clearInterval(leafletTimer);},500);}
  var trackBtn=document.getElementById('santaTrackOpen');
  if(trackBtn)trackBtn.addEventListener('click',function(){setTimeout(function(){initAllLeaflet();dnMaps.forEach(function(m){try{var c=m.map.getContainer();if(c.clientWidth&&(m._w!==c.clientWidth||m._h!==c.clientHeight)){m._w=c.clientWidth;m._h=c.clientHeight;m.map.invalidateSize({pan:false});}}catch(e){}});},80);});
  function updateLeaflet(pos,v,hours,live,current){
    lastPos=pos;lastVisitor=v;lastLive=live;
    if(!dnMaps.length)return;
    var nowMs=Date.now(),doPan=followSanta&&live&&nowMs-lastLeafletPan>2000&&nowMs-lastUserMap>3500,doDone=nowMs-lastDoneDraw>2000;
    if(doPan)lastLeafletPan=nowMs;if(doDone)lastDoneDraw=nowMs;
    var donePts=null;
    if(doDone){donePts=[];for(var k=0;k<stops.length;k++){if(stops[k][0]<=hours)donePts.push([stops[k][2],stops[k][3]]);}donePts.push(pos);if(hours<0)donePts=[];}
    dnMaps.forEach(function(m){
      try{
        m.santa.setLatLng(pos);
        if(v&&(m._hv!==v.lat+','+v.lon)){m._hv=v.lat+','+v.lon;m.home.setLatLng([Math.max(-60,Math.min(84,v.lat)),v.lon]);}
        if(donePts)m.doneLine.setLatLngs(donePts);
        /* Recenter only when Santa leaves the inner 50% box — constant
           2s panTo was the zoom jitter. */
        if(doPan&&m.wrap.offsetParent!==null&&!m.map.getBounds().pad(-.25).contains(pos))m.map.panTo(pos,{animate:true,duration:.6,easeLinearity:.25});
      }catch(e){}
    });
  }

  /* Local copies: the earlier compact/setBar live in another IIFE's
     scope, so tick() threw ReferenceError and stats never updated. */
  function compact(n){if(n>=1e9)return (n/1e9).toFixed(2)+'B';if(n>=1e6)return (n/1e6).toFixed(1)+'M';if(n>=1e3)return Math.round(n/1e3)+'K';return String(Math.round(n));}
  function setBar(cls,text){document.querySelectorAll(cls).forEach(function(el){if(el.textContent!==text)el.textContent=text;});}
  function tick(){
    var now=new Date(),year=now.getFullYear(),start=Date.UTC(year,11,24,10,0,0),end=start+ROUTE_H*3600000;
    if(now.getTime()>end&&now.getMonth()===11&&now.getDate()>25){start=Date.UTC(year+1,11,24,10,0,0);end=start+ROUTE_H*3600000;}
    var t=now.getTime();
    var progress=Math.max(0,Math.min(1,(t-start)/(end-start))),hours=(t-start)/3600000;
    /* Live "tonight's route" card stays hidden until Dec 24, the day the route starts (Derek, Dec 21, 2026). */
    if(liveCard)liveCard.style.display=(t>=start-6*3600000&&t<=end)?'':'none';
    var curIdx=0,nextIdx=1;
    for(var i=0;i<stops.length;i++){if(hours>=stops[i][0])curIdx=i;if(i>0&&hours<stops[i][0]){nextIdx=i;break;}nextIdx=stops.length-1;}
    var current=stops[curIdx][1],nextStop=stops[nextIdx][1];
    function stopTime(idx){return new Date(start+stops[idx][0]*3600000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
    function countdown(ms){ms=Math.max(0,ms);var d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);return (d?d+'d ':'')+h+'h '+m+'m '+s+'s';}
    if(liveFlag){var cs=stops[curIdx],ns=stops[nextIdx],parts=cs[1].split(', '),city=parts[0],country=parts.slice(1).join(', ');
      liveFlag.textContent=t<start?'🎅':(cs[4]||'🎅');
      liveTitle.textContent=t<start?'Next: '+ns[1]:(t<=end?'Now: '+cs[1]:'Delivered everywhere 🎄');
      liveFact.textContent=t<start?'195 countries on tonight\u2019s route — every single one.':(country?([city+' is the capital stop for '+country+' — cookies out, chimneys checked.',country+' is one of 195 countries Santa hits tonight.','Santa swings through '+city+' around local midnight.'][curIdx%3]):'Home sweet home — Santa\u2019s 11:55 PM stop.');
      liveTimes.textContent=t<start?'Takeoff in '+countdown(start-t)+' \u00b7 '+ns[1]+' '+stopTime(nextIdx):(t<=end?'Arrived '+stopTime(curIdx)+' \u00b7 Next: '+ns[1]+' '+stopTime(nextIdx)+' (in '+countdown(start+ns[0]*3600000-t)+')':'195 countries, every gift delivered.');
      if(liveKicker)liveKicker.textContent=(t<start?'\u25cf TAKING OFF SOON':(t<=end?'\u25cf LIVE NOW':'\u2713 DELIVERED'));
      if(liveNext)liveNext.textContent=t>end?'\uD83C\uDF84 Home at the North Pole \u00b7 Merry Christmas!':'Next: '+(ns[4]||'\uD83C\uDF85')+' '+ns[1]+' \u00b7 in '+countdown(start+ns[0]*3600000-t)+' \u00b7 '+stopTime(nextIdx);
      if(liveGifts)liveGifts.textContent=fmt(7900000000*progress);
      if(livePct)livePct.textContent=Math.round(progress*100)+'%';
      var visitedCount=0;if(liveCountries){var seen={},visited=0;for(var vi=1;vi<=curIdx&&vi<stops.length-1;vi++){var vc=String(stops[vi][1]).split(', ').slice(1).join(', ');if(vc&&vc!=='NY'&&!seen[vc]){seen[vc]=1;visited++;}}visitedCount=Math.min(195,visited);liveCountries.textContent=visitedCount+' / 195';}}
    /* Visitor ETA from longitude, calibrated: Cicero (-76.13) = +18.92h after 5 AM takeoff = Dec 24 11:55 PM ET */
    var v=visitor(),frac=((180-v.lon)%360+360)%360/360,etaH=1+frac*25.2;if(etaH>18.92)etaH=18.92+(etaH-18.92)*(6.08/7.28);var eta=start+etaH*3600000;
    var place=String(v.label||'you').split(',')[0];
    if(etaLabel)etaLabel.textContent='Santa reaches '+place;
    var etaDate=new Date(eta),etaStr=etaDate.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    if(t<start){
      var ms=start-t,d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000),sec=Math.floor(ms%60000/1000);
      badge.textContent='NORTH POLE';status.textContent='Santa takes off in '+d+'d '+h+'h '+m+'m '+sec+'s.';next.textContent=nextStop;
    }else if(t<=end){
      badge.textContent='\u25cf LIVE';status.textContent='Santa is delivering around '+current+'.';next.textContent=nextStop;
    }else{
      badge.textContent='DELIVERED';status.textContent='Santa is home at the North Pole. Merry Christmas!';next.textContent='North Pole';
    }
    if(t>=eta){cicero.textContent='Santa has visited \uD83C\uDF84';if(etaEl)etaEl.textContent='\uD83C\uDF84 Santa has visited '+place+'!';}
    else{
      cicero.textContent=etaStr;
      var left=eta-t,ld=Math.floor(left/86400000),lh=Math.floor(left%86400000/3600000),lm=Math.floor(left%3600000/60000),ls=Math.floor(left%60000/1000);
      if(etaEl)etaEl.textContent='\uD83C\uDF85 Santa reaches '+place+' in '+(ld?ld+'d ':'')+lh+'h '+lm+'m '+ls+'s';
    }
    presents.textContent=fmt(7900000000*progress);
    cookies.textContent=fmt(2400000000*progress)+' \uD83C\uDF6A \u00b7 '+fmt(1800000000*progress)+' \uD83E\uDD5B';
    fill.style.width=(progress*100)+'%';sleigh.style.left=(progress*100)+'%';
    var pct=document.getElementById('santaRoutePct'),bar=document.getElementById('santaRouteBar');
    if(pct)pct.textContent=Math.round(progress*100)+'%';if(bar)bar.setAttribute('aria-valuenow',String(Math.round(progress*100)));
    /* Map dot + completed route + visitor home */
    var pos=posAt(Math.max(0,Math.min(ROUTE_H,hours))),pp=px(pos[0],pos[1]);
    if(dot)dot.setAttribute('transform','translate('+pp[0]+','+pp[1]+')');
    if(where)where.textContent=t<start?'North Pole \u00b7 takeoff Dec 24, 5:00 AM ET':(t<=end?'Near '+current:'Home at the North Pole');
    if(doneEl){var done=[];for(var k=0;k<stops.length;k++){if(stops[k][0]<=hours)done.push([stops[k][2],stops[k][3]]);}done.push(pos);doneEl.setAttribute('d',t<start?'':pathD(done));}
    var you=document.getElementById('santaYouDot'),youL=document.getElementById('santaYouLabel'),yp=px(Math.max(-60,Math.min(84,v.lat)),v.lon);
    if(you){you.setAttribute('cx',yp[0]);you.setAttribute('cy',yp[1]);}
    if(youL){youL.setAttribute('x',Math.min(690,+yp[0]+9));youL.setAttribute('y',+yp[1]-8);}
    try{updateLeaflet(pos,v,hours,t>=start&&t<=end,current);}catch(e){}
    /* Bottom stats bar on the map, Google-style (Dec 24, 2026) */
    setBar('.st-bar-now',t<start?'North Pole':(t<=end?'Now: '+current:'Home at the North Pole'));
    setBar('.st-bar-next',t>end?' \u00B7 Merry Christmas!':' \u00B7 Next: '+nextStop);
    setBar('.st-bar-pct',Math.round(progress*100)+'%');
    setBar('.st-bar-gifts',compact(7900000000*progress));
    setBar('.st-bar-cookies',compact(2400000000*progress));setBar('.st-bar-milk',compact(1800000000*progress));
    setBar('.st-bar-countries',(visitedCount||0)+' / 195');
    setBar('.st-bar-eta',t>=eta?'Visited \uD83C\uDF84':countdown(eta-t));
    setBar('.st-bar-eta-label','\uD83C\uDFE0 To '+place);
    syncClone();
  }
  try{tick();}catch(e){}setInterval(tick,5000);
})();

(function(){var o=document.getElementById('santaTrackOpen'),p=document.getElementById('santaPage'),c=document.getElementById('santaPageClose');if(!o||!p)return;document.body.appendChild(p);o.addEventListener('click',function(){p.hidden=false;p.scrollTop=0;var now=new Date(),live=(now.getMonth()===11&&(now.getDate()===24||now.getDate()===25));p.querySelectorAll('.santa-visit[data-live-href],.santa-big-btn[data-live-href]').forEach(function(a){if(live){a.href=a.dataset.liveHref;}});var frames=p.querySelectorAll('iframe[data-src]');frames.forEach(function(f,i){setTimeout(function(){if(!p.hidden&&!f.src)f.src=(live&&f.dataset.liveSrc)?f.dataset.liveSrc:f.dataset.src;},i*700);});});if(c)c.addEventListener('click',function(){p.hidden=true;});})();

/* Section More/Less (Derek, Dec 20, 2026): every long section shows
   about half by default with a quiet More button (same look as the
   Weather More) expanding the rest in place; Less collapses.
   Weather and News keep their existing More. Faith is already one
   compact swipe row. Haircut form untouched. CoC has no More
   (Derek, Dec 20): section shows directly. */
(function(){
  var configs=[
    {view:'view-home',cls:'dn-sec-more-home',extras:['#homeNewsWidget','#homeSportsWidget']},
    {view:'view-christmas',extras:['.pool-bracket','.xmas-panel']}
  ];
  configs.forEach(function(cfg){
    var view=document.getElementById(cfg.view);if(!view)return;
    var extras=[];
    cfg.extras.forEach(function(sel){view.querySelectorAll(sel).forEach(function(el){extras.push(el);});});
    if(!extras.length)return;
    extras.forEach(function(el){el.classList.add('dn-sec-extra');});
    var btn=document.createElement('button');
    btn.type='button';
    btn.className='wxmore-btn dn-sec-more'+(cfg.cls?' '+cfg.cls:'');
    btn.setAttribute('aria-expanded','false');
    btn.innerHTML='<span class="wxmore-line" aria-hidden="true"></span><span class="wxmore-mid"><span class="wxmore-word">More</span><svg class="wxmore-chev" width="14" height="8" viewBox="0 0 14 8" aria-hidden="true" focusable="false"><polyline points="1,1 7,7 13,1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="wxmore-line" aria-hidden="true"></span>';
    extras[0].parentNode.insertBefore(btn,extras[0]);
    view.classList.add('dn-sec-collapsed');
    function set(open){
      view.classList.toggle('dn-sec-collapsed',!open);
      btn.setAttribute('aria-expanded',open?'true':'false');
      btn.querySelector('.wxmore-word').textContent=open?'Less':'More';
    }
    btn.addEventListener('click',function(){set(view.classList.contains('dn-sec-collapsed'));});
    if(cfg.view==='view-sports'){
      view.querySelectorAll('.sport-row[data-sport]').forEach(function(row){
        row.addEventListener('click',function(){set(true);});
      });
    }
  });
})();


/* Apple Sports layer (Derek, Dec 20, 2026): tap a game opens a full
   game sheet (line score, scoring plays, team stats, win-probability
   graph — all real ESPN summary data, nothing faked), a live pill
   pinned at the top of Sports cycling live games, favorites big /
   rest small, glow only on live games. Standings tap-to-schedule
   already exists (team sheet). Featured widget, gradients, logos,
   tiny league labels and favorite-only win % unchanged. */
(function(){
  var view=document.getElementById('view-sports');if(!view||document.getElementById('sp2Tiles'))return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* Game sheet */
  var sheet=document.createElement('div');sheet.className='dn-game-sheet';sheet.hidden=true;
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-label','Game details');
  sheet.innerHTML='<div class="dn-gs-back" data-gs-close></div><div class="dn-gs-card"><button type="button" class="dn-gs-x" data-gs-close aria-label="Close game details">✕</button><div class="dn-gs-head"></div><div class="dn-gs-body ag-stats"></div></div>';
  document.body.appendChild(sheet);
  function closeSheet(){sheet.hidden=true;document.body.style.overflow='';}
  sheet.querySelectorAll('[data-gs-close]').forEach(function(b){b.addEventListener('click',closeSheet);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!sheet.hidden)closeSheet();});
  window.__dnOpenGameSheet=function(card,loadHtml){
    var head=sheet.querySelector('.dn-gs-head'),body=sheet.querySelector('.dn-gs-body');
    var clone=card.cloneNode(true);
    clone.querySelectorAll('.ag-stats,.ag-chev').forEach(function(el){el.remove();});
    clone.removeAttribute('role');clone.removeAttribute('tabindex');
    head.innerHTML='';head.appendChild(clone);
    body.innerHTML='<p class="ag-venue">Loading game…</p>';
    sheet.hidden=false;document.body.style.overflow='hidden';
    sheet.querySelector('.dn-gs-card').scrollTop=0;
    loadHtml().then(function(h){body.innerHTML=h;}).catch(function(){body.innerHTML='<p class="ag-venue">Stats couldn’t load right now — close and tap again.</p>';});
  };
  /* Live pill */
  var pill=document.createElement('button');pill.type='button';pill.className='dn-live-pill';pill.hidden=true;
  pill.setAttribute('aria-label','Live games — tap to jump to this game');
  var hero=view.querySelector('.hero');
  if(hero&&hero.nextSibling)view.insertBefore(pill,hero.nextSibling);else view.insertBefore(pill,view.firstChild);
  var pillIdx=0,pillCards=[],pillNext=null;
  function pillLogo(card,side){
    var sides=card.querySelectorAll('.ag-side .ateam img,.sp-row-team img');
    var img=sides[side];if(!img)return '';
    return '<img class="dn-pill-logo" src="'+esc(img.getAttribute('src')||'')+'" alt="" onerror="this.style.display=\'none\'">';
  }
  function refreshPill(){
    var seen={},cards=[];
    view.querySelectorAll('.agame-fx[data-state="in"]').forEach(function(c){
      var k=c.getAttribute('data-league')+':'+c.getAttribute('data-game-id');
      if(seen[k])return;seen[k]=1;cards.push(c);
    });
    pillCards=cards;
    if(cards.length){
      pillNext=null;
      if(pillIdx>=cards.length)pillIdx=0;
      var card=cards[pillIdx];
      var scores=card.querySelectorAll('.aside.score,.sp-row-score');
      var a=card.getAttribute('data-away')||'',h=card.getAttribute('data-home')||'';
      var top=card.querySelector('.ag-top span,.sp-row-when');
      var detail=top?top.textContent.replace(/●\s*LIVE\s*·?\s*/,'').trim():'';
      pill.innerHTML='<span class="dn-pill-dot" aria-hidden="true"></span>'+pillLogo(card,0)
        +'<span class="dn-pill-score">'+esc(a)+' '+esc(scores[0]?scores[0].textContent.trim():'')+' <i>–</i> '+esc(scores[1]?scores[1].textContent.trim():'')+' '+esc(h)+'</span>'
        +pillLogo(card,1)+(detail?'<span class="dn-pill-clock">'+esc(detail)+'</span>':'')
        +(cards.length>1?'<span class="dn-pill-count">'+(pillIdx+1)+'/'+cards.length+'</span>':'')
        +'<span class="dn-pill-chev" aria-hidden="true">›</span>';
      pill.hidden=false;return;
    }
    /* No live games: beta Next-up pill from the earliest upcoming card. */
    var now=Date.now(),next=null,nextT=Infinity,preCount=0;
    view.querySelectorAll('.agame-fx[data-state="pre"][data-date]').forEach(function(c){
      var t=new Date(c.getAttribute('data-date')).getTime();if(isNaN(t))return;
      var today=new Date();today.setHours(23,59,59,999);
      if(t>today.getTime())return;
      preCount++;
      if(t<nextT){nextT=t;next=c;}
    });
    pillNext=next;
    if(!next){pill.hidden=true;return;}
    var time=new Date(nextT).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
    var lg=(next.getAttribute('data-league')||'').toUpperCase();
    pill.innerHTML='<span class="dn-pill-dot dn-pill-dot-next" aria-hidden="true"></span>'
      +'<span class="dn-pill-score">Next up · '+esc(time)+' '+esc(lg)+' slate</span>'
      +(preCount>1?'<span class="dn-pill-clock">'+preCount+' games</span>':'')
      +'<span class="dn-pill-chev" aria-hidden="true">⌄</span>';
    pill.hidden=false;
  }
  pill.addEventListener('click',function(){
    if(pillCards.length){var c=pillCards[pillIdx];if(c)c.scrollIntoView({behavior:'smooth',block:'center'});return;}
    var btn=document.getElementById('sportsRestBtn'),rest=document.getElementById('sportsRest');
    if(btn&&rest&&rest.hidden)btn.click();
    var slate=document.getElementById('sportsSlateGames');
    if(slate)setTimeout(function(){slate.scrollIntoView({behavior:'smooth',block:'start'});},80);
  });
  setInterval(function(){if(pillCards.length>1){pillIdx=(pillIdx+1)%pillCards.length;}refreshPill();},5000);
  /* Beta More bar + standings (real ESPN, lazy-loaded on first open) */
  var restBtn=document.getElementById('sportsRestBtn'),rest=document.getElementById('sportsRest');
  var standLoaded={};
  function statVal(e,k){var v='';(e.stats||[]).forEach(function(x){if(x.name===k)v=x.displayValue!=null?String(x.displayValue):'';});return v;}
  function pctFmt(v){if(v&&v.charAt(0)==='0'&&v.charAt(1)==='.')return v.slice(1);return v||'';}
  function standTable(title,entries,lg){
    var favs=(window.__dnTeams?window.__dnTeams.favs(lg):{});
    entries=entries.slice().sort(function(a,b){
      function sv(e,n){var v=0;(e.stats||[]).forEach(function(x){if(x.name===n)v=parseFloat(x.value!=null?x.value:x.displayValue)||0;});return v;}
      return (sv(b,'winPercent')-sv(a,'winPercent'))||(sv(b,'wins')-sv(a,'wins'))||(sv(a,'losses')-sv(b,'losses'));
    });
    var rows=entries.map(function(e,i){
      var t=e.team||{};var mine=!!favs[String(t.id||'')];
      var logo=t.abbreviation?'<img src="https://a.espncdn.com/i/teamlogos/'+lg+'/500/'+esc(String(t.abbreviation).toLowerCase())+'.png" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'';
      var w=statVal(e,'wins'),l=statVal(e,'losses'),ti=statVal(e,'ties');
      var rec=w+'-'+l+(ti&&ti!=='0'?'-'+ti:'');
      return '<button type="button" class="sp-stand-row'+(mine?' me':'')+'" data-team-open data-team-id="'+esc(String(t.id||''))+'" data-league="'+lg+'" data-team-name="'+esc(t.displayName||t.name||'')+'" data-stats="'+esc(rec)+'"><span class="sp-stand-pos">'+(i+1)+'</span><span class="sp-stand-team">'+logo+esc(t.shortDisplayName||t.name||'')+(mine?' <span class="star">★</span>':'')+'</span><span class="sp-stand-num">'+esc(w)+'</span><span class="sp-stand-num">'+esc(l)+'</span><span class="sp-stand-pct">'+esc(pctFmt(statVal(e,'winPercent')))+'</span></button>';
    }).join('');
    return '<div class="sp-stand"><h3>'+esc(title)+'</h3><div class="sp-stand-head"><span></span><span>TEAM</span><span>W</span><span>L</span><span>PCT</span></div>'+rows+'</div>';
  }
  function loadStandings(lg){
    var body=document.getElementById('sportsStandBody');if(!body||standLoaded[lg])return;
    body.innerHTML='<p class="astatus">Loading standings…</p>';
    var path=lg==='nfl'?'football/nfl':'basketball/nba';
    var url='https://site.api.espn.com/apis/v2/sports/'+path+'/standings'+(lg==='nfl'?'?level=3':'');
    fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
      var html='';
      (d.children||[]).forEach(function(ch){
        if(lg==='nfl'){(ch.children||[]).forEach(function(dv){var ents=(dv.standings&&dv.standings.entries)||[];if(ents.length)html+=standTable(dv.name||'',ents,lg);});}
        else{var ents=(ch.standings&&ch.standings.entries)||[];if(ents.length)html+=standTable(ch.name||'',ents,lg);}
      });
      standLoaded[lg]=html||'<p class="astatus">Standings unavailable right now.</p>';
      body.innerHTML=standLoaded[lg];
    }).catch(function(){body.innerHTML='<p class="astatus">Couldn’t load standings right now — close and reopen More to retry.</p>';});
  }
  if(restBtn&&rest){
    restBtn.addEventListener('click',function(){
      var open=rest.hidden;rest.hidden=!open;
      restBtn.setAttribute('aria-expanded',open?'true':'false');
      var word=restBtn.querySelector('.sp-more-word'),sub=restBtn.querySelector('.sp-more-sub'),chev=restBtn.querySelector('.sp-more-chev');
      if(word)word.textContent=open?'Less':'More';
      if(sub)sub.style.display=open?'none':'';
      if(chev)chev.textContent=open?'⌃':'⌄';
      if(open){var sel=document.querySelector('[data-spstand][aria-selected="true"]');loadStandings(sel?sel.getAttribute('data-spstand'):'nfl');}
    });
    document.querySelectorAll('[data-spstand]').forEach(function(b){
      b.addEventListener('click',function(){
        document.querySelectorAll('[data-spstand]').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');});
        var lg=b.getAttribute('data-spstand');
        var body=document.getElementById('sportsStandBody');
        if(standLoaded[lg]&&body)body.innerHTML=standLoaded[lg];else loadStandings(lg);
      });
    });
  }
  /* Favorites big, rest small; scan on DOM changes */
  function tagCards(){
    view.querySelectorAll('.agame-fx').forEach(function(c){
      var fav=!!c.querySelector('.star')||!!c.closest('#sportsTodayFeatured');
      c.classList.toggle('ag-fav',fav);
      c.classList.toggle('ag-small',!fav);
    });
    refreshPill();
  }
  var t=null;
  if(window.MutationObserver){new MutationObserver(function(){if(t)return;t=setTimeout(function(){t=null;tagCards();},120);}).observe(view,{childList:true,subtree:true});}
  setInterval(tagCards,15000);tagCards();
})();

/* ===== Sports pick-a-sport (beta preview port, Dec 20 2026) =====
   Slim entry in the scroll; press any tile = only that sport, full-screen.
   Real ESPN data only. Favorites from Set Teams (window.__dnTeams). */
(function(){
  var tilesEl=document.getElementById('sp2Tiles'); if(!tilesEl)return;
  var page=document.getElementById('sp2Page'), sheetWrap=document.getElementById('sp2SheetWrap');
  if(page&&page.parentNode!==document.body)document.body.appendChild(page);
  if(sheetWrap&&sheetWrap.parentNode!==document.body)document.body.appendChild(sheetWrap);
  var $=function(s){return document.querySelector(s);};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
  var LEAGUES={
    nfl:{name:'NFL',icon:'🏈',path:'football/nfl'},
    nba:{name:'NBA',icon:'🏀',path:'basketball/nba'},
    nhl:{name:'NHL',icon:'🏒',path:'hockey/nhl'},
    mlb:{name:'MLB',icon:'⚾',path:'baseball/mlb'},
    syracuse:{name:'Syracuse',icon:'🍊',path:null},
    ufc:{name:'UFC',icon:'👊',path:'mma/ufc'},
    boxing:{name:'Boxing',icon:'🥊',path:null},
    yours:{name:'Your teams',icon:'⭐',path:null},
    news:{name:'Sports News',icon:'📰',path:null}};
  var ORDER=['nfl','nba','nhl','mlb','syracuse','ufc','boxing','yours'];
  function isFav(lg,id){ if(lg==='syracuse')return String(id)==='183';
    if(['mlb','nba','nfl','nhl'].indexOf(lg)<0)return false; /* __dnTeams has no ufc/boxing defaults; favs() throws there */
    try{return !!(window.__dnTeams&&window.__dnTeams.favs(lg)[String(id)]);}catch(e){return false;} }
  var GAMES={},NEWS=[],filter='yours';
  function fmtTime(d){return new Date(d).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}).replace(':00','');}
  function fmtDay(d){return new Date(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'America/New_York'});}
  $('#sp2DatePill').textContent=new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  $('#sp2PageDate').textContent=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  function parseEvent(ev,lg,path){
    var c=(ev.competitions||[])[0]||{},cs=c.competitors||[];
    function mk(x){ if(!x)return{id:'',abbr:'',name:'',logo:'',color:'#333333',alt:'#888888',score:'',record:'',lines:[]};
      var t=x.team||{},ath=x.athlete||{};
      return{id:x.id||t.id||'',abbr:t.abbreviation||'',name:t.shortDisplayName||t.displayName||ath.shortName||ath.displayName||'',
        logo:t.logo||(t.logos&&t.logos[0]&&t.logos[0].href)||ath.headshot||'',
        color:'#'+(t.color||'333333'),alt:'#'+(t.alternateColor||'888888'),
        score:(x.score&&typeof x.score==='object')?x.score.displayValue:(x.score==null?'':x.score),
        record:(x.records&&x.records[0]&&x.records[0].summary)||'',winner:x.winner,
        lines:(x.linescores||[]).map(function(l){return l.value;})};}
    var away=mk(cs.filter(function(x){return x.homeAway==='away';})[0]||cs[0]);
    var home=mk(cs.filter(function(x){return x.homeAway==='home';})[0]||cs[1]);
    var st=ev.status||c.status||{};
    var ml=null;(c.odds||[]).forEach(function(od){if(ml||!od)return;function pk(side,to){var m=od.moneyline&&od.moneyline[side];var v=null;if(m){['close','current','open'].forEach(function(k){if(v==null&&m[k]&&m[k].odds!=null)v=m[k].odds;});}if(v==null&&to&&to.moneyLine!=null)v=to.moneyLine;return v;}var ho=pk('home',od.homeTeamOdds),ao=pk('away',od.awayTeamOdds);if(ho!=null&&ao!=null&&String(ho)!=='0'&&String(ao)!=='0')ml={home:String(ho),away:String(ao)};});
    return{id:ev.id,league:lg,path:path||(LEAGUES[lg]&&LEAGUES[lg].path),date:ev.date,ml:ml,
      state:(st.type&&st.type.state)||'pre',detail:(st.type&&st.type.shortDetail)||'',
      away:away,home:home,situation:(c.situation&&(c.situation.shortDownDistanceText||c.situation.possessionText))||'',
      link:(ev.links&&ev.links[0]&&ev.links[0].href)||''};
  }
  function fetchJSON(u){return new Promise(function(res,rej){var done=false;
    var t=setTimeout(function(){if(!done){done=true;rej(new Error('timeout'));}},9000);
    fetch(u).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
      .then(function(d){if(!done){done=true;clearTimeout(t);res(d);}})
      .catch(function(e){if(!done){done=true;clearTimeout(t);rej(e);}});});}
  function loadLeague(key){
    if(key==='syracuse'){
      var out=[],jobs=['football/college-football','basketball/mens-college-basketball'].map(function(p){
        return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+p+'/teams/183/schedule')
          .then(function(d){(d.events||[]).forEach(function(e){out.push(parseEvent(e,'syracuse',p));});})
          .catch(function(){});
      });
      return Promise.all(jobs).then(function(){
        var now=Date.now();
        out.sort(function(a,b){return Math.abs(new Date(a.date)-now)-Math.abs(new Date(b.date)-now);});
        GAMES.syracuse=out.slice(0,6);
      });
    }
    if(key==='boxing'){GAMES.boxing=[];return Promise.resolve();}
    return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+LEAGUES[key].path+'/scoreboard')
      .then(function(d){GAMES[key]=(d.events||[]).map(function(e){return parseEvent(e,key);});})
      .catch(function(){GAMES[key]=[];})
      .then(function(){
        /* Favorite schedules too (Dec 23 2026): scoreboard alone is
           today-only for NBA/NHL/MLB, so a favorite playing tomorrow
           (within 36h) or yesterday's final would never reach the
           Featured widget. Merge near-window schedule games, scoreboard
           copy wins on duplicates (fresher score/clock). */
        var favIds=[];try{favIds=Object.keys((window.__dnTeams&&window.__dnTeams.favs(key))||{});}catch(e){}
        if(!favIds.length)return;
        var seen={};(GAMES[key]||[]).forEach(function(g){seen[g.id]=1;});
        return Promise.all(favIds.map(function(id){
          return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+LEAGUES[key].path+'/teams/'+id+'/schedule')
            .then(function(d){var now=Date.now();
              (d.events||[]).forEach(function(e){var g=parseEvent(e,key),t=new Date(g.date).getTime();
                if(!seen[g.id]&&t>=now-2*864e5&&t<=now+8*864e5){seen[g.id]=1;GAMES[key].push(g);}});})
            .catch(function(){});
        }));
      });
  }
  /* Sports News filter (Derek, Dec 30 2026): Sports tab news ONLY.
     50 stories per league (ESPN's cap; was 25) with ESPN team tags
     kept, so the News page can break down by sport and by team
     instead of the newest 12 burying everything else. 25 was too
     shallow in-season: on Dec 30 the NBA top-25 only reached back
     ~9 hours, so the Dec 29 Anthony Davis/Draymond blockbuster
     (feed #44-49) never even loaded. UFC team tags are junk
     cross-sport categories, so UFC stories carry no teams. */
  var NEWSF={sport:'all',team:null,shown:15};
  /* Relevance sort (Derek, Dec 30 2026): big stories first, not just
     newest — a LeBron triple-double or a trade must not get buried
     under fresh filler. Score = recency + ESPN prominence (feed
     order + editorial star rating) + star names + big-event keywords
     (trades/signings and star performances weighted highest) +
     favorite-team boost, minus opinion/rankings/fantasy filler.
     Headline matches count full, description-only matches count
     ~1/3, so a Power Rankings blurb mentioning a trade can't ride
     it to the top. Trade/signing weight fades smoothly and slowly
     (full to 48h, ~72% at 72h) so a blockbuster stays visible for
     2-3 days; other keywords fade faster. No cliff edges. */
  var NEWS_STARS=['lebron','curry','durant','giannis','jokic','doncic','tatum','embiid','wembanyama','shai gilgeous','anthony edwards','anthony davis','draymond','porzingis','mahomes','josh allen','lamar jackson','jalen hurts','saquon','burrow','aaron rodgers','travis kelce','justin jefferson','ja\'marr chase','ohtani','aaron judge','soto','mookie betts','mcdavid','matthews','ovechkin','crosby','mackinnon','draisaitl','jon jones','islam makhachev','alex pereira'];
  function newsScore(n,now){
    var hl=(n.headline||'').toLowerCase();
    var txt=hl+' '+(n.description||'').toLowerCase();
    var ageH=Math.max(0,(now-new Date(n.published).getTime())/36e5);
    var score=34*Math.exp(-ageH/20); /* recency, ~half gone in 14h */
    score+=Math.max(0,(50-(n.espnIdx==null?50:n.espnIdx))/50)*14; /* ESPN feed prominence */
    score+=(n.stars||0)*7; /* ESPN editorial star rating */
    var fresh=ageH<=24?1:Math.exp(-(ageH-24)/48); /* general keyword fade */
    var bigFresh=ageH<=48?1:Math.exp(-(ageH-48)/72); /* trade/signing fade: ~72% at 72h */
    var kw=0,big=0;
    if(/\b(trade|traded|acquire|acquires|acquired|blockbuster)\b/.test(hl))big+=58;
    else if(/\b(trade|traded|acquire|acquires|acquired|blockbuster)\b/.test(txt))big+=18;
    if(hl.indexOf('blockbuster')>=0)big+=18;
    if(txt.indexOf('practice squad')<0){
      if(/\b(signs|signed|signing|agree[sd]? to|deal with|contract extension|extends|re-sign|free agent)\b/.test(hl))big+=52;
      else if(/\b(signs|signed|signing|agree[sd]? to|deal with|contract extension|extends|re-sign|free agent)\b/.test(txt))big+=16;
    }
    var kwRules=[[/triple-double|triple double/,56],
      [/\b(record|all-time|career-high|career high|franchise record)\b/,44],
      [/\b(50-point|60-point|40-point|four-touchdown|five-touchdown|hat trick|no-hitter|perfect game|cycle)\b/,42],
      [/\b(waived|released|cut by|fired|hired|retires|retirement|suspended)\b/,40],
      [/\b(out for the season|season-ending|surgery|torn acl|achilles|concussion protocol)\b/,38],
      [/\b(super bowl|championship|playoff|finals|world series|stanley cup|title game)\b/,30],
      [/\b(buzzer|game-winner|game-winning|walk-off|upset|stunner|comeback)\b/,28],
      [/\b(injur|questionable|doubtful|ruled out)\b/,16]];
    for(var r=0;r<kwRules.length;r++){
      if(kwRules[r][0].test(hl))kw+=kwRules[r][1];
      else if(kwRules[r][0].test(txt))kw+=kwRules[r][1]*0.35;
    }
    score+=kw*fresh+big*bigFresh;
    n.bigKw=big;
    var headStars=NEWS_STARS.filter(function(s){return hl.indexOf(s)>=0;});
    n.headStars=headStars;
    if(headStars.length)
      score+=(34+8*Math.min(headStars.length-1,2))*(big>=50?bigFresh:fresh);
    else if(NEWS_STARS.some(function(s){return txt.indexOf(s)>=0;}))
      score+=12*fresh;
    if((n.teams||[]).some(function(t){return isFav(n.league,t.id);}))score+=30;
    if(/\b(power rankings|mock draft|fantasy|betting|odds|predictions?|rankings)\b/.test(hl))score-=30;
    else if(/\bgrades?\b/.test(hl))score-=(big>=50?12:30); /* trade grades = real trade breakdown */
    if(/\b(buzz|rumors?|rumblings|latest on|intel)\b/.test(hl))score-=22; /* rolling rumor mill, not the deal itself */
    if(/^(which|who|what|how many)\b.*\b(all[- ]time|most\b.*\bhistory|history)\b/.test(hl))score-=55; /* evergreen listicle, not news */
    if(/\b(highlights|recap)\b/.test(hl))score-=18;
    if(txt.indexOf('practice squad')>=0)score-=26; /* minor signing, not a headline deal */
    if(n.type&&/media|video/i.test(n.type))score-=8;
    return score;
  }
  function loadNews(){
    NEWS=[];
    return Promise.all(['nfl','nba','nhl','mlb','ufc'].map(function(k){
      return fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+LEAGUES[k].path+'/news?limit=50')
        .then(function(d){(d.articles||[]).forEach(function(a,idx){
          if(!a.headline)return;
          var teams=[],athletes=[],athleteIds=[],stars=0;
          (a.categories||[]).forEach(function(c){
            if(!c)return;
            if(k!=='ufc'&&c.type==='team'&&c.team&&c.team.id!=null)
              teams.push({id:String(c.team.id),name:c.team.displayName||c.description||'',abbr:c.team.abbreviation||''});
            else if(c.type==='athlete'&&c.description){athletes.push(c.description);if(c.athleteId&&athleteIds.indexOf(String(c.athleteId))<0)athleteIds.push(String(c.athleteId));}
            else if(c.type==='editorialindicator'){var m=/([1-5]) Star/.exec(c.description||'');if(m)stars=parseInt(m[1],10);}
          });
          /* Less generic photos (Derek, Dec 30 2026): ESPN 'stitcher'
             images are auto-generated matchup/logo graphics — never
             use them. Prefer real header photos (largest), then Media
             stills; athlete headshot/team logo fallbacks in the chain. */
          var img=(a.images||[]).filter(function(i){return i&&i.url&&i.type!=='stitcher'&&!/stitcher/i.test(i.url);})
            .sort(function(x,y){var r=function(i){return i.type==='header'?0:i.type==='Media'?1:2;};
              return (r(x)-r(y))||((y.width||0)-(x.width||0));})[0];
          NEWS.push({league:k,headline:a.headline,description:a.description||'',
            published:a.published,teams:teams,athletes:athletes,athleteIds:athleteIds,stars:stars,
            type:a.type||'',espnIdx:idx,image:img?img.url:'',
            link:(a.links&&a.links.web&&a.links.web.href)||''});});})
        .catch(function(){});
    })).then(function(){
      var seen={};
      NEWS=NEWS.filter(function(n){var key=n.link||n.headline;if(seen[key])return false;seen[key]=1;return true;});
      var now=Date.now();
      NEWS.forEach(function(n){n.score=newsScore(n,now);});
      /* Cluster demotion: one blockbuster spawns 5+ ESPN variants
         (grades, reactions, fantasy impact). Keep the best one on
         top, push near-duplicates (same league, shared headline
         star, both trade/signing stories) down 20 each, capped at
         40, so they stay findable in the sport filter without
         flooding All. Greedy pick by adjusted score. */
      var pool=NEWS.slice(),pickedBig=[],sorted=[];
      while(pool.length){
        var best=null,bestAdj=-Infinity;
        pool.forEach(function(n){
          var adj=n.score;
          if(n.bigKw>=50&&n.headStars&&n.headStars.length){
            var sim=pickedBig.filter(function(p){
              return p.league===n.league&&p.headStars.some(function(s){return n.headStars.indexOf(s)>=0;});
            }).length;
            adj-=Math.min(40,20*sim);
          }
          if(adj>bestAdj||(adj===bestAdj&&best&&new Date(n.published)>new Date(best.published))){bestAdj=adj;best=n;}
        });
        sorted.push(best);
        pool.splice(pool.indexOf(best),1);
        if(best.bigKw>=50&&best.headStars&&best.headStars.length)pickedBig.push(best);
      }
      NEWS=sorted;
      NEWS.forEach(function(n,i){n.idx=i;});
    });
  }
  function newsFiltered(){
    return NEWS.filter(function(n){
      if(NEWSF.sport==='mine')return (n.teams||[]).some(function(t){return isFav(n.league,t.id);});
      if(NEWSF.sport!=='all'&&n.league!==NEWSF.sport)return false;
      if(NEWSF.team)return (n.teams||[]).some(function(t){return t.id===NEWSF.team;});
      return true;
    });
  }
  /* DN preview first (Derek, Dec 30 2026): tapping a story opens an
     in-site preview sheet; ESPN opens only from the button inside. */
  /* Picture on every story (Derek, Dec 30 2026): ESPN photo first,
     then tagged team's logo, then league logo, then gradient + sport
     icon behind the img — a broken/empty picture is impossible.
     Thumbnails use ESPN's combiner resize when the photo is on
     a.espncdn.com so list rows stay light. */
  function newsPicChain(n,thumb){
    var chain=[];
    if(n.image){
      var src=n.image;
      if(thumb&&src.indexOf('https://a.espncdn.com/')===0)
        src='https://a.espncdn.com/combiner/i?img='+encodeURIComponent(src.slice(21))+'&w=252&h=189&scale=crop';
      chain.push({k:'photo',u:src});
    }
    var aid=(n.athleteIds||[])[0];
    if(aid&&n.league!=='ufc')chain.push({k:'photo',u:'https://a.espncdn.com/i/headshots/'+n.league+'/players/full/'+aid+'.png'});
    var t=(n.teams||[]).filter(function(x){return x.abbr;})[0];
    if(t)chain.push({k:'logo',u:'https://a.espncdn.com/i/teamlogos/'+n.league+'/500/'+t.abbr.toLowerCase()+'.png'});
    chain.push({k:'logo',u:'https://a.espncdn.com/i/teamlogos/leagues/500/'+n.league+'.png'});
    return chain;
  }
  window.__dnNewsImgErr=function(el){
    var chain=[];
    try{chain=JSON.parse(el.getAttribute('data-chain')||'[]');}catch(e){}
    if(chain.length){
      var next=chain.shift();
      el.setAttribute('data-chain',JSON.stringify(chain));
      el.className=el.className.replace(/\s*\blogo\b/g,'')+(next.k==='logo'?' logo':'');
      el.src=next.u;
    }else el.remove(); /* gradient + icon underneath shows through */
  };
  function newsPicHTML(n,cls,thumb){
    var chain=newsPicChain(n,thumb),first=chain.shift();
    return '<span class="'+cls+' lg-'+n.league+'"><span class="sp2-picicon">'+LEAGUES[n.league].icon+'</span>'
      +'<img class="'+(first.k==='logo'?'logo':'')+'" src="'+esc(first.u)+'" data-chain="'+esc(JSON.stringify(chain))+'" alt="" loading="lazy" decoding="async" onerror="window.__dnNewsImgErr&&window.__dnNewsImgErr(this)"></span>';
  }
  function newsItemHTML(n){
    return '<button type="button" class="sp2-newsitem" data-sp2-story="'+n.idx+'">'+newsPicHTML(n,'sp2-newsthumb',true)
      +'<span class="sp2-newstext"><span class="sp2-meta">'+LEAGUES[n.league].name+' · '+fmtDay(n.published)+'</span><div class="sp2-hl">'+esc(n.headline)+'</div></span>'
      +'<span class="sp2-newschev">›</span></button>';
  }
  /* Trade deal details (Derek, Dec 30, 2026): the AD/Draymond preview
     never said who goes where — headline/description were vague and
     tags were bare GS/WSH. For trade stories, pull the clearest
     deal sentence verbatim from the related cluster in the feed
     (same league, shared athlete, within 4 days) — e.g. the trade
     grades description "sent Anthony Davis to the Warriors for
     Draymond Green, Kristaps Porzingis, Moses Moody and a 2032
     first-rounder". Feed text only, never invented; no clear
     sentence -> teams involved named plainly. */
  function newsDealDetail(n,all){
    var hl=(n.headline||'')+' '+(n.description||'');
    if(!/\b(trade|traded|trading|blockbuster|acquire[sd]?|acquiring|deal)\b/i.test(hl))return '';
    var teamNames=(n.teams||[]).map(function(t){return t.name||t.abbr;}).filter(Boolean);
    var athletes=(n.athletes||[]).slice();
    var t0=new Date(n.published).getTime();
    var cluster=(all||[]).filter(function(m){
      if(m.league!==n.league)return false;
      if(Math.abs(new Date(m.published).getTime()-t0)>4*864e5)return false;
      return m===n||(m.athletes||[]).some(function(a){return athletes.indexOf(a)>=0;});
    });
    /* team mention tokens: full name, short name (last word), city */
    var tokens=[];
    cluster.forEach(function(m){(m.teams||[]).forEach(function(t){
      [t.name,t.abbr].forEach(function(x){if(x&&tokens.indexOf(x.toLowerCase())<0)tokens.push(x.toLowerCase());});
      if(t.name){var w=t.name.split(' ');[w[w.length-1],w[0]].forEach(function(x){
        if(x&&x.length>2&&tokens.indexOf(x.toLowerCase())<0)tokens.push(x.toLowerCase());});}
    });});
    var best='',bestScore=0;
    cluster.forEach(function(m){
      [m.description||'',m.headline||''].forEach(function(text){
        String(text).split(/(?<=[.!?])\s+/).forEach(function(sent){
          var t=sent.trim(); if(t.length<25||t.length>260)return;
          var low=t.toLowerCase();
          if(!/\b(trade|traded|sent|headed|acquire[sd]?|deal|for)\b/.test(low))return;
          var teamHits=tokens.filter(function(x){return low.indexOf(x)>=0;}).length;
          if(!teamHits)return;
          var athHits=athletes.filter(function(a){return low.indexOf(a.toLowerCase())>=0;}).length;
          var score=teamHits*6+athHits*8;
          if(/\bsent\b.+\bto\b.+\bfor\b/.test(low))score+=50;
          if(/\bheaded to\b.+\bheaded to\b/.test(low))score+=42;
          if(/\bto (the )?[a-z]+,/.test(low)&&/\bto (the )?[a-z]+\b/.test(low.slice(low.indexOf(',')+1)))score+=34;
          if(/\btraded from\b.+\bto\b/.test(low))score+=30;
          if(/\b(first-rounder|first-round|draft pick|picks?)\b/.test(low))score+=14;
          if(/\?/.test(t))score-=20;
          if(/\b(fantasy|buzzing|surprises|shocks|react)/.test(low))score-=18;
          if(score>bestScore){bestScore=score;best=t;}
        });
      });
    });
    if(best&&bestScore>=34){
      /* trim a lead-in clause before the deal verb, keep the rest verbatim */
      var cut=best.search(/\b(sent|traded)\b/i);
      if(cut>0&&cut<70)best=best.slice(cut).replace(/^./,function(ch){return ch.toUpperCase();});
      return best.replace(/\s+$/,'');
    }
    if(teamNames.length)return 'Teams involved: '+teamNames.join(' · ');
    return '';
  }
  function openStory(idx){
    var n=NEWS[idx]; if(!n)return;
    var sheet=$('#sp2Sheet');
    sheetWrap.classList.add('on');
    var tags=[LEAGUES[n.league].icon+' '+LEAGUES[n.league].name]
      .concat((n.teams||[]).slice(0,4).map(function(t){return (isFav(n.league,t.id)?'⭐ ':'')+(t.name||t.abbr);}))
      .concat((n.athletes||[]).slice(0,4));
    var desc=(n.description&&n.description!==n.headline)?n.description:'';
    var deal=newsDealDetail(n,NEWS);
    if(deal&&desc&&desc.toLowerCase().indexOf(deal.toLowerCase().replace(/\.$/,''))>=0)deal=''; /* already in the description */
    sheet.innerHTML='<div class="sp2-grab"></div>'
      +'<div style="display:flex;justify-content:space-between;align-items:center"><small style="color:#9db3a4;font-weight:800">📰 DEREK NEWS PREVIEW</small><button type="button" class="sp2-x" data-sp2-close>✕</button></div>'
      +newsPicHTML(n,'sp2-storyhero',false)
      +'<div class="sp2-storymeta">'+LEAGUES[n.league].name+' · ESPN · '+fmtDay(n.published)+' · '+fmtTime(n.published)+' ET</div>'
      +'<h2 class="sp2-storyhl">'+esc(n.headline)+'</h2>'
      +(desc?'<p class="sp2-storydesc">'+esc(desc)+'</p>':'')
      +(deal?'<div class="sp2-deal"><b>The deal</b><span>'+esc(deal)+'</span></div>':'')
      +'<div class="sp2-storytags">'+tags.map(function(t){return '<span>'+esc(t)+'</span>';}).join('')+'</div>'
      +(n.link?'<a class="sp2-storyopen" href="'+esc(n.link)+'" target="_blank" rel="noopener">Open full story on ESPN ›</a>':'')
      +'<p class="sp2-storynote">Preview from ESPN’s feed — full story, video and stats live on ESPN.</p>';
    sheet.scrollTop=0;
  }
  function newsPageHTML(){
    var sports=['all','nfl','nba','nhl','mlb','ufc'];
    var count=function(k){return k==='all'?NEWS.length
      :k==='mine'?NEWS.filter(function(n){return (n.teams||[]).some(function(t){return isFav(n.league,t.id);});}).length
      :NEWS.filter(function(n){return n.league===k;}).length;};
    var chip=function(val,label){
      return '<button type="button" class="sp2-chip sp2-newschip'+(NEWSF.sport===val?' sel':'')+'" data-sp2-newsport="'+val+'" aria-pressed="'+(NEWSF.sport===val)+'">'+label+' <small>'+count(val)+'</small></button>';
    };
    var h='<div class="sp2-label"><b>📰 Sports News</b><span>'+newsFiltered().length+' stories</span></div>'
      +'<div class="sp2-newschips">'+chip('all','All')+chip('mine','⭐ My teams')
      +sports.slice(1).map(function(k){return chip(k,LEAGUES[k].icon+' '+LEAGUES[k].name);}).join('')+'</div>';
    if(NEWSF.sport!=='all'&&NEWSF.sport!=='mine'&&NEWSF.sport!=='ufc'){
      var byTeam={};
      NEWS.filter(function(n){return n.league===NEWSF.sport;}).forEach(function(n){
        (n.teams||[]).forEach(function(t){
          if(!byTeam[t.id])byTeam[t.id]={id:t.id,name:t.name,abbr:t.abbr,n:0};
          byTeam[t.id].n++;
        });
      });
      var teams=Object.keys(byTeam).map(function(id){return byTeam[id];})
        .sort(function(a,b){return (b.n-a.n)||a.name.localeCompare(b.name);});
      if(teams.length){
        h+='<div class="sp2-newschips sp2-teamchips">'
          +'<button type="button" class="sp2-chip sp2-newschip'+(!NEWSF.team?' sel':'')+'" data-sp2-newsteam="" aria-pressed="'+(!NEWSF.team)+'">All teams</button>'
          +teams.map(function(t){
            var fav=isFav(NEWSF.sport,t.id);
            return '<button type="button" class="sp2-chip sp2-newschip'+(NEWSF.team===t.id?' sel':'')+'" data-sp2-newsteam="'+esc(t.id)+'" aria-pressed="'+(NEWSF.team===t.id)+'">'
              +(fav?'⭐ ':'')+esc(t.abbr||t.name)+' <small>'+t.n+'</small></button>';
          }).join('')+'</div>';
      }
    }
    var items=newsFiltered();
    if(!items.length)return h+'<div class="sp2-empty">'+(NEWSF.sport==='mine'
      ?'No stories tagged with your teams right now.':'No headlines right now.')+'</div>';
    h+=items.slice(0,NEWSF.shown).map(newsItemHTML).join('');
    if(items.length>NEWSF.shown)
      h+='<button type="button" class="sp2-chip sp2-newsmore" data-sp2-newsmore="1">Load more · '+(items.length-NEWSF.shown)+' more</button>';
    return h;
  }
  function allGames(){var o=[];ORDER.forEach(function(k){o=o.concat(GAMES[k]||[]);});return o;}
  function liveGames(lg){return (lg?(GAMES[lg]||[]):allGames()).filter(function(g){return g.state==='in';});}
  /* Relevance filter (Derek, Dec 20 2026): far-away games don't display.
     Live always; finals <24h; upcoming within 4 days (MLB/NBA/NHL) or
     7 days (NFL/Syracuse/UFC). Out-of-season teams (e.g. Yankees in
     winter) simply never appear. */
  function relevant(g){
    if(!g)return false;
    if(g.state==='in')return true;
    var t=new Date(g.date).getTime(); if(isNaN(t))return false;
    var now=Date.now();
    if(g.state==='post')return now-t<864e5;
    var days=(g.league==='mlb'||g.league==='nba'||g.league==='nhl')?4:7;
    return t>=now-12*36e5&&t<=now+days*864e5;
  }
  var etDayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function etDay(d){return etDayFmt.format(new Date(d));}
  function isTodayET(g){return etDay(g.date)===etDay(Date.now());}
  function favGame(lg){
    var gs=(lg?(GAMES[lg]||[]):allGames()).filter(relevant).filter(function(g){return isFav(g.league,g.away.id)||isFav(g.league,g.home.id);});
    /* Today's games outrank future ones: a favorite final today (e.g.
       Suns) must beat another favorite playing days out (e.g. Syracuse
       Dec 22). Live > upcoming today > final today > next upcoming >
       recent final. */
    return gs.filter(function(g){return g.state==='in';})[0]
      ||gs.filter(function(g){return g.state==='pre'&&isTodayET(g);}).sort(function(a,b){return new Date(a.date)-new Date(b.date);})[0]
      ||gs.filter(function(g){return g.state==='post'&&isTodayET(g);}).sort(function(a,b){return new Date(b.date)-new Date(a.date);})[0]
      ||gs.filter(function(g){return g.state==='pre';}).sort(function(a,b){return new Date(a.date)-new Date(b.date);})[0]
      ||gs.filter(function(g){return g.state==='post';}).sort(function(a,b){return new Date(b.date)-new Date(a.date);})[0];
  }
  /* One widget per favorite team: best game per team (live > next > latest final).
     Syracuse loads a 6-game schedule, so without this it stacked ~5 cards. */
  function favTeamGames(){
    var byTeam={},order=[];
    allGames().filter(relevant).forEach(function(g){
      [g.away,g.home].forEach(function(t){
        if(!isFav(g.league,t.id))return;
        var k=g.league+':'+t.id;
        if(!byTeam[k]){byTeam[k]=[];order.push(k);}
        if(byTeam[k].indexOf(g)<0)byTeam[k].push(g);
      });
    });
    var seenGame={},out=[];
    order.forEach(function(k){
      var gs=byTeam[k].filter(function(g){return !seenGame[g.league+':'+g.id];});
      var pick=gs.filter(function(g){return g.state==='in';})[0]
        ||gs.filter(function(g){return g.state==='pre';}).sort(function(a,b){return new Date(a.date)-new Date(b.date);})[0]
        ||gs.filter(function(g){return g.state==='post';}).sort(function(a,b){return new Date(b.date)-new Date(a.date);})[0];
      if(pick){seenGame[pick.league+':'+pick.id]=1;out.push(pick);}
    });
    return out.sort(function(a,b){
      var ra=a.state==='in'?0:(isTodayET(a)?1:2),rb=b.state==='in'?0:(isTodayET(b)?1:2);
      return (ra-rb)||(new Date(a.date)-new Date(b.date));});
  }
  function grad(g){return 'background:linear-gradient(100deg,'+g.away.color+' 0%,rgba(10,14,12,.55) 46%,rgba(10,14,12,.55) 54%,'+g.home.color+' 100%)';}
  function teamCol(t,lg){
    return '<div class="sp2-team">'+(t.logo?'<img src="'+esc(t.logo)+'" alt="" onerror="this.style.visibility=\'hidden\'">':'')
      +'<div class="sp2-abbr">'+esc(t.abbr||t.name)+(isFav(lg,t.id)?' <span class="sp2-star">★</span>':'')+'</div>'
      +'<div class="sp2-tname">'+esc(t.name)+(t.record?' '+esc(t.record):'')+'</div></div>';
  }
  function gameCard(g){
    var wpLine='';
    if(g.state==='pre'){
      wpLine=window.__dnFx?window.__dnFx.winLine(g,g.away,g.home):'';
      if(!wpLine&&g.path)wpLine='<span class="winpct" data-sp2-prewp="'+g.league+':'+g.id+'"></span>';
    }
    var mid=g.state==='pre'
      ?'<div><div class="sp2-score" style="font-size:26px">'+fmtTime(g.date)+'</div><div class="sp2-clock" style="color:#d5e2da">'+fmtDay(g.date)+' ET</div>'+wpLine+'</div>'
      :'<div><div class="sp2-score">'+esc(g.away.score)+'–'+esc(g.home.score)+'</div><div class="sp2-clock">'+(g.state==='in'?'● '+esc(g.detail):esc(g.detail||'Final'))+'</div></div>';
    return '<button type="button" class="sp2-gamecard" style="'+grad(g)+'" data-sp2-game="'+g.league+':'+g.id+'">'
      +'<div class="sp2-gtop"><span>'+LEAGUES[g.league].name+'</span><span class="'+(g.state==='in'?'sp2-liveTxt':'')+'">'+(g.state==='in'?'● LIVE':g.state==='post'?'FINAL':fmtDay(g.date))+'</span></div>'
      +'<div class="sp2-face">'+teamCol(g.away,g.league)+mid+teamCol(g.home,g.league)+'</div>'
      +(g.situation?'<div class="sp2-tsub" style="color:#fff;margin-top:8px">'+esc(g.situation)+'</div>':'')+'</button>';
  }
  /* Featured widget (Derek, Dec 23 2026): ALL featured teams shown
     at once, stacked — no swipe, no rotation (rotation kept resetting
     to the first card on refresh, so Syracuse was all he saw). One
     card per favorite team (Syracuse football+basketball = one team).
     Order: live first, then upcoming within 36 hours (soonest first),
     then finals from the last 16 hours after the event ended (wins
     first). Games beyond 36 hours are NOT featured (Derek, Dec 23
     2026: Syracuse Dec 29 must not show) — a team with nothing live,
     within 36h, or a final inside 16h simply has no card. Only when
     NO team qualifies does the widget fall back to the single next
     upcoming game, labeled "Next up", not Featured. */
  function featEndEst(g){var hrs={nfl:3.5,ncaaf:3.5,syracuse:3,nba:2.5,nhl:2.5,mlb:3,ufc:3}[g.league]||3;
    return new Date(g.date).getTime()+hrs*36e5;}
  function featRank(g,now){
    if(g.state==='in')return 0;
    var t=new Date(g.date).getTime();
    if(g.state==='pre'&&t<=now+36*36e5)return 1;
    if(g.state==='post'&&now-featEndEst(g)<=16*36e5)return 2;
    return 3;
  }
  function favWon(g){var f=[g.away,g.home].filter(function(t){return isFav(g.league,t.id);})[0];
    return !!(f&&f.winner);}
  function featuredGames(){
    var now=Date.now(),byTeam={},order=[];
    allGames().forEach(function(g){
      var t=new Date(g.date).getTime(); if(isNaN(t))return;
      var keep=g.state==='in'
        ||(g.state==='pre'&&t>=now-12*36e5&&t<=now+36*36e5)
        ||(g.state==='post'&&now-featEndEst(g)<=16*36e5);
      if(!keep)return;
      [g.away,g.home].forEach(function(tm){
        if(!isFav(g.league,tm.id))return;
        var k=g.league+':'+tm.id;
        if(!byTeam[k]){byTeam[k]=[];order.push(k);}
        if(byTeam[k].indexOf(g)<0)byTeam[k].push(g);
      });
    });
    var seen={},out=[];
    order.forEach(function(k){
      var gs=byTeam[k].filter(function(g){return !seen[g.league+':'+g.id];});
      gs.sort(function(a,b){
        var ra=featRank(a,now),rb=featRank(b,now);
        if(ra!==rb)return ra-rb;
        return ra===2?(new Date(b.date)-new Date(a.date)):(new Date(a.date)-new Date(b.date));
      });
      var pick=gs[0];
      if(pick){seen[pick.league+':'+pick.id]=1;out.push(pick);}
    });
    return out.sort(function(a,b){
      var ra=featRank(a,now),rb=featRank(b,now);
      if(ra!==rb)return ra-rb;
      if(ra===2){var wa=favWon(a)?0:1,wb=favWon(b)?0:1;
        if(wa!==wb)return wa-wb;
        return new Date(b.date)-new Date(a.date);}
      return new Date(a.date)-new Date(b.date);
    });
  }
  function renderFeatured(){
    var list=featuredGames(),nextUp=false;
    if(!list.length){
      var fb=liveGames()[0]||allGames().filter(relevant).filter(function(x){return x.state==='pre';}).sort(function(a,b){return new Date(a.date)-new Date(b.date);})[0];
      list=fb?[fb]:[];nextUp=!!fb&&fb.state==='pre';
    }
    if(!list.length){$('#sp2Featured').innerHTML='<p class="sp2-tsub">No games on the board right now.</p>';return;}
    $('#sp2TodayTitle').textContent='⭐ Your teams';
    $('#sp2FeatTag').textContent=nextUp?'⏭️ Next up':'⭐ Featured — all your teams';
    $('#sp2Featured').innerHTML='<div class="sp2-featlist">'+list.map(gameCard).join('')+'</div>';
  }
  /* MLB offseason countdowns (Derek, Dec 23 2026): scheduled 2027 dates —
     Spring Training games Fri Feb 19, Opening Day Thu Mar 25
     (Opening Night Wed Mar 24). Hidden once Opening Day arrives. */
  function mlbDaysUntil(y,m,d){var now=new Date();return Math.round((new Date(y,m-1,d)-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5);}
  function mlbCountdowns(){var st=mlbDaysUntil(2027,2,19),od=mlbDaysUntil(2027,3,25);return{st:st,od:od,show:od>=0};}
  function mlbCountdownHTML(){var c=mlbCountdowns();if(!c.show)return '';
    function box(icon,label,days,date){return '<div class="sp2-mlbcd-box"><span>'+icon+' '+label+'</span><b>'+(days>0?days+(days===1?' day':' days'):days===0?'Today!':'Underway')+'</b><small>'+date+'</small></div>';}
    return '<div class="sp2-label"><b>⚾ MLB countdown</b><span>2027 season</span></div>'
      +'<div class="sp2-mlbcd">'+box('🌱','Spring Training',c.st,'First games · Fri, Feb 19')
      +box('🏟️','Opening Day',c.od,'Thu, Mar 25 · Opening Night Mar 24')+'</div>';}
  function tileStatus(k){
    var gs=(GAMES[k]||[]).filter(relevant),live=gs.filter(function(g){return g.state==='in';});
    if(k==='yours'){var f=favGame();
      if(f&&f.state==='in')return{live:true,txt:'LIVE '+f.away.abbr+' '+f.away.score+'–'+f.home.score+' '+f.home.abbr+' · '+f.detail};
      if(f&&f.state==='pre')return{txt:fmtTime(f.date)+' · '+f.away.abbr+'–'+f.home.abbr};
      if(f&&f.state==='post')return{txt:'Final '+f.away.abbr+' '+f.away.score+'–'+f.home.score+' '+f.home.abbr};
      return{txt:'No favorite games today'};}
    if(k==='boxing')return{txt:'No event today'};
    if(live.length>1)return{live:true,txt:'LIVE '+live.length+' games · '+(live[0].detail.split(' - ')[1]||live[0].detail)};
    if(live.length===1){var g=live[0];return{live:true,txt:'LIVE '+g.away.abbr+' '+g.away.score+'–'+g.home.score+' '+g.home.abbr+' · '+g.detail};}
    var pre=gs.filter(function(x){return x.state==='pre';}).sort(function(a,b){return new Date(a.date)-new Date(b.date);})[0];
    if(k==='mlb'&&!pre&&!live.length){var mc=mlbCountdowns();return{txt:mc.show?('🌱 Spring Training in '+Math.max(mc.st,0)+'d'):'Offseason'};}
    if(pre){var same=gs.filter(function(x){return x.state==='pre'&&Math.abs(new Date(x.date)-new Date(pre.date))<36e5;}).length;
      return{txt:fmtDay(pre.date)+' '+fmtTime(pre.date)+' · '+(same>1?same+' games':pre.away.abbr+'–'+pre.home.abbr)};}
    if(gs.some(function(x){return x.state==='post'&&isTodayET(x);}))return{txt:'Finals Today'};
    var lastFinal=gs.filter(function(x){return x.state==='post';}).sort(function(a,b){return new Date(b.date)-new Date(a.date);})[0];
    if(lastFinal)return{txt:'Final '+lastFinal.away.abbr+' '+lastFinal.away.score+'–'+lastFinal.home.score+' '+lastFinal.home.abbr};
    return{txt:'No games today'};
  }
  function favLine(k){
    var f=k==='yours'?favGame():favGame(k); if(!f)return null;
    var t=[f.away,f.home].filter(function(x){return isFav(f.league,x.id);})[0]; if(!t)return null;
    if(f.state==='in')return '★ '+t.name.toUpperCase()+' '+f.away.abbr+' '+f.away.score+'–'+f.home.score+' '+f.home.abbr+' · '+f.detail;
    if(f.state==='pre')return '★ '+t.name.toUpperCase()+' '+fmtDay(f.date)+' '+fmtTime(f.date);
    return '★ '+t.name.toUpperCase()+' Final '+f.away.score+'–'+f.home.score;
  }
  function renderTiles(){
    var liveCount=liveGames().length;
    var tile=function(k){
      var st=tileStatus(k),fl=favLine(k);
      var icon=k==='syracuse'
        ?'<span class="sp2-ticon sp2-syrRing"><img src="https://a.espncdn.com/i/teamlogos/ncaa/500/183.png" alt=""></span>'
        :'<span class="sp2-ticon">'+LEAGUES[k].icon+'</span>';
      var sub=fl?'<div class="sp2-tfav">'+esc(fl)+'</div>'
        :k==='mlb'&&mlbCountdowns().show?'<div class="sp2-tsub">🏟️ Opening Day in '+Math.max(mlbCountdowns().od,0)+'d · Mar 25</div>'
        :k==='mlb'?'<div class="sp2-tsub">Spring training is next</div>'
        :k==='ufc'?'<div class="sp2-tsub">Main card</div>'
        :k==='boxing'?'<div class="sp2-tsub">Main event + undercard</div>':'';
      return '<button type="button" class="sp2-tile'+(st.live?' islive':'')+'" data-sp2-open="'+k+'">'
        +'<div class="sp2-thead2">'+icon+'<span class="sp2-tname2">'+LEAGUES[k].name+'</span></div>'
        +'<div class="sp2-tstatus">'+(st.live?'<span class="sp2-livedot"></span><span class="sp2-liveword">LIVE</span> '+esc(st.txt.replace(/^LIVE /,'')):esc(st.txt))+'</div>'+sub+'</button>';
    };
    var h=ORDER.slice(4).map(tile).join('');
    h+='<button type="button" class="sp2-tile wide'+(liveCount?' islive':'')+'" data-sp2-open="news">'
      +'<div class="sp2-thead2"><span class="sp2-ticon">📰</span><span class="sp2-tname2">Sports News</span>'
      +(liveCount?'<span style="margin-left:auto"><span class="sp2-livedot"></span><span class="sp2-liveword">'+liveCount+' LIVE</span></span>':'')+'</div>'
      +'<div class="sp2-headline">'+esc((NEWS[0]&&NEWS[0].headline)||'Headlines loading…')+'</div>'
      +'<div class="sp2-tsub">'+(liveCount?liveCount+' games live now · ':'')+'headlines from every sport</div></button>';
    tilesEl.innerHTML=ORDER.slice(0,4).map(tile).join('');
    var moreEl=document.getElementById('sp2TilesMore'); if(moreEl)moreEl.innerHTML=h;
  }
  function row(g){
    var when=g.state==='in'?'<div class="sp2-when live">● '+esc(g.detail)+'</div>'
      :g.state==='post'?'<div class="sp2-when">Final<br>'+fmtDay(g.date)+'</div>'
      :'<div class="sp2-when">'+fmtTime(g.date)+'<br>'+fmtDay(g.date)+'</div>';
    function line(t){
      return '<div class="sp2-rteam'+(g.state==='post'&&t.winner===false?' sp2-dim':'')+'">'
        +(t.logo?'<img src="'+esc(t.logo)+'" alt="" onerror="this.style.visibility=\'hidden\'">':'')
        +'<b>'+esc(t.name)+(isFav(g.league,t.id)?' <span class="sp2-star">★</span>':'')+'</b><small>'+esc(t.record)+'</small>'
        +(g.state!=='pre'?'<span class="sp2-rscore">'+esc(t.score)+'</span>':'')+'</div>';
    }
    return '<button type="button" class="sp2-row" style="'+grad(g)+'" data-sp2-game="'+g.league+':'+g.id+'">'+when+'<div>'+line(g.away)+line(g.home)+'</div><span>›</span></button>';
  }
  function newsList(lg,cap){
    var items=NEWS.filter(function(n){return !lg||n.league===lg;}).slice(0,cap||12);
    if(!items.length)return '<div class="sp2-empty">No headlines right now.</div>';
    return items.map(newsItemHTML).join('');
  }
  /* Playoff % + Super Bowl projection (Derek, Dec 20 2026): real ESPN
     FPI (NFL) / BPI (NBA) model chances, fetched live; same-origin
     fpi.json/bpi.json only as fallback AND only if refreshed within
     7 days — stale numbers are never shown. No data = no column/card,
     never a guess. NHL/MLB have no honest source here, so no %. */
  var PROJ={};
  function projParse(d){
    var pn=[];((d&&d.categories)||[]).forEach(function(c){if(c&&c.name==='projections')pn=c.names||[];});
    var KM={probmakeplayoffs:'playoff',probmaketitlegame:'makeSB',probwintitle:'winTitle'};
    var out={};
    ((d&&d.teams)||[]).forEach(function(e){
      var tm=(e&&e.team)||{};var rec={name:tm.displayName||tm.shortDisplayName||'',abbr:tm.abbreviation||''};
      ((e&&e.categories)||[]).forEach(function(cat){
        if(!cat||cat.name!=='projections')return;
        (cat.values||[]).forEach(function(v,i){var key=KM[pn[i]];if(key&&v!=null)rec[key]=parseFloat(v);});
      });
      if(rec.playoff!=null||rec.winTitle!=null)out[String(tm.id||'')]=rec;
    });
    return out;
  }
  function loadProj(k){
    if(PROJ[k])return Promise.resolve(PROJ[k]);
    if(k!=='nfl'&&k!=='nba')return Promise.resolve(null);
    var path=k==='nfl'?'football/nfl':'basketball/nba';
    var file=k==='nfl'?'fpi.json':'bpi.json';
    var urls=['https://site.web.api.espn.com/apis/fitt/v3/sports/'+path+'/powerindex?region=us&lang=en',
              'https://site.api.espn.com/apis/fitt/v3/sports/'+path+'/powerindex?region=us&lang=en'];
    function tryUrl(i){
      if(i>=urls.length)return Promise.reject(new Error('proj'));
      return fetchJSON(urls[i]).then(function(d){
        var m=projParse(d);
        if(!Object.keys(m).length)throw new Error('empty');
        return m;
      }).catch(function(){return tryUrl(i+1);});
    }
    return tryUrl(0).catch(function(){
      return fetch(file,{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
        var upd=new Date(d.updated_at||0).getTime();
        if(!upd||Date.now()-upd>7*864e5)throw new Error('stale');
        var m={};(d.teams||[]).forEach(function(r){
          if(r&&(r.playoff!=null||r.winTitle!=null))m[String(r.id||'')]={name:r.name||'',abbr:r.abbr||'',playoff:r.playoff,makeSB:r.makeSB,winTitle:r.winTitle};
        });
        if(!Object.keys(m).length)throw new Error('empty');
        return m;
      });
    }).then(function(m){PROJ[k]=m;return m;}).catch(function(){return null;});
  }
  function fmtPct1(v){
    if(v==null||isNaN(v))return '—';
    var x=Math.round(v*10)/10;
    return (x%1===0?String(Math.round(x)):String(x))+'%';
  }
  function sbProjectionHTML(proj,confOf,logoOf){
    if(!proj)return '';
    var rows=Object.keys(proj).map(function(id){var r=proj[id];r.id=id;return r;})
      .filter(function(r){return r.winTitle!=null;})
      .sort(function(a,b){return b.winTitle-a.winTitle;});
    if(!rows.length)return '';
    var top=rows.slice(0,6);
    var afc=rows.filter(function(r){return confOf[r.id]==='AFC'&&r.makeSB!=null;})
      .sort(function(a,b){return b.makeSB-a.makeSB;})[0];
    var nfc=rows.filter(function(r){return confOf[r.id]==='NFC'&&r.makeSB!=null;})
      .sort(function(a,b){return b.makeSB-a.makeSB;})[0];
    var matchup=(afc&&nfc)
      ?'<div class="sp2-sb-match">'
        +'<span>'+logoOf(afc)+'<b>'+esc(afc.abbr||afc.name)+'</b><small>'+fmtPct1(afc.makeSB)+' to reach it</small></span>'
        +'<i>vs</i>'
        +'<span>'+logoOf(nfc)+'<b>'+esc(nfc.abbr||nfc.name)+'</b><small>'+fmtPct1(nfc.makeSB)+' to reach it</small></span></div>'
      :'';
    var max=top[0].winTitle||1;
    var list=top.map(function(r){
      return '<div class="sp2-sb-row">'+logoOf(r)+'<b>'+esc(r.name||r.abbr)+'</b>'
        +'<span class="sp2-sb-bar"><i style="width:'+Math.max(3,Math.round(r.winTitle/max*100))+'%"></i></span>'
        +'<span class="sp2-sb-pct">'+fmtPct1(r.winTitle)+'</span></div>';
    }).join('');
    return '<div class="sp2-label"><b>🏆 Super Bowl projection</b><span>ESPN FPI model</span></div>'
      +'<div class="sp2-stand sp2-sb">'+matchup+list
      +'<p class="sp2-sb-note">Projected matchup and title chances from ESPN’s FPI model.</p></div>';
  }
  /* Standings filter (Derek, Dec 30 2026): By Division (default),
     By Conference (the 2 conferences/leagues), or All Teams. */
  var STANDMODE={},STANDCACHE={};
  function standSort(k,entries){
    function sv(e,n){var v=0;(e.stats||[]).forEach(function(x){if(x.name===n)v=parseFloat(x.value!=null?x.value:x.displayValue)||0;});return v;}
    return entries.slice().sort(function(a,b){
      if(k==='nhl')return (sv(b,'points')-sv(a,'points'))||(sv(b,'wins')-sv(a,'wins'))||(sv(a,'losses')-sv(b,'losses'));
      return (sv(b,'winPercent')-sv(a,'winPercent'))||(sv(b,'wins')-sv(a,'wins'))||(sv(a,'losses')-sv(b,'losses'));
    });
  }
  function standCardHTML(k,title,entries,proj){
    var hasProj=!!proj;
    var rows=standSort(k,entries).map(function(e,i){
      var st={};(e.stats||[]).forEach(function(x){st[x.name]=x.displayValue;});
      var tid=e.team&&e.team.id;
      var pr=proj?proj[String(tid||'')]:null;
      return '<button type="button" class="sp2-srow'+(hasProj?' sp2-srow-proj':'')+(isFav(k,tid)?' sp2-favrow':'')+'" data-sp2-team="'+k+':'+tid+'"><span>'+(i+1)+'</span>'
        +'<span><img src="'+esc((e.team&&e.team.logos&&e.team.logos[0]&&e.team.logos[0].href)||'')+'" alt="" onerror="this.style.visibility=\'hidden\'"><b>'
        +esc((e.team&&(e.team.shortDisplayName||e.team.displayName))||'')+(isFav(k,tid)?' <span class="sp2-star">★</span>':'')+'</b></span>'
        +'<span class="sp2-num">'+esc(st.wins==null?'':st.wins)+'</span><span class="sp2-num">'+esc(st.losses==null?'':st.losses)+'</span>'
        +'<span class="sp2-num">'+esc(k==='nhl'?(st.points==null?'':st.points):(st.winPercent==null?'':st.winPercent))+'</span>'
        +(hasProj?'<span class="sp2-num sp2-ply">'+fmtPct1(pr?pr.playoff:null)+'</span>':'')
        +'</button>';
    }).join('');
    var head='<div class="sp2-shead'+(hasProj?' sp2-srow-proj':'')+'"><span></span><span>TEAM</span><span>W</span><span>L</span><span>'+(k==='nhl'?'PTS':'PCT')+'</span>'+(hasProj?'<span>PLAYOFF %</span>':'')+'</div>';
    return '<div class="sp2-stand"><h3>'+esc(title)+'</h3>'+head+rows+'</div>';
  }
  function standGroupsHTML(k,mode){
    var c=STANDCACHE[k];if(!c)return '';
    if(mode==='conf'){
      var confs=[];
      c.groups.forEach(function(g){
        var name=g.confName||g.name||'Standings';
        var found=null;confs.forEach(function(x){if(x.name===name)found=x;});
        if(!found){found={name:name,entries:[]};confs.push(found);}
        found.entries=found.entries.concat(g.entries);
      });
      return confs.map(function(x){return standCardHTML(k,x.name,x.entries,c.proj);}).join('');
    }
    if(mode==='all'){
      var all=[];c.groups.forEach(function(g){all=all.concat(g.entries);});
      return standCardHTML(k,'All Teams',all,c.proj);
    }
    return c.groups.map(function(g){return standCardHTML(k,g.name||'Standings',g.entries,c.proj);}).join('');
  }
  function standingsHTML(k){
    if(['nfl','nba','nhl','mlb'].indexOf(k)<0)return Promise.resolve('');
    return Promise.all([
      fetchJSON('https://site.api.espn.com/apis/v2/sports/'+LEAGUES[k].path+'/standings?level=3'),
      loadProj(k)
    ]).then(function(res){
      var d=res[0],proj=res[1];
      var groups=[];
      (d.children||[]).forEach(function(c){
        if(c.children&&c.children.length){
          c.children.forEach(function(g){if(g.standings&&g.standings.entries)groups.push({name:g.name,confName:c.name,entries:g.standings.entries});});
        }else if(c.standings&&c.standings.entries){
          groups.push({name:c.name,confName:c.name,entries:c.standings.entries});
        }
      });
      if(!groups.length&&d.standings&&d.standings.entries)groups=[{name:d.name,confName:d.name,entries:d.standings.entries}];
      var confOf={},logoById={};
      groups.forEach(function(g){
        var conf=/AFC|American Football/.test(g.name||'')?'AFC':/NFC|National Football/.test(g.name||'')?'NFC':'';
        g.entries.forEach(function(e){
          var tid=String((e.team&&e.team.id)||'');
          if(conf)confOf[tid]=conf;
          logoById[tid]=(e.team&&e.team.logos&&e.team.logos[0]&&e.team.logos[0].href)||'';
        });
      });
      function logoOf(r){
        var src=logoById[r.id]||'';
        return src?'<img src="'+esc(src)+'" alt="" onerror="this.style.visibility=\'hidden\'">':'';
      }
      STANDCACHE[k]={groups:groups,proj:proj};
      var mode=STANDMODE[k]||'div';
      var hasProj=!!proj;
      var sb=(k==='nfl')?sbProjectionHTML(proj,confOf,logoOf):'';
      var pills=[['div','By Division'],['conf','By Conference'],['all','All Teams']].map(function(p){
        return '<button type="button" class="sp2-chip sp2-standpill'+(mode===p[0]?' sel':'')+'" data-sp2-standmode="'+k+':'+p[0]+'" aria-pressed="'+(mode===p[0])+'">'+p[1]+'</button>';
      }).join('');
      return sb
        +'<div class="sp2-label"><b>Standings</b><span>'+LEAGUES[k].name+(hasProj?' · playoff %: ESPN '+(k==='nfl'?'FPI':'BPI'):'')+' · tap a team</span></div>'
        +'<div class="sp2-standpills">'+pills+'</div>'
        +'<div id="sp2StandGroups">'+standGroupsHTML(k,mode)+'</div>';
    }).catch(function(){return '<div class="sp2-empty">Standings unavailable right now.</div>';});
  }
  function renderSwitch(){
    var chips=[['yours','⭐ Teams']].concat(ORDER.filter(function(k){return k!=='yours';}).map(function(k){return[k,LEAGUES[k].icon+' '+LEAGUES[k].name];})).concat([['news','📰 News']]);
    $('#sp2Switch').innerHTML=chips.map(function(c){
      return '<button type="button" class="sp2-chip'+(filter===c[0]?' sel':'')+'" data-sp2-open="'+c[0]+'">'
        +(liveGames(c[0]).length?'<span class="sp2-livedot"></span>':'')+c[1]+'</button>';
    }).join('');
  }
  function renderPage(){
    renderSwitch();
    $('#sp2PageTitle').textContent=filter==='yours'?'⭐ Your teams':LEAGUES[filter].icon+' '+LEAGUES[filter].name;
    var live=filter==='yours'
      ?allGames().filter(function(g){return g.state==='in'&&(isFav(g.league,g.away.id)||isFav(g.league,g.home.id));})
      :liveGames(filter);
    var pillGame=live[0]||favGame(filter==='news'?null:filter);
    var h=pillGame
      ?'<button type="button" class="sp2-pill" data-sp2-game="'+pillGame.league+':'+pillGame.id+'">'
        +(pillGame.state==='in'?'<span class="sp2-livedot"></span>':'<span style="color:#4ade80">●</span>')
        +(pillGame.away.logo?'<img src="'+esc(pillGame.away.logo)+'" alt="">':'')
        +esc(pillGame.away.abbr)+' '+(pillGame.state==='pre'?'vs':esc(pillGame.away.score)+'–'+esc(pillGame.home.score))+' '+esc(pillGame.home.abbr)
        +(pillGame.home.logo?'<img src="'+esc(pillGame.home.logo)+'" alt="">':'')
        +'<span class="sp2-clk">'+(pillGame.state==='in'?esc(pillGame.detail):fmtDay(pillGame.date)+' '+fmtTime(pillGame.date))+'</span></button>'
      :'';
    if(filter==='news'){
      h+='<div id="sp2NewsBox">'+newsPageHTML()+'</div>';
    }else if(filter==='yours'){
      var gs=favTeamGames();
      h+='<div class="sp2-label"><b>⭐ Your teams</b><span>Tap a game for the full sheet</span></div>';
      h+=gs.length?gs.map(gameCard).join('<div style="height:10px"></div>'):'<div class="sp2-empty">No favorite-team games on the board.</div>';
      h+='<div class="sp2-label"><b>📰 Sports News</b><span>Top headlines</span></div>'+newsList(null);
    }else{
      var slate=(GAMES[filter]||[]).filter(relevant).slice().sort(function(a,b){
        return ({in:0,pre:1,post:2}[a.state]-{in:0,pre:1,post:2}[b.state])||(new Date(a.date)-new Date(b.date));});
      if(filter==='mlb')h+=mlbCountdownHTML();
      var fg=favGame(filter);
      if(fg)h+='<div class="sp2-label"><b>⭐ Featured</b><span>'+LEAGUES[filter].name+'</span></div>'+gameCard(fg);
      /* Featured game never repeats in the slate; Syracuse is one team, one widget. */
      slate=filter==='syracuse'?[]:slate.filter(function(g){return !fg||String(g.id)!==String(fg.id);});
      if(filter!=='syracuse'){
        /* Today's finals read "Finals Today" (Derek, Dec 23 2026);
           older (<24h) finals get no label at all — just their game
           buttons under the labeled groups. */
        var groups=[
          ['● Live now',slate.filter(function(g){return g.state==='in';})],
          ['Upcoming',slate.filter(function(g){return g.state==='pre';})],
          ['Finals Today',slate.filter(function(g){return g.state==='post'&&isTodayET(g);})]
        ].filter(function(gr){return gr[1].length;});
        var olderFinals=slate.filter(function(g){return g.state==='post'&&!isTodayET(g);});
        if(groups.length||olderFinals.length){
          h+=groups.map(function(gr){
            return '<div class="sp2-label"><b>'+LEAGUES[filter].icon+' '+gr[0]+'</b><span>'+LEAGUES[filter].name+' · '+gr[1].length+(gr[1].length===1?' game':' games')+'</span></div>'
              +gr[1].map(row).join('');
          }).join('');
          h+=olderFinals.map(row).join('');
        }else{
          h+='<div class="sp2-label"><b>'+LEAGUES[filter].icon+' '+LEAGUES[filter].name+' slate</b><span>0 games</span></div>'
            +'<div class="sp2-empty">'+(filter==='boxing'?'No event today.':'No games today.')+'</div>';
        }
      }else if(!fg){
        h+='<div class="sp2-empty">No games today.</div>';
      }
      h+='<div class="sp2-label"><b>📰 '+LEAGUES[filter].name+' news</b><span>Headlines</span></div>'+newsList(filter==='syracuse'?null:filter,20);
      h+='<div id="sp2StandBox"></div>';
    }
    $('#sp2PageBody').innerHTML=h;
    try{fillPreWp();}catch(e){}
    page.scrollTop=0;
    var box=$('#sp2StandBox');
    if(box)standingsHTML(filter).then(function(s){var b=$('#sp2StandBox');if(b)b.innerHTML=s;});
  }
  function openPage(k){filter=k;page.classList.add('on');document.body.style.overflow='hidden';renderPage();}
  function closePage(){page.classList.remove('on');document.body.style.overflow='';}
  $('#sp2OpenBtn').addEventListener('click',function(){openPage('yours');});
  var sp2MoreBtn=document.getElementById('sp2MoreBtn');
  if(sp2MoreBtn)sp2MoreBtn.addEventListener('click',function(){
    var wrap=document.getElementById('sp2More'); if(!wrap)return;
    var open=wrap.classList.toggle('open');
    sp2MoreBtn.setAttribute('aria-expanded',open?'true':'false');
    var w=sp2MoreBtn.querySelector('.wxmore-word'); if(w)w.textContent=open?'Less':'More';
  });
  $('#sp2BackBtn').addEventListener('click',closePage);
  document.addEventListener('click',function(e){
    var t=e.target;
    var open=t.closest&&t.closest('[data-sp2-open]');
    if(open){openPage(open.getAttribute('data-sp2-open'));return;}
    var game=t.closest&&t.closest('[data-sp2-game]');
    if(game){var p=game.getAttribute('data-sp2-game').split(':');openSheet(p[0],p[1]);return;}
    var nsp=t.closest&&t.closest('[data-sp2-newsport]');
    if(nsp){NEWSF.sport=nsp.getAttribute('data-sp2-newsport');NEWSF.team=null;NEWSF.shown=15;
      var nb=$('#sp2NewsBox');if(nb)nb.innerHTML=newsPageHTML();return;}
    var ntm=t.closest&&t.closest('[data-sp2-newsteam]');
    if(ntm){NEWSF.team=ntm.getAttribute('data-sp2-newsteam')||null;NEWSF.shown=15;
      var nb2=$('#sp2NewsBox');if(nb2)nb2.innerHTML=newsPageHTML();return;}
    var story=t.closest&&t.closest('[data-sp2-story]');
    if(story){openStory(parseInt(story.getAttribute('data-sp2-story'),10));return;}
    var nmr=t.closest&&t.closest('[data-sp2-newsmore]');
    if(nmr){NEWSF.shown+=15;var nb3=$('#sp2NewsBox');if(nb3)nb3.innerHTML=newsPageHTML();return;}
    var sm=t.closest&&t.closest('[data-sp2-standmode]');
    if(sm){
      var sp=sm.getAttribute('data-sp2-standmode').split(':');
      STANDMODE[sp[0]]=sp[1];
      var box=$('#sp2StandGroups');if(box)box.innerHTML=standGroupsHTML(sp[0],sp[1]);
      document.querySelectorAll('[data-sp2-standmode]').forEach(function(b){
        var on=b===sm;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',String(on));
      });
      return;
    }
    var team=t.closest&&t.closest('[data-sp2-team]');
    if(team){var q=team.getAttribute('data-sp2-team').split(':');openTeam(q[0],q[1]);}
  });
  function openTeam(lg,id){
    var sheet=$('#sp2Sheet');
    sheetWrap.classList.add('on');
    sheet.innerHTML='<div class="sp2-grab"></div><div style="display:flex;justify-content:space-between;align-items:center"><small style="color:#9db3a4;font-weight:800">'+LEAGUES[lg].name+' · SCHEDULE</small><button type="button" class="sp2-x" data-sp2-close>✕</button></div><div class="sp2-card">Loading schedule…</div>';
    fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+LEAGUES[lg].path+'/teams/'+id+'/schedule').then(function(d){
      var evs=(d.events||[]).map(function(e){return parseEvent(e,lg);});
      var now=Date.now();
      evs.sort(function(a,b){return Math.abs(new Date(a.date)-now)-Math.abs(new Date(b.date)-now);});
      sheet.innerHTML='<div class="sp2-grab"></div><div style="display:flex;justify-content:space-between;align-items:center"><small style="color:#9db3a4;font-weight:800">'+LEAGUES[lg].name+' · SCHEDULE</small><button type="button" class="sp2-x" data-sp2-close>✕</button></div>'
        +'<div style="height:12px"></div>'+(evs.length?evs.slice(0,10).map(row).join(''):'<div class="sp2-empty">Schedule unavailable.</div>');
    }).catch(function(){
      sheet.innerHTML='<div class="sp2-grab"></div><div style="text-align:right"><button type="button" class="sp2-x" data-sp2-close>✕</button></div><div class="sp2-empty">Schedule unavailable right now.</div>';
    });
  }
  function closeSheet(){sheetWrap.classList.remove('on');}
  sheetWrap.addEventListener('click',function(e){
    if(e.target===sheetWrap||(e.target.closest&&e.target.closest('[data-sp2-close]')))closeSheet();
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){if(sheetWrap.classList.contains('on'))closeSheet();else if(page.classList.contains('on'))closePage();}
  });
  function openSheet(lg,id){
    var g=allGames().filter(function(x){return x.league===lg&&String(x.id)===String(id);})[0];
    if(!g)return;
    var sheet=$('#sp2Sheet');
    sheetWrap.classList.add('on');
    sheet.innerHTML='<div class="sp2-grab"></div>'
      +'<div style="display:flex;justify-content:space-between;align-items:center"><small style="color:#9db3a4;font-weight:800">'+LEAGUES[lg].name+' · '+fmtDay(g.date).toUpperCase()+'</small><button type="button" class="sp2-x" data-sp2-close>✕</button></div>'
      +'<div class="sp2-hero" style="'+grad(g)+';margin-top:12px"><div class="sp2-face">'+teamCol(g.away,lg)
      +'<div><div class="sp2-score">'+(g.state==='pre'?fmtTime(g.date):esc(g.away.score)+'–'+esc(g.home.score))+'</div>'
      +'<div class="sp2-clock">'+(g.state==='in'?'● '+esc(g.detail):esc(g.detail||fmtDay(g.date)))+'</div>'
      +(g.situation?'<div class="sp2-tsub" style="color:#fff">'+esc(g.situation)+'</div>':'')+'</div>'+teamCol(g.home,lg)+'</div>'
      +((g.away.lines.length||g.home.lines.length)
        ?'<div class="sp2-linescore"><table><tr><th></th>'+g.away.lines.map(function(_,i){return '<th>'+(i+1)+'</th>';}).join('')+'<th>T</th></tr>'
          +'<tr><td>'+esc(g.away.abbr)+'</td>'+g.away.lines.map(function(v){return '<td>'+v+'</td>';}).join('')+'<td><b>'+esc(g.away.score)+'</b></td></tr>'
          +'<tr><td>'+esc(g.home.abbr)+'</td>'+g.home.lines.map(function(v){return '<td>'+v+'</td>';}).join('')+'<td><b>'+esc(g.home.score)+'</b></td></tr></table></div>'
        :'')
      +'</div><div id="sp2SheetExtra"><div class="sp2-card">Loading scoring plays &amp; stats…</div></div>';
    sheet.scrollTop=0;
    if(!g.path){$('#sp2SheetExtra').innerHTML='<div class="sp2-card">Detailed sheet unavailable for this event.</div>';return;}
    fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+g.path+'/summary?event='+id).then(function(d){
      var h='';
      /* Win % both teams (Derek, Dec 30 2026): live winprobability
         is empty pregame, so fall back to ESPN Matchup Predictor
         (exists even when tomorrow's moneyline does not), then
         pickcenter/scoreboard moneyline implied %. No source =
         no card, never guessed. No betting numbers shown. */
      var homePct=null,wpSrc='';
      var wp=(d.winprobability||[]).slice(-1)[0];
      if(wp&&wp.homeWinPercentage!=null&&!isNaN(wp.homeWinPercentage)){
        var wv=wp.homeWinPercentage;if(wv>1)wv=wv/100;
        homePct=Math.max(0,Math.min(1,wv))*100;wpSrc='live ESPN model';
      }
      if(homePct==null&&g.state==='pre'&&d.predictor&&d.predictor.homeTeam&&d.predictor.awayTeam){
        var ph=parseFloat(d.predictor.homeTeam.gameProjection),pa=parseFloat(d.predictor.awayTeam.gameProjection);
        if(!isNaN(ph)&&!isNaN(pa)&&(ph+pa)>0){homePct=ph/(ph+pa)*100;wpSrc='ESPN Matchup Predictor';}
      }
      if(homePct==null&&g.state!=='post'){
        var pc=(d.pickcenter||[])[0],ml2=g.ml||null;
        if(!ml2&&pc&&pc.homeTeamOdds&&pc.awayTeamOdds&&pc.homeTeamOdds.moneyLine!=null&&pc.awayTeamOdds.moneyLine!=null)
          ml2={home:String(pc.homeTeamOdds.moneyLine),away:String(pc.awayTeamOdds.moneyLine)};
        if(ml2){
          var imp=function(o){if(String(o).toUpperCase()==='EVEN')o=100;o=parseInt(o,10);if(isNaN(o)||o===0)return null;return o<0?(-o)/((-o)+100):100/(o+100);};
          var ia=imp(ml2.away),ih=imp(ml2.home);
          if(ia!=null&&ih!=null&&(ia+ih)>0){homePct=ih/(ia+ih)*100;wpSrc='pregame win %';}
        }
      }
      if(homePct!=null&&g.state!=='post'){
        var hpR=Math.round(homePct),apR=100-hpR;
        h+='<div class="sp2-card"><h3>Win probability</h3>'
          +'<div style="display:flex;justify-content:space-between;align-items:baseline;font-weight:800">'
          +'<span>'+esc(g.away.abbr||g.away.name)+' '+apR+'%</span><span>'+esc(g.home.abbr||g.home.name)+' '+hpR+'%</span></div>'
          +'<div class="sp2-winbar"><i style="width:'+apR+'%;background:'+g.away.alt+'"></i><i style="width:'+hpR+'%;background:'+g.home.alt+'"></i></div>'
          +'<div class="sp2-tsub">'+esc(g.away.name)+' at '+esc(g.home.name)+' · '+wpSrc+'</div></div>';
      }
      var plays=d.scoringPlays||[];
      h+='<div class="sp2-card"><h3>Scoring plays</h3>'+(plays.length
        ?plays.map(function(p){return '<div class="sp2-play"><small>'+esc((p.period&&p.period.displayValue)||'')+' '+esc((p.clock&&p.clock.displayValue)||'')+'</small><span>'+esc(p.text||'')+'</span><b>'+p.awayScore+'–'+p.homeScore+'</b></div>';}).join('')
        :'<p class="sp2-tsub">No scoring plays yet.</p>')+'</div>';
      var teams=(d.boxscore&&d.boxscore.teams)||[];
      if(teams.length===2){
        var stats=(teams[0].statistics||[]).slice(0,8);
        h+='<div class="sp2-card"><h3>Team stats</h3>'+stats.map(function(s,i){
          return '<div class="sp2-stat"><span>'+esc(s.displayValue)+'</span><label>'+esc(s.label||s.name)+'</label><span style="text-align:right">'+esc((teams[1].statistics[i]&&teams[1].statistics[i].displayValue)||'')+'</span></div>';
        }).join('')+'</div>';
      }
      if(g.link)h+='<p style="text-align:center"><a href="'+esc(g.link)+'" target="_blank" rel="noopener" style="color:#7ee2a8;font-weight:800">Full box score on ESPN →</a></p>';
      var ex=$('#sp2SheetExtra'); if(ex)ex.innerHTML=h;
    }).catch(function(){
      var ex=$('#sp2SheetExtra'); if(ex)ex.innerHTML='<div class="sp2-card">Detailed sheet unavailable for this game right now.</div>';
    });
  }
  /* Pregame win % fill (Derek, Dec 30 2026): tomorrow's games often
     have no ESPN moneyline yet (Dec 31 NBA odds=null) but the summary
     Matchup Predictor does (NY 59.8 / PHX 40.2) — fill card
     placeholders from it. No predictor = stays blank, never guessed. */
  var preWpCache={},preWpQueue=[],preWpActive=0;
  function fillPreWp(){
    document.querySelectorAll('[data-sp2-prewp]').forEach(function(el){
      if(el.textContent||el.getAttribute('data-done'))return;
      var key=el.getAttribute('data-sp2-prewp');
      if(preWpCache[key]){el.textContent=preWpCache[key];el.setAttribute('data-done','1');return;}
      if(preWpCache[key]==='')return;
      if(preWpQueue.indexOf(key)<0)preWpQueue.push(key);
    });
    while(preWpActive<3&&preWpQueue.length){
      (function(key){
        preWpActive++;
        var parts=key.split(':'),lg=parts[0],id=parts.slice(1).join(':');
        var g=allGames().filter(function(x){return x.league===lg&&String(x.id)===String(id);})[0];
        if(!g||!g.path){preWpCache[key]='';preWpActive--;return;}
        fetchJSON('https://site.api.espn.com/apis/site/v2/sports/'+g.path+'/summary?event='+id).then(function(d){
          var pr=d&&d.predictor,txt='';
          if(pr&&pr.homeTeam&&pr.awayTeam){
            var hp=parseFloat(pr.homeTeam.gameProjection),ap=parseFloat(pr.awayTeam.gameProjection);
            if(!isNaN(hp)&&!isNaN(ap)&&(hp+ap)>0){
              var fav=hp>=ap?g.home:g.away,fp=Math.round(Math.max(hp,ap)/(hp+ap)*100);
              txt=fp===50?'50/50':(fav.abbr||fav.name)+' '+fp+'% to win';
            }
          }
          preWpCache[key]=txt;
          document.querySelectorAll('[data-sp2-prewp="'+key+'"]').forEach(function(el){el.textContent=txt;el.setAttribute('data-done','1');});
        }).catch(function(){preWpCache[key]='';}).then(function(){preWpActive--;fillPreWp();});
      })(preWpQueue.shift());
    }
  }
  function paint(){try{renderFeatured();}catch(e){}try{renderTiles();}catch(e){}try{fillPreWp();}catch(e){}
    if(page.classList.contains('on')){try{renderPage();}catch(e){}}}
  function refresh(){
    /* Paint tiles immediately and again as each league lands, so one
       slow/failed ESPN feed can never leave Sports blank. */
    paint();
    var jobs=ORDER.filter(function(k){return k!=='yours';}).map(function(k){
      return loadLeague(k).then(paint,paint);});
    jobs.push(loadNews().then(paint,paint));
    return Promise.all(jobs).then(paint);
  }
  refresh();
  setInterval(refresh,60000);
})();

/* DN articles auto-expire 48h after publish (Derek, Dec 21 2026):
   expired articles move to the hidden archive (not deleted).
   Derek extends or dismisses earlier by telling Muse, who edits
   data-dn-expires / removes the article in a push. */
(function(){
  var now=Date.now();
  document.querySelectorAll('[data-dn-article][data-dn-expires]').forEach(function(el){
    if(now<new Date(el.getAttribute('data-dn-expires')).getTime())return;
    var arch=document.getElementById('dnArticleArchive');
    try{
      var saved=JSON.parse(localStorage.getItem('dn-article-archive')||'[]');
      if(!saved.some(function(x){return x.id===el.getAttribute('data-dn-article');})){
        saved.push({id:el.getAttribute('data-dn-article'),published:el.getAttribute('data-dn-published'),expired:el.getAttribute('data-dn-expires'),html:el.outerHTML});
        localStorage.setItem('dn-article-archive',JSON.stringify(saved));
      }
    }catch(e){}
    if(arch)arch.appendChild(el);else el.hidden=true;
  });
  /* Pinned DN article: visible only under Top Stories chip; tap opens
     full article overlay, Back/Esc closes (Derek, Dec 21 2026). */
  document.querySelectorAll('[data-dn-article]').forEach(function(el){
    if(el.closest('#dnArticleArchive'))return;
    var card=el.querySelector('.dn-pin-card'),ov=el.querySelector('.dn-article-overlay');
    function syncPin(){
      var active=document.querySelector('#newsFeedCard .nchip.is-active');
      el.hidden=!(active&&active.getAttribute('data-nfeed')==='topnews');
    }
    document.querySelectorAll('#newsFeedCard .nchip').forEach(function(ch){
      ch.addEventListener('click',function(){setTimeout(syncPin,0);});
    });
    syncPin();
    if(!card||!ov)return;
    function open(){ov.hidden=false;document.body.style.overflow='hidden';var b=ov.querySelector('.dn-article-back');if(b)b.focus();}
    function close(){ov.hidden=true;document.body.style.overflow='';card.focus();}
    card.addEventListener('click',open);
    card.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    var back=ov.querySelector('.dn-article-back');
    if(back)back.addEventListener('click',close);
    ov.addEventListener('click',function(e){if(e.target===ov)close();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!ov.hidden)close();});
  });
})();

/* Cookies for Santa (Dec 21) */
(function(){var b=document.getElementById('cookieBtn'),c=document.getElementById('cookieCount'),l=document.getElementById('cookieLine');if(!b)return;var n=0;try{n=+localStorage.getItem('dn-cookies')||0;}catch(e){}function r(){c.textContent=n;l.textContent=n===0?'Tap to leave a cookie on the plate for Christmas Eve.':n<5?'Santa is going to love these. Keep going!':'That plate is loaded — Santa might need a bigger sleigh! 🎅';}b.addEventListener('click',function(){n++;try{localStorage.setItem('dn-cookies',String(n));}catch(e){}r();});r();})();

/* Full dark mode (Derek, Dec 21 2026): press the Derek News name
   up top 3 times quick to toggle. Saved per phone (dn-dark);
   applied before paint by the inline script in index.html. */
(function(){
  var name=document.getElementById('dnTopName');
  function apply(on,announce){
    document.body.classList.toggle('dn-dark',on);
    document.documentElement.style.background=on?'#020604':'';
    var meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute('content',on?'#020604':'#a80f18');
    try{localStorage.setItem('dn-dark',on?'1':'0');}catch(e){}
    if(announce){
      var t=document.querySelector('.dn-dark-toast');
      if(!t){t=document.createElement('div');t.className='dn-dark-toast';t.setAttribute('role','status');document.body.appendChild(t);}
      t.textContent=on?'🌙 Dark mode on':'☀️ Dark mode off';
      t.classList.add('on');
      clearTimeout(t._dnTimer);
      t._dnTimer=setTimeout(function(){t.classList.remove('on');},1600);
      if(navigator.vibrate)try{navigator.vibrate(12);}catch(e){}
    }
  }
  var saved=false;
  try{saved=localStorage.getItem('dn-dark')==='1';}catch(e){}
  if(saved)apply(true,false);
  if(!name)return;
  var taps=0,timer=null;
  name.addEventListener('click',function(){
    taps++;
    if(timer)clearTimeout(timer);
    if(taps>=3){taps=0;apply(!document.body.classList.contains('dn-dark'),true);return;}
    timer=setTimeout(function(){taps=0;},900);
  });
})();

/* Christmas countdowns featured up top (Derek, Dec 23, 2026): tree
   lighting (daily 5-9 PM, existing logic), Santa takeoff Dec 24 5:00 AM ET (matching Google),
   Santa arrival Dec 24 11:55 PM visitor-local (Cicero anchor), Christmas
   Eve, Christmas Day. All five visible together in the compact panel. */
(function(){
  var list=document.getElementById('xCdList');
  if(!list)return;
  function fmt(ms){
    if(ms<=0)return 'Now!';
    var s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60;
    if(d>0)return d+'d '+h+'h '+m+'m';
    if(h>0)return h+'h '+m+'m '+String(sec).padStart(2,'0')+'s';
    return m+'m '+String(sec).padStart(2,'0')+'s';
  }
  function set(id,txt){var e=document.getElementById(id);if(e)e.textContent=txt;}
  function tick(){
    var now=new Date(),y=now.getFullYear();
    if(now>new Date(y,11,25,23,59,59))y+=1;
    var litStart=new Date(now.getFullYear(),now.getMonth(),now.getDate(),17,0,0);
    var litEnd=new Date(now.getFullYear(),now.getMonth(),now.getDate(),21,0,0);
    var lit=now>=litStart&&now<litEnd;
    var tree=lit?litEnd:(now<litStart?litStart:new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,17,0,0));
    var takeoff=new Date(Date.UTC(y,11,24,10,0,0)); /* 5:00 AM ET (EST), matching Google */
    var arrival=new Date(y,11,24,23,55,0);
    var eve=new Date(y,11,24,0,0,0),xmas=new Date(y,11,25,0,0,0);
    set('xCdTree',lit?'Lit now! 🎄':fmt(tree-now));
    set('xCdTreeSub',lit?'Lights on until 9:00 PM':'Lights on daily 5:00–9:00 PM');
    set('xCdArrival',now>=arrival?'Santa has arrived! 🎅':fmt(arrival-now));
    set('xCdXmas',now>=xmas?'Merry Christmas! 🎁':fmt(xmas-now));
  }
  tick();setInterval(tick,1000);
})();

/* Section usage (Dec 23, 2026, Derek's ask): privacy-light, on-device
   only. Counts per section: views (scrolled into center of screen),
   nav taps, and seconds spent. Stored in localStorage on each
   visitor's own phone — nothing is sent anywhere. If a GoatCounter
   script is ever added to the page, section views also fire as
   events there automatically. Hidden report: open #dnusage. */
(function(){
  var KEY='dn-section-usage-v1';
  var NAMES={home:'🏠 Home',christmas:'🎄 Christmas',weather:'🌤️ Weather',coc:'⚔️ CoC',sports:'🏈 Sports',news:'📰 News',faith:'🙏 Verse of the Day'};
  function load(){try{var d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&d.sections)return d;}catch(e){}return{since:new Date().toISOString(),sections:{}};}
  var data=load(),dirty=false;
  function save(){if(!dirty)return;dirty=false;try{localStorage.setItem(KEY,JSON.stringify(data));}catch(e){}}
  function sec(k){if(!data.sections[k])data.sections[k]={views:0,taps:0,secs:0};return data.sections[k];}
  var current=null;
  function setCurrent(k){
    if(!k||k===current)return;current=k;sec(k).views++;dirty=true;save();
    try{if(window.goatcounter&&window.goatcounter.count)window.goatcounter.count({path:'section-'+k,title:'Section: '+k,event:true});}catch(e){}
  }
  /* Which section owns the middle of the screen (all-page scroll),
     or the active view (tab mode). */
  var views=[].slice.call(document.querySelectorAll('main.view[id^="view-"]'));
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){if(e.isIntersecting)setCurrent(e.target.id.replace('view-',''));});
    },{rootMargin:'-45% 0px -50% 0px',threshold:0});
    views.forEach(function(v){io.observe(v);});
  }
  setInterval(function(){
    if(document.hidden)return;
    var k=current;
    if(!document.body.classList.contains('dn-allpage')){
      var a=document.querySelector('main.view.active');if(a)k=a.id.replace('view-','');
    }
    if(k&&NAMES[k]){sec(k).secs+=5;dirty=true;save();}
  },5000);
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-jump],[data-go]'):null;if(!b)return;
    var k=b.getAttribute('data-jump')||b.getAttribute('data-go');
    if(k&&NAMES[k]){sec(k).taps++;dirty=true;save();}
  },true);
  window.__dnUsage={data:function(){return data;},reset:function(){data={since:new Date().toISOString(),sections:{}};dirty=true;save();}};
  /* Hidden report at #dnusage (not linked anywhere). */
  var ov=null;
  function fmtSecs(s){if(s<60)return s+'s';if(s<3600)return Math.round(s/60)+'m';return (s/3600).toFixed(1)+'h';}
  function render(){
    if(!ov)return;
    var rows=Object.keys(NAMES).map(function(k){var d=data.sections[k]||{views:0,taps:0,secs:0};return{k:k,views:d.views,taps:d.taps,secs:d.secs};})
      .sort(function(a,b){return b.secs-a.secs||b.views-a.views;});
    var since=data.since?new Date(data.since).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'—';
    ov.querySelector('.dnu-list').innerHTML=rows.map(function(r,i){
      return '<div style="display:flex;justify-content:space-between;gap:10px;padding:10px 2px;border-bottom:1px solid rgba(128,128,128,.25)"><span>'+(i+1)+'. '+NAMES[r.k]+'</span><span style="opacity:.8">'+r.views+' views · '+r.taps+' taps · '+fmtSecs(r.secs)+'</span></div>';
    }).join('')+'<p style="opacity:.65;font-size:12.5px;line-height:1.5">Counting since '+since+' on this device only — nothing leaves the phone, so this shows how this phone uses Derek News, not every visitor. Sorted by time spent; use it to order the sections.</p>';
  }
  function sync(){
    if(location.hash==='#dnusage'){
      if(!ov){
        ov=document.createElement('div');
        ov.setAttribute('style','position:fixed;inset:0;z-index:9999;overflow:auto;background:var(--bg,#101418);color:var(--ink,#f2f2f2);padding:22px 18px 60px;font-family:inherit');
        ov.innerHTML='<div style="max-width:560px;margin:0 auto"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">📊 Section Usage</h2><button type="button" class="dnu-x" aria-label="Close" style="font-size:22px;background:none;border:none;color:inherit;cursor:pointer">✕</button></div><div class="dnu-list" style="margin-top:14px"></div><button type="button" class="dnu-reset" style="margin-top:18px;padding:9px 16px;border-radius:999px;border:1px solid rgba(128,128,128,.5);background:none;color:inherit;cursor:pointer">Reset counts</button></div>';
        document.body.appendChild(ov);
        ov.querySelector('.dnu-x').addEventListener('click',function(){history.replaceState(null,'',location.pathname+location.search);sync();});
        ov.querySelector('.dnu-reset').addEventListener('click',function(){window.__dnUsage.reset();render();});
      }
      ov.hidden=false;document.body.style.overflow='hidden';render();
    }else if(ov){ov.hidden=true;document.body.style.overflow='';}
  }
  window.addEventListener('hashchange',sync);sync();
})();


/* Christmas Day state (Derek, Dec 24, 2026): live tracker stays live
   until route end (Dec 24 5:00 AM ET + 25h = Dec 25 6:00 AM ET, same as Google) —
   NOT replaced at midnight. After route end on Christmas Day, a Recap
   button shows final stats. Pool shows champion only with full bracket
   behind a dropdown from Christmas Day (ET) on. */
(function(){
  function etParts(){try{var o={},parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date());parts.forEach(function(x){o[x.type]=+x.value;});return o;}catch(e){var n=new Date();return{year:n.getFullYear(),month:n.getMonth()+1,day:n.getDate(),hour:n.getHours()};}}
  /* Pool: champion only + bracket dropdown, Dec 25 ET on */
  var pool=document.querySelector('.pool-bracket'),rounds=document.getElementById('pbRounds');
  if(pool&&rounds&&!document.getElementById('pbBracketToggle')){
    var foot=pool.querySelector('.pb-foot');
    var btn=document.createElement('button');btn.type='button';btn.id='pbBracketToggle';btn.className='pb-reset';
    btn.textContent='View full bracket';btn.setAttribute('aria-expanded','false');btn.style.display='none';
    rounds.parentNode.insertBefore(btn,rounds);
    function poolState(){
      var et=etParts(),xmas=(et.month===12&&et.day>=25)||et.month>12;
      btn.style.display=xmas?'':'none';
      if(xmas&&btn.getAttribute('aria-expanded')!=='true'){rounds.style.display='none';if(foot)foot.style.display='none';}
      else{rounds.style.display='';if(foot)foot.style.display='';}
    }
    btn.addEventListener('click',function(){
      var open=btn.getAttribute('aria-expanded')==='true';
      btn.setAttribute('aria-expanded',open?'false':'true');
      btn.textContent=open?'View full bracket':'Hide bracket';poolState();
    });
    poolState();setInterval(poolState,30000);
  }
  /* Santa recap: button + final stats, only after route end Dec 25 */
  var tracker=document.querySelector('.santa-tracker');
  if(tracker&&!document.getElementById('santaRecapBtn')){
    var rbtn=document.createElement('button');rbtn.type='button';rbtn.id='santaRecapBtn';rbtn.className='st-track-btn';
    rbtn.textContent='🎅 Santa Tracker Recap — Final Stats';rbtn.setAttribute('aria-expanded','false');rbtn.style.display='none';rbtn.style.marginTop='10px';
    var panel=document.createElement('div');panel.id='santaRecapPanel';panel.hidden=true;
    panel.innerHTML='<div class="st-grid" style="margin-top:10px">'
      +'<div><b>7.9B</b><span>🎁 Gifts delivered</span></div>'
      +'<div><b>2.4B</b><span>🍪 Cookies eaten</span></div>'
      +'<div><b>1.8B</b><span>🥛 Glasses of milk</span></div>'
      +'<div><b>104,726 mph</b><span>🚀 Top sleigh speed</span></div>'
      +'<div><b>64M</b><span>🥕 Reindeer carrots</span></div>'
      +'<div><b>316M mi</b><span>🛷 Miles flown</span></div></div>';
    tracker.appendChild(rbtn);tracker.appendChild(panel);
    rbtn.addEventListener('click',function(){
      var open=rbtn.getAttribute('aria-expanded')==='true';
      rbtn.setAttribute('aria-expanded',open?'false':'true');panel.hidden=open;
    });
    function recapState(){
      var now=new Date(),start=Date.UTC(now.getUTCFullYear(),11,24,10,0,0),end=start+25*3600000,et=etParts();
      var show=now.getTime()>end&&et.month===12&&et.day===25;
      rbtn.style.display=show?'':'none';if(!show)panel.hidden=true;
    }
    recapState();setInterval(recapState,30000);
  }
})();

/* Christmas Day flip (Dec 25, 2026 6 AM ET, Derek): archive the extra
   Christmas cards, keep Santa recap + pool champion + Polar finale.
   Full pre-flip tab archived: archives/2026-12-25-christmas-day-flip.html */
(function(){
  var flipAt=Date.UTC(2026,11,25,11,0,0);
  function flip(){
    if(Date.now()<flipAt)return;
    ['#homeChristmasWidget','.xmas-dinner','.spirit-meter','.cookie-plate','.xp-white','.lights-lake','.xp-advent','#famTreeRow'].forEach(function(sel){
      document.querySelectorAll(sel).forEach(function(el){el.style.display='none';});
    });
    ['santaPresents','santaCookies'].forEach(function(id){var el=document.getElementById(id);var card=el&&el.closest('div');if(card)card.style.display='none';});
    document.querySelectorAll('.xp-row').forEach(function(el){
      if(/Christmas Eve Movie/.test(el.textContent))el.style.display='none';
    });
  }
  function villageEnd(){
    /* Christmas tab archived Dec 25, 2026 evening (Derek) — hidden now.
       Final snapshot: archives/2026-12-25-christmas-tab-final.html */
    document.querySelectorAll('#view-christmas').forEach(function(el){el.style.display='none';});
    document.querySelectorAll('[data-go="christmas"],[data-jump="christmas"]').forEach(function(el){el.style.display='none';});
  }
  flip();villageEnd();setInterval(function(){flip();villageEnd();},30000);
})();

/* New Year countdown (Dec 26, 2026) */
(function(){var el=document.getElementById('nyCountdown');if(!el)return;function tick(){var now=new Date();var target=new Date(now.getFullYear()+1,0,1,0,0,0);var ms=target-now;if(ms<=0){el.textContent='🎉 Happy '+target.getFullYear()+'!';return;}var s=Math.floor(ms/1000);var d=Math.floor(s/86400);var hh=Math.floor(s%86400/3600);var mm=Math.floor(s%3600/60);var ss=s%60;el.textContent='🎉 '+target.getFullYear()+' in '+(d>0?d+'d ':'')+hh+'h '+String(mm).padStart(2,'0')+'m '+String(ss).padStart(2,'0')+'s';}tick();setInterval(tick,1000);})();

/* Speed Dec28: lazy/async images below the hero, incl. later news cards */
(function(){function fix(img){if(img.closest&&img.closest('#view-home .hero'))return;if(!img.loading)img.loading='lazy';img.decoding='async';}function scan(r){(r.querySelectorAll?r.querySelectorAll('img'):[]).forEach(fix);}scan(document);if(window.MutationObserver){var mo=new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1){if(n.tagName==='IMG')fix(n);scan(n);}});});});mo.observe(document.body,{childList:true,subtree:true});}})();

/* Reinstall-for-updated-icon popup, once on first reopen (Derek, Dec 28) */
(function(){
  try{if(localStorage.getItem('dn-icon-reinstall-20261228'))return;}catch(e){return;}
  setTimeout(function(){
    var o=document.createElement('div');o.className='dn-iconpop';o.setAttribute('role','dialog');o.setAttribute('aria-label','Updated Derek News icon');
    o.innerHTML='<div class="dn-iconpop-card"><img src="icon-192.png" alt="New Derek News icon"><h3>New Derek News icon</h3><p>Delete the old Derek News icon from your home screen, then open Derek News in Safari and tap Share, then <b>Add to Home Screen</b> to get the updated icon. Your notifications stay on.</p><button type="button" id="dnIconPopOk">Got it</button></div>';
    document.body.appendChild(o);
    function close(){try{localStorage.setItem('dn-icon-reinstall-20261228','1');}catch(e){}o.remove();}
    o.addEventListener('click',function(e){if(e.target===o||e.target.id==='dnIconPopOk')close();});
  },1400);
})();

/* Around the World globe (Derek, Dec 30, 2026): real Earth texture
   (NASA Blue Marble via three.js examples, public domain), WebGL
   sphere, drag to spin + slow auto-spin, opens centered on the US
   so all of it is visible, then spins on. City pins at real lat/lon
   appear/disappear as their side of Earth rotates into view. One
   Open-Meteo multi-location call for current temp/conditions.
   Lazy: texture + data load only when Weather nears the card;
   animation pauses off-screen. Tap a pin/card jumps Weather there. */
(function(){
  var card=document.getElementById('dnGlobeCard'); if(!card)return;
  var wrap=document.getElementById('dnGlobeWrap'), canvas=document.getElementById('dnGlobeCanvas');
  var pinsEl=document.getElementById('dnGlobePins'), row=document.getElementById('dnGlobeRow');
  var CITIES=[
    {name:'New York',short:'NYC',p:1,label:'New York, NY',lat:40.71,lon:-74.01},
    {name:'Chicago',short:'Chicago',p:1,label:'Chicago, IL',lat:41.88,lon:-87.63},
    {name:'Miami',short:'Miami',p:2,label:'Miami, FL',lat:25.76,lon:-80.19},
    {name:'Los Angeles',short:'LA',p:1,label:'Los Angeles, CA',lat:34.05,lon:-118.24},
    {name:'Toronto',short:'Toronto',p:2,label:'Toronto, Canada',lat:43.65,lon:-79.38},
    {name:'Vancouver',short:'Vancouver',p:3,label:'Vancouver, Canada',lat:49.28,lon:-123.12},
    {name:'Mexico City',short:'Mexico City',p:2,label:'Mexico City, Mexico',lat:19.43,lon:-99.13},
    {name:'Cancun',short:'Cancun',p:3,label:'Cancun, Mexico',lat:21.16,lon:-86.85},
    {name:'London',short:'London',p:1,label:'London, UK',lat:51.51,lon:-0.13},
    {name:'Paris',short:'Paris',p:3,label:'Paris, France',lat:48.85,lon:2.35},
    {name:'Dubai',short:'Dubai',p:2,label:'Dubai, UAE',lat:25.20,lon:55.27},
    {name:'Tokyo',short:'Tokyo',p:1,label:'Tokyo, Japan',lat:35.68,lon:139.69},
    {name:'Sydney',short:'Sydney',p:2,label:'Sydney, Australia',lat:-33.87,lon:151.21},
    {name:'Rio',short:'Rio',p:2,label:'Rio de Janeiro, Brazil',lat:-22.91,lon:-43.17},
    {name:'Honolulu',short:'Honolulu',p:3,label:'Honolulu, HI',lat:21.31,lon:-157.86},
    {name:'Anchorage',short:'Anchorage',p:3,label:'Anchorage, AK',lat:61.22,lon:-149.90},
    {name:'Dallas',short:'Dallas',p:2,label:'Dallas, TX',lat:32.78,lon:-96.80},
    {name:'Denver',short:'Denver',p:3,label:'Denver, CO',lat:39.74,lon:-104.99},
    {name:'Seattle',short:'Seattle',p:3,label:'Seattle, WA',lat:47.61,lon:-122.33},
    {name:'Atlanta',short:'Atlanta',p:3,label:'Atlanta, GA',lat:33.75,lon:-84.39},
    {name:'Montreal',short:'Montreal',p:3,label:'Montreal, Canada',lat:45.50,lon:-73.57},
    {name:'Bogota',short:'Bogota',p:3,label:'Bogota, Colombia',lat:4.71,lon:-74.07},
    {name:'Buenos Aires',short:'Buenos Aires',p:2,label:'Buenos Aires, Argentina',lat:-34.60,lon:-58.38},
    {name:'Reykjavik',short:'Reykjavik',p:3,label:'Reykjavik, Iceland',lat:64.15,lon:-21.94},
    {name:'Madrid',short:'Madrid',p:3,label:'Madrid, Spain',lat:40.42,lon:-3.70},
    {name:'Berlin',short:'Berlin',p:2,label:'Berlin, Germany',lat:52.52,lon:13.40},
    {name:'Cairo',short:'Cairo',p:2,label:'Cairo, Egypt',lat:30.04,lon:31.24},
    {name:'Lagos',short:'Lagos',p:3,label:'Lagos, Nigeria',lat:6.52,lon:3.37},
    {name:'Johannesburg',short:'Joburg',p:3,label:'Johannesburg, South Africa',lat:-26.20,lon:28.05},
    {name:'Mumbai',short:'Mumbai',p:2,label:'Mumbai, India',lat:19.08,lon:72.88},
    {name:'Bangkok',short:'Bangkok',p:3,label:'Bangkok, Thailand',lat:13.76,lon:100.50},
    {name:'Singapore',short:'Singapore',p:3,label:'Singapore',lat:1.35,lon:103.82},
    {name:'Beijing',short:'Beijing',p:2,label:'Beijing, China',lat:39.90,lon:116.40},
    {name:'Seoul',short:'Seoul',p:3,label:'Seoul, South Korea',lat:37.57,lon:126.98},
    {name:'Auckland',short:'Auckland',p:3,label:'Auckland, New Zealand',lat:-36.85,lon:174.76}
  ];
  var COND={0:['☀️','Clear'],1:['🌤️','Mostly clear'],2:['⛅','Partly cloudy'],3:['☁️','Overcast'],45:['🌫️','Fog'],48:['🌫️','Fog'],51:['🌦️','Drizzle'],53:['🌦️','Drizzle'],55:['🌦️','Drizzle'],56:['🌧️','Freezing drizzle'],57:['🌧️','Freezing drizzle'],61:['🌧️','Rain'],63:['🌧️','Rain'],65:['🌧️','Heavy rain'],66:['🌧️','Freezing rain'],67:['🌧️','Freezing rain'],71:['🌨️','Snow'],73:['🌨️','Snow'],75:['❄️','Heavy snow'],77:['🌨️','Snow grains'],80:['🌦️','Showers'],81:['🌧️','Showers'],82:['⛈️','Downpour'],85:['🌨️','Snow showers'],86:['❄️','Snow showers'],95:['⛈️','Thunderstorm'],96:['⛈️','Storm, hail'],99:['⛈️','Storm, hail']};
  function cond(code,isDay){var c=COND[code]||['🌡️','—'];return[(code===0&&!isDay)?'🌙':c[0],c[1]];}
  function jump(c){try{sessionStorage.setItem('dn-manual-loc','1');}catch(e){}
    if(window.__dnLoc)window.__dnLoc.save({lat:c.lat,lon:c.lon,label:c.label});location.reload();}
  /* view center: opens on the US (all of it visible), then spins */
  var lon0=-98, lat0=38, dragging=false, lastX=0, lastY=0, moved=0, resumeAt=0, visible=false, started=false;
  var reduce=false; try{reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){}
  /* orthographic projection of a lat/lon for the current view */
  function project(lat,lon){
    var d=Math.PI/180, la=lat*d, lo=(lon-lon0)*d, la0=lat0*d;
    var x=Math.cos(la)*Math.sin(lo);
    var y=Math.sin(la)*Math.cos(la0)-Math.cos(la)*Math.cos(lo)*Math.sin(la0);
    var z=Math.sin(la)*Math.sin(la0)+Math.cos(la)*Math.cos(lo)*Math.cos(la0);
    return{x:x,y:y,z:z}; /* z>0 = facing us */
  }
  var pinBtns=CITIES.map(function(c){
    var b=document.createElement('button');b.type='button';b.className='dn-globe-pin';
    b.innerHTML=c.short+' <b>—°</b>';b.setAttribute('aria-label',c.label+' weather');
    b.addEventListener('click',function(){if(moved<6)jump(c);});
    pinsEl.appendChild(b);return b;
  });
  var pinW=CITIES.map(function(c){return c.short.length*4.8+42;});
  function placePins(){
    var w=wrap.clientWidth,h=wrap.clientHeight,R=Math.min(w,h)*0.47,cand=[],placed=[];
    CITIES.forEach(function(c,i){
      var p=project(c.lat,c.lon);
      if(p.z<0.22){pinBtns[i].style.display='none';return;}
      cand.push({c:c,i:i,x:w/2+p.x*R,y:h/2-p.y*R,z:p.z});
    });
    /* crowded side (US/Europe): highest priority pins win, lower ones
       hide until the spin gives them room — no overlapping labels */
    cand.sort(function(a,b){return (a.c.p-b.c.p)||(b.z-a.z);});
    cand.forEach(function(o){
      var pw=pinW[o.i],b=pinBtns[o.i],offs=[0,-21,15,-42],done=false;
      for(var j=0;j<offs.length&&!done;j++){
        var dy=offs[j],x0=o.x-pw/2-1,x1=o.x+pw/2+1,y0=o.y+dy-26,y1=o.y+dy-6,hit=false;
        for(var k=0;k<placed.length;k++){var q=placed[k];
          if(x0<q.x1&&x1>q.x0&&y0<q.y1&&y1>q.y0){hit=true;break;}}
        if(hit)continue;
        placed.push({x0:x0,x1:x1,y0:y0,y1:y1});done=true;
        b.style.display='';b.style.opacity=Math.min(1,(o.z-0.22)/0.25+0.35);
        b.style.left=o.x+'px';b.style.top=(o.y+dy)+'px';b.style.zIndex=String(40-o.c.p*10+Math.round(o.z*5));
      }
      if(!done)b.style.display='none';
    });
  }
  /* WebGL sphere with day/night terminator + atmosphere rim */
  var gl=null,prog=null,tex=null,ltex=null,texReady=false,layer='earth',layerNum=0,grid=null,gridLoading=false;
  function initGL(){
    gl=canvas.getContext('webgl',{alpha:true,antialias:true})||canvas.getContext('experimental-webgl');
    if(!gl)return false;
    var vs='attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
    var fs=['precision mediump float;varying vec2 v;uniform sampler2D t;uniform sampler2D lt;uniform float layer;uniform float tm;uniform float lon0;uniform float lat0;uniform vec3 sun;uniform float ready;',
    'void main(){float r2=dot(v,v);if(r2>1.){gl_FragColor=vec4(0.);return;}',
    'float z=sqrt(1.-r2);vec3 n=vec3(v.x,v.y,z);',
    /* un-rotate view tilt then spin to earth-fixed coords */
    'float cl=cos(lat0),sl=sin(lat0);vec3 e=vec3(n.x,n.y*cl+n.z*sl,-n.y*sl+n.z*cl);',
    'float lat=asin(clamp(e.y,-1.,1.));float lon=atan(e.x,e.z)+lon0;',
    'vec2 uv=vec2(lon/6.2831853+0.5,0.5-lat/3.14159265);',
    'vec3 col=ready>0.5?texture2D(t,uv).rgb:vec3(0.08,0.22,0.45);',
    /* sun direction in view space: day/night shading */
    'float d=dot(n,sun);float day=smoothstep(-0.12,0.25,d);',
    'col*=mix(0.28,1.06,day);',
    /* map layer overlay (temp/precip/clouds/wind), Apple-style */
    'if(layer>0.5){vec4 lc=texture2D(lt,uv);',
    'if(layer>2.5&&layer<3.5){col=mix(col,vec3(0.97),lc.a);}',
    'else{col=mix(col*0.5,lc.rgb,lc.a);}',
    'if(layer>3.5){col+=vec3(1.0)*sin(lon*22.0-tm*2.4+lat*9.0)*0.035*lc.a;}}',
    /* limb shading + atmosphere rim */
    'col*=0.72+0.28*z;',
    'float rim=pow(1.-z,2.6);col+=vec3(0.35,0.6,1.0)*rim*0.55;',
    'gl_FragColor=vec4(col,1.);}'].join('');
    function sh(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;}
    prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,vs));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return false;
    gl.useProgram(prog);
    var buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    var loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    gl.uniform1i(gl.getUniformLocation(prog,'t'),0);gl.uniform1i(gl.getUniformLocation(prog,'lt'),1);
    tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    var img=new Image();img.crossOrigin='anonymous';
    ltex=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ltex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));
    gl.activeTexture(gl.TEXTURE0);
    img.onload=function(){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);texReady=true;};
    img.src='https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_atmos_2048.jpg';
    return true;
  }
  function sunDir(){
    /* subsolar point from UTC time (approx): lon = 180-15*UTC hours */
    var now=new Date(),utc=now.getUTCHours()+now.getUTCMinutes()/60;
    var slon=180-15*utc; if(slon>180)slon-=360;
    var doy=Math.floor((now-Date.UTC(now.getUTCFullYear(),0,0))/864e5);
    var slat=-23.44*Math.cos((doy+10)/365*2*Math.PI);
    var p=project(slat,slon); /* view-space direction toward sun */
    var m=Math.sqrt(p.x*p.x+p.y*p.y+p.z*p.z)||1;return[p.x/m,p.y/m,p.z/m];
  }
  function draw(){
    var dpr=Math.min(2,window.devicePixelRatio||1),size=wrap.clientWidth;
    if(canvas.width!==Math.round(size*dpr)){canvas.width=canvas.height=Math.round(size*dpr);}
    if(gl&&prog){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      var d=Math.PI/180;
      gl.uniform1f(gl.getUniformLocation(prog,'lon0'),lon0*d);
      gl.uniform1f(gl.getUniformLocation(prog,'lat0'),lat0*d);
      var s=sunDir();gl.uniform3f(gl.getUniformLocation(prog,'sun'),s[0],s[1],s[2]);
      gl.uniform1f(gl.getUniformLocation(prog,'ready'),texReady?1:0);
      gl.uniform1f(gl.getUniformLocation(prog,'layer'),layerNum);
      gl.uniform1f(gl.getUniformLocation(prog,'tm'),performance.now()/1000);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
    placePins();
  }
  var lastT=0;
  function frame(t){
    if(!visible)return;
    if(!dragging&&!reduce&&t>resumeAt){lon0+= (t-lastT)*0.004; if(lon0>180)lon0-=360;}
    lastT=t;draw();requestAnimationFrame(frame);
  }
  wrap.addEventListener('pointerdown',function(e){dragging=true;moved=0;lastX=e.clientX;lastY=e.clientY;});
  window.addEventListener('pointermove',function(e){
    if(!dragging)return;var dx=e.clientX-lastX,dy=e.clientY-lastY;
    moved+=Math.abs(dx)+Math.abs(dy);lastX=e.clientX;lastY=e.clientY;
    lon0-=dx*0.35;lat0=Math.max(-60,Math.min(75,lat0+dy*0.25));
    if(lon0>180)lon0-=360;if(lon0<-180)lon0+=360;draw();
  });
  window.addEventListener('pointerup',function(){if(dragging){dragging=false;resumeAt=performance.now()+3000;}});

  /* Map layers like Apple Weather: one lazy Open-Meteo grid call
     (12-degree grid, 360 points) only when a layer is first tapped,
     bilinear-interpolated into an equirectangular overlay texture. */
  var LEGENDS={
    temp:{title:'Temperature °F',grad:'linear-gradient(180deg,#dc2626,#f97316 18%,#facc15 38%,#2dd4bf 58%,#22d3ee 75%,#2563eb 88%,#581c87)',scale:['130','90','60','30','0','-40']},
    precip:{title:'Precip / hr',grad:'linear-gradient(180deg,#db2777,#7c3aed 30%,#2563eb 55%,#38bdf8 80%,rgba(125,211,252,0))',scale:['0.2"','0.08"','0.03"','0.01"','0']},
    clouds:{title:'Cloud cover',grad:'linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.55) 50%,rgba(255,255,255,0))',scale:['100%','75','50','25','0']},
    wind:{title:'Wind mph',grad:'linear-gradient(180deg,#dc2626,#f97316 30%,#facc15 55%,#2dd4bf 80%,#0d9488)',scale:['50+','30','20','10','0']}
  };
  var legendEl=document.getElementById('dnGlobeLegend');
  function setLegend(mode,loading){
    if(mode==='earth'||!LEGENDS[mode]){legendEl.hidden=true;return;}
    var L=LEGENDS[mode];legendEl.hidden=false;
    document.getElementById('dnGlobeLegendTitle').textContent=loading?L.title+' …':L.title;
    document.getElementById('dnGlobeLegendBar').style.background=L.grad;
    document.getElementById('dnGlobeLegendScale').innerHTML=L.scale.map(function(s){return '<span>'+s+'</span>';}).join('');
  }
  function ramp(stops,v){
    if(v<=stops[0][0])return stops[0].slice(1);
    for(var i=1;i<stops.length;i++){if(v<=stops[i][0]){
      var a=stops[i-1],b=stops[i],t=(v-a[0])/((b[0]-a[0])||1),o=[];
      for(var k=1;k<5;k++)o.push(Math.round(a[k]+(b[k]-a[k])*t));return o;}}
    return stops[stops.length-1].slice(1);
  }
  function layerColor(mode,v){
    if(mode==='temp')return ramp([[-40,88,28,135,220],[0,37,99,235,220],[30,34,211,238,215],[60,45,212,191,210],[90,250,204,21,220],[110,249,115,22,225],[130,220,38,38,230]],v);
    if(mode==='precip')return ramp([[0,125,211,252,0],[0.05,125,211,252,80],[0.25,56,189,248,150],[0.75,37,99,235,195],[2,124,58,237,220],[5,219,39,119,235]],v);
    if(mode==='clouds')return[255,255,255,v<4?0:Math.min(230,Math.round(v*2.3))];
    return ramp([[0,13,148,136,80],[10,45,212,191,130],[20,250,204,21,175],[30,249,115,22,205],[50,220,38,38,230]],v);
  }
  var GRID_KEY={temp:'temperature_2m',precip:'precipitation',clouds:'cloud_cover',wind:'wind_speed_10m'};
  function buildLayerTexture(mode){
    if(!grid||!gl||!ltex)return;
    var W=512,H=256,cv=document.createElement('canvas');cv.width=W;cv.height=H;
    var cx=cv.getContext('2d'),img=cx.createImageData(W,H),key=GRID_KEY[mode];
    for(var y=0;y<H;y++){
      var lat=90-(y+0.5)/H*180,cl=Math.max(-60,Math.min(72,lat)),fy=(cl+60)/12;
      var y0=Math.min(10,Math.floor(fy)),ty=fy-y0;
      for(var x=0;x<W;x++){
        var lon=-180+(x+0.5)/W*360,fx=((lon+180)/12)%30,x0=Math.floor(fx),tx=fx-x0,x1=(x0+1)%30;
        var v00=grid[y0][x0][key]||0,v01=grid[y0][x1][key]||0,v10=grid[y0+1][x0][key]||0,v11=grid[y0+1][x1][key]||0;
        var v=(v00*(1-tx)+v01*tx)*(1-ty)+(v10*(1-tx)+v11*tx)*ty;
        var c=layerColor(mode,v),o=(y*W+x)*4;
        img.data[o]=c[0];img.data[o+1]=c[1];img.data[o+2]=c[2];img.data[o+3]=c[3];
      }
    }
    cx.putImageData(img,0,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ltex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv);
    gl.activeTexture(gl.TEXTURE0);
  }
  function loadGrid(){
    if(grid||gridLoading)return;gridLoading=true;
    var lats=[],lons=[],la,lo;
    for(la=-60;la<=72;la+=12)for(lo=-180;lo<180;lo+=12){lats.push(la);lons.push(lo);}
    fetch('https://api.open-meteo.com/v1/forecast?latitude='+lats.join(',')+'&longitude='+lons.join(',')+'&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph')
      .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
      .then(function(d){
        grid=[];for(var r2=0;r2<12;r2++){grid.push([]);for(var c2=0;c2<30;c2++)grid[r2].push((d[r2*30+c2]&&d[r2*30+c2].current)||{});}
        gridLoading=false;
        if(layer!=='earth'){buildLayerTexture(layer);setLegend(layer,false);draw();}
      }).catch(function(){gridLoading=false;setLegend(layer,false);});
  }
  var LAYER_NUM={earth:0,temp:1,precip:2,clouds:3,wind:4};
  document.querySelectorAll('#dnGlobeLayers .dn-globe-layer').forEach(function(btn){
    btn.addEventListener('click',function(){
      layer=btn.getAttribute('data-layer');layerNum=LAYER_NUM[layer]||0;
      document.querySelectorAll('#dnGlobeLayers .dn-globe-layer').forEach(function(b){
        var on=b===btn;b.classList.toggle('is-on',on);b.setAttribute('aria-selected',on?'true':'false');});
      if(layer==='earth'){setLegend('earth');draw();return;}
      start();
      if(grid){buildLayerTexture(layer);setLegend(layer,false);draw();}
      else{setLegend(layer,true);loadGrid();}
    });
  });
  function loadCities(){
    var lats=CITIES.map(function(c){return c.lat;}).join(','),lons=CITIES.map(function(c){return c.lon;}).join(',');
    fetch('https://api.open-meteo.com/v1/forecast?latitude='+lats+'&longitude='+lons+'&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit')
      .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
      .then(function(d){
        var arr=Array.isArray(d)?d:[d];row.innerHTML='';
        CITIES.forEach(function(c,i){
          var cur=(arr[i]&&arr[i].current)||{},tmp=Math.round(cur.temperature_2m);
          var cc=cond(cur.weather_code,cur.is_day);
          pinBtns[i].innerHTML=c.short+' '+cc[0]+' <b>'+tmp+'°</b>';
          pinW[i]=c.short.length*4.8+42;
          var b=document.createElement('button');b.type='button';b.className='dn-globe-city';
          b.innerHTML='<div class="n">'+c.name+'</div><div class="tmp">'+cc[0]+' '+tmp+'°</div><div class="cond">'+cc[1]+'</div>';
          b.setAttribute('aria-label',c.label+': '+tmp+' degrees, '+cc[1]+'. Tap to see its weather.');
          b.addEventListener('click',function(){jump(c);});row.appendChild(b);
        });
      }).catch(function(){row.innerHTML='<p class="dn-globe-loading">Couldn’t load world cities right now.</p>';});
  }
  function start(){if(started)return;started=true;initGL();loadCities();draw();}
  function globeInClosedMore(){var m=document.getElementById('wxMore');return !!(m&&m.contains(card)&&!m.classList.contains('open'));}
  function globeWake(){if(globeInClosedMore()){visible=false;return;}visible=true;start();lastT=performance.now();requestAnimationFrame(frame);draw();}
  if(window.IntersectionObserver){
    new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting&&!globeInClosedMore())globeWake();else visible=false;
    });},{rootMargin:'600px 0px'}).observe(card);
  }else if(!globeInClosedMore()){globeWake();}
  /* Globe lives in Weather More (Derek Dec 30): collapsed panel must
     not strand it blank — wake + redraw as the panel opens. */
  var moreBtn=document.getElementById('wxMoreBtn');
  if(moreBtn)moreBtn.addEventListener('click',function(){
    requestAnimationFrame(globeWake);
    setTimeout(globeWake,120);setTimeout(globeWake,480);
  });
  window.__dnGlobeProject=project; /* test hook */
})();
