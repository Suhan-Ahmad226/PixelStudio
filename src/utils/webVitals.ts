import {onCLS, onFCP, onINP, onLCP, onTTFB, type Metric} from 'web-vitals';

type VitalsWindow = Window & {
  __BGPIC_WEB_VITALS__?: Record<string, number>;
};

function publishMetric(metric: Metric) {
  const target = window as VitalsWindow;
  target.__BGPIC_WEB_VITALS__ = {
    ...(target.__BGPIC_WEB_VITALS__ || {}),
    [metric.name]: metric.value,
  };

  window.dispatchEvent(
    new CustomEvent('bgpic:web-vitals', {
      detail: {
        name: metric.name,
        value: metric.value,
        rating: metric.rating,
        id: metric.id,
        navigationType: metric.navigationType,
      },
    }),
  );

  if (import.meta.env.DEV) {
    console.info('[BGPic Web Vitals]', metric.name, metric.value, metric.rating);
  }
}

/**
 * Collects standard Core Web Vitals in the browser without sending visitor
 * data to a third party. An analytics endpoint can subscribe to the
 * bgpic:web-vitals event after an explicit privacy review and consent setup.
 */
export function startWebVitals() {
  onCLS(publishMetric);
  onINP(publishMetric);
  onLCP(publishMetric);
  onFCP(publishMetric);
  onTTFB(publishMetric);
}
