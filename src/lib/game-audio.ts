"use client";

import type { CardKind, EquipSlot } from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";

export interface AudioSettings {
  muted: boolean;
  bgmVolume: number; // 0..1 slider (perceptually squared in bus gain)
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  bgmTrack: 0 | 1;
}

const STORAGE_KEY = "tqs_audio_settings_v1";

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  bgmVolume: 0.48,
  sfxVolume: 0.78,
  voiceVolume: 0.85,
  bgmTrack: 0,
};

const BGM_TRACKS = [
  gameAssetUrl("audio/bgm/bgm1.ogg"),
  gameAssetUrl("audio/bgm/bgm2.ogg"),
];

const CARD_AUDIO_FILE: Partial<Record<CardKind, string>> = {
  slash_normal: "slash.ogg",
  slash_fire: "fire_slash.ogg",
  slash_thunder: "thunder_slash.ogg",
  dodge: "jink.ogg",
  peach: "peach.ogg",
  alcohol: "analeptic.ogg",
  dismantle: "dismantlement.ogg",
  scroll_snatch: "snatch.ogg",
  scroll_ex_nihilo: "ex_nihilo.ogg",
  scroll_duel: "duel.ogg",
  scroll_savage: "savage_assault.ogg",
  scroll_archery: "archery_attack.ogg",
  scroll_peach_garden: "god_salvation.ogg",
  scroll_nullification: "nullification.ogg",
};

const SKILL_VOICE_POOLS: Record<string, string[]> = {
  gian_hung: ["jianxiong1.ogg", "jianxiong2.ogg"],
  thien_do: ["tiandu1.ogg", "tiandu2.ogg"],
  di_ke: ["yiji1.ogg", "yiji2.ogg"],
  khuynh_quoc: ["qingguo1.ogg", "qingguo2.ogg"],
  cu_thu: ["jushou1.ogg", "jushou2.ogg"],
  bao_hao: ["paoxiao1.ogg", "paoxiao2.ogg"],
  vu_thanh: ["wusheng1.ogg", "wusheng2.ogg"],
  long_dam: ["longdan1.ogg", "longdan2.ogg"],
  ky_tap: ["qixi1.ogg", "qixi2.ogg"],
  lien_doanh: ["duoshi1.ogg", "duoshi2.ogg"],
  anh_tu: ["yingzi1.ogg", "yingzi2.ogg"],
  kho_nhuc: ["kurou1.ogg", "kurou2.ogg"],
  thanh_nang: ["qingnang1.ogg", "qingnang2.ogg"],
  cap_cuu: ["jijiu1.ogg", "jijiu2.ogg"],
  hung_hoach: ["baolie1.ogg", "baolie2.ogg"],
  be_nguyet: ["biyue1.ogg", "biyue2.ogg"],
  loa_y: ["luoyi1.ogg", "luoyi2.ogg"],
  cuong_liet: ["ganglie1.ogg", "ganglie2.ogg"],
  tap_tri: ["jizhi1.ogg", "jizhi2.ogg"],
  cuong_cot: ["kuanggu1.ogg", "kuanggu2.ogg"],
  che_hanh: ["zhiheng1.ogg", "zhiheng2.ogg"],
  kieu_co: ["xiaoji1.ogg", "xiaoji2.ogg"],
  vo_song: ["wushuang1.ogg", "wushuang2.ogg"],
  luan_kich: ["luanji1.ogg", "luanji2.ogg"],
};

const DEATH_AUDIO_BY_GENERAL_PREFIX: Array<[string, string]> = [
  ["gz_cao_cao", "caocao.ogg"],
  ["gz_guo_jia", "guojia.ogg"],
  ["gz_xu_chu", "xuchu.ogg"],
  ["gz_xiahou_dun", "xiahoudun.ogg"],
  ["gz_zhang_fei", "zhangfei.ogg"],
  ["gz_guan_yu", "guanyu.ogg"],
  ["gz_zhao_yun", "zhaoyun.ogg"],
  ["gz_huang_yueying", "huangyueying.ogg"],
  ["gz_wei_yan", "weiyan.ogg"],
  ["gz_gan_ning", "ganning.ogg"],
  ["gz_lu_xun", "luxun.ogg"],
  ["gz_sun_quan", "sunquan.ogg"],
  ["gz_sun_shangxiang", "sunshangxiang.ogg"],
  ["gz_hua_tuo", "huatuo.ogg"],
  ["gz_lv_bu", "lvbu.ogg"],
  ["gz_yuan_shao", "yuanshao.ogg"],
];

