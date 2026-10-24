import { useEffect, useState } from 'react';

export function secondsUntil(target: string | null, now: number): number {
  if (!target) return 0;
  return Math.max(0, Math.ceil((new Date(target).getTime() - now) / 1000));
}

/**
 * Hedef zamana kalan saniye; sayaç çalışırken her saniye güncellenir, 0'da durur.
 * Hedef değişirse bileşen `key={target}` ile yeniden oluşturulmalı (başlangıç zamanı ilk çizimde alınır).
 */
export function useCountdown(target: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  const remaining = secondsUntil(target, now);
  const running = remaining > 0;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  return remaining;
}

/** 42 → "0:42", 125 → "2:05" */
export function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Yerel saatle "09:51" */
export function formatClock(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}
