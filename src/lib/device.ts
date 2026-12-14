import { useEffect, useState } from 'react';
export function useDevice() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!['127.0.0.1', 'localhost'].includes(location.hostname)) return;
    let active = true;
    fetch('/api/device')
      .then((r) => r.json())
      .then((v) => {
        if (active) setAvailable(v.available === true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return available;
}
