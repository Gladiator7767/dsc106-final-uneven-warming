'use strict';

window.StoryPresentation = (() => {
  const find = selector => document.querySelector(selector);

  // Use the plotted values and the chart's own scales, including after a resize.
  function markChart(svg, x, y, series) {
    const low = series.find(s => s.id === 'ssp126').rows;
    const high = series.find(s => s.id === 'ssp585').rows;
    function mark(id, start, end, values) {
      svg.append('rect').attr('id', id).attr('aria-hidden', 'true')
        .attr('fill', 'none').attr('pointer-events', 'none')
        .attr('x', x(start)).attr('width', x(end) - x(start))
        .attr('y', y(Math.max(...values))).attr('height', y(Math.min(...values)) - y(Math.max(...values)));
    }
    const within = (rows, start, end) => rows.filter(d => d.year >= start && d.year <= end);
    mark('present-spread', 2070, 2078, within(high, 2070, 2078).flatMap(d => [d.min, d.max]));
    for (const [id, start, end] of [['present-early', 2015, 2030], ['present-late', 2090, 2100]]) {
      mark(id, start, end, within([...low, ...high], start, end).map(d => d.value));
    }
  }

  function numberBox(index) {
    const text = find('#global-insight').firstChild;
    const match = [...text.textContent.matchAll(/[+−]?\d+\.\d+°C/g)][index];
    if (!match) return text.parentElement.getBoundingClientRect();
    const range = document.createRange();
    range.setStart(text, match.index);
    range.setEnd(text, match.index + match[0].length);
    return range.getBoundingClientRect();
  }

  function arcticValue() {
    const selector = matchMedia('(max-width: 720px)').matches
      ? '#region-map .map-value-label' : '#map-selected-value';
    return find(selector).getBoundingClientRect();
  }

  function pairedValues() {
    // On a phone the map separates the two numbers. The summary repeats both.
    if (matchMedia('(max-width: 720px)').matches) {
      return find('.map-selected').getBoundingClientRect();
    }
    const world = find('#map-global').getBoundingClientRect();
    const local = find('#regional-insight').getBoundingClientRect();
    return new DOMRect(local.left, world.top, world.right - local.left, local.bottom - world.top);
  }

  // Each stop names a visual target. The same page handles all selections.
  const presentationStops = [
    ['home', 'h1'],
    ['home', '#hero-globe'],
    ['guess', '#guess-options'],
    ['answer', '.prediction-headline'],
    ['global', '#global .chart-top'],
    ['global', '#global-chart .year-axis'],
    ['global', '#global-chart .warming-axis'],
    ['global', () => find('#global-chart .warming-axis .tick text').getBoundingClientRect()],
    ['global', '#global .low'],
    ['global', '#global .high'],
    ['global', '#present-spread'],
    ['global', '#present-early'],
    ['global', '#present-late'],
    ['global', '#global-chart .period-shading'],
    ['global', () => numberBox(0)],
    ['global', () => numberBox(1)],
    ['global', () => numberBox(0)],
    ['region', '#region'],
    ['region', '#scenario'],
    ['low', '#map-global'],
    ['low', arcticValue],
    ['low', pairedValues]
  ];
  function bounds(...nodes) {
    const boxes = nodes.map(node => node.getBoundingClientRect());
    const left = Math.min(...boxes.map(box => box.left));
    const top = Math.min(...boxes.map(box => box.top));
    return new DOMRect(left, top, Math.max(...boxes.map(box => box.right)) - left,
      Math.max(...boxes.map(box => box.bottom)) - top);
  }

  function lowEstimates() {
    const points = [...document.querySelectorAll('#model-chart path.model-reading-target')];
    // Each row draws low first, then high. Include the value printed beside each dot.
    return bounds(...points.filter((_, i) => i % 2 === 0).flatMap(p => [p, p.nextElementSibling]));
  }

  const videoStops = [
    ['home', () => bounds(find('h1'), find('.team-byline'))],
    ['home', '#hero-globe'],
    ['guess', '#guess-options'],
    ['answer', '.prediction-headline'],
    ['global', '#global .low'],
    ['global', '#global [data-timeline-period]'],
    ['global', () => numberBox(0)],
    ['region', '#scenario'],
    ['low', arcticValue],
    ['low', pairedValues],
    ['gap', '#gap-time-controls'],
    ['early', '.gap-single-number'],
    ['compare', '#gap-map-2081 .map-value-label'],
    ['compare', '#matrix-legend'],
    ['models', lowEstimates],
    ['models', () => bounds(find('.model-mean-label'), find('.model-mean-line'))],
    ['models', lowEstimates],
    ['detail', () => {
      const point = find('#model-chart path.model-reading-target');
      return bounds(point, point.nextElementSibling);
    }],
    ['low', pairedValues]
  ];
  const partStarts = [0, 4, 10, 14];
  const anchors = {
    home: '.site-header', guess: '#prediction', answer: '#prediction',
    global: '#global .chart-card', region: '.selection-bar', low: '.selection-bar',
    gap: '.gap-time-toolbar', early: '.gap-time-toolbar', compare: '.gap-map-context',
    models: '#models .chart-card', detail: '#models .chart-card'
  };

  function init({state, defaults, render, hideTip, revealPrediction}) {
    const start = find('#present-start');
    const videoStart = find('#video-start');
    const part = find('#video-part');
    const hide = find('#video-hide');
    const restore = find('#video-restore');
    const detail = find('#video-detail');
    const bar = find('#present-bar');
    const back = find('#present-prev');
    const next = find('#present-next');
    const guided = find('#present-guided');
    const explore = find('#present-explore');
    const highlight = find('#present-highlight');
    const result = find('#prediction-result');
    const radios = [...document.querySelectorAll('input[name="guess"]')];
    const selection = () => radios.find(r => r.checked)?.value;
    const selectGuess = value => radios.forEach(r => { r.checked = r.value === value; });
    const first = section => stops.findIndex(stop => stop[0] === section);
    let saved = null;
    let stops = presentationStops;
    const video = () => stops === videoStops;
    let step = 0;
    let free = false;
    let guess;
    let resizeFrame;

    // Pin the same reading as a real hover so it survives scrolling and split recordings.
    function showReading(point) {
      const rect = point.getBoundingClientRect();
      detail.textContent = point.getAttribute('aria-label');
      detail.hidden = false;
      const width = detail.offsetWidth;
      const beside = rect.right + 24 + width <= document.documentElement.clientWidth - 10;
      const left = beside ? rect.right + 24 : Math.max(10, Math.min(rect.left - width / 2,
        document.documentElement.clientWidth - width - 10));
      detail.style.left = left + window.scrollX + 'px';
      detail.style.top = (beside ? rect.top - 12 : rect.bottom + 20) + window.scrollY + 'px';
    }

    function place(scroll = false) {
      if (!saved || free) return;
      const [section, target] = stops[step];
      detail.hidden = true;
      if (section === 'detail') showReading(find('#model-chart path.model-reading-target'));
      const rect = typeof target === 'function' ? target() : find(target)?.getBoundingClientRect();
      if (!rect || !rect.width) {
        highlight.hidden = true;
        return;
      }
      const left = Math.max(4, rect.left + window.scrollX - 6);
      const top = rect.top + window.scrollY - 5;
      const right = Math.min(document.documentElement.clientWidth - 4, rect.right + window.scrollX + 6);
      const height = rect.height + 10;
      Object.assign(highlight.style, {
        left: left + 'px', top: top + 'px', width: (right - left) + 'px', height: height + 'px'
      });
      highlight.hidden = false;
      if (!scroll) return;
      const available = (bar.hidden ? window.innerHeight : bar.getBoundingClientRect().top) - 22;
      const anchor = find(anchors[section]).getBoundingClientRect().top + window.scrollY - 18;
      // Hold one view across adjacent steps whenever the target fits above the controls.
      let destination = Math.max(0, anchor);
      let bottom = top + height;
      if (section === 'answer') bottom = result.getBoundingClientRect().bottom + window.scrollY;
      if (section === 'guess') bottom = find('#reveal').getBoundingClientRect().bottom + window.scrollY;
      if (video()) {
        const context = {
          global: '#global-insight', region: '#regional-insight', low: '#regional-insight', gap: '.gap-single-number',
          early: '.gap-single-number', compare: '#matrix-legend', models: '#model-chart', detail: '#model-chart'
        }[section];
        if (context) {
          const end = find(context).getBoundingClientRect().bottom + window.scrollY;
          if (end - top <= available - 16) bottom = Math.max(bottom, end);
        }
        if (!detail.hidden) bottom = Math.max(bottom, detail.getBoundingClientRect().bottom + window.scrollY);
      }
      if (bottom > destination + available) destination = bottom - available;
      destination = Math.min(destination, top - 12);
      window.scrollTo({
        top: Math.max(0, destination),
        behavior: video() || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    }

    function controls() {
      document.body.classList.toggle('guiding', !free);
      guided.setAttribute('aria-pressed', String(!free));
      explore.setAttribute('aria-pressed', String(free));
      back.disabled = step === 0;
      next.disabled = step === stops.length - 1;
      if (video()) part.value = String(partStarts.findLastIndex(index => step >= index));
      find('#present-count').textContent = free ? 'Explore' : 'Step ' + (step + 1) + ' of ' + stops.length;
    }

    function show(index) {
      if (!saved || index < 0 || index >= stops.length) return;
      const returning = free;
      if (returning && stops[step][0] === 'guess') guess = selection();
      step = index;
      free = false;
      const section = stops[step][0];
      hideTip();
      const predicting = section === 'home' || section === 'guess';
      selectGuess(guess || (video() && !predicting ? 'arctic' : undefined));
      if (predicting) {
        result.hidden = true;
      } else {
        if (result.hidden || returning) revealPrediction(false);
        const low = video() ? step >= first('low') : section === 'low';
        const regional = section === 'region' || low;
        const region = regional ? 'arctic' : (guess || defaults.region);
        const scenario = low ? 'ssp126' : defaults.scenario;
        const desired = {...defaults, region, scenario};
        if (section === 'early') Object.assign(desired, {start: 2021, end: 2040});
        if (section === 'compare') desired.gapView = 'compare';
        if (Object.keys(desired).some(key => desired[key] !== state[key])) {
          Object.assign(state, desired);
          render();
        }
      }
      find('#period-error').hidden = true;
      controls();
      place(true);
      (next.disabled ? explore : next).focus({preventScroll: true});
    }

    function exploreFreely() {
      free = true;
      highlight.hidden = true;
      detail.hidden = true;
      hideTip();
      controls();
    }

    function enter(mode) {
      if (saved) return;
      stops = mode;
      saved = {
        state: {...state}, scroll: window.scrollY, guess: selection(),
        content: [...result.childNodes], hidden: result.hidden,
        details: find('.evidence details').open
      };
      guess = undefined;
      document.body.classList.add('presenting');
      document.body.classList.toggle('video-mode', video());
      part.hidden = hide.hidden = !video();
      bar.hidden = false;
      Object.assign(state, defaults);
      render();
      show(0);
    }

    function exit() {
      if (!saved) return;
      const previous = saved;
      saved = null;
      free = false;
      highlight.hidden = true;
      bar.hidden = true;
      restore.hidden = detail.hidden = true;
      document.body.classList.remove('presenting', 'guiding', 'video-mode');
      hideTip();
      Object.assign(state, previous.state);
      selectGuess(previous.guess);
      result.replaceChildren(...previous.content);
      result.hidden = previous.hidden;
      find('.evidence details').open = previous.details;
      find('#period-error').hidden = true;
      render();
      (video() ? videoStart : start).focus({preventScroll: true});
      window.scrollTo({top: previous.scroll, behavior: 'instant'});
    }

    function toggleBar() {
      bar.hidden = !bar.hidden;
      restore.hidden = !bar.hidden;
      if (!bar.hidden) guided.focus({preventScroll: true});
      place(true);
    }

    start.hidden = videoStart.hidden = false;
    start.addEventListener('click', () => enter(presentationStops));
    videoStart.addEventListener('click', () => enter(videoStops));
    part.addEventListener('change', () => show(partStarts[Number(part.value)]));
    hide.addEventListener('click', toggleBar);
    restore.addEventListener('click', toggleBar);
    window.StoryPresentation.goToVideoStep = index => {
      if (saved && video() && Number.isInteger(index)) show(index);
    };
    find('#present-exit').addEventListener('click', exit);
    back.addEventListener('click', () => show(step - 1));
    next.addEventListener('click', () => show(step + 1));
    guided.addEventListener('click', () => show(step));
    explore.addEventListener('click', exploreFreely);

    find('.hero a[href="#prediction"]').addEventListener('click', event => {
      if (!saved || free) return;
      event.preventDefault();
      show(first('guess'));
    });
    find('#guess-options').addEventListener('change', () => {
      if (!saved || free) return;
      guess = selection();
      step = first('guess');
      controls();
      place();
    });
    find('#reveal').addEventListener('click', () => {
      if (!saved || free) return;
      guess = selection();
      show(first('answer'));
    });
    find('#skip-guess').addEventListener('click', () => {
      if (saved && !free) show(first('global'));
    });
    find('#reset').addEventListener('click', () => {
      if (!saved || free) return;
      guess = undefined;
      show(0);
    });
    find('#scenario').addEventListener('change', () => {
      if (saved && !free && stops[step][0] === 'region' && state.scenario === 'ssp126') {
        show(first('low'));
      }
    });
    find('#gap-time-slider').addEventListener('input', () => {
      if (saved && video() && !free && ['gap', 'early'].includes(stops[step][0])) {
        step = first(state.start === 2021 ? 'early' : 'gap');
        controls();
        requestAnimationFrame(() => place());
      }
    });
    find('#gap-time-slider').addEventListener('change', event => {
      if (!saved || !video() || free) return;
      if (bar.hidden && event.target.matches(':focus:not(:focus-visible)')) event.target.blur();
      requestAnimationFrame(() => place(true));
    });
    find('#gap-view-toggle').addEventListener('click', () => {
      if (saved && video() && !free) show(first(state.gapView === 'compare' ? 'compare' : 'gap'));
    });
    document.addEventListener('keydown', event => {
      if (!saved || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
        return;
      }
      if (video() && event.key.toLowerCase() === 'h' && !event.target.closest('textarea, [contenteditable]')) {
        event.preventDefault();
        toggleBar();
        return;
      }
      if (video() && !free && (event.key === 'PageUp' || event.key === 'PageDown')) {
        event.preventDefault();
        show(step + (event.key === 'PageDown' ? 1 : -1));
        return;
      }
      if (event.target.closest('input, select, textarea, [role="button"], [contenteditable]')) return;
      if (video() && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        show(partStarts[Number(event.key) - 1]);
        return;
      }
      if (free) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        show(step + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    window.addEventListener('resize', () => {
      if (!saved || free) return;
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => place(true));
    });
    if (new URLSearchParams(location.search).get('mode') === 'video') enter(videoStops);
  }

  return {init, markChart};
})();
