import { useCallback, useEffect, useRef, useState } from "react";
import type { Point } from "../../../shared/contracts/receiving";

type LocationRequest = { select: boolean; timer: ReturnType<typeof setTimeout> };

function locationMessage(code: number) {
  if (code === 1) return "Разрешите геопозицию для этого сайта или отметьте точку на карте.";
  if (code === 3) return "Не успели определить геопозицию.";
  return "Геопозиция недоступна. Отметьте точку на карте или введите адрес.";
}

export function useMapLocation(initialPoint: Point | undefined, select: (point: Point) => void, locateOnOpen: boolean) {
  const [center, setCenter] = useState(initialPoint);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const request = useRef<LocationRequest>(undefined);
  const interacted = useRef(!!initialPoint);
  const onSelect = useRef(select);
  onSelect.current = select;
  const cancel = useCallback(() => {
    if (request.current) clearTimeout(request.current.timer);
    request.current = undefined;
  }, []);
  const start = useCallback((selectPoint: boolean) => {
    if (request.current) {
      if (selectPoint) {
        request.current.select = true;
        interacted.current = true;
        setLocating(true);
        setLocationError("");
      }
      return;
    }
    if (selectPoint) {
      interacted.current = true;
      setLocationError("");
    }
    if (!navigator.geolocation) {
      if (selectPoint) setLocationError(locationMessage(2));
      return;
    }
    if (selectPoint) setLocating(true);
    const finish = (code?: number, point?: Point) => {
      if (request.current !== current) return;
      clearTimeout(current.timer);
      request.current = undefined;
      if (current.select) setLocating(false);
      if (point) {
        if (interacted.current && !current.select) return;
        setCenter(point);
        if (current.select) onSelect.current(point);
      } else if (current.select) setLocationError(locationMessage(code ?? 2));
    };
    // Some clients never invoke the native timeout callback while permission is pending.
    const current: LocationRequest = { select: selectPoint, timer: setTimeout(() => finish(3), 15_000) };
    request.current = current;
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => finish(undefined, { lat: coords.latitude, lon: coords.longitude }),
        (error) => finish(error.code),
        { timeout: 15_000 },
      );
    } catch {
      finish(2);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (locateOnOpen) start(true);
    void navigator.permissions?.query({ name: "geolocation" }).then(
      ({ state }) => {
        if (active && state === "granted" && !interacted.current) start(false);
      },
      () => {},
    );
    return () => {
      active = false;
      cancel();
    };
  }, [locateOnOpen, start, cancel]);

  function pick(point: Point) {
    interacted.current = true;
    cancel();
    setLocating(false);
    setLocationError("");
    setCenter(point);
    onSelect.current(point);
  }

  return { center, locating, locationError, locate: () => start(true), pick };
}
