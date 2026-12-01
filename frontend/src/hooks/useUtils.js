/**
 * Small general hooks.
 */
import { useEffect, useState } from 'react';
import { fetchFileBlob } from '../api/fileApi';

/** Value that only updates after `delay` ms without changes (e.g. search-as-you-type). */
export function useDebounce(value, delay = 500) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Seconds left until `seconds` from when it was set; re-renders every second. */
export function useCountdown(seconds) {
  const [left, setLeft] = useState(seconds || 0);
  useEffect(() => setLeft(seconds || 0), [seconds]);
  useEffect(() => {
    if (left <= 0) return undefined;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}

/**
 * Load a protected file and give back a local object URL for <img>/<iframe>.
 * The URL is released again when the component unmounts.
 */
export function useBlobUrl(path) {
  const [state, setState] = useState({ url: null, type: null, loading: Boolean(path), error: null });

  useEffect(() => {
    if (!path) {
      setState({ url: null, type: null, loading: false, error: null });
      return undefined;
    }
    let url = null;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchFileBlob(path)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ url, type: blob.type, loading: false, error: null });
      })
      .catch((error) => !cancelled && setState({ url: null, type: null, loading: false, error }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  return state;
}
