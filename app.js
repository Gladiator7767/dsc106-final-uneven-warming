/* Guided CMIP6 story. Calculations are shared with the reviewed Project 3 dataset. */
'use strict';
(async function () {
  const C=window.Climate, $=id=>document.getElementById(id);
  const defaults={region:'arctic',scenario:'ssp585',model:'mean',start:2081,end:2100,smooth:false,gapView:'single'};
  const state={...defaults};
  const periods=[[2021,2040],[2041,2060],[2081,2100]];
  const color={ssp126:'#146b84',ssp585:'#b94724'},tip=$('tooltip');
  let data,land,copy={},release={},regions,warmingDomain,gapScale,frame=0;
  const fmt=v=>`${v<0?'−':'+'}${Math.abs(v).toFixed(2)}°C`;
  const plain=v=>`${v<0?'−':''}${Math.abs(v).toFixed(2)}°C`;
  const region=id=>data.meta.regions.find(r=>r.id===(id||state.region));
  const periodLabel = (a = state.start, b = state.end) => a === b ? String(a) : `${a}–${b}`;
  const modelLabel=()=>state.model==='mean'?'Mean of three models':state.model;
  const value=(id=state.region,s=state.scenario,m=state.model,a=state.start,b=state.end)=>C.period(id,s,a,b,m);
  let showingModelTip = false;
  function tooltip(event,text){
    showingModelTip = event.currentTarget.classList.contains('model-reading-target');
    tip.textContent=text;tip.hidden=false;const r=event.currentTarget.getBoundingClientRect();const x=Number.isFinite(event.clientX)?event.clientX:r.x+r.width/2,y=Number.isFinite(event.clientY)?event.clientY:r.y;tip.style.left=`${Math.max(8,Math.min(x+12,innerWidth-tip.offsetWidth-12))}px`;tip.style.top=`${Math.max(8,Math.min(y+12,innerHeight-tip.offsetHeight-12))}px`;}
  function hideTip(){tip.hidden=true;showingModelTip=false;}
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;render();});}
  function chooseRegion(id){if(!regions.some(r=>r.id===id))return;state.region=id;hideTip();render();}
  function setPeriod(a,b){if(!Number.isInteger(a)||!Number.isInteger(b)||a<2015||b>2100||a>b)throw Error('Choose whole years from 2015 to 2100, with the start no later than the end.');state.start=a;state.end=b;$('period-error').hidden=true;hideTip();render();}
  try {
    [data,land]=await Promise.all([d3.json('data/climate.json'),d3.json('data/land-110m.json')]);
    [copy,release]=await Promise.all([d3.json('content.json', {cache: 'no-cache'}).catch(()=>({})),d3.json('release.json').catch(()=>({}))]);
    C.init(data);regions=data.meta.regions.filter(r=>r.id!=='global');
    const values=data.rows.filter(r=>r.scenario!=='historical').map(r=>r.anomaly);
    warmingDomain=[Math.min(0,Math.floor(d3.min(values))),Math.ceil(d3.max(values)/2)*2];
    // Every period average lies within the annual paired differences. Keep one scale for both map views.
    const gaps=regions.flatMap(r=>data.meta.models.flatMap(m=>d3.range(2015,2101).map(y=>C.pairedGap(r.id,y,y,m).value)));
    const maxGap=Math.ceil(d3.max(gaps.map(Math.abs)));
    gapScale=d3.scaleDiverging([-maxGap,0,maxGap],d3.interpolatePuOr);
    document.querySelectorAll('[data-copy]').forEach(el=>{const entry=copy[el.dataset.copy];if(entry?.en)el.textContent=entry.en;});
    d3.select('#region').selectAll('option').data(regions).join('option').attr('value',d=>d.id).text(d=>d.name);
    d3.select('#model').selectAll('option.model-option').data(data.meta.models).join('option').attr('class','model-option').attr('value',d=>d).text(d=>d);
    const options=d3.select('#guess-options').selectAll('label').data(regions).join('label').attr('class','guess-choice');
    options.append('input').attr('type','radio').attr('name','guess').attr('value',d=>d.id);
    options.append('span').each(function(d){d3.select(this).append('span').text(d.name);d3.select(this).append('small').text(C.latitude(d));});
    if(release.videoUrl&&/^https:\/\/(www\.)?youtube\.com\/watch\?v=|^https:\/\/youtu\.be\//.test(release.videoUrl)){$('video-link').href=release.videoUrl;$('video-section').hidden=false;}
    if(release.repositoryUrl&&release.repositoryUrl.startsWith('https://github.com/')){$('repo-link').href=release.repositoryUrl;$('repo-link-wrap').hidden=false;}
    $('load-status').hidden=true;
  }catch(error){$('load-status').className='error';$('load-status').textContent=`The climate data could not load. Open this site through a local web server or reload the published page. ${error.message}`;document.querySelectorAll('button,select,input').forEach(el=>el.disabled=true);return;}

  function globe(id,interactive){
    const svg=d3.select(`#${id}`),w=interactive?420:480,h=interactive?275:360;
    svg.selectAll('*').remove();
    const projection=d3.geoEqualEarth().fitExtent([[10,15],[w-10,h-25]],{type:'Sphere'}),path=d3.geoPath(projection);
    svg.append('path').datum({type:'Sphere'}).attr('d',path).attr('fill','#e1e9e2').attr('stroke','#adbbb4').attr('stroke-width',.8);
    svg.append('path').datum(topojson.feature(land,land.objects.land)).attr('d',path).attr('fill','#b7c9c0');
    svg.append('path').datum(d3.geoGraticule10()).attr('d',path).attr('fill','none').attr('stroke','#fffefa').attr('opacity',.6).attr('stroke-width',.6);
    const layers=svg.selectAll('g.latitude-band').data(regions).join('g').attr('class','latitude-band').attr('data-region',r=>r.id);
    layers.append('path').attr('d',r=>{const top=d3.range(-180,181,3).map(lon=>projection([lon,r.north]));const bottom=d3.range(180,-181,-3).map(lon=>projection([lon,r.south]));return `M${top.concat(bottom).map(p=>p.join(',')).join('L')}Z`;}).attr('fill',r=>interactive&&r.id===state.region?'#146b8438':'transparent').attr('stroke',r=>interactive&&r.id===state.region?'#146b84':'#ffffffaa').attr('stroke-width',r=>interactive&&r.id===state.region?2:1);
    if(interactive){layers.attr('tabindex',0).attr('role','button').attr('aria-label',r=>`Follow ${r.name}, ${C.latitude(r)}`).attr('aria-pressed',r=>r.id===state.region).style('cursor','pointer').on('click',(_,r)=>chooseRegion(r.id)).on('keydown',(e,r)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseRegion(r.id);}}).on('pointermove',(e,r)=>tooltip(e,`${r.name}\n${C.latitude(r)}\nIncludes land and ocean`)).on('pointerleave',hideTip).on('blur',hideTip);}
    else{[-60,-30,0,30,60].forEach(lat=>{const p=projection([0,lat]);svg.append('text').attr('x',w-20).attr('y',p[1]+4).attr('text-anchor','end').style('font-size','10px').text(`${Math.abs(lat)}°${lat>0?'N':lat<0?'S':''}`);});}
  }
  function setupChart(id,height,margin){const svg=d3.select(`#${id}`),w=Math.max(270,svg.node().clientWidth);svg.selectAll('*').remove();svg.attr('viewBox',`0 0 ${w} ${height}`);return {svg,w,h:height,m:margin};}
  function axes(svg,x,y,w,h,m,xTicks){svg.append('g').attr('class','grid').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w-m.l-m.r)).tickFormat(''));svg.append('g').attr('class','year-axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x).tickValues(xTicks).tickFormat(d3.format('d')));svg.append('g').attr('class','warming-axis').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d=>`${d}°`));svg.append('text').attr('x',m.l).attr('y',13).style('font-size','10px').text('Temperature change (°C)');}
  function timeChart(id,area,brushable){
    const {svg,w,h,m}=setupChart(id,350,{l:40,r:12,t:26,b:32});
    const x=d3.scaleLinear().domain([2015,2100]).range([m.l,w-m.r]),y=d3.scaleLinear().domain(warmingDomain).range([h-m.b,m.t]);
    const ticks=w<450?[2015,2040,2070,2100]:[2015,2030,2050,2070,2090,2100];axes(svg,x,y,w,h,m,ticks);
    svg.append('rect').attr('class','period-shading').attr('x',x(state.start)).attr('y',m.t).attr('width',Math.max(2,x(state.end)-x(state.start))).attr('height',h-m.b-m.t).attr('fill','#647d6c').attr('opacity',.075);
    const sets=C.scenarios.map(s=>({id:s,rows:C.series(area,s,state.model,state.smooth)}));
    if (id === 'global-chart' && document.body.classList.contains('presenting')) {
      StoryPresentation.markChart(svg, x, y, sets);
    }
    sets.forEach(s=>{if(state.model==='mean')svg.append('path').datum(s.rows).attr('fill',color[s.id]).attr('opacity',.1).attr('d',d3.area().x(d=>x(d.year)).y0(d=>y(d.min)).y1(d=>y(d.max)));svg.append('path').datum(s.rows).attr('class','plot-line').attr('stroke',color[s.id]).attr('stroke-dasharray',s.id==='ssp585'?'7 4':null).attr('d',d3.line().x(d=>x(d.year)).y(d=>y(d.value)));});
    const guide=svg.append('line').attr('y1',m.t).attr('y2',h-m.b).attr('stroke','#778d8e').attr('stroke-dasharray','3 3').attr('visibility','hidden').style('pointer-events','none');
    const read=(event)=>{const yr=Math.max(sets[0].rows[0].year,Math.min(2100,Math.round(x.invert(d3.pointer(event,svg.node())[0]))));guide.attr('x1',x(yr)).attr('x2',x(yr)).attr('visibility','visible');tooltip(event,`${region(area).name} · ${yr}\n${modelLabel()}${state.smooth?' · trailing 10-year mean':''}\n${sets.map(s=>`${C.names[s.id]}: ${fmt(s.rows.find(d=>d.year===yr).value)}`).join('\n')}\nRelative to 1995–2014`);};
    if(brushable){const brush=d3.brushX().extent([[m.l,m.t],[w-m.r,h-m.b]]).on('end',e=>{if(!e.sourceEvent)return;if(!e.selection){svg.select('.brush').call(brush.move,[x(state.start),x(state.end)]);return;}const [a,b]=e.selection.map(v=>Math.max(2015,Math.min(2100,Math.round(x.invert(v)))));setPeriod(a,b);});const bg=svg.append('g').attr('class','brush').call(brush);bg.call(brush.move,[x(state.start),x(state.end)]);bg.select('.selection').attr('fill','#739888').attr('fill-opacity',.1).attr('stroke','#607f71');bg.on('pointermove',read).on('pointerleave',()=>{guide.attr('visibility','hidden');hideTip();});}
    else svg.append('rect').attr('x',m.l).attr('y',m.t).attr('width',w-m.l-m.r).attr('height',h-m.t-m.b).attr('fill','transparent').on('pointermove',read).on('pointerleave',()=>{guide.attr('visibility','hidden');hideTip();});
    svg.attr('aria-label',`${region(area).name} warming, ${modelLabel()}, ${state.smooth?'trailing ten-year averages':'annual values'}, relative to 1995–2014. Selected period ${periodLabel()}.`);
  }
  document.addEventListener('pointerdown', event => {
    if (showingModelTip && !event.target.closest('.model-reading-target')) hideTip();
  });

  function modelChart() {
    if (showingModelTip) hideTip();
    const {svg, w} = setupChart('model-chart', 288, {});
    const narrow = w < 420;
    const left = narrow ? 104 : 130;
    const bottom = 248;
    const x = d3.scaleLinear().domain(warmingDomain).range([left, w - 24]);
    const y = d3.scalePoint().domain(data.meta.models).range([78, 206]);
    const means = Object.fromEntries(C.scenarios.map(s => [s, value(state.region, s, 'mean').value]));
    const labels = [];
    const descriptions = [];

    svg.append('g').attr('class', 'grid').attr('transform', `translate(0,${bottom})`)
      .call(d3.axisBottom(x).ticks(narrow ? 3 : 6).tickSize(46 - bottom).tickFormat(v => `${v}°`));
    svg.append('text').attr('x', (left + w - 24) / 2).attr('y', 284)
      .attr('text-anchor', 'middle').style('font-size', '11px').text('Warming (°C)');
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 46).attr('y2', bottom)
      .attr('stroke', '#8b9c94');

    // Keep the exact x positions. Stagger labels and alternate dashes when means coincide.
    for (const scenario of C.scenarios) {
      const low = scenario === 'ssp126';
      const mean = means[scenario];
      const position = x(mean);
      const label = svg.append('text').attr('class', 'model-mean-label')
        .attr('text-anchor', 'middle').style('font-weight', '700')
        .style('font-size', narrow ? '12px' : '14px').style('fill', color[scenario])
        .text(`${low ? '●' : '◆'} Mean ${fmt(mean)}`);
      const half = label.node().getComputedTextLength() / 2 + 5;
      const center = Math.max(half, Math.min(w - half, position));
      labels.push({scenario, position, center, half, label});
      descriptions.push(`${C.names[scenario]} three-model mean ${fmt(mean)}.`);
    }
    const [lowLabel, highLabel] = labels;
    const crowded = Math.abs(lowLabel.center - highLabel.center) < lowLabel.half + highLabel.half + 8;
    for (const item of labels) {
      const low = item.scenario === 'ssp126';
      const baseline = crowded && low ? 13 : 34;
      item.label.attr('x', item.center).attr('y', baseline);
      svg.insert('line', '.model-mean-label').attr('class', 'model-mean-line')
        .attr('x1', item.position).attr('x2', item.position).attr('y1', 46).attr('y2', bottom)
        .attr('stroke', color[item.scenario]).attr('stroke-width', 1.8)
        .attr('stroke-dasharray', '5 5').attr('stroke-dashoffset', low ? 0 : 5);
      svg.insert('line', '.model-mean-label')
        .attr('x1', item.position).attr('x2', item.position).attr('y1', baseline + 5).attr('y2', 46)
        .attr('stroke', color[item.scenario]).attr('stroke-width', 1.5);
    }
    if (crowded) {
      highLabel.label.style('paint-order', 'stroke').style('stroke', '#fffefa').style('stroke-width', '5px');
    }

    for (const model of data.meta.models) {
      const low = value(state.region, 'ssp126', model).value;
      const high = value(state.region, 'ssp585', model).value;
      const cy = y(model);
      const offset = Math.abs(x(low) - x(high)) < 14 ? 7 : 0;
      svg.append('text').attr('x', left - 12).attr('y', cy + 4).attr('text-anchor', 'end')
        .style('font-size', narrow ? '10px' : '12px')
        .style('font-weight', state.model === model ? '750' : '400').text(model);
      svg.append('line').attr('x1', x(low)).attr('x2', x(high))
        .attr('y1', cy - offset).attr('y2', cy + offset).attr('stroke', '#a9b9b7').attr('stroke-width', 2);
      for (const z of [{s: 'ssp126', v: low}, {s: 'ssp585', v: high}]) {
        const active = z.s === state.scenario;
        const isLow = z.s === 'ssp126';
        const markY = cy + (isLow ? -offset : offset);
        const difference = z.v - means[z.s];
        const distance = Math.abs(difference).toFixed(2);
        const comparison = distance === '0.00'
          ? 'Within 0.005°C of the three-model mean'
          : `${distance}°C ${difference > 0 ? 'above' : 'below'} the three-model mean`;
        const detail = `${model} · ${C.names[z.s]}\nWarming ${fmt(z.v)}\n${comparison} (${fmt(means[z.s])})`;
        descriptions.push(detail);
        const mark = svg.append('path').attr('d',d3.symbol().type(isLow ? d3.symbolCircle : d3.symbolDiamond).size(74)())
          .attr('transform', `translate(${x(z.v)},${markY})`).attr('fill', color[z.s])
          .attr('stroke', active ? '#193340' : 'none').attr('stroke-width', 1);
        const number = svg.append('text').attr('x', x(z.v)).attr('y', markY + (isLow ? -12 : 22))
          .attr('text-anchor', 'middle').style('fill', color[z.s])
          .style('paint-order', 'stroke').style('stroke', '#fffefa').style('stroke-width', '4px')
          .style('font-size', narrow ? '11px' : '12px').style('font-weight', active ? '750' : '400')
          .text(`${z.v.toFixed(2)}°`);
        mark.attr('tabindex', 0).attr('aria-label', detail)
          .on('focus', event => tooltip(event, detail)).on('blur', hideTip)
          .on('keydown', event => { if (event.key === 'Escape') hideTip(); });
        for (const target of [mark, number]) {
          target.classed('model-reading-target', true).style('cursor', 'help')
            .on('pointermove', event => tooltip(event, detail))
            .on('pointerleave', event => { if (event.pointerType !== 'touch') hideTip(); })
            .on('click', event => tooltip(event, detail));
        }
      }
    }
    svg.attr('aria-label', `${region().name}, ${periodLabel()} relative to 1995–2014. ${descriptions.join(' ')}`);
  }

  function describeModels() {
    const estimates = value(state.region, state.scenario, 'mean');
    const [first, second, third] = estimates.models.map(d => fmt(d.value));
    const marks = state.scenario === 'ssp126' ? 'blue dots' : 'orange diamonds';
    const insight = $('model-insight');
    insight.textContent = `Under ${C.names[state.scenario]}, the ${marks} show ${first}, ${second}, and ${third} from top to bottom. `;
    const mean = document.createElement('strong');
    mean.textContent = `Their average is ${fmt(estimates.value)}.`;
    const mapReading = state.model === 'mean'
      ? ' This is the value on the regional map.'
      : ` The map currently shows ${state.model} alone (${fmt(value().value)}).`;
    insight.append(mean, mapReading, ` The three estimates range from ${fmt(estimates.min)} to ${fmt(estimates.max)}.`);
  }

  function renderTable(){
    const rows=[...data.meta.models,'mean'].map(m=>({m,low:value(state.region,'ssp126',m).value,high:value(state.region,'ssp585',m).value,gap:C.pairedGap(state.region,state.start,state.end,m).value}));
    const wrap=d3.select('#data-table');wrap.selectAll('*').remove();const table=wrap.append('table');table.append('caption').text(`${region().name} · ${periodLabel()} · warming relative to the 1995–2014 average`);const head=table.append('thead').append('tr');['Model','SSP1-2.6 (°C)','SSP5-8.5 (°C)','High minus low (°C)'].forEach(s=>head.append('th').attr('scope','col').text(s));const body=table.append('tbody');rows.forEach(r=>{const tr=body.append('tr');tr.append('th').attr('scope','row').text(r.m==='mean'?'Mean of three models':r.m);[r.low,r.high,r.gap].forEach(v=>tr.append('td').text(v.toFixed(2)));});
  }
  function render(){
    const focused=document.activeElement, focusKey=focused?.dataset.focuskey;
    $('region').value=state.region;$('scenario').value=state.scenario;$('model').value=state.model;$('smoothing').value=state.smooth?'smooth':'annual';$('start-year').value=state.start;$('end-year').value=state.end;
    document.querySelectorAll('.model-context').forEach(el=>el.textContent=modelLabel());document.querySelectorAll('[data-period]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.period===`${state.start},${state.end}`));
    const baseline = data.meta.baseline.join('–');
    const warmingComparison = `${periodLabel()} average compared with the ${baseline} average.`;
    document.querySelector('.period-context').textContent = `${periodLabel()} vs. ${baseline}`;
    $('timeline-hover-hint').textContent = state.smooth
      ? 'Hover to read the trailing 10-year average ending in each year.'
      : 'Hover to read annual values.';
    const lineDetail = state.smooth ? 'Trailing 10-year averages' : 'Annual temperatures';
    const timelineNote = `${lineDetail} relative to the ${baseline} average. Shading marks ${periodLabel()}.`;
    document.querySelectorAll('[data-warming-period]').forEach(el => { el.textContent = warmingComparison; });
    document.querySelectorAll('[data-timeline-period]').forEach(el => { el.textContent = timelineNote; });
    const r=region(),selected=value().value,g=value('global').value,delta=selected-g,low=value(state.region,'ssp126').value,high=value(state.region,'ssp585').value,gap=C.pairedGap(state.region,state.start,state.end,state.model),globLow=value('global','ssp126').value,globHigh=value('global','ssp585').value;
    $('global-insight').textContent=`In ${periodLabel()}, global warming averages ${fmt(globLow)} under SSP1-2.6 and ${fmt(globHigh)} under SSP5-8.5. ${state.model==='mean'?'These values average the three selected models.':'This view uses '+state.model+'.'}`;
    $('global-shading-note').textContent='The pale vertical background marks the selected period.'+(state.model==='mean'?' Colored bands around the lines show the minimum and maximum across the three models, not a confidence interval.':' Only one model is selected, so no model-range bands are shown.');
    $('region-caption').textContent=`${r.name} · ${C.latitude(r)}`;$('regional-title').textContent=`${C.names[state.scenario]} · regional warming`;
    const difference = Math.abs(delta).toFixed(2);
    const comparison = difference === '0.00'
      ? 'within 0.005°C of the global mean'
      : `${difference}°C ${delta > 0 ? 'above' : 'below'} the global mean`;
    const arcticExample = state.region === 'arctic' && state.scenario === 'ssp126'
      && state.model === 'mean' && state.start === 2081 && state.end === 2100;
    const ratioNote = arcticExample && (selected / g).toFixed(1) === '3.0'
      ? ' Even under low emissions, the Arctic warms about three times as much as the world as a whole.'
      : '';
    $('regional-insight').textContent = `This is ${comparison} (${fmt(g)}).` + ratioNote;
    $('regional-line-title').textContent=`${r.name} temperature change`;$('models-title').textContent=`${r.name} · ${periodLabel()}`;
    const summary=d3.select('#period-summary');summary.selectAll('*').remove();[{label:'SSP1-2.6 · low emissions',v:low,cls:'low',note:warmingComparison},{label:'SSP5-8.5 · very high emissions',v:high,cls:'high',note:warmingComparison},{label:'Scenario gap · high minus low',v:gap.value,cls:'gap',note:`${periodLabel()} · ${state.model==='mean' ? `Model range: ${plain(gap.min)} to ${plain(gap.max)}` : 'Paired within the selected model'}`}].forEach(s=>{const div=summary.append('div').attr('class',`stat ${s.cls}`);div.append('span').attr('class','stat-label').text(s.label);div.append('span').attr('class','stat-number').text(fmt(s.v));div.append('span').attr('class','stat-note').text(s.note);});
    describeModels();
    $('personal-takeaway').textContent=`You followed ${r.name}. Under ${C.names[state.scenario]} in ${periodLabel()}, the temperature change is ${fmt(selected)} in this region and ${fmt(g)} globally, both relative to 1995–2014. The regional change is ${comparison}. In the same region and period, the two scenarios differ by ${fmt(gap.value)} (${modelLabel()}).`;
    const mapContext={C,state,regions,land,periods,periodLabel,warmingComparison,warmingDomain,gapScale,tooltip,hideTip,chooseRegion,setComparison:(id,a,b)=>{state.region=id;setPeriod(a,b);}};
    timeChart('global-chart','global',false);ClimateMaps.regional(mapContext);timeChart('regional-timeline',state.region,true);ClimateMaps.gaps(mapContext);modelChart();renderTable();
    if(focusKey){[...document.querySelectorAll("[data-focuskey]")].find(el=>el.dataset.focuskey===focusKey)?.focus({preventScroll:true});}
    document.body.dataset.ready='true';document.body.dataset.region=state.region;
  }
  const result = $('prediction-result');
  $('guess-options').addEventListener('change', () => {
    result.hidden = true;
  });

  function revealPrediction(scrollToResult = true) {
    const picked = document.querySelector('input[name=guess]:checked')?.value;
    const estimates = regions.map(r => ({
      ...r,
      warming: value(r.id, 'ssp585', 'mean', 2081, 2100).value
    }));
    const winner = estimates.sort((a, b) => b.warming - a.warming)[0];
    const globalWarming = value('global', 'ssp585', 'mean', 2081, 2100).value;
    const choice = estimates.find(r => r.id === picked);
    const ratio = (winner.warming / globalWarming).toFixed(1);
    Object.assign(state, defaults, {region: picked || winner.id});
    render();

    const headline = document.createElement('strong');
    headline.className = 'prediction-headline';
    headline.textContent = `The ${winner.name} warms the most.`;

    const comparison = document.createElement('p');
    comparison.append('The three models project ');
    const regionalValue = document.createElement('strong');
    regionalValue.textContent = fmt(winner.warming);
    const globalValue = document.createElement('strong');
    globalValue.textContent = fmt(globalWarming);
    comparison.append(regionalValue, ` in the ${winner.name} and `, globalValue,
      ` globally. That’s about ${ratio} times as much warming in the ${winner.name}.`);

    const context = document.createElement('p');
    context.className = 'small';
    context.textContent = 'SSP5-8.5 · Three-model mean for 2081–2100 relative to 1995–2014';

    const feedback = document.createElement('p');
    feedback.className = 'prediction-feedback';
    if (choice && choice.id !== winner.id) {
      const guided = document.createElement('span');
      guided.className = 'guided-follow';
      guided.textContent = 'The guided comparison uses the Arctic so everyone can compare the same region.';
      const free = document.createElement('span');
      free.className = 'free-follow';
      free.textContent = 'You can follow your choice on the map or select another band.';
      feedback.append(`You chose ${choice.name} (${fmt(choice.warming)}). `, guided, free);
    } else {
      feedback.textContent = (choice ? 'You guessed correctly. ' : '') + `The map below will follow the ${winner.name}.`;
    }

    result.replaceChildren(headline, comparison, context, feedback);
    result.hidden = false;
    if (scrollToResult) result.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
  }
  $('reveal').addEventListener('click', () => revealPrediction());
  $('skip-guess').addEventListener('click',()=>{$('global').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
  $('region').addEventListener('change',e=>chooseRegion(e.target.value));$('scenario').addEventListener('change',e=>{state.scenario=e.target.value;render();});$('model').addEventListener('change',e=>{state.model=e.target.value;render();});$('smoothing').addEventListener('change',e=>{state.smooth=e.target.value==='smooth';render();});
  document.querySelectorAll('[data-period]').forEach(el=>el.addEventListener('click',()=>setPeriod(...el.dataset.period.split(',').map(Number))));
  $('gap-view-toggle').addEventListener('click',()=>{state.gapView=state.gapView==='single'?'compare':'single';hideTip();render();});
  $('gap-time-slider').addEventListener('input',e=>{
    const width=state.end-state.start,start=Number(e.target.value);
    state.start=start;state.end=start+width;$('period-error').hidden=true;hideTip();schedule();
  });
  $('period-form').addEventListener('submit',e=>{e.preventDefault();try{setPeriod(Number($('start-year').value),Number($('end-year').value));}catch(error){$('period-error').textContent=error.message;$('period-error').hidden=false;}});
  $('reset').addEventListener('click',()=>{Object.assign(state,defaults);$('prediction-result').hidden=true;document.querySelectorAll('input[name=guess]').forEach(el=>el.checked=false);$('period-error').hidden=true;render();});
  $('download').addEventListener('click',()=>{const out=[];[region()].forEach(r=>{[...data.meta.models,'mean'].forEach(m=>{const l=value(r.id,'ssp126',m),h=value(r.id,'ssp585',m),gap=C.pairedGap(r.id,state.start,state.end,m);out.push({region:r.name,latitude_south:r.south,latitude_north:r.north,start_year:state.start,end_year:state.end,model:m,ssp126_warming_c:l.value,ssp585_warming_c:h.value,paired_scenario_gap_c:gap.value,baseline_start:1995,baseline_end:2014,period_values:'original annual values',range_scope:'three selected models, not a confidence interval'});});});const a=document.createElement('a'),url=URL.createObjectURL(new Blob([d3.csvFormat(out)],{type:'text/csv;charset=utf-8;'}));a.href=url;a.download=`warming-comparison-${state.start}-${state.end}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  window.addEventListener('resize',schedule);window.addEventListener('scroll',hideTip,{passive:true});globe('hero-globe',false);render();
  window.StoryPresentation?.init({state, defaults, render, hideTip, revealPrediction});
  window.FinalStory=Object.freeze({getState:()=>({...state}),getData:()=>data,getCopy:()=>copy,calculate:(id,s,a,b,m='mean')=>C.period(id,s,a,b,m),version:'2026-11-16-maps-slider'});
})();
