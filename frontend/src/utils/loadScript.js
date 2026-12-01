/** Load an external script once (e.g. Razorpay Checkout). Resolves when it is ready. */
const loading = {};

export function loadScript(src) {
  if (!loading[src]) {
    loading[src] = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        delete loading[src];
        reject(new Error(`Could not load ${src}. Check your internet connection.`));
      };
      document.body.appendChild(script);
    });
  }
  return loading[src];
}
