import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSliderModule } from '@angular/material/slider';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_COST,
  estimateMs,
  formatMs,
  hashCost,
  hashVersion,
  isBcryptHash,
  MAX_BYTES,
  MAX_COST,
  MIN_COST,
  passwordStrength,
  splitHash,
  STRENGTH,
  utf8Length,
} from '../../core/bcrypt-utils';

type Mode = 'hash' | 'verify';
type VerifyResult = 'ok' | 'bad' | 'error' | null;

/** Tiempo de referencia supuesto (costo 10) antes de la primera medición */
const REF_MS = 70;

@Component({
  selector: 'app-bcrypt',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSliderModule,
    MatTooltipModule,
  ],
  templateUrl: './bcrypt.html',
  styleUrl: './bcrypt.scss',
})
export class Bcrypt implements OnDestroy {
  private readonly snackBar = inject(MatSnackBar);
  private readonly clipboard = inject(Clipboard);
  private copiedTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;
  private readonly fmtNum = new Intl.NumberFormat('es-MX');

  readonly minCost = MIN_COST;
  readonly maxCost = MAX_COST;
  readonly bars = [1, 2, 3, 4];

  readonly mode = signal<Mode>('hash');
  readonly isHash = computed(() => this.mode() === 'hash');

  // ---------- Cifrar ----------
  readonly pw = signal('');
  readonly showPw = signal(false);
  readonly cost = signal(DEFAULT_COST);
  readonly busy = signal(false);
  readonly progress = signal(0);
  readonly hash = signal('');
  readonly elapsed = signal(0);
  /** Medición usada para estimar tiempos: [ms, costo] */
  private readonly reference = signal<[number, number]>([REF_MS, DEFAULT_COST]);
  readonly copied = signal(false);

  readonly bytes = computed(() => utf8Length(this.pw()));
  readonly tooLong = computed(() => this.bytes() > MAX_BYTES);
  readonly strength = computed(() => passwordStrength(this.pw()));
  readonly strengthInfo = computed(() => STRENGTH[this.strength()]);
  readonly costHelp = computed(() => {
    const [ms, ref] = this.reference();
    const iterations = this.fmtNum.format(Math.pow(2, this.cost()));
    return `2^${this.cost()} = ${iterations} iteraciones · tiempo estimado ≈ ${formatMs(estimateMs(this.cost(), ms, ref))}`;
  });
  readonly parts = computed(() => (this.hash() ? splitHash(this.hash()) : null));
  readonly hashVer = computed(() => hashVersion(this.hash()));
  readonly hashCostNum = computed(() => hashCost(this.hash()));
  readonly elapsedText = computed(() => formatMs(this.elapsed()));
  readonly progressPct = computed(() => Math.round(this.progress() * 100));

  // ---------- Verificar ----------
  readonly vPw = signal('');
  readonly showVPw = signal(false);
  readonly vHash = signal('');
  readonly vBusy = signal(false);
  readonly vResult = signal<VerifyResult>(null);

  readonly vHashTrim = computed(() => this.vHash().trim());
  readonly vValid = computed(() => isBcryptHash(this.vHashTrim()));
  readonly vInvalid = computed(() => !!this.vHashTrim() && !this.vValid());
  readonly vHelp = computed(() => {
    const h = this.vHashTrim();
    if (!h) return 'Formato esperado: $2a$, $2b$ o $2y$, costo de dos dígitos y 53 caracteres.';
    if (!this.vValid()) return 'El hash no tiene un formato bcrypt válido.';
    return `Hash válido · versión ${hashVersion(h)} · costo ${hashCost(h)}`;
  });
  readonly canVerify = computed(() => !!this.vPw() && this.vValid() && !this.vBusy());

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.copiedTimer);
  }

  setMode(mode: Mode): void {
    this.mode.set(mode);
  }

  // ---------- Cifrar ----------
  onPw(e: Event): void {
    this.pw.set((e.target as HTMLInputElement).value);
  }

  onCost(e: Event): void {
    const n = parseInt((e.target as HTMLInputElement).value, 10);
    if (!isNaN(n)) this.cost.set(Math.max(MIN_COST, Math.min(MAX_COST, n)));
  }

  generate(): void {
    const pw = this.pw();
    if (!pw || this.busy()) return;
    const cost = this.cost();
    const t0 = performance.now();
    this.busy.set(true);
    this.progress.set(0);
    bcrypt.hash(
      pw,
      cost,
      (err, result) => {
        if (this.destroyed) return;
        this.busy.set(false);
        this.progress.set(0);
        if (err || !result) {
          this.snackBar.open('No se pudo generar el hash.', 'Cerrar', { duration: 3000 });
          return;
        }
        const ms = performance.now() - t0;
        this.hash.set(result);
        this.elapsed.set(ms);
        this.reference.set([ms, cost]);
      },
      (p) => {
        if (!this.destroyed) this.progress.set(p);
      },
    );
  }

  async copy(): Promise<void> {
    const h = this.hash();
    if (!h) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(h);
      ok = true;
    } catch {
      ok = this.clipboard.copy(h);
    }
    if (!ok) {
      this.snackBar.open('No se pudo copiar al portapapeles.', 'Cerrar', { duration: 3000 });
      return;
    }
    this.copied.set(true);
    this.snackBar.open('Hash copiado al portapapeles', undefined, { duration: 1800 });
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
  }

  /** Lleva el hash generado a la pestaña Verificar. */
  useInVerify(): void {
    this.vHash.set(this.hash());
    this.vResult.set(null);
    this.mode.set('verify');
  }

  // ---------- Verificar ----------
  onVPw(e: Event): void {
    this.vPw.set((e.target as HTMLInputElement).value);
    this.vResult.set(null);
  }

  onVHash(e: Event): void {
    this.vHash.set((e.target as HTMLTextAreaElement).value);
    this.vResult.set(null);
  }

  verify(): void {
    if (!this.canVerify()) return;
    this.vBusy.set(true);
    this.vResult.set(null);
    bcrypt.compare(this.vPw(), this.vHashTrim(), (err, ok) => {
      if (this.destroyed) return;
      this.vBusy.set(false);
      this.vResult.set(err ? 'error' : ok ? 'ok' : 'bad');
    });
  }
}
