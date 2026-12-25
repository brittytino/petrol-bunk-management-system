import { useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { queryClient, useApi } from './api';
import type { Role, Shop, User } from './types';

export const useShop = () => useApi<Shop>('/shop', { staleTime: 60_000 });
export const useMe = () => useApi<{ user: User | null }>('/auth/me', { staleTime: 60_000 });

const rank: Record<Role, number> = { customer: 0, attendant: 1, manager: 2, owner: 3 };
export const isAtLeast = (user: User, role: Role) => rank[user.role] >= rank[role];

let audio: AudioContext | null = null;
// Browsers only allow sound after a tap, so the first one unlocks the chime.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { audio ??= new AudioContext(); void audio.resume(); }, { once: true });
}
function chime(notes: number[]) {
  if (!audio) return;
  notes.forEach((hz, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    const at = audio!.currentTime + i * 0.18;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.25, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.3);
  });
}

/** Keeps every open screen current, and calls out new and arriving orders to staff. */
export function useLiveUpdates(user: User | null) {
  const id = user?.id;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    const source = new EventSource('/api/events');
    const refresh = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void queryClient.invalidateQueries(), 150);
    };
    let opened = false;
    source.onopen = () => {
      if (opened) refresh(); // reconnected: catch up on anything missed
      opened = true;
    };
    source.onmessage = (event) => {
      const message = JSON.parse(event.data) as { type: string; title?: string; body?: string };
      if (message.type === 'order-new') { chime([660, 880]); toast(`New pre-order: ${message.body}`, { icon: '⛽', duration: 8000 }); }
      if (message.type === 'order-arrived') { chime([880, 880, 1175]); toast(message.body ?? 'A customer has arrived', { icon: '🚗', duration: 10_000 }); }
      if (message.type === 'notification' && message.title) toast(`${message.title}. ${message.body}`, { duration: 7000 });
      refresh();
    };
    return () => { window.clearTimeout(timer.current); source.close(); };
  }, [id]);
}