function sliderToGain(slider01: number): number {
  const clamped = Math.max(0, Math.min(1, slider01));
  return clamped * clamped;
}

class GameAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private bgmEl: HTMLAudioElement | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmWanted = false;

  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly lastTakeIndex = new Map<string, number>();
  private activeVoiceCount = 0;
  private duckReleaseTimer: ReturnType<typeof setTimeout> | null = null;

  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
  private initializedStorage = false;
  private listeners = new Set<(s: AudioSettings) => void>();

  getSettings(): AudioSettings {
    if (!this.initializedStorage && typeof window !== "undefined") {
      this.initializedStorage = true;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
        }
      } catch {
        // ignore storage failure
      }
    }
    return { ...this.settings };
  }

  subscribe(fn: (s: AudioSettings) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSettings());
    return () => {
      this.listeners.delete(fn);
    };
  }

  updateSettings(patch: Partial<AudioSettings>): void {
    const prevTrack = this.settings.bgmTrack;
    this.settings = { ...this.getSettings(), ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.applyBusGains();

    if (
      patch.bgmTrack !== undefined &&
      patch.bgmTrack !== prevTrack &&
      this.bgmEl
    ) {
      const wasPlaying = !this.bgmEl.paused;
      this.bgmEl.src = BGM_TRACKS[this.settings.bgmTrack];
      this.bgmEl.load();
      if (wasPlaying || this.bgmWanted) {
        this.bgmEl.play().catch(() => {});
      }
    }

    for (const fn of this.listeners) fn({ ...this.settings });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const musicDuck = ctx.createGain();
      const music = ctx.createGain();
      const sfx = ctx.createGain();
      const voice = ctx.createGain();

      // Bus graph: Master <- MusicDuck <- Music; Master <- SFX; Master <- Voice
      music.connect(musicDuck);
      musicDuck.connect(master);
      sfx.connect(master);
      voice.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.musicDuckGain = musicDuck;
      this.musicGain = music;
      this.sfxGain = sfx;
      this.voiceGain = voice;
      this.getSettings();
      this.applyBusGains();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyBusGains(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.musicGain ||
      !this.sfxGain ||
      !this.voiceGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const s = this.settings;
    this.masterGain.gain.setTargetAtTime(s.muted ? 0 : 1, now, 0.02);
    this.musicGain.gain.setTargetAtTime(
      sliderToGain(s.bgmVolume) * 0.72,
      now,
      0.03
    );
    this.sfxGain.gain.setTargetAtTime(sliderToGain(s.sfxVolume), now, 0.02);
    this.voiceGain.gain.setTargetAtTime(sliderToGain(s.voiceVolume), now, 0.02);
  }

  unlock(): void {
    this.ensureContext();
    if (this.bgmWanted && this.bgmEl && this.bgmEl.paused) {
      this.bgmEl.play().catch(() => {});
    }
  }

  startBgm(): void {
    if (typeof window === "undefined") return;
    this.bgmWanted = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    if (!this.bgmEl) {
      const el = new Audio(BGM_TRACKS[this.getSettings().bgmTrack]);
      el.crossOrigin = "anonymous";
      el.loop = true;
      el.preload = "auto";
      this.bgmSource = ctx.createMediaElementSource(el);
      this.bgmSource.connect(this.musicGain);
      this.bgmEl = el;
    }
    this.applyBusGains();
    if (this.bgmEl.paused) {
      this.bgmEl.play().catch(() => {
        // Browser autoplay blocked until first gesture; unlock() will resume it
      });
    }
  }

  stopBgm(): void {
    this.bgmWanted = false;
    if (this.bgmEl) {
      this.bgmEl.pause();
      this.bgmEl.currentTime = 0;
    }
  }

  private duckMusicStart(): void {
    if (!this.ctx || !this.musicDuckGain) return;
    if (this.duckReleaseTimer) {
      clearTimeout(this.duckReleaseTimer);
      this.duckReleaseTimer = null;
    }
    this.activeVoiceCount += 1;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(0.38, now, 0.04);
  }

  private duckMusicEnd(): void {
    this.activeVoiceCount = Math.max(0, this.activeVoiceCount - 1);
    if (this.activeVoiceCount > 0 || !this.ctx || !this.musicDuckGain) return;
    this.duckReleaseTimer = setTimeout(() => {
      if (!this.ctx || !this.musicDuckGain || this.activeVoiceCount > 0) return;
      const now = this.ctx.currentTime;
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setTargetAtTime(1.0, now, 0.16);
    }, 180);
  }

  private async playBuffer(
    url: string,
    bus: "sfx" | "voice",
    opts?: { pitchVariance?: number; duck?: boolean }
  ): Promise<void> {
    if (this.getSettings().muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      let buffer = this.bufferCache.get(url);
      if (!buffer) {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        buffer = await ctx.decodeAudioData(arr);
        this.bufferCache.set(url, buffer);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (opts?.pitchVariance) {
        const delta = (Math.random() * 2 - 1) * opts.pitchVariance;
        source.playbackRate.value = 1 + delta;
      }

      const targetBus = bus === "voice" ? this.voiceGain : this.sfxGain;
      if (!targetBus) return;
      source.connect(targetBus);

      if (opts?.duck) {
        this.duckMusicStart();
        source.onended = () => this.duckMusicEnd();
      }
      source.start(0);
    } catch {
      // ignore decode/network failure so gameplay is never interrupted
    }
  }

  playSystem(
    name:
      | "game-start"
      | "win"
      | "lose"
      | "injure1"
      | "injure2"
      | "injure3"
      | "hplost"
      | "male_sos"
      | "female_sos1"
      | "choose-item"
      | "pop-up"
      | "trust"
      | "untrust"
      | "add-player"
      | "remove-player"
  ): void {
    const pitch = name === "choose-item" || name === "pop-up" ? 0.04 : 0;
    void this.playBuffer(gameAssetUrl(`audio/system/${name}.ogg`), "sfx", {
      pitchVariance: pitch,
    });
  }

  playEquip(slot: EquipSlot): void {
    const file =
      slot === "weapon"
        ? "weapon.ogg"
        : slot === "armor" || slot === "treasure"
          ? "armor.ogg"
          : "horse.ogg";
    void this.playBuffer(gameAssetUrl(`audio/equip/${file}`), "sfx", {
      pitchVariance: 0.03,
    });
  }

  playCard(kind: CardKind, gender: "male" | "female" = "male"): void {
    const file = CARD_AUDIO_FILE[kind];
    if (!file) return;
    void this.playBuffer(
      gameAssetUrl(`audio/card/${gender}/${file}`),
      "voice",
      {
        duck: false,
      }
    );
  }

  playSkill(skillId: string): void {
    const pool = SKILL_VOICE_POOLS[skillId];
    if (!pool || pool.length === 0) return;
    const prev = this.lastTakeIndex.get(skillId) ?? -1;
    const nextIdx = (prev + 1) % pool.length;
    this.lastTakeIndex.set(skillId, nextIdx);
    void this.playBuffer(
      gameAssetUrl(`audio/skill/${pool[nextIdx]}`),
      "voice",
      {
        duck: true,
      }
    );
  }

  playDamage(amount: number, isLoseHp = false): void {
    if (isLoseHp) {
      this.playSystem("hplost");
      return;
    }
    if (amount >= 3) this.playSystem("injure3");
    else if (amount === 2) this.playSystem("injure2");
    else this.playSystem("injure1");
  }

  playDeath(generalId?: string): void {
    if (!generalId) {
      this.playSystem("hplost");
      return;
    }
    const found = DEATH_AUDIO_BY_GENERAL_PREFIX.find(([prefix]) =>
      generalId.startsWith(prefix)
    );
    if (!found) {
      this.playSystem("hplost");
      return;
    }
    void this.playBuffer(gameAssetUrl(`audio/death/${found[1]}`), "voice", {
      duck: true,
    });
  }
}

export const gameAudio = new GameAudioManager();
