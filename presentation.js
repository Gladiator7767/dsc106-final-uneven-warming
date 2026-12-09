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
  const stops = [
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
  const anchors = {
    home: '.site-header', guess: '#prediction', answer: '#prediction',
    global: '#global .chart-card', region: '.selection-bar', low: '.selection-bar'
  };

  function init({state, defaults, render, hideTip, revealPrediction}) {
    const start = find('#present-start');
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
    let step = 0;
    let free = false;
    let guess;
    let resizeFrame;

    function place(scroll = false) {
      if (!saved || free) return;
      const [section, target] = stops[step];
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
      const available = bar.getBoundingClientRect().top - 22;
      const anchor = find(anchors[section]).getBoundingClientRect().top + window.scrollY - 18;
      // Hold one view across adjacent steps whenever the target fits above the controls.
      let destination = Math.max(0, anchor);
      let bottom = top + height;
      if (section === 'answer') bottom = result.getBoundingClientRect().bottom + window.scrollY;
      if (section === 'guess') bottom = find('#reveal').getBoundingClientRect().bottom + window.scrollY;
      if (bottom > destination + available) destination = bottom - available;
      destination = Math.min(destination, top - 12);
      window.scrollTo({
        top: Math.max(0, destination),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    }

    function controls() {
      document.body.classList.toggle('guiding', !free);
      guided.setAttribute('aria-pressed', String(!free));
      explore.setAttribute('aria-pressed', String(free));
      back.disabled = step === 0;
      next.disabled = step === stops.length - 1;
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
      selectGuess(guess);
      if (section === 'home' || section === 'guess') {
        result.hidden = true;
      } else {
        if (result.hidden || returning) revealPrediction(false);
        const regional = section === 'region' || section === 'low';
        const region = regional ? 'arctic' : (guess || defaults.region);
        const scenario = section === 'low' ? 'ssp126' : defaults.scenario;
        const desired = {...defaults, region, scenario};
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
      controls();
    }

    function enter() {
      if (saved) return;
      saved = {
        state: {...state}, scroll: window.scrollY, guess: selection(),
        content: [...result.childNodes], hidden: result.hidden,
        details: find('.evidence details').open
      };
      guess = undefined;
      document.body.classList.add('presenting');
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
      document.body.classList.remove('presenting', 'guiding');
      hideTip();
      Object.assign(state, previous.state);
      selectGuess(previous.guess);
      result.replaceChildren(...previous.content);
      result.hidden = previous.hidden;
      find('.evidence details').open = previous.details;
      find('#period-error').hidden = true;
      render();
      start.focus({preventScroll: true});
      window.scrollTo({top: previous.scroll, behavior: 'instant'});
    }

    start.hidden = false;
    start.addEventListener('click', enter);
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
    document.addEventListener('keydown', event => {
      if (!saved || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
        return;
      }
      if (free || event.target.closest('input, select, textarea, [role="button"], [contenteditable]')) return;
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
  }

  return {init, markChart};
})();
