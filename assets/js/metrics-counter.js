(function () {
  'use strict';

  /** Verified K-Wave Mission baseline impact constants */
  var VERIFIED_METRICS = {
    faculty: 233,
    partners: 15,
    universities: 49
  };

  function resolveTarget(el) {
    var key = el.getAttribute('data-metric');
    if (key && Object.prototype.hasOwnProperty.call(VERIFIED_METRICS, key)) {
      return VERIFIED_METRICS[key];
    }
    return Number(el.getAttribute('data-target') || 0);
  }

  function initMetricsCounter() {
    var metricValues = document.querySelectorAll('.metric-value[data-target], .metric-value[data-metric]');
    if (!metricValues.length) return;

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function renderFinal(el) {
      el.textContent = resolveTarget(el).toLocaleString();
    }

    if (reduceMotion || !('IntersectionObserver' in window)) {
      metricValues.forEach(renderFinal);
      return;
    }

    function animateCount(el) {
      var target = resolveTarget(el);
      var duration = 1100;
      var startTime = null;

      function step(now) {
        if (startTime === null) startTime = now;
        var elapsed = now - startTime;
        var progress = Math.min(elapsed / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(eased * target).toLocaleString();
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          el.textContent = target.toLocaleString();
        }
      }

      el.textContent = '0';
      window.requestAnimationFrame(step);
    }

    var observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        animateCount(entry.target);
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.3 });

    metricValues.forEach(function (el) {
      observer.observe(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMetricsCounter);
  } else {
    initMetricsCounter();
  }
})();
