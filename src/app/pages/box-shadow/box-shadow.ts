import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSliderModule } from '@angular/material/slider';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  clamp,
  CODE_TABS,
  CodeTab,
  normalizeHex,
  PRESETS,
  Shadow,
  shadowCode,
  shadowCss,
  SHADOW_SLIDERS,
  SliderDef,
  STAGE_BGS,
  StageBg,
  toRgba,
} from '../../core/shadow';

const DEFAULT_PRESET = 'suave';
const DEFAULT_SIZE = 200;
const DEFAULT_RADIUS = 24;

@Component({
  selector: 'app-box-shadow',
  imports: [MatButtonModule, MatIconModule, MatSliderModule, MatSlideToggleModule],
  templateUrl: './box-shadow.html',
  styleUrl: './box-shadow.scss',
})
export class BoxShadow implements OnDestroy {
  private readonly snackBar = inject(MatSnackBar);
  private readonly clipboard = inject(Clipboard);
  private copiedTimer?: ReturnType<typeof setTimeout>;

  readonly presets = PRESETS;
  readonly stageBgs = STAGE_BGS;
  readonly tabs = CODE_TABS;
  readonly sliders = SHADOW_SLIDERS;

  /** Preset activo; null cuando el usuario modificó algún valor. */
  readonly preset = signal<string | null>(DEFAULT_PRESET);
  readonly shadow = signal<Shadow>({ ...PRESETS[0].shadow });
  readonly bg = signal<StageBg>('light');
  readonly boxColor = signal('#ffffff');
  readonly size = signal(DEFAULT_SIZE);
  readonly radius = signal(DEFAULT_RADIUS);
  readonly tab = signal<CodeTab>('css');
  readonly copied = signal(false);

  readonly shadowInline = computed(() => shadowCss(this.shadow()));
  readonly shadowRgba = computed(() => toRgba(this.shadow().color, this.shadow().opacity));
  readonly code = computed(() => shadowCode(this.tab(), this.shadow(), this.radius()));
  readonly tabLabel = computed(() => CODE_TABS.find((t) => t.id === this.tab())?.label ?? '');
  readonly stage = computed(() => STAGE_BGS.find((b) => b.id === this.bg()) ?? STAGE_BGS[0]);
  readonly isDark = computed(() => this.bg() === 'dark');

  constructor() {
    this.applyPreset(DEFAULT_PRESET);
  }

  ngOnDestroy(): void {
    clearTimeout(this.copiedTimer);
  }

  applyPreset(id: string): void {
    const p = PRESETS.find((q) => q.id === id);
    if (!p) return;
    this.preset.set(id);
    this.shadow.set({ ...p.shadow });
    this.bg.set(p.bg ?? 'light');
    this.boxColor.set(p.box ?? '#ffffff');
  }

  /** Vuelve a los valores iniciales de la pantalla. */
  reset(): void {
    this.applyPreset(DEFAULT_PRESET);
    this.size.set(DEFAULT_SIZE);
    this.radius.set(DEFAULT_RADIUS);
    this.tab.set('css');
  }

  private patchShadow(patch: Partial<Shadow>): void {
    this.shadow.update((sh) => ({ ...sh, ...patch }));
    this.preset.set(null);
  }

  private numberFrom(e: Event): number {
    return parseInt((e.target as HTMLInputElement).value, 10);
  }

  // ---------- Caja ----------
  onSize(e: Event): void {
    const n = this.numberFrom(e);
    if (!isNaN(n)) this.size.set(clamp(n, 80, 280));
  }

  onRadius(e: Event): void {
    const n = this.numberFrom(e);
    if (!isNaN(n)) this.radius.set(clamp(n, 0, 140));
  }

  onBoxColor(e: Event): void {
    const hex = normalizeHex((e.target as HTMLInputElement).value);
    if (hex) {
      this.boxColor.set(hex);
      this.preset.set(null);
    }
  }

  // ---------- Sombra ----------
  sliderValue(def: SliderDef): number {
    return this.shadow()[def.key];
  }

  onSlider(def: SliderDef, e: Event): void {
    const n = this.numberFrom(e);
    this.patchShadow({ [def.key]: clamp(isNaN(n) ? 0 : n, def.min, def.max) });
  }

  /** Campo numérico: al salir corrige el valor mostrado si quedó fuera de rango. */
  onNumberBlur(def: SliderDef, e: Event): void {
    (e.target as HTMLInputElement).value = String(this.sliderValue(def));
  }

  onShadowColor(e: Event): void {
    const hex = normalizeHex((e.target as HTMLInputElement).value);
    if (hex) this.patchShadow({ color: hex });
  }

  /** Campo de texto hexadecimal: al salir restaura el valor si no es válido. */
  onHexBlur(e: Event, current: string): void {
    (e.target as HTMLInputElement).value = current.toUpperCase();
  }

  onInset(checked: boolean): void {
    this.patchShadow({ inset: checked });
  }

  // ---------- Código ----------
  async copy(): Promise<void> {
    const code = this.code();
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      ok = this.clipboard.copy(code);
    }
    if (!ok) {
      this.snackBar.open('No se pudo copiar al portapapeles.', 'Cerrar', { duration: 3000 });
      return;
    }
    this.copied.set(true);
    this.snackBar.open(`Código ${this.tabLabel()} copiado`, undefined, { duration: 1800 });
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
  }
}
