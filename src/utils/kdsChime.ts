export type KdsChimePreset =
  | 'bell'
  | 'double_ding'
  | 'marimba'
  | 'urgent_pulse'
  | 'singing_bowl';

export interface KdsChimeSettings {
  enabled: boolean;
  preset: KdsChimePreset;
  tableQrPreset: KdsChimePreset;
  takeawayPreset: KdsChimePreset;
  alertTableQr: boolean;
  alertTakeaway: boolean;
  volume: number; // 0..1
  repeats: 1 | 2 | 3;
  overdueAlert: boolean;
  barBrightShift: boolean;
}

export const KDS_CHIME_STORAGE_KEY = 'greenleaf_kds_chime_settings_v1';

export const DEFAULT_KDS_CHIME_SETTINGS: KdsChimeSettings = {
  enabled: true,
  preset: 'bell',
  tableQrPreset: 'double_ding',
  takeawayPreset: 'marimba',
  alertTableQr: true,
  alertTakeaway: true,
  volume: 0.65,
  repeats: 1,
  overdueAlert: true,
  barBrightShift: true,
};

export const KDS_CHIME_PRESETS: Array<{
  id: KdsChimePreset;
  label: string;
  desc: string;
}> = [
  { id: 'bell', label: 'Service Bell', desc: 'Classic metallic restaurant pass bell' },
  { id: 'double_ding', label: 'Double Ding', desc: 'Bright two-note kitchen chime' },
  { id: 'marimba', label: 'Warm Marimba', desc: 'Ascending cafe triad tone' },
  { id: 'singing_bowl', label: 'Singing Bowl', desc: 'Resonant Himalayan harmonic chime' },
  { id: 'urgent_pulse', label: 'Urgent Rush', desc: 'Punchy 3-pulse noisy kitchen alert' },
];

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function scheduleTone(
  ctx: AudioContext,
  startAt: number,
  freq: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  detune = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (detune) osc.detune.setValueAtTime(detune, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.04);
}

function playSinglePreset(
  ctx: AudioContext,
  preset: KdsChimePreset,
  startAt: number,
  volume: number,
  pitchMul: number
) {
  const v = Math.max(0.02, Math.min(1, volume));

  if (preset === 'bell') {
    // Classic metallic restaurant service bell with harmonic overtones
    const base = 1046.5 * pitchMul; // C6
    scheduleTone(ctx, startAt, base, 0.95, 0.24 * v, 'triangle');
    scheduleTone(ctx, startAt, base * 2.0, 0.72, 0.11 * v, 'sine');
    scheduleTone(ctx, startAt, base * 2.756, 0.48, 0.07 * v, 'sine');
    scheduleTone(ctx, startAt, base * 4.07, 0.24, 0.04 * v, 'sine');
    return 1.05;
  }

  if (preset === 'double_ding') {
    scheduleTone(ctx, startAt, 880 * pitchMul, 0.38, 0.22 * v, 'sine');
    scheduleTone(ctx, startAt, 1760 * pitchMul, 0.22, 0.06 * v, 'triangle');
    scheduleTone(ctx, startAt + 0.16, 1174.66 * pitchMul, 0.55, 0.24 * v, 'sine');
    scheduleTone(ctx, startAt + 0.16, 2349.32 * pitchMul, 0.28, 0.07 * v, 'triangle');
    return 0.78;
  }

  if (preset === 'marimba') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      scheduleTone(ctx, startAt + idx * 0.09, n * pitchMul, 0.36, 0.2 * v, 'triangle');
      scheduleTone(ctx, startAt + idx * 0.09, n * 2 * pitchMul, 0.14, 0.05 * v, 'sine');
    });
    return 0.72;
  }

  if (preset === 'singing_bowl') {
    const base = 392 * pitchMul; // G4 resonant bowl
    scheduleTone(ctx, startAt, base, 1.85, 0.24 * v, 'sine');
    scheduleTone(ctx, startAt, base * 1.004, 1.85, 0.16 * v, 'sine', 6);
    scheduleTone(ctx, startAt, base * 2.71, 1.1, 0.08 * v, 'sine');
    scheduleTone(ctx, startAt, base * 4.88, 0.55, 0.03 * v, 'sine');
    return 1.9;
  }

  // urgent_pulse — punchy filtered alarm
  [0, 0.18, 0.36].forEach((offset) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(740 * pitchMul, startAt + offset);
    osc.frequency.exponentialRampToValueAtTime(987.77 * pitchMul, startAt + offset + 0.1);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, startAt + offset);
    gain.gain.setValueAtTime(0.0001, startAt + offset);
    gain.gain.exponentialRampToValueAtTime(0.18 * v, startAt + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.13);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt + offset);
    osc.stop(startAt + offset + 0.16);
  });
  return 0.62;
}

export function playKdsChime(
  settings: KdsChimeSettings,
  opts?: {
    preset?: KdsChimePreset;
    orderKind?: 'table_qr' | 'takeaway' | 'standard';
    repeats?: number;
    isBarOrder?: boolean;
    isOverdue?: boolean;
  }
): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  const kindPreset =
    opts?.orderKind === 'table_qr'
      ? settings.tableQrPreset
      : opts?.orderKind === 'takeaway'
        ? settings.takeawayPreset
        : settings.preset;

  const preset = opts?.isOverdue ? 'urgent_pulse' : (opts?.preset ?? kindPreset);
  const repeats = opts?.repeats ?? settings.repeats;
  const pitchMul = opts?.isBarOrder && settings.barBrightShift ? 1.18 : 1.0;

  let cursor = ctx.currentTime + 0.02;
  for (let i = 0; i < Math.max(1, Math.min(3, repeats)); i++) {
    const dur = playSinglePreset(ctx, preset, cursor, settings.volume, pitchMul);
    cursor += Math.min(dur, 0.85) + 0.22;
  }
  return true;
}

export function unlockKdsAudio(): boolean {
  return Boolean(getAudioContext());
}

export function loadKdsChimeSettings(): KdsChimeSettings {
  try {
    const raw = localStorage.getItem(KDS_CHIME_STORAGE_KEY);
    if (!raw) return DEFAULT_KDS_CHIME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KdsChimeSettings>;
    const validOf = (val: unknown, fallback: KdsChimePreset): KdsChimePreset =>
      KDS_CHIME_PRESETS.some((p) => p.id === val) ? (val as KdsChimePreset) : fallback;
    const repeats: 1 | 2 | 3 =
      parsed.repeats === 2 || parsed.repeats === 3 ? parsed.repeats : 1;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      preset: validOf(parsed.preset, DEFAULT_KDS_CHIME_SETTINGS.preset),
      tableQrPreset: validOf(parsed.tableQrPreset, DEFAULT_KDS_CHIME_SETTINGS.tableQrPreset),
      takeawayPreset: validOf(parsed.takeawayPreset, DEFAULT_KDS_CHIME_SETTINGS.takeawayPreset),
      alertTableQr: typeof parsed.alertTableQr === 'boolean' ? parsed.alertTableQr : true,
      alertTakeaway: typeof parsed.alertTakeaway === 'boolean' ? parsed.alertTakeaway : true,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.65,
      repeats,
      overdueAlert: typeof parsed.overdueAlert === 'boolean' ? parsed.overdueAlert : true,
      barBrightShift: typeof parsed.barBrightShift === 'boolean' ? parsed.barBrightShift : true,
    };
  } catch {
    return DEFAULT_KDS_CHIME_SETTINGS;
  }
}

export function saveKdsChimeSettings(next: KdsChimeSettings) {
  try {
    localStorage.setItem(KDS_CHIME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}
