export type TimeControlCategory = 'bullet' | 'blitz' | 'rapid' | 'classical';

export interface TimeControl {
  id: string;
  label: string;
  category: TimeControlCategory;
  initialSeconds: number;
  incrementSeconds: number;
  description: string;
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: '1+0', label: '1+0', category: 'bullet', initialSeconds: 60, incrementSeconds: 0, description: 'Hyper-fast instinctual battle' },
  { id: '2+1', label: '2+1', category: 'bullet', initialSeconds: 120, incrementSeconds: 1, description: 'Bullet with a tactical breath' },
  { id: '3+0', label: '3+0', category: 'blitz', initialSeconds: 180, incrementSeconds: 0, description: 'Classic pure blitz intensity' },
  { id: '3+2', label: '3+2', category: 'blitz', initialSeconds: 180, incrementSeconds: 2, description: 'Competitive blitz standard' },
  { id: '5+0', label: '5+0', category: 'blitz', initialSeconds: 300, incrementSeconds: 0, description: 'Balanced tactical blitz' },
  { id: '10+0', label: '10+0', category: 'rapid', initialSeconds: 600, incrementSeconds: 0, description: 'Focused strategic duel' },
  { id: '15+10', label: '15+10', category: 'rapid', initialSeconds: 900, incrementSeconds: 10, description: 'Deep rapid calculation' },
  { id: '30+0', label: '30+0', category: 'classical', initialSeconds: 1800, incrementSeconds: 0, description: 'Grand classical mastery' },
];

export function getTimeControl(id: string): TimeControl {
  return TIME_CONTROLS.find((tc) => tc.id === id) ?? TIME_CONTROLS[3];
}

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, Math.ceil(ms / 100) * 100);
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  if (totalSeconds < 10 && ms > 0) {
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
